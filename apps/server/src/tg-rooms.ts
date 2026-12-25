import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { BASE_OPTS, fixOpts, FLOWS, LEVELS, MAX, MIN, whyNotFlow, type Opts } from "../../../packages/the-gang/src/data.ts";
import { apply, closeGuess, freshPiles, setup, showNext, topSeat, viewFor, waitingFor, type Move, type Piles, type State } from "../../../packages/the-gang/src/engine.ts";
import { chipMove, chore, exitMove, guess, read } from "../../../packages/the-gang/src/bot.ts";
import { PHRASES, TG_EVENTS, type Line, type Pace, type TgAction, type TgSnapshot } from "../../../packages/the-gang/src/protocol.ts";
import { afterEmpty } from "./empty-table.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 验收脚本用：把电脑和亮牌调快，正式环境不设。 */
const PACE = Number(process.env.TG_PACE) || 1;
/** 电脑动一下之前想多久 */
export const TG_BOT_MS = 1300;
/** 电脑要拿最后一枚、让这一轮定下来之前，至少等真人这么久没动 */
export const TG_CALM_MS = 5000;
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const TG_OFFLINE_MS = 45_000;
/** 每一步给多少秒，到点由电脑替他决定 */
export const TG_LIMIT = { joker: 45, pass: 60, mix: 45, deal: 75, vote: 60, chips: 150, red: 210, plan: 30, task: 45, last: 40, tool: 45, guess: 90, over: 60 } as const;
/** 亮牌的节奏：开场、每个人、最后那个人之前多停一下 */
export const TG_SHOW = { first: 2200, each: 2100, many: 1500, top: 3000, end: 2300 } as const;
const DEFAULT = { ...BASE_OPTS, pace: "normal" as Pace };
const RATE: Record<Pace, number> = { slow: 2, normal: 1, fast: .6 };

type Seat = { id: string; name: string; token: string; bot?: true };
type TgFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: Opts & { pace: Pace }; match: number; /** 挑战和专家的牌堆，一局接一局往下翻 */ piles: Piles; chat: Line[]; said: number };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "tg:" + code;
const fail = (message: string): never => { throw Error(message); };
const clean = (v: unknown, n: number) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, n).join("") : "";
const cleanName = (v: unknown) => clean(v, 12);
/** 只有开局前改选项才核对版本。局里别人随时在动，能不能做由引擎判断。 */
const strict = (action: unknown) => ["START", "SETTINGS"].includes((action as TgAction | undefined)?.type ?? "");

export class TgRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  private spoke = new Map<string, number>();
  /** 现在这一步从什么时候开始、到什么时候为止。 */
  private step = { key: "", from: 0, until: 0, total: 0 };
  /** 电脑下一次动手的时间，和这一轮各人换过几次筹码 */
  private due = 0;
  private busy = { key: "", moves: [] as number[], ranks: new Map<string, number>() };
  private touched = 0;
  private shownAt = 0;
  private empty = false;
  constructor(public file: TgFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  /** over 是整局打完；一场行动结束在看结果是 review */
  get phase() { const s = this.file.state; return !s ? "lobby" : s.step === "end" ? "over" : s.step === "over" ? "review" : s.step; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["老千层", "听诊器", "夜猫", "钢镚", "九根手指", "暗号", "小锉刀", "望风的", "长围巾"], used = this.file.players.map(p => p.name), name = "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]);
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
    if (this.file.state) fail("本局已开始，请等待下一局");
    if (this.playerCount >= MAX) fail("房间座位已满");
    const name = cleanName(raw) || fail("请填写昵称");
    return this.transact(() => {
      const seat: Seat = { id: randomBytes(12).toString("hex"), token: randomBytes(24).toString("hex"), name };
      this.file.players.push(seat); this.file.hostId ??= seat.id; return { token: seat.token, playerId: seat.id };
    });
  }
  private play(seat: number, move: Move) {
    if (!this.file.state) fail("请先开局");
    this.transact(() => { const s = this.file.state!; apply(s, seat, move, randomInt); this.after(s); });
  }
  private after(s: State) { if (s.step === "over" || s.step === "end") this.shownAt = this.now(); if (s.step === "end") this.file.piles = s.opts.level === "adv" ? { c: s.pileC, s: s.pileS, goneC: s.goneC, goneS: s.goneS } : s.opts.level === "pro" ? { ...this.file.piles, s: s.pileS, goneS: s.goneS } : this.file.piles; }
  private setting(raw: Partial<Opts & { pace: Pace }>) {
    const f = this.file, next = { ...f.settings }; if (!raw || typeof raw !== "object") fail("开局选项无效");
    if (raw.pace !== undefined) { if (!Object.hasOwn(RATE, raw.pace)) fail("没有这个节奏"); next.pace = raw.pace; }
    if (raw.level !== undefined) { if (!Object.hasOwn(LEVELS, raw.level)) fail("没有这个难度"); next.level = raw.level; }
    if (raw.flow !== undefined) { if (!Object.hasOwn(FLOWS, raw.flow)) fail("没有这种牌局"); next.flow = raw.flow; }
    if (raw.exits !== undefined) { if (!["auto", "fewer", "one", "easy"].includes(raw.exits)) fail("开局选项无效"); next.exits = raw.exits; }
    for (const k of ["jokers", "vaults", "tools"] as const) if (raw[k] !== undefined) { if (typeof raw[k] !== "boolean") fail("开局选项无效"); next[k] = raw[k]!; }
    this.transact(() => { f.settings = next; });
  }
  command(id: string, action: TgAction, party: boolean) {
    const f = this.file, hostId = party ? this.partyHostId : f.hostId, isHost = id === hostId, seat = f.players.findIndex(p => p.id === id), s = f.state;
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = !s, over = s?.step === "end", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    // 看结果时房主掉线了，别让一桌人干等
    const lead = isHost || over && !this.live(f.players.find(p => p.id === hostId)), n = f.players.length;
    switch (action.type) {
      case "START": {
        if (!lead || !lobby && (!over || party)) fail("仅房主可以开局"); if (n < MIN) fail(`至少要 ${MIN} 个人，可以加电脑`); if (f.players.some(p => !this.live(p)) && lobby) fail("请等所有玩家进入房间再开局"); const why = whyNotFlow(f.settings.flow, n); if (why) fail(why);
        this.transact(() => { const { pace: _, ...opts } = f.settings; f.state = setup(n, fixOpts(opts, n), randomInt, f.piles, f.match); f.match++; f.chat = []; this.busy.key = ""; }); return;
      }
      case "LOBBY": if (party) fail("请回到房间开始下一局"); if (!lead || !over) fail("等房主决定下一步"); this.transact(() => { f.state = null; }); return;
      case "SETTINGS": if (!isHost || !lobby) fail("仅房主可以调整"); this.setting(action.settings); return;
      case "ADD_BOT": if (!isHost || !lobby) fail("只有房主可以在开局前加电脑"); if (this.playerCount >= MAX) fail("房间座位已满"); this.transact(() => this.newBot()); return;
      case "REMOVE_BOT": if (!isHost || !lobby) fail("开局后不能移出电脑"); if (!target().bot) fail("这个座位不是电脑"); this.remove(action.target); return;
      case "KICK_OFFLINE": if (party || !isHost || !lobby || action.target === id) fail("只能在普通房准备阶段移出离线成员"); if (this.live(target())) fail("该玩家已重新连接"); this.remove(action.target); return;
      case "TRANSFER_HOST": if (party || !isHost || !lobby && !over) fail("只可在普通房候场或结算时转让房主"); if (action.target === id || target().bot || !this.live(target())) fail("只能转给在线的其他玩家"); this.transact(() => { f.hostId = action.target; }); return;
      case "SAY": {
        if (seat < 0 || !s) fail("请先坐下"); if (!Number.isInteger(action.n) || !PHRASES[action.n]) fail("没有这句话"); const now = this.now(); if (now - (this.spoke.get(id) ?? 0) < 900) fail("说慢一点"); this.spoke.set(id, now);
        this.transact(() => { f.chat = [...f.chat, { id: ++f.said, seat, n: action.n }].slice(-20); }); return;
      }
      default: {
        if (seat < 0) fail("请先坐下"); const guessing = s?.step === "guess"; this.play(seat, action as Move); this.touched = this.now();
        // 真人都猜一样了，电脑跟着，马上揭晓
        if (guessing && f.state!.step === "guess") { const st = f.state!, top = topSeat(st), all = f.players.map((_, i) => i).filter(i => i !== top), real = all.filter(i => !this.auto(i)), v = st.picks[real[0]]; if (v !== null && real.length && real.every(i => st.picks[i] === v)) for (const i of all) if (this.auto(i) && f.state!.step === "guess" && f.state!.asks.length === st.asks.length) this.play(i, { type: "PICK", v }); }
      }
    }
  }
  private remove(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); if (f.hostId === id) f.hostId = f.players.find(p => !p.bot)?.id ?? null; }); }
  leaveLobby(id: string) { this.remove(id); }
  private seconds(at: number) { return Math.max(0, Math.ceil((at - this.now()) / 1000)); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() {
    const empty = !this.humansHere();
    for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now());
  }
  private auto(i: number) { const p = this.file.players[i]; return !!p.bot || !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= TG_OFFLINE_MS; }
  /** 对一下表：这一步从什么时候开始数。 */
  private clock() {
    const s = this.file.state, now = this.now(); if (!s || s.step === "end") { this.step = { key: "", from: 0, until: 0, total: 0 }; return; }
    const kind = s.step === "joker" ? "joker" : s.plan ? "plan" : s.task ? "task" : s.step === "chips" && s.round === 4 ? "red" : s.step, key = [this.file.match, s.heist, s.round, kind, s.shown, s.asks.length, s.dealer ?? ""].join(":"); if (this.step.key === key) return;
    if (s.step === "show") { const last = s.shown >= s.order.length, wait = last ? TG_SHOW.end : s.shown === 0 ? TG_SHOW.first : s.shown === s.order.length - 1 ? TG_SHOW.top : s.n > 6 ? TG_SHOW.many : TG_SHOW.each; this.step = { key, from: now + wait * PACE, until: Infinity, total: 0 }; return; }
    const total = TG_LIMIT[kind as keyof typeof TG_LIMIT] * 1000 * RATE[this.file.settings.pace], fresh = !this.step.key.startsWith([this.file.match, s.heist, ""].join(":")), from = now + (fresh ? 2600 : s.step === "chips" ? 1500 : s.step === "over" ? 2500 : 700) * PACE;
    this.step = { key, from, until: from + total, total }; this.due = 0;
  }
  /** 定时推进：亮牌、电脑、断线代打、倒计时到点。返回画面有没有变。 */
  tick() {
    const f = this.file, s = f.state, now = this.now(); this.trackAway(); this.clock(); if (!s || s.step === "end") return false;
    if (!this.humansHere()) { this.empty = true; return false; }
    if (this.empty) { this.empty = false; this.step.until = afterEmpty(this.step.until, now); }
    if (now < this.step.from) return false;
    if (s.step === "show") { this.transact(() => { showNext(s, randomInt); this.after(s); }); return true; }
    const late = now >= this.step.until, human = (i: number) => !this.auto(i), list = waitingFor(s);
    if (late && s.step === "guess") { this.transact(() => closeGuess(s)); return true; }
    if (!late) { if (!this.due) { this.due = now + (TG_BOT_MS + randomInt(1100)) * PACE; return false; } if (now < this.due) return false; this.due = 0; }
    if (s.step === "chips" && !s.plan && !s.task) return this.chips(s, late, human);
    if (s.step === "guess") { if (list.some(human)) return false; const g = guess(viewFor(s, -1)); for (const i of list) if (f.state!.step === "guess") this.play(i, { type: "PICK", v: g }); return true; }
    // 看结果时电脑等真人先点
    if (s.step === "over" && !late && list.some(human)) return false;
    for (const i of list) if (late || !human(i)) { const m = chore(viewFor(s, i), i, randomInt, human); if (m) { this.play(i, m); return true; } }
    return false;
  }
  /** 电脑拿筹码。真人在场时，最后一枚等真人停手了再拿 */
  private chips(s: State, late: boolean, human: (i: number) => boolean) {
    const key = `${this.file.match}:${s.heist}:${s.round}`; if (this.busy.key !== key) this.busy = { key, moves: Array(s.n).fill(0), ranks: new Map() };
    const list = s.chips[s.round], none = (i: number) => !list.some(c => c.hold === i), able = s.hands.map((_, i) => i).filter(i => !human(i) || late && none(i)).sort(() => randomInt(3) - 1).sort((a, b) => +none(b) - +none(a)), free = list.filter(c => c.hold === null).length, omaha = s.opts.flow === "omaha", times = omaha ? (s.n > 6 ? 24 : 50) : s.n > 6 ? 80 : 150, left = s.round === 4 ? s.exits.filter(c => c.hold === null).length : 0;
    const rank = (i: number, v: ReturnType<typeof viewFor>) => { const k = s.round === 4 ? i + ":" + list.map(c => c.hold).join() : String(i); let r = this.busy.ranks.get(k); if (r === undefined) this.busy.ranks.set(k, r = read(v, i, randomInt, times).rank); return r; };
    for (const i of able.slice(0, late ? 10 : 3)) {
      const v = viewFor(s, i), r = rank(i, v), m = chipMove(v, i, r, late ? 99 : this.busy.moves[i], human) ?? (left ? exitMove(v, i, r, late || !this.file.players.some((_, x) => human(x)) ? 0 : .7) : null); if (!m) continue;
      const ends = m.type === "TAKE" && none(i) && m.from === null && free === 1 && !left || m.type === "EXIT" && left === 1 && !free;
      if (ends && !late && this.file.players.some((_, x) => human(x)) && this.now() - this.touched < TG_CALM_MS * PACE) continue;
      this.busy.moves[i]++; this.play(i, m); return true;
    }
    // 到点了还有退出筹码没人要：让最没把握的先走
    if (late && left && !free) { const id = s.exits.findIndex(c => c.hold === null), who = s.hands.map((_, i) => i).filter(i => !s.exits.some(c => c.hold === i)).sort((a, b) => +human(a) - +human(b))[0]; this.play(who, { type: "EXIT", id, from: null }); return true; }
    return false;
  }
  /** 在等谁变了才重新发，数字由前端自己数。 */
  waitKey() { const w = this.wait(); return w ? this.step.key + w.offline : ""; }
  private wait(): TgSnapshot["wait"] {
    this.clock(); const s = this.file.state; if (!s || !this.step.key || !this.step.total) return null; const off = waitingFor(s).find(i => { const p = this.file.players[i]; return !p.bot && !this.live(p) && !this.auto(i); }) ?? null, total = Math.round(this.step.total / 1000);
    return { seconds: Math.min(total, this.seconds(this.step.until)), total, offline: off };
  }
  snapshot(p?: Seat): TgSnapshot {
    const f = this.file; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings, chat: f.chat,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(!x.bot && f.state && this.auto(i) ? { auto: true } : {}) })),
      view: f.state ? viewFor(f.state, f.players.findIndex(x => x.id === p?.id)) : null, wait: this.wait(), since: f.state?.step === "over" || f.state?.step === "end" ? this.now() - this.shownAt : null,
    };
  }
}

export class TgRooms {
  readonly rooms = new Map<string, TgRoom>();
  onPartyHostChanged?: (room: TgRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as TgFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) { data.piles ??= freshPiles(); data.chat ??= []; data.settings = { ...DEFAULT, ...data.settings }; this.rooms.set(data.code, new TgRoom(data, directory, now)); }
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
    const now = this.now(), room = new TgRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...DEFAULT }, match: 0, piles: freshPiles(), chat: [], said: 0 }, this.directory, this.now);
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
  /** 派对房再来一局：选项和牌堆接着上一桌 */
  inherit(code: string, from: unknown) { const room = this.get(code), old = this.get(from); if (room && old && old !== room) room.transact(() => { room.file.settings = { ...old.file.settings }; room.file.piles = structuredClone(old.file.piles); room.file.match = old.file.match; }); }
  joinParty(code: string, name: string) { const room = this.get(code); return room && !room.file.state && room.playerCount < MAX ? room.claim(name) : null; }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
/** 合作游戏：赢了人人都得和人数一样多的分 */
export const tgResult = (room: TgRoom) => { const s = room.file.state; return s?.step === "end" ? { win: s.wins >= s.need } : null; };

export function attachTg(io: Server, directory: string, options: Options = {}) {
  const store = new TgRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "tg", code));
  const life = tokenRoomLifecycle(io, "tg", store.rooms, directory, channel, { socketPrefix: "tg", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: TgRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.tgRoom === r) socket.emit(TG_EVENTS.update, r.snapshot(r.me(socket.data.tgToken))); }
    seen.set(r.code, r.waitKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey()) broadcast(r); }
      catch (error) { console.error("tg tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("tg cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 200);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.tgRoom as TgRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.tgToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.tgRoom = null; socket.data.tgToken = null; socket.data.tgPlayerId = null; broadcast(previous);
    };
    const attach = (r: TgRoom, token: string | null) => {
      if (socket.data.tgRoom === r && socket.data.tgToken === token) return;
      leave(); socket.data.tgRoom = r; socket.data.tgToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.tgPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(TG_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(TG_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("tg:leave", req => { if (socket.data.tgRoom?.code === req.code) leave(); return {}; });
    on(TG_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "tg", r.code)) fail("请从房间进入");
      const seated = socket.data.tgRoom === r ? r.me(socket.data.tgToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(TG_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.tgRoom !== r || socket.data.tgToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && strict(req.action)) fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as TgAction, partyOwnsRoom(io, "tg", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
