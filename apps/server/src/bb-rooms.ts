import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { apply, fits, MAX, MIN, MISSIONS, mission, missionOf, setup, viewFor, waiting, type Move, type State } from "../../../packages/bomb-busters/src/engine.ts";
import { botMove, eager, safeMove } from "../../../packages/bomb-busters/src/bot.ts";
import { beatMs } from "../../../packages/bomb-busters/src/show.ts";
import { BB_DEFAULT, BB_EVENTS, EMOTES, type BbAction, type BbSettings, type BbSnapshot, type Emote, type Pace } from "../../../packages/bomb-busters/src/protocol.ts";
import { afterEmpty } from "./empty-table.ts";
import { onEngineClose } from "./engine-close.ts";
import { attachSaves, saveStoreBeside, type SaveLink, type SaveStore } from "./saves.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 电脑每一步之间停一下，让真人看清它做了什么。 */
export const BB_BOT_MS = 1100;
/** 验收脚本用：把电脑和动画一起调快，正式环境不设。 */
const PACE = Number(process.env.BB_PACE) || 1;
/** 录像时把时间放慢拍，倒计时跟着慢，报出去的秒数不变 */
const DRAG = Math.max(1, PACE);
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const BB_OFFLINE_MS = 45_000;
/** 每一步给多少秒。到点按最稳妥的走法替他走，不替他用装备。 */
export const BB_LIMIT = { brief: 150, turn: 120, ask: 60, snip: 40 } as const;
/** 限时那关：两个人 12 分钟，三个人以上 15 分钟 */
export const timer = (n: number) => (n === 2 ? 720 : 900) * 1000;
const RATE: Record<Pace, number> = { slow: 1.7, normal: 1, fast: .65 };

type Seat = { id: string; name: string; token: string; bot?: true };
export interface BbProgress { mission: number; cleared: number[]; tries: Record<string, number> }
type BbFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: BbSettings; match: number; /** 这桌拆成过的关 */ cleared: number[]; tries: Record<string, number>; /** 上一局的队长坐在哪 */ lead: string | null; /** 限时关还剩多少毫秒 */ clock: number | null; /** 存档码，和存到第几局 */ saveCode?: string | null; saved?: number };
/** 房号会重复用，要带上创建时间才分得清 */
const roomKey = (f: { code: string; createdAt: number }) => `bb:${f.code}:${f.createdAt}`;
const cleanProgress = (raw: unknown): BbProgress | null => {
  const p = raw as Partial<BbProgress> | null; if (!p || typeof p !== "object" || !missionOf(p.mission as number) || !Array.isArray(p.cleared)) return null;
  const tries = p.tries && typeof p.tries === "object" ? Object.fromEntries(Object.entries(p.tries).filter(([k, v]) => missionOf(Number(k)) && Number.isInteger(v) && v > 0)) : {};
  return { mission: p.mission!, cleared: [...new Set(p.cleared.filter(x => missionOf(x)))], tries };
};
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "bb:" + code;
const fail = (message: string): never => { throw Error(message); };
const cleanName = (v: unknown) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, 12).join("") : "";
/** 只有开局前改选项才核对版本。局里别人随时在动，能不能做由引擎判断。 */
const strict = (action: unknown) => ["START", "SETTINGS"].includes((action as BbAction | undefined)?.type ?? "");

export class BbRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  private emotes = new Map<string, { k: Emote; at: number }>();
  private emoteKey = 0;
  private ticked = 0;
  /** 抢着剪的时候，各人有多大把握 */
  private sure = new Map<number, number>();
  /** 现在这一步从什么时候开始、到什么时候为止。 */
  private step = { key: "", from: 0, until: 0, total: 0 };
  /** 每个人什么时候会自己动：电脑，还有手里。 */
  private think = new Map<string, number>();
  /** 演到哪件事、什么时候演完。 */
  private shown = { match: -1, seq: 0, until: 0 };
  private empty = false;
  constructor(public file: BbFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { return this.file.state?.step ?? "lobby"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["钳子", "螺丝", "电池", "保险丝", "胶布"], used = this.file.players.map(p => p.name);
    const name = "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]);
    this.file.players.push({ id: "bot-" + randomBytes(10).toString("hex"), token: randomBytes(24).toString("hex"), name, bot: true });
  }
  /** 派对房开局时补电脑。 */
  addBots(n: number) { for (let i = 0; i < n && this.playerCount < MAX; i++) this.transact(() => this.newBot()); }
  save() {
    const f = this.file, target = join(this.directory, f.code + ".json");
    f.updatedAt = this.now(); mkdirSync(this.directory, { recursive: true });
    try { writeFileSync(target + ".tmp", JSON.stringify(f), { mode: 0o600 }); renameSync(target + ".tmp", target); }
    catch { try { rmSync(target + ".tmp", { force: true }); } catch { /* 临时文件清不掉不影响 */ } fail("保存房间失败，请重试"); }
  }
  transact<T>(change: () => T): T {
    const old = structuredClone(this.file);
    try { const result = change(); this.file.version++; this.save(); return result; } catch (error) { this.file = old; throw error; }
  }
  claim(raw: unknown) {
    if (this.phase !== "lobby") fail("本局已开始，请等待下一局");
    if (this.playerCount >= MAX) fail("房间座位已满");
    const name = cleanName(raw) || fail("请填写昵称");
    return this.transact(() => {
      const seat: Seat = { id: randomBytes(12).toString("hex"), token: randomBytes(24).toString("hex"), name };
      this.file.players.push(seat); this.file.hostId ??= seat.id; return { token: seat.token, playerId: seat.id };
    });
  }
  private play(seat: number, move: Move) {
    if (!this.file.state) fail("请先开局");
    this.transact(() => {
      const f = this.file, was = f.state!.step; apply(f.state!, seat, move, randomInt); const s = f.state!;
      if (s.step === "over" && was !== "over" && s.result?.win && !f.cleared.includes(s.id)) f.cleared.push(s.id);
    });
  }
  /** 闯关进度：接下来打哪关、拆成过哪些、每关试了几次。和当局牌面分开，能直接存成 JSON。 */
  progress(): BbProgress { const f = this.file, s = f.state, at = MISSIONS.findIndex(x => x.id === s?.id), next = s?.result?.win ? MISSIONS.slice(at + 1).find(x => fits(x, f.players.length)) : undefined; return { mission: next?.id ?? s?.id ?? f.settings.mission, cleared: [...f.cleared], tries: { ...f.tries } }; }
  /** 把一份进度装进还没开局的房间 */
  loadProgress(raw: unknown, saveCode: string | null = null) {
    if (this.phase !== "lobby") fail("开局以后不能读档"); const p = cleanProgress(raw) ?? fail("这份存档读不出来");
    this.transact(() => { const f = this.file; f.settings = { ...f.settings, mission: p.mission }; f.cleared = p.cleared; f.tries = p.tries; f.saveCode = saveCode; });
  }
  /** 打完一局还没存过就存一次 */
  keep(write: (p: BbProgress) => string | null) {
    const f = this.file; if (f.state?.step !== "over" || f.saved === f.match) return;
    f.saved = f.match; f.saveCode = write(this.progress()) ?? f.saveCode ?? null; this.save();
  }
  command(id: string, action: BbAction, party: boolean) {
    const f = this.file, isHost = id === (party ? this.partyHostId : f.hostId), seat = f.players.findIndex(p => p.id === id);
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = this.phase === "lobby", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    switch (action.type) {
      case "START":
      case "NEXT": {
        const next = action.type === "NEXT", over = this.phase === "over"; if (party && over) fail("请回到房间开始下一局"); if (!isHost || !(next ? over : lobby || over)) fail("仅房主可以开局");
        if (next) { const at = MISSIONS.findIndex(x => x.id === f.settings.mission), to = MISSIONS.slice(at + 1).find(x => fits(x, f.players.length)); if (!to) fail("后面没有能打的关了"); if (f.players.every(p => this.live(p))) f.settings = { ...f.settings, mission: to!.id }; }
        if (f.players.length < MIN) fail(`至少要 ${MIN} 个人，可以加电脑`);
        if (f.players.some(p => !this.live(p))) fail("请等所有玩家进入房间再开局");
        { const x = mission(f.settings.mission), n = f.players.length; if (!fits(x, n)) fail(x.min ? `「${x.name}」至少要 ${x.min} 个人` : `「${x.name}」只能两个人玩`); }
        this.transact(() => {
          const n = f.players.length, pick = f.players.findIndex(p => p.id === f.settings.captainId), last = f.players.findIndex(p => p.id === f.lead), captain = pick >= 0 ? pick : last >= 0 ? (last + 1) % n : randomInt(n), id = f.settings.mission;
          f.state = setup(n, { mission: id, captain, years: f.settings.years }, randomInt); f.lead = f.players[f.state.captain].id; f.match++; f.tries[id] = (f.tries[id] ?? 0) + 1; f.clock = id === 10 ? timer(n) : null;
        });
        return;
      }
      case "RESTART":
        if (party) fail("请回到房间开始下一局");
        if (!isHost || this.phase !== "over") fail("仅房主可以重开");
        this.transact(() => { f.state = null; }); return;
      case "ADD_BOT":
        if (!isHost || !lobby) fail("只有房主可以在开局前加电脑");
        if (this.playerCount >= MAX) fail("房间座位已满");
        this.transact(() => this.newBot()); return;
      case "REMOVE_BOT":
        if (!isHost || !lobby) fail("开局后不能移出电脑"); if (!target().bot) fail("这个座位不是电脑");
        this.remove(action.target); return;
      case "KICK_OFFLINE":
        if (party || !isHost || !lobby || action.target === id) fail("只能在普通房准备阶段移出离线成员");
        if (this.live(target())) fail("该玩家已重新连接");
        this.remove(action.target); return;
      case "TRANSFER_HOST":
        if (party || !isHost || !lobby && this.phase !== "over") fail("只可在普通房候场或结算时转让房主");
        if (action.target === id || target().bot || !this.live(target())) fail("只能转给在线的其他玩家");
        this.transact(() => { f.hostId = action.target; }); return;
      case "SETTINGS": {
        if (!isHost || !lobby) fail("仅房主可以在开局前调整");
        const raw = action.settings; if (!raw || typeof raw !== "object") fail("开局选项无效");
        const next = { ...f.settings };
        if (raw.mission !== undefined) { if (!missionOf(raw.mission)) fail("没有这一关"); next.mission = raw.mission; }
        if (raw.pace !== undefined) { if (!Object.hasOwn(RATE, raw.pace)) fail("没有这个节奏"); next.pace = raw.pace; }
        if (raw.years !== undefined) { if (raw.years !== null && !(Number.isInteger(raw.years) && raw.years >= 0 && raw.years <= 99)) fail("年数填 0 到 99"); next.years = raw.years; }
        if (raw.captainId !== undefined) { if (raw.captainId !== null && !f.players.some(p => p.id === raw.captainId)) fail("队长只能选在座的玩家"); next.captainId = raw.captainId; }
        this.transact(() => { f.settings = next; }); return;
      }
      case "EMOTE": {
        if (seat < 0) fail("请先坐下"); if (!EMOTES.includes(action.emote)) fail("没有这个表情"); if ([44, 49, 63].includes(f.state?.id ?? 0) && action.emote !== "赞") fail("水下只能竖大拇指");
        const now = this.now(); if (now - (this.emotes.get(id)?.at ?? 0) < 1200) fail("慢一点"); this.emotes.set(id, { k: action.emote, at: now }); this.emoteKey++; return;
      }
      case "TIMEUP": fail("请求格式错误"); return;
      default:
        this.play(seat, action);
    }
  }
  private remove(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); if (f.settings.captainId === id) f.settings.captainId = null; if (f.hostId === id) f.hostId = f.players.find(p => !p.bot)?.id ?? null; }); }
  leaveLobby(id: string) { this.remove(id); }
  private seconds(at: number) { return Math.max(0, Math.ceil((at - this.now()) / 1000 / DRAG)); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() {
    const empty = !this.humansHere();
    for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now());
  }
  private auto(i: number) { const p = this.file.players[i]; return !!p.bot || !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= BB_OFFLINE_MS; }
  /** 对一下表：新发生的事要演多久，这一步从什么时候开始数。 */
  private clock() {
    const s = this.file.state, now = this.now(); if (!s || s.step === "over") { this.step = { key: "", from: 0, until: 0, total: 0 }; return; }
    // 刚重启时旧事不重演
    if (this.shown.match !== this.file.match) this.shown = { match: this.file.match, seq: s.seq > 40 ? s.seq : 0, until: now };
    if (s.seq > this.shown.seq) { this.shown.until = Math.max(this.shown.until, now) + beatMs(s.events.filter(e => e.n > this.shown.seq)) * PACE; this.shown.seq = s.seq; }
    const key = [this.file.match, s.turn, s.step, s.ask?.id ?? 0, s.doer, s.acted].join(":");
    if (this.step.key !== key) { const total = s.step === "free" && !s.ask ? 0 : (s.ask ? BB_LIMIT.ask : BB_LIMIT[s.step as "turn" | "snip" | "brief"] ?? BB_LIMIT.ask) * 1000 * RATE[this.file.settings.pace] * DRAG, from = this.shown.until; this.step = { key, from, until: total ? from + total : Infinity, total }; this.think.clear(); this.sure.clear(); }
  }
  /** 限时关的表：有真人在桌、已经开始剪了才走 */
  private countdown(now: number) {
    const s = this.file.state!, f = this.file, gone = this.ticked ? Math.min(2000, now - this.ticked) : 0; this.ticked = now; if (f.clock === null || !["free", "turn"].includes(s.step)) return false;
    f.clock = Math.max(0, f.clock - gone / DRAG); if (f.clock > 0) return false; this.play(-1, { type: "TIMEUP" }); return true;
  }
  /** 定时推进：电脑、断线代打、倒计时到点。返回画面有没有变。 */
  tick(think = BB_BOT_MS) {
    const s = this.file.state, now = this.now(); this.trackAway(); this.clock(); if (!s || s.step === "over") return false;
    if (!this.humansHere()) { this.empty = true; this.ticked = 0; return false; }
    if (this.empty) { this.empty = false; if (Number.isFinite(this.step.until)) this.step.until = afterEmpty(this.step.until, now); }
    if (this.countdown(now)) { this.clock(); return true; } if (now < this.step.from) return false;
    const late = now >= this.step.until, race = !s.ask && (s.step === "snip" || s.step === "free"), list = waiting(s), order = race ? list.map(i => { let p = this.sure.get(i); if (p === undefined) this.sure.set(i, p = eager(viewFor(s, i))); return { i, p }; }).sort((a, b) => b.p - a.p) : list.map(i => ({ i, p: 1 }));
    for (const { i, p: sure } of order) {
      const p = this.file.players[i], auto = this.auto(i); if (!auto && !late) continue; const v = viewFor(s, i);
      if (!late) {
        // 谁都能动手的时候，越有把握抢得越快；没把握就多等等，把机会留给真人
        let at = this.think.get(p.id); if (at === undefined) { const wait = race ? (s.step === "snip" ? 3500 + (1 - sure) * 16_000 : 3000 + (1 - sure) * 26_000) + (s.step === "snip" && !v.can?.snip ? 9000 : 0) : s.ask ? 900 : s.step === "brief" ? 700 : think + (v.can?.turn ? 700 : 0); at = now + (wait + randomInt(500)) * PACE; this.think.set(p.id, at); }
        if (now < at) continue;
      }
      this.think.delete(p.id); const move = auto ? botMove(v, randomInt) ?? (late ? safeMove(v, randomInt) : null) : safeMove(v, randomInt); if (!move) continue;
      try { this.play(i, move); } catch { const other = safeMove(viewFor(this.file.state!, i), randomInt); if (!other) return false; this.play(i, other); }
      this.clock(); return true;
    }
    return false;
  }
  /** 在等谁变了才重新发，数字由前端自己数。 */
  waitKey() { const w = this.wait(); return (w ? w.kind + w.seat + this.step.key : "") + "e" + this.emoteKey; }
  private wait(): BbSnapshot["wait"] {
    this.clock(); const s = this.file.state; if (!s || s.step === "over" || !this.step.key) return null; const l = waiting(s), many = !s.ask && ["brief", "snip", "free"].includes(s.step), seat = many ? -1 : l[0] ?? -1, total = Math.round(this.step.total / 1000 / DRAG), p = this.file.players[seat];
    if (p && !p.bot && !this.live(p) && !this.auto(seat)) { const at = Math.min(this.step.until, (this.away.get(p.id) ?? this.now()) + BB_OFFLINE_MS); return { kind: "offline", seat, seconds: this.seconds(at), total: BB_OFFLINE_MS / 1000 }; }
    if (!total) return { kind: "free", seat, seconds: 0, total: 0 };
    return { kind: s.ask ? "ask" : s.step as "turn" | "snip" | "brief", seat, seconds: Math.min(total, this.seconds(this.step.until)), total };
  }
  snapshot(p?: Seat): BbSnapshot {
    const f = this.file; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(!x.bot && f.state && this.auto(i) ? { auto: true } : {}), ...(this.emotes.has(x.id) && this.now() - this.emotes.get(x.id)!.at < 4000 ? { emote: this.emotes.get(x.id)! } : {}) })),
      cleared: f.cleared, saveCode: f.saveCode ?? null, tries: f.tries[f.settings.mission] ?? 0, clock: f.clock === null ? null : Math.ceil(f.clock / 1000),
      view: f.state ? viewFor(f.state, f.players.findIndex(x => x.id === p?.id)) : null, wait: this.wait(),
    };
  }
}

export class BbRooms {
  readonly rooms = new Map<string, BbRoom>();
  saves?: SaveStore;
  onPartyHostChanged?: (room: BbRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as BbFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) { data.cleared ??= []; data.tries ??= {}; data.lead ??= null; data.clock ??= null; data.settings = { ...BB_DEFAULT, ...data.settings }; this.rooms.set(data.code, new BbRoom(data, directory, now)); }
      } catch { /* 坏文件跳过，不影响其他房间 */ }
    }
    this.prune();
  }
  get(code: unknown) { return typeof code === "string" ? this.rooms.get(code.toUpperCase()) : undefined; }
  setPartyHost(code: string, id: string | null) { const room = this.get(code); if (!room || room.partyHostId === id) return; room.partyHostId = id; this.onPartyHostChanged?.(room); }
  prune() {
    const now = this.now();
    for (const [k, v] of this.intents) if (now - v.at > 600_000 || !this.get(v.code)) this.intents.delete(k);
    for (const [code, room] of this.rooms) if (!room.connections.size && now - room.file.updatedAt > this.idleMs && !this.protectedRoom(code)) this.drop(code);
  }
  create(requestId?: unknown) {
    const intent = typeof requestId === "string" && /^[a-f0-9]{32}$/.test(requestId) ? requestId : null, old = intent && this.intents.get(intent);
    if (old && this.get(old.code)) return this.get(old.code)!;
    if (this.rooms.size >= this.maxRooms) this.prune();
    if (this.rooms.size >= this.maxRooms) {
      // 还是满：腾出没人连着、10 分钟没动过的旧房（最久没动的先走）。
      const now = this.now(), idle = [...this.rooms.values()].filter(r => !r.connections.size && now - r.file.updatedAt >= 600_000 && !this.protectedRoom(r.code)).sort((a, b) => a.file.updatedAt - b.file.updatedAt);
      for (const r of idle) { if (this.rooms.size < this.maxRooms) break; this.drop(r.code); }
    }
    if (this.rooms.size >= this.maxRooms) fail("房间已满，请稍后再试");
    let code: string; do code = Array.from({ length: 4 }, () => CHARS[randomInt(CHARS.length)]).join(""); while (this.rooms.has(code));
    const now = this.now(), room = new BbRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...BB_DEFAULT }, match: 0, cleared: [], tries: {}, lead: null, clock: null }, this.directory, this.now);
    room.save(); this.rooms.set(code, room); if (intent) this.intents.set(intent, { code, at: now });
    return room;
  }
  createParty(names: string[], hostIndex: number, bots = 0) {
    const room = this.create();
    try {
      const seats = names.map(n => room.claim(n)); room.addBots(bots);
      room.file.hostId = seats[hostIndex]?.playerId ?? seats[0]?.playerId ?? null; room.save();
      return { code: room.code, seats, tokens: seats.map(p => p.token) };
    } catch (error) { this.drop(room.code); throw error; }
  }
  /** 派对房再来一局：过了就到下一关，没过就重来；拆成过的关和轮到谁当队长都带着 */
  inherit(code: string, from: unknown) {
    const room = this.get(code), old = this.get(from); if (!room || !old || old === room || old.file.state?.step !== "over") return;
    room.transact(() => {
      const f = room.file, o = old.file, p = old.progress(), name = o.players.find(p => p.id === o.lead)?.name;
      f.settings = { ...o.settings, captainId: null, mission: p.mission }; f.cleared = p.cleared; f.tries = p.tries; f.lead = f.players.find(p => p.name === name)?.id ?? null; f.saveCode = o.saveCode ?? null;
    });
    // 接着写同一份存档
    const kept = this.saves?.bound(roomKey(old.file)); if (kept) this.saves!.bind(kept.id, roomKey(room.file));
  }
  joinParty(code: string, name: string) { const room = this.get(code); return room?.phase === "lobby" && room.playerCount < MAX ? room.claim(name) : null; }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
export const bbResult = (room: BbRoom) => room.file.state?.step === "over" ? room.file.state.result : null;

export function attachBb(io: Server, directory: string, options: Options = {}) {
  const store = new BbRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "bb", code));
  const life = tokenRoomLifecycle(io, "bb", store.rooms, directory, channel, { socketPrefix: "bb", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  let link: SaveLink<BbProgress> | null = null;
  const broadcast = (r: BbRoom) => {
    try { r.keep(p => link?.write(r.code, p, r.file.saveCode) ?? null); } catch (error) { console.warn("炸弹克星存档没写进去", String(error)); }
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.bbRoom === r) socket.emit(BB_EVENTS.update, r.snapshot(r.me(socket.data.bbToken))); }
    seen.set(r.code, r.waitKey());
  };
  store.onPartyHostChanged = broadcast; store.saves = saveStoreBeside(directory);
  link = attachSaves<BbProgress>(io, {
    game: "bb", store: store.saves, channel,
    seat: socket => { const r = socket.data.bbRoom as BbRoom | undefined, p = r?.me(socket.data.bbToken); return r && p ? { code: r.code, player: p.id, name: p.name } : null; },
    room: code => { const r = store.get(code); return r ? { key: roomKey(r.file), host: r.partyHostId ?? r.file.hostId, open: r.phase === "lobby" } : null; },
    clean: cleanProgress,
    label: p => ({ title: p.cleared.length || Object.keys(p.tries).length ? `接下来：第 ${p.mission} 关 ${mission(p.mission).name}` : "", detail: p.cleared.length ? `拆成过 ${p.cleared.length} 关` : "一关还没拆成" }),
    load: (code, p, _slots, saveCode) => { const r = store.get(code) ?? fail("没有找到房间"); r.loadProgress(p, saveCode); broadcast(r); },
  });
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey()) broadcast(r); }
      catch (error) { console.error("bb tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("bb cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 200);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.bbRoom as BbRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.bbToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.bbRoom = null; socket.data.bbToken = null; socket.data.bbPlayerId = null; broadcast(previous);
    };
    const attach = (r: BbRoom, token: string | null) => {
      if (socket.data.bbRoom === r && socket.data.bbToken === token) return;
      leave(); socket.data.bbRoom = r; socket.data.bbToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.bbPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^[\p{Script=Han}「]/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(BB_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(BB_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("bb:leave", req => { if (socket.data.bbRoom?.code === req.code) leave(); return {}; });
    on(BB_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "bb", r.code)) fail("请从房间进入");
      const seated = socket.data.bbRoom === r ? r.me(socket.data.bbToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(BB_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.bbRoom !== r || socket.data.bbToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && strict(req.action)) fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as BbAction, partyOwnsRoom(io, "bb", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
