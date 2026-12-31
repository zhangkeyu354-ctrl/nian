import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { applyFilm, COLOURS, isScenario, nextRoute, perksFor, scenario, setup, waiting, type Ev, type Move, type Perk, type Seat, type State } from "../../../packages/sky-team/src/engine.ts";
import { advise, decide, PERK_ORDER } from "../../../packages/sky-team/src/bot.ts";
import { think as ponder } from "../../../packages/sky-team/src/think.ts";
import { beatMs } from "../../../packages/sky-team/src/show.ts";
import { eventFor, framesFor, viewFor } from "../../../packages/sky-team/src/view.ts";
import { EMOTES, RUSH, SAYS, SKY_DEFAULT, SKY_EVENTS, type Emote, type Pace, type Say, type SkyAction, type SkyProgress, type SkySettings, type SkySnapshot } from "../../../packages/sky-team/src/protocol.ts";
import { afterEmpty } from "./empty-table.ts";
import { onEngineClose } from "./engine-close.ts";
import { attachSaves, saveStoreBeside, type SaveLink, type SaveStore } from "./saves.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 电脑每一步之间停一下，让真人看清它做了什么。 */
export const SKY_BOT_MS = 1100;
/** 验收脚本用：把电脑和动画一起调快，正式环境不设。 */
/** 电脑的主意。推演万一出错就用老办法，不能让一桌卡住 */
const idea = (v: Parameters<typeof ponder>[0], seat: Seat) => { try { return ponder(v, seat, 8); } catch (e) { console.error("天合小队电脑推演出错", v.cfg.id, e); return decide(v, seat) ?? ponder(v, seat, 1); } };
const PACE = Number(process.env.SKY_PACE) || 1;
/** 录像时把时间放慢拍，倒计时跟着慢，报出去的秒数不变 */
const DRAG = Math.max(1, PACE);
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const SKY_OFFLINE_MS = 45_000;
/** 每一步给多少秒。到点由电脑替他走一步。 */
export const SKY_LIMIT = { talk: 120, turn: 100, ask: 60 } as const;
export const SEATS = 2;
const RATE: Record<Pace, number> = { none: Infinity, slow: 1.8, normal: 1, fast: .5 };

type Player = { id: string; name: string; token: string; bot?: true };
type SkyFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Player[]; state: State | null; settings: SkySettings; match: number; /** 飞成过的航线 */ cleared: string[]; tries: Record<string, number>; log: Ev[]; says: { seat: Seat; k: Say }[]; /** 限时航线这一轮到什么时候为止 */ rush?: number | null; /** 开局时谁坐哪一侧 */ crew?: string[]; /** 存档码，和存到第几局 */ saveCode?: string | null; saved?: number };
/** 房号会重复用，要带上创建时间才分得清 */
const roomKey = (f: { code: string; createdAt: number }) => `sky:${f.code}:${f.createdAt}`;
const cleanProgress = (raw: unknown): SkyProgress | null => {
  const p = raw as Partial<SkyProgress> | null; if (!p || typeof p !== "object" || !isScenario(p.id) || !Array.isArray(p.cleared)) return null;
  return { id: p.id, cleared: [...new Set(p.cleared.filter(isScenario))], tries: p.tries && typeof p.tries === "object" ? Object.fromEntries(Object.entries(p.tries).filter(([k, v]) => isScenario(k) && Number.isInteger(v) && v > 0)) : {} };
};
/** 换航线以后能力张数会变：能留的留，不够的照推荐补 */
const fitPerks = (id: string, perks: Perk[], fill: boolean) => { const S = scenario(id), ok = perksFor(S), l = perks.filter(p => ok.includes(p)).slice(0, S.pick); return fill ? [...l, ...PERK_ORDER.filter(p => ok.includes(p) && !l.includes(p))].slice(0, S.pick) : l; };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "sky:" + code;
const fail = (message: string): never => { throw Error(message); };
const cleanName = (v: unknown) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, 12).join("") : "";
/** 只有开局前改选项才核对版本。局里别人随时在动，能不能做由引擎判断。 */
const strict = (action: unknown) => ["START", "SETTINGS"].includes((action as SkyAction | undefined)?.type ?? "");

export class SkyRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  private emotes = new Map<string, { k: Emote; at: number }>();
  private emoteKey = 0;
  /** 刚刚这一步的演出，只留在内存里 */
  private film: { seq: number; from: State; list: { e: Ev; s: State }[] } | null = null;
  /** 现在这一步从什么时候开始、到什么时候为止。 */
  private step = { key: "", from: 0, until: 0, total: 0 };
  /** 每个人什么时候会自己动：电脑，还有代打。 */
  private think = new Map<string, number>();
  /** 演到哪件事、什么时候演完。 */
  private shown = { match: -1, seq: 0, until: 0 };
  private empty = false;
  constructor(public file: SkyFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { return this.file.state?.step ?? "lobby"; }
  get playerCount() { return this.file.players.length; }
  live(p: Player | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() { this.file.players.push({ id: "bot-" + randomBytes(10).toString("hex"), token: randomBytes(24).toString("hex"), name: "电脑·阿航", bot: true }); }
  /** 派对房开局时补电脑。 */
  addBots(n: number) { for (let i = 0; i < n && this.playerCount < SEATS; i++) this.transact(() => this.newBot()); }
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
    if (this.playerCount >= SEATS) fail("房间座位已满");
    const name = cleanName(raw) || fail("请填写昵称");
    return this.transact(() => {
      const seat: Player = { id: randomBytes(12).toString("hex"), token: randomBytes(24).toString("hex"), name };
      this.file.players.push(seat); this.file.hostId ??= seat.id; return { token: seat.token, playerId: seat.id };
    });
  }
  /** 机长在前，副机长在后。开局以后就按开局时定的 */
  crew(): string[] { const f = this.file, ids = f.players.map(p => p.id); if (f.state && f.crew?.length === 2 && f.crew.every(id => ids.includes(id))) return f.crew; const first = f.settings.pilot && ids.includes(f.settings.pilot) ? f.settings.pilot : ids[0]; return first ? [first, ...ids.filter(id => id !== first)] : []; }
  private seatOf(id: string) { return this.crew().indexOf(id); }
  private at(seat: number) { const id = this.crew()[seat]; return this.file.players.find(p => p.id === id); }
  private play(seat: number, move: Move) {
    const f = this.file, s = f.state ?? fail("请先开局"); if (seat !== 0 && seat !== 1) fail("请先坐下"); const from = structuredClone(s), was = s.step; let list: { e: Ev; s: State }[] = [];
    this.transact(() => {
      list = applyFilm(this.file.state!, seat as Seat, move, randomInt); const g = this.file, t = g.state!; g.log = [...g.log, ...list.map(x => x.e).filter(e => !["ready", "roll", "offer", "offerback", "idle"].includes(e.t))].slice(-120);
      if (list.some(x => x.e.t === "round")) g.says = []; if (t.step === "over") g.rush = null; else if (t.cfg.seconds) { const ms = beatMs(list.map(x => x.e)) * PACE; if (list.some(x => x.e.t === "round") && t.step === "talk") g.rush = null; if (list.some(x => x.e.t === "roll")) g.rush = this.now() + ms + t.cfg.seconds * 1000 * DRAG; else if (g.rush) g.rush += ms; /* 演出占掉的时间补回来 */ }
      if (t.step === "over" && was !== "over" && t.result?.win && !g.cleared.includes(t.cfg.id)) g.cleared.push(t.cfg.id);
    });
    if (list.length) this.film = { seq: list[0].e.n, from, list };
  }
  /** 飞行记录：接下来飞哪条、飞成过哪些、每条试了几次 */
  progress(): SkyProgress { const f = this.file, id = f.state?.result?.win ? nextRoute(f.state.cfg.id) : f.state?.cfg.id ?? f.settings.id; return { id, cleared: [...f.cleared], tries: { ...f.tries } }; }
  /** 把一份进度装进还没开局的房间 */
  loadProgress(raw: unknown, saveCode: string | null = null) {
    if (this.phase !== "lobby") fail("开局以后不能读档"); const p = cleanProgress(raw) ?? fail("这份存档读不出来");
    this.transact(() => { const f = this.file; f.settings = { ...f.settings, id: p.id, perks: fitPerks(p.id, f.settings.perks, true) }; f.cleared = p.cleared; f.tries = p.tries; f.saveCode = saveCode; });
  }
  /** 打完一局还没存过就存一次 */
  keep(write: (p: SkyProgress) => string | null) { const f = this.file; if (f.state?.step !== "over" || f.saved === f.match) return; f.saved = f.match; f.saveCode = write(this.progress()) ?? f.saveCode ?? null; this.save(); }
  command(id: string, action: SkyAction, party: boolean) {
    const f = this.file, isHost = id === (party ? this.partyHostId : f.hostId), seat = this.seatOf(id); if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = this.phase === "lobby", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    switch (action.type) {
      case "START":
      case "NEXT": {
        const next = action.type === "NEXT", over = this.phase === "over"; if (party && over) fail("请回到房间开始下一局"); if (!isHost || !(next ? over : lobby || over)) fail("仅房主可以开局");
        if (f.players.length !== SEATS) fail("要两个人才能起飞，也可以加一个电脑"); if (f.players.some(p => !this.live(p))) fail("请等所有玩家进入房间再开局");
        this.transact(() => {
          const f = this.file; if (next && f.state!.result?.win) f.settings.id = nextRoute(f.state!.cfg.id); const x = f.settings; x.perks = fitPerks(x.id, x.perks, true); f.state = null; f.crew = this.crew(); f.state = setup({ id: x.id, perks: x.perks, seconds: x.seconds, mute: x.mute }, randomInt); f.match++; f.tries[x.id] = (f.tries[x.id] ?? 0) + 1; f.log = []; f.says = [];
          f.rush = f.state.cfg.seconds && f.state.step !== "talk" ? this.now() + 2000 + f.state.cfg.seconds * 1000 * DRAG : null;
        }); this.film = null; return;
      }
      case "RESTART": if (party) fail("请回到房间开始下一局"); if (!isHost || this.phase !== "over") fail("仅房主可以重开"); this.transact(() => { const f = this.file; if (f.state!.result?.win) { f.settings.id = nextRoute(f.state!.cfg.id); f.settings.perks = fitPerks(f.settings.id, f.settings.perks, true); } f.state = null; }); this.film = null; return;
      case "ADD_BOT": if (!isHost || !lobby) fail("只有房主可以在开局前加电脑"); if (this.playerCount >= SEATS) fail("房间座位已满"); this.transact(() => this.newBot()); return;
      case "REMOVE_BOT": if (!isHost || !lobby) fail("开局后不能移出电脑"); if (!target().bot) fail("这个座位不是电脑"); this.remove(action.target); return;
      case "KICK_OFFLINE": if (party || !isHost || !lobby || action.target === id) fail("只能在普通房准备阶段移出离线成员"); if (this.live(target())) fail("该玩家已重新连接"); this.remove(action.target); return;
      case "TRANSFER_HOST": if (party || !isHost || !lobby && this.phase !== "over") fail("只可在普通房候场或结算时转让房主"); if (action.target === id || target().bot || !this.live(target())) fail("只能转给在线的其他玩家"); this.transact(() => { f.hostId = action.target; }); return;
      case "SETTINGS": {
        const raw = action.settings; if (!raw || typeof raw !== "object") fail("开局选项无效"); if (!lobby) fail("开局后不能改"); if (seat < 0 && !isHost) fail("请先坐下"); const free = Object.keys(raw).every(k => k === "pilot" || k === "perks"); if (!isHost && !free) fail("仅房主可以选航线和时间"); const next = { ...f.settings };
        if (raw.id !== undefined) { if (!isScenario(raw.id)) fail("没有这条航线"); next.id = raw.id; next.perks = fitPerks(raw.id, next.perks, true); }
        if (raw.perks !== undefined) { const ok = perksFor(scenario(next.id)); if (!Array.isArray(raw.perks) || !raw.perks.every(p => ok.includes(p)) || raw.perks.length > scenario(next.id).pick) fail("能力选得不对"); next.perks = [...new Set(raw.perks)]; }
        if (raw.pace !== undefined) { if (!Object.hasOwn(RATE, raw.pace)) fail("没有这个节奏"); next.pace = raw.pace; } if (raw.seconds !== undefined) { if (!(RUSH as readonly number[]).includes(raw.seconds)) fail("限时只有 60、70、80 秒"); next.seconds = raw.seconds; }
        if (raw.mute !== undefined) next.mute = raw.mute === true; if (raw.pilot !== undefined) { if (raw.pilot !== null && !f.players.some(p => p.id === raw.pilot)) fail("该玩家已离开房间"); next.pilot = raw.pilot; } this.transact(() => { f.settings = next; }); return;
      }
      case "SAY": if (seat < 0) fail("请先坐下"); if (this.phase !== "talk") fail("掷骰以后就不能说了"); if (!Object.hasOwn(SAYS, action.say)) fail("没有这句话"); this.transact(() => { const f = this.file; f.says = [...f.says.filter(x => !(x.seat === seat && x.k === action.say)), { seat: seat as Seat, k: action.say }].slice(-12); }); return;
      case "EMOTE": { if (seat < 0) fail("请先坐下"); if (!EMOTES.includes(action.emote)) fail("没有这个表情"); if (!["talk", "over"].includes(this.phase)) fail("掷骰以后就不能说了"); const now = this.now(); if (now - (this.emotes.get(id)?.at ?? 0) < 1200) fail("慢一点"); this.emotes.set(id, { k: action.emote, at: now }); this.emoteKey++; return; }
      case "GIVEUP": if (!isHost) fail("只有房主可以提前结束"); this.play(Math.max(0, seat), action); return;
      case "TIMEOUT": fail("没有这个操作"); return;
      default: this.play(seat, action);
    }
  }
  private remove(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); if (f.settings.pilot === id) f.settings.pilot = null; if (f.hostId === id) f.hostId = f.players.find(p => !p.bot)?.id ?? null; }); }
  leaveLobby(id: string) { this.remove(id); }
  private seconds(at: number) { return Math.max(0, Math.ceil((at - this.now()) / 1000 / DRAG)); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() { const empty = !this.humansHere(); for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now()); }
  private auto(seat: number) { const p = this.at(seat); return !!p && (!!p.bot || !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= SKY_OFFLINE_MS); }
  /** 对一下表：新发生的事要演多久，这一步从什么时候开始数。 */
  private clock() {
    const s = this.file.state, now = this.now(); if (!s || s.step === "over") { this.step = { key: "", from: 0, until: 0, total: 0 }; return; }
    // 刚重启时旧事不重演
    if (this.shown.match !== this.file.match) this.shown = { match: this.file.match, seq: s.seq, until: now };
    if (s.seq > this.shown.seq) { this.shown.until = Math.max(this.shown.until, now) + beatMs(this.film?.list.map(x => x.e).filter(e => e.n > this.shown.seq) ?? []) * PACE; this.shown.seq = s.seq; }
    const key = [this.file.match, s.alt, s.step, s.turn, Object.keys(s.spots).length, s.token?.v ?? ""].join(":");
    if (this.step.key !== key) { const total = SKY_LIMIT[s.step === "talk" ? "talk" : ["reroll", "swap", "antic"].includes(s.step) ? "ask" : "turn"] * 1000 * RATE[this.file.settings.pace] * DRAG, from = this.shown.until, end = Number.isFinite(total) && !s.cfg.seconds; this.step = { key, from, until: end ? from + total : Infinity, total: end ? total : 0 }; this.think.clear(); }
  }
  /** 定时推进：电脑、断线代打、倒计时到点。返回画面有没有变。 */
  tick(think = SKY_BOT_MS) {
    const s = this.file.state, now = this.now(); this.trackAway(); this.clock(); if (!s || s.step === "over") return false; if (!this.humansHere()) { this.empty = true; return false; }
    if (this.empty) { this.empty = false; if (Number.isFinite(this.step.until)) this.step.until = afterEmpty(this.step.until, now); if (this.file.rush) this.file.rush = afterEmpty(this.file.rush, now); }
    if (this.file.rush && s.step !== "talk" && now >= this.file.rush) { this.play(s.turn, { type: "TIMEOUT" }); this.clock(); return true; } if (now < this.step.from) return false; const late = now >= this.step.until;
    for (const i of waiting(s)) {
      const p = this.at(i); if (!p) continue; const auto = this.auto(i); if (!auto && !late) continue; let at = this.think.get(p.id); if (at === undefined) { at = late ? now : now + ((s.step === "turn" ? think : 800) + randomInt(400)) * PACE; this.think.set(p.id, at); } if (now < at) continue; this.think.delete(p.id);
      const m = idea(viewFor(s, i), i); if (s.step === "talk" && p.bot) { const l = advise(s).filter(k => !this.file.says.some(x => x.seat === i && x.k === k)); if (l.length) this.file.says = [...this.file.says, ...l.map(k => ({ seat: i, k }))]; }
      this.play(i, m); this.clock(); return true;
    } return false;
  }
  /** 在等谁变了才重新发，数字由前端自己数。 */
  waitKey() { const w = this.wait(); return (w ? w.kind + w.seat + this.step.key : "") + "e" + this.emoteKey + "r" + (this.file.rush ?? ""); }
  private wait(): SkySnapshot["wait"] {
    this.clock(); const s = this.file.state; if (!s || s.step === "over" || !this.step.key) return null; const l = waiting(s), both = l.length > 1, total = Math.round(this.step.total / 1000 / DRAG), left = total ? Math.min(total, this.seconds(this.step.until)) : 0;
    const gone = l.find(i => { const p = this.at(i); return p && !p.bot && !this.live(p) && !this.auto(i); }); if (gone !== undefined) { const at = Math.min(this.step.until, (this.away.get(this.at(gone)!.id) ?? this.now()) + SKY_OFFLINE_MS); return { kind: "offline", seat: gone, seconds: this.seconds(at), total: SKY_OFFLINE_MS / 1000 }; }
    return { kind: s.step === "talk" ? "talk" : !both && this.auto(l[0]) ? "bot" : ["reroll", "swap", "antic"].includes(s.step) ? "ask" : "turn", seat: both ? -1 : l[0] ?? -1, seconds: left, total };
  }
  /** seq 是对方已经演到哪件事，更早的就不再发 */
  snapshot(p?: Player, seq = Infinity): SkySnapshot {
    const f = this.file, s = f.state, crew = this.crew(), i = p ? crew.indexOf(p.id) : -1; this.trackAway(); const order = crew.map(id => f.players.find(x => x.id === id)!);
    const film = this.film && s && this.film.list.length && this.film.seq > seq ? framesFor(this.film.list, this.film.from, i as Seat | -1) : null;
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings, says: f.says, cleared: f.cleared, tries: f.tries, saveCode: f.saveCode ?? null, result: s?.result ?? null,
      players: order.map((x, k) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), seat: k as Seat, ...(x.bot ? { bot: true } : {}), ...(!x.bot && s && this.auto(k) ? { auto: true } : {}), ...(this.emotes.has(x.id) && this.now() - this.emotes.get(x.id)!.at < 4000 ? { emote: this.emotes.get(x.id)! } : {}) })),
      view: s ? viewFor(s, i) : null, film, log: f.log.map(e => eventFor(e, i)), wait: this.wait(), rush: s?.cfg.seconds ? { seconds: f.rush ? Math.min(s.cfg.seconds, this.seconds(f.rush)) : s.cfg.seconds, total: s.cfg.seconds } : null,
    };
  }
}

export class SkyRooms {
  readonly rooms = new Map<string, SkyRoom>();
  saves?: SaveStore;
  onPartyHostChanged?: (room: SkyRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as SkyFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) { data.cleared ??= []; data.tries ??= {}; data.log ??= []; data.says ??= []; data.settings = { ...SKY_DEFAULT, ...data.settings }; this.rooms.set(data.code, new SkyRoom(data, directory, now)); }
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
    const now = this.now(), room = new SkyRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...SKY_DEFAULT }, match: 0, cleared: [], tries: {}, log: [], says: [] }, this.directory, this.now);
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
  /** 派对房再来一局：过了就到下一关，没过就重来；过了的关、颜色和称号都带着 */
  inherit(code: string, from: unknown) {
    const room = this.get(code), old = this.get(from); if (!room || !old || old === room || old.file.state?.step !== "over") return;
    room.transact(() => {
      const f = room.file, o = old.file, p = old.progress(), name = o.players.find(q => q.id === o.crew?.[0])?.name; f.settings = { ...o.settings, id: p.id, perks: fitPerks(p.id, o.settings.perks, true), pilot: f.players.find(q => q.name === name)?.id ?? null }; f.cleared = p.cleared; f.tries = p.tries; f.saveCode = o.saveCode ?? null;
    });
    // 接着写同一份存档
    const kept = this.saves?.bound(roomKey(old.file)); if (kept) this.saves!.bind(kept.id, roomKey(room.file));
  }
  joinParty(code: string, name: string) { const room = this.get(code); return room?.phase === "lobby" && room.playerCount < SEATS ? room.claim(name) : null; }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
export const skyResult = (room: SkyRoom) => room.file.state?.step === "over" ? room.file.state.result : null;

export function attachSky(io: Server, directory: string, options: Options = {}) {
  const store = new SkyRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "sky", code));
  const life = tokenRoomLifecycle(io, "sky", store.rooms, directory, channel, { socketPrefix: "sky", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  let link: SaveLink<SkyProgress> | null = null;
  const broadcast = (r: SkyRoom) => {
    try { r.keep(p => link?.write(r.code, p, r.file.saveCode) ?? null); } catch (error) { console.warn("天合小队存档没写进去", String(error)); }
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.skyRoom === r) { socket.emit(SKY_EVENTS.update, r.snapshot(r.me(socket.data.skyToken), socket.data.skySeq ?? Infinity)); socket.data.skySeq = r.file.state?.seq ?? 0; } }
    seen.set(r.code, r.waitKey());
  };
  store.onPartyHostChanged = broadcast; store.saves = saveStoreBeside(directory);
  link = attachSaves<SkyProgress>(io, {
    game: "sky", store: store.saves, channel,
    seat: socket => { const r = socket.data.skyRoom as SkyRoom | undefined, p = r?.me(socket.data.skyToken); return r && p ? { code: r.code, player: p.id, name: p.name } : null; },
    room: code => { const r = store.get(code); return r ? { key: roomKey(r.file), host: r.partyHostId ?? r.file.hostId, open: r.phase === "lobby" } : null; },
    clean: cleanProgress,
    label: p => ({ title: p.cleared.length || Object.keys(p.tries).length ? `接下来：${scenario(p.id).zh}（${COLOURS[scenario(p.id).color]}）` : "", detail: p.cleared.length ? `飞成 ${p.cleared.length} 条航线` : "一条还没飞成" }),
    load: (code, p, _slots, saveCode) => { const r = store.get(code) ?? fail("没有找到房间"); r.loadProgress(p, saveCode); broadcast(r); },
  });
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey()) broadcast(r); }
      catch (error) { console.error("sky tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("sky cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 200);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.skyRoom as SkyRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.skyToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.skyRoom = null; socket.data.skyToken = null; socket.data.skyPlayerId = null; broadcast(previous);
    };
    const attach = (r: SkyRoom, token: string | null) => {
      if (socket.data.skyRoom === r && socket.data.skyToken === token) return;
      leave(); socket.data.skyRoom = r; socket.data.skyToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.skyPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^[\p{Script=Han}「]/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(SKY_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(SKY_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); socket.data.skySeq = r.file.state?.seq ?? 0; return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("sky:leave", req => { if (socket.data.skyRoom?.code === req.code) leave(); return {}; });
    on(SKY_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "sky", r.code)) fail("请从房间进入");
      const seated = socket.data.skyRoom === r ? r.me(socket.data.skyToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(SKY_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.skyRoom !== r || socket.data.skyToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && strict(req.action)) fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as SkyAction, partyOwnsRoom(io, "sky", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
