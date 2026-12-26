import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { LEVELS, reaction } from "../../../packages/halli-galli/src/bot.ts";
import { DECKS, MIN, MODES } from "../../../packages/halli-galli/src/data.ts";
import { flip, recycle, ring, score, setup, timeUp, verdict, viewFor, type State } from "../../../packages/halli-galli/src/engine.ts";
import { adjudicate, medianRtt, race, type Candidate, type Frame } from "../../../packages/halli-galli/src/fair.ts";
import { AUTO_GAP, BOT_FLIP, FLIP_GAP, FLIP_WAIT, IDLE_MS, REVEAL_MS, showMs } from "../../../packages/halli-galli/src/pace.ts";
import { HG_EVENTS, PHRASES, type HgAction, type HgSnapshot, type Settings, type Signal, type Tally } from "../../../packages/halli-galli/src/protocol.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。在那之前到点只替他翻牌，不替他按铃。 */
export const HG_OFFLINE_MS = 45_000;
/** 全桌断过线，有人先回来时，最多等其他人这么久；人齐了就早点开始 */
export const HG_GATHER_MS = 8_000;
const MAX = 6, PING_MS = 3000;
const DEFAULT: Settings = { mode: "classic", flip: "hand", pace: "normal", ending: "last", limit: 10, level: "normal" };
/** 验收脚本用，正式环境不设：把时间上限改短；让电脑只翻牌不按铃。 */
const LIMIT_MS = Number(process.env.HG_LIMIT_MS) || 0, QUIET_BOTS = process.env.HG_QUIET_BOTS === "1";

type Seat = { id: string; name: string; token: string; bot?: true };
type HgFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: Settings; match: number; chat: HgSnapshot["chat"]; said: number; tally: Tally[]; race: HgSnapshot["race"]; /** 时间上限还剩多少毫秒 */ left: number | null };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };
type Timer = ReturnType<typeof setTimeout>;

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "hg:" + code;
const fail = (message: string): never => { throw Error(message); };
const clean = (v: unknown, n: number) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, n).join("") : "";
const cleanName = (v: unknown) => clean(v, 12);
/** 只有开局前改选项才核对版本。局里翻牌和按铃各自带着局面编号。 */
const strict = (action: unknown) => ["START", "SETTINGS"].includes((action as HgAction | undefined)?.type ?? "");
const between = (from: number, to: number) => from + randomInt(Math.max(1, Math.round(to - from)));
const blank = (): Tally => ({ got: 0, bad: 0, best: 0, close: 0, fell: 0 });

export class HgRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  /** 画面变了就叫它，由外面发给每个人 */
  onChange: () => void = () => {};
  private away = new Map<string, number>();
  private spoke = new Map<string, number>();
  private rtts = new Map<string, number[]>();
  /** 现在和上一个局面各是什么时候发出去的。中间结算过，before 就没有。 */
  private frame: Frame = { board: -1, sentAt: 0, valid: false };
  private before: Frame | undefined;
  /** 演出放完、可以翻牌的时刻 */
  private openAt = 0;
  private window: { first: Candidate | null; good: Candidate[]; bad: Candidate | null; timer: Timer } | null = null;
  private results = new Map<string, object>();
  private next: Timer | undefined;
  /** 下一次自动动作的时刻；同一个局面里重新安排时不重抽，免得一直往后拖 */
  private due = { key: "", at: 0 };
  private bots = new Map<number, Timer>();
  private wish = false;
  private asleep = true;
  private ranSince = 0;
  private gatherUntil = 0;
  constructor(public file: HgFile, readonly directory: string, readonly now: () => number) {}
  /** 只增不减的钟 */
  private mono() { return performance.now(); }
  get code() { return this.file.code; }
  get phase() { const s = this.file.state; return !s ? "lobby" : s.over ? "over" : "play"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["小月", "阿哲", "糯米", "大树", "可乐", "豆包"], used = this.file.players.map(p => p.name);
    this.file.players.push({ id: "bot-" + randomBytes(10).toString("hex"), token: randomBytes(24).toString("hex"), name: "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]), bot: true });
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
  private setting(raw: Partial<Settings>) {
    const f = this.file, next = { ...f.settings }; if (!raw || typeof raw !== "object") fail("开局选项无效");
    if (raw.mode !== undefined) { if (!Object.hasOwn(MODES, raw.mode)) fail("没有这种玩法"); if (this.playerCount > MODES[raw.mode].max) fail(`${MODES[raw.mode].name}最多 ${MODES[raw.mode].max} 个人`); next.mode = raw.mode; }
    if (raw.flip !== undefined) { if (raw.flip !== "hand" && raw.flip !== "auto") fail("开局选项无效"); next.flip = raw.flip; }
    if (raw.pace !== undefined) { if (!Object.hasOwn(FLIP_GAP, raw.pace)) fail("没有这个节奏"); next.pace = raw.pace; }
    if (raw.ending !== undefined) { if (raw.ending !== "last" && raw.ending !== "all") fail("开局选项无效"); next.ending = raw.ending; }
    if (raw.limit !== undefined) { if (![0, 5, 10].includes(raw.limit)) fail("开局选项无效"); next.limit = raw.limit; }
    if (raw.level !== undefined) { if (!Object.hasOwn(LEVELS, raw.level)) fail("开局选项无效"); next.level = raw.level; }
    this.transact(() => { f.settings = next; });
  }
  /** 为什么现在不能开局 */
  private why() {
    const f = this.file, mode = MODES[f.settings.mode], n = f.players.length;
    if (f.players.some(p => !this.live(p))) return "请等所有玩家进入房间再开局";
    return n < MIN ? `至少要 ${MIN} 个人，可以加电脑` : n > mode.max ? `${mode.name}最多 ${mode.max} 个人，换个玩法吧` : "";
  }
  private start() {
    const f = this.file, { mode, ending, limit } = f.settings;
    f.state = setup(f.players.length, { mode, ending }, randomInt); f.match++; f.chat = []; f.race = null; f.tally = f.players.map(blank); f.left = LIMIT_MS || (limit ? limit * 60_000 : null);
  }
  /** 做一件牌桌上的事：存盘、记战绩、算演出多久、发给大家、安排下一步 */
  private step(change: (s: State) => void) {
    const from = this.file.state?.seq ?? 0, old = this.frame, wasLocked = this.file.state?.locked ?? true;
    this.transact(() => {
      if (this.ranSince && this.file.left !== null) { this.file.left = Math.max(0, this.file.left - (this.mono() - this.ranSince)); this.ranSince = this.mono(); }
      change(this.file.state!);
      for (const e of this.file.state!.log) if (e.seq > from) { if (e.k === "miss") this.file.tally[e.seat].bad++; if (e.k === "out") this.file.tally[e.seat].fell = Math.max(...this.file.tally.map(t => t.fell)) + 1; }
    });
    const s = this.file.state!, fresh = s.log.filter(e => e.seq > from), show = fresh.filter(e => e.k !== "flip" && e.k !== "over"), ok = !s.over && !s.locked && verdict(s).ok;
    this.wish = false; this.onChange(); const t = this.mono();
    this.frame = { board: s.board, sentAt: t, valid: ok }; this.before = !wasLocked && !s.locked && old.board === s.board - 1 ? old : undefined; this.openAt = Math.max(this.openAt, t + showMs(show));
    if (!(this.before?.valid && ok)) this.clearBots();
    this.plan();
  }
  private clearBots() { for (const t of this.bots.values()) clearTimeout(t); this.bots.clear(); }
  /** 房间关掉、全桌都走了：所有计时停下，时间上限也停 */
  stop() {
    clearTimeout(this.next); this.clearBots(); if (this.window) clearTimeout(this.window.timer); this.window = null; this.wish = false;
    if (this.ranSince && this.file.left !== null) this.file.left = Math.max(0, this.file.left - (this.mono() - this.ranSince)); this.ranSince = 0;
  }
  private guard(fn: () => void) { return () => { try { fn(); } catch (error) { console.error("hg timer", error instanceof Error ? error.message : "failed"); this.next = setTimeout(this.guard(() => this.plan()), 1000); } }; }
  /** 重新安排接下来的自动动作。谁进谁出、牌桌变了都可以放心叫它。 */
  private plan() {
    clearTimeout(this.next); const s = this.file.state; if (!s || s.over) { this.stop(); return; }
    if (this.asleep || this.window) return;
    const now = this.mono(), { pace, flip: how, level } = this.file.settings, free = Math.max(now, this.openAt, this.frame.sentAt + (s.locked ? 0 : FLIP_GAP[pace]));
    if (this.outOfTime(s) && !(s.last && s.mode !== "junior") && !this.frame.valid) { this.next = setTimeout(this.guard(() => this.step(timeUp)), Math.max(0, this.openAt - now)); return; }
    const key = [this.file.match, s.board, s.turn, s.turn < 0 || this.plays(s.turn)].join();
    if (this.due.key !== key) {
      const base = Math.max(this.openAt, this.frame.sentAt); let at: number;
      if (s.turn < 0) at = base + IDLE_MS;
      else if (how === "auto") at = base + AUTO_GAP[pace] * (s.locked ? .4 : between(850, 1150) / 1000);
      else if (this.plays(s.turn)) at = base + between(...BOT_FLIP[pace]) * (s.locked ? .6 : 1);
      else at = base + FLIP_WAIT[pace];
      this.due = { key, at };
    }
    const at = this.wish ? free : Math.max(free, this.due.at);
    this.next = setTimeout(this.guard(() => this.step(x => x.turn < 0 ? recycle(x, randomInt) : flip(x, x.turn))), Math.max(0, at - now));
    if (!s.locked && !QUIET_BOTS) {
      const tops = s.seats.map(p => p.open.length ? DECKS[s.mode][p.open.at(-1)!] : null);
      s.seats.forEach((p, i) => {
        if (p.out || this.bots.has(i) || !this.plays(i)) return; const wait = reaction(s.mode, tops, level, () => randomInt(1e6) / 1e6);
        // 看漏了：占个位子，同一个局面不再重抽
        if (wait === null) { this.bots.set(i, setTimeout(() => {}, 0)); return; }
        this.bots.set(i, setTimeout(this.guard(() => this.press(i, { board: this.frame.board, react: this.mono() - this.frame.sentAt - REVEAL_MS }, 0)), Math.max(0, this.frame.sentAt + REVEAL_MS + wait - now)));
      });
    }
  }
  private outOfTime(s: State) { return this.file.left !== null && s.last !== "time" && this.file.left - (this.ranSince ? this.mono() - this.ranSince : 0) <= 0; }
  private online() { return new Map(this.file.players.flatMap((p, i) => p.bot || !this.live(p) || this.file.state?.seats[i]?.out ? [] : [[i, this.rtt(p.id)] as const])); }
  rtt(id: string) { return medianRtt(this.rtts.get(id) ?? []); }
  heard(id: string, ms: number) { if (Number.isFinite(ms) && ms >= 0) this.rtts.set(id, [...this.rtts.get(id) ?? [], Math.min(ms, 5000)].slice(-5)); }
  private signal(id: string): Signal | undefined { if (!this.rtts.get(id)?.length) return undefined; const ms = this.rtt(id); return ms < 120 ? 0 : ms < 250 ? 1 : 2; }
  /** 有人按铃。真人和电脑都走这里。 */
  private press(seat: number, p: { board: number; react: number }, rtt: number): object {
    const s = this.file.state!, now = this.mono(), ignored = { ignored: true };
    if (s.over || s.seats[seat]?.out || s.locked) return ignored;
    const c = adjudicate({ seat, board: p.board, react: p.react, rtt, arrived: now }, this.frame, this.before); if (!c) return ignored;
    const w = this.window; if (w && [...w.good, w.bad].some(x => x?.seat === seat)) return ignored;
    if (!w) {
      clearTimeout(this.next); this.window = { first: c, good: c.valid ? [c] : [], bad: c.valid ? null : c, timer: setTimeout(() => {}, 0) };
      // 按错了，但上一个局面是对的：可能有人在翻牌之前就按对了，铃还在路上，等一下他
      if (!c.valid && !(this.before?.valid && c.board === this.frame.board)) { this.settle(); return {}; }
    } else if (c.valid) { w.good.push(c); clearTimeout(w.timer); } else return ignored;
    const open = this.window!, online = this.online(); online.delete(seat);
    const until = open.good.length ? race(open.good[0], open.good.slice(1), this.online()).deadline : Math.min(now + 300, this.frame.sentAt + REVEAL_MS + 60 + Math.max(0, ...online.values()));
    clearTimeout(open.timer); const left = until - this.mono();
    if (left <= 0) this.settle(); else open.timer = setTimeout(this.guard(() => this.settle()), left);
    return {};
  }
  private settle() {
    const w = this.window; if (!w) return; this.window = null; clearTimeout(w.timer);
    const good = [...w.good].sort((a, b) => a.board - b.board || a.fair - b.fair || a.arrived - b.arrived), c = good[0] ?? w.bad!; this.clearBots();
    this.step(s => {
      const from = s.seq; ring(s, c.seat, c.board !== this.frame.board); if (!c.valid) return;
      const t = this.file.tally, ms = good.map(x => ({ seat: x.seat, ms: Math.round(x.fair) })); this.file.race = { seq: from + 1, ms };
      t[c.seat].got++; t[c.seat].best = t[c.seat].best ? Math.min(t[c.seat].best, ms[0].ms) : Math.max(1, ms[0].ms);
      for (const x of good.slice(1)) if (x.board === c.board) { const gap = Math.max(1, Math.round(x.fair - c.fair)); t[x.seat].close = t[x.seat].close ? Math.min(t[x.seat].close, gap) : gap; }
    });
  }
  command(id: string, action: HgAction, party: boolean): object {
    const f = this.file, hostId = party ? this.partyHostId : f.hostId, isHost = id === hostId, seat = f.players.findIndex(p => p.id === id), s = f.state;
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = !s, over = !!s?.over, target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    // 看结果时房主掉线了，别让一桌人干等
    const lead = isHost || over && !this.live(f.players.find(p => p.id === hostId));
    switch (action.type) {
      case "RING": {
        if (seat < 0 || !s) fail("请先坐下"); if (typeof action.id !== "string" || !action.id || action.id.length > 40 || !Number.isInteger(action.board)) fail("请求格式错误");
        const key = id + action.id, old = this.results.get(key); if (old) return old;
        const result = this.asleep ? { ignored: true } : this.press(seat, { board: action.board, react: Number(action.react) }, this.rtt(id));
        this.results.set(key, result); if (this.results.size > 200) this.results.delete(this.results.keys().next().value!); return result;
      }
      case "FLIP": if (seat < 0 || !s) fail("请先坐下"); if (action.board !== s!.board || s!.turn !== seat || s!.over || this.window || this.asleep || f.settings.flip === "auto") return { ignored: true }; this.wish = true; this.plan(); return {};
      case "START": { if (!lead || !lobby && (!over || party)) fail("仅房主可以开局"); const why = this.why(); if (why && lobby) fail(why); this.stop(); this.transact(() => this.start()); this.begin(); return {}; }
      case "LOBBY": if (party) fail("请回到房间开始下一局"); if (!lead || !over) fail("等房主决定下一步"); this.transact(() => { f.state = null; }); break;
      case "SETTINGS": if (!isHost || !lobby) fail("仅房主可以调整"); this.setting(action.settings); break;
      case "ADD_BOT": if (!isHost || !lobby) fail("只有房主可以在开局前加电脑"); if (this.playerCount >= MODES[f.settings.mode].max) fail("房间座位已满"); this.transact(() => this.newBot()); break;
      case "REMOVE_BOT": if (!isHost || !lobby) fail("开局后不能移出电脑"); if (!target().bot) fail("这个座位不是电脑"); this.remove(action.target); break;
      case "KICK_OFFLINE": if (party || !isHost || !lobby || action.target === id) fail("只能在普通房准备阶段移出离线成员"); if (this.live(target())) fail("该玩家已重新连接"); this.remove(action.target); break;
      case "TRANSFER_HOST": if (party || !isHost || !lobby && !over) fail("只可在普通房候场或结算时转让房主"); if (action.target === id || target().bot || !this.live(target())) fail("只能转给在线的其他玩家"); this.transact(() => { f.hostId = action.target; }); break;
      case "SAY": {
        if (seat < 0 || !s) fail("请先坐下"); if (!Number.isInteger(action.n) || !PHRASES[action.n]) fail("没有这句话"); const now = this.now(); if (now - (this.spoke.get(id) ?? 0) < 900) fail("说慢一点"); this.spoke.set(id, now);
        this.transact(() => { f.chat = [...f.chat, { id: ++f.said, seat, n: action.n }].slice(-20); }); break;
      }
      default: fail("没有这个操作");
    }
    this.onChange(); return {};
  }
  private begin() {
    const s = this.file.state!; this.asleep = false; this.ranSince = this.mono(); this.due.key = ""; this.results.clear(); this.onChange();
    this.frame = { board: s.board, sentAt: this.mono(), valid: false }; this.before = undefined; this.openAt = this.mono() + showMs(s.log); this.plan();
  }
  private remove(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); if (f.hostId === id) f.hostId = f.players.find(p => !p.bot)?.id ?? null; }); }
  leaveLobby(id: string) { this.remove(id); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() {
    const empty = !this.humansHere();
    for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now());
  }
  /** 这个座位现在由电脑打 */
  private plays(i: number) { const p = this.file.players[i]; return !!p.bot || !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= HG_OFFLINE_MS; }
  private seen = "";
  /** 谁进谁出、网络快慢变了：该停就停，该接着打就接着打。返回画面有没有变。一秒查一次，进出时马上查。 */
  tick() {
    this.trackAway(); const s = this.file.state, here = this.humansHere();
    if (s && !s.over) {
      if (!here) { if (!this.asleep) { this.stop(); this.asleep = true; this.gatherUntil = 0; this.save(); } }
      else if (this.asleep) {
        const all = this.file.players.every(p => this.live(p)); this.gatherUntil ||= this.now() + HG_GATHER_MS;
        if (all || this.now() >= this.gatherUntil) {
          // 重启或全桌断线以后：抢铃窗口作废，局面还在，铃可以重新按
          this.asleep = false; this.gatherUntil = 0; this.ranSince = this.mono(); this.due.key = ""; const t = this.mono(); this.frame = { board: s.board, sentAt: t, valid: !s.locked && verdict(s).ok }; this.before = undefined; this.openAt = t + 1200; this.plan();
        }
      }
      for (const [i, t] of this.bots) if (!this.plays(i)) { clearTimeout(t); this.bots.delete(i); }
    } else if (!s) this.asleep = true;
    const key = [this.asleep, ...this.file.players.map((p, i) => [this.live(p), this.plays(i), !s && this.signal(p.id)].join())].join("|"), changed = key !== this.seen;
    if (changed && this.seen) this.plan(); this.seen = key; return changed;
  }
  snapshot(p?: Seat): HgSnapshot {
    const f = this.file; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings, chat: f.chat, tally: f.tally, race: f.race,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : { signal: this.signal(x.id) }), ...(!x.bot && f.state && this.plays(i) ? { auto: true } : {}) })),
      view: f.state ? viewFor(f.state) : null, left: f.left === null ? null : Math.max(0, Math.round(f.left - (this.ranSince ? this.mono() - this.ranSince : 0))), waiting: !!f.state && !f.state.over && this.asleep,
    };
  }
}

export class HgRooms {
  readonly rooms = new Map<string, HgRoom>();
  onPartyHostChanged?: (room: HgRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as HgFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) { data.chat ??= []; data.tally ??= data.players.map(blank); data.race ??= null; data.left ??= null; data.settings = { ...DEFAULT, ...data.settings }; this.rooms.set(data.code, new HgRoom(data, directory, now)); }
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
    const now = this.now(), room = new HgRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...DEFAULT }, match: 0, chat: [], said: 0, tally: [], race: null, left: null }, this.directory, this.now);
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
  /** 派对房再来一局：选项接着上一桌 */
  inherit(code: string, from: unknown) { const room = this.get(code), old = this.get(from); if (room && old && old !== room) room.transact(() => { room.file.settings = { ...old.file.settings }; room.file.match = old.file.match; }); }
  joinParty(code: string, name: string) { const room = this.get(code); return room && !room.file.state && room.playerCount < MODES[room.file.settings.mode].max ? room.claim(name) : null; }
  drop(code: string) { this.rooms.get(code)?.stop(); if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
/** 名次：牌多的在前；出局的按谁撑得久排 */
export function hgResult(room: HgRoom) {
  const s = room.file.state; if (!s?.over) return null; const fell = (i: number) => room.file.tally[i]?.fell || Infinity;
  return { ranking: s.seats.map((_, i) => i).sort((a, b) => score(s, b) - score(s, a) || fell(b) - fell(a) || a - b), winners: s.winners };
}

export function attachHg(io: Server, directory: string, options: Options = {}) {
  const store = new HgRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "hg", code));
  const life = tokenRoomLifecycle(io, "hg", store.rooms, directory, channel, { socketPrefix: "hg", remove: r => store.drop(r.code) });
  const broadcast = (r: HgRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.hgRoom === r) socket.emit(HG_EVENTS.update, r.snapshot(r.me(socket.data.hgToken))); }
  };
  store.onPartyHostChanged = broadcast;
  const safe = (fn: () => void) => { try { fn(); } catch (error) { console.error("hg tick", error instanceof Error ? error.message : "tick failed"); } };
  let nextPrune = 0, nextPing = 0;
  // 这里只管谁在线、网络快慢和清理；翻牌和按铃都用房间自己的准点计时
  const loop = setInterval(() => {
    const now = Date.now(), ping = now >= nextPing; if (ping) nextPing = now + PING_MS - 200;
    for (const r of store.rooms.values()) safe(() => { r.onChange = () => broadcast(r); if (r.tick()) broadcast(r); if (ping && r.humansHere()) for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const s = io.sockets.sockets.get(id); if (s?.data.hgPlayerId) s.emit(HG_EVENTS.ping, { t: performance.now(), rtt: Math.round(r.rtt(s.data.hgPlayerId)) }); } });
    if (now >= nextPrune) { nextPrune = now + 60_000; safe(() => store.prune()); }
  }, 1000);
  loop.unref(); onEngineClose(io, () => { clearInterval(loop); for (const r of store.rooms.values()) safe(() => { r.stop(); if (r.phase === "play") r.save(); }); });
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.hgRoom as HgRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.hgToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.hgRoom = null; socket.data.hgToken = null; socket.data.hgPlayerId = null; previous.tick(); broadcast(previous);
    };
    const attach = (r: HgRoom, token: string | null) => {
      if (socket.data.hgRoom === r && socket.data.hgToken === token) return;
      leave(); socket.data.hgRoom = r; socket.data.hgToken = token; socket.data.hgPing = 0; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.hgPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); r.onChange = () => broadcast(r); r.tick(); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(HG_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(HG_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("hg:leave", req => { if (socket.data.hgRoom?.code === req.code) leave(); return {}; });
    on(HG_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "hg", r.code)) fail("请从房间进入");
      const seated = socket.data.hgRoom === r ? r.me(socket.data.hgToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(HG_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.hgRoom !== r || socket.data.hgToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && strict(req.action)) fail("桌面已更新，请再点一次");
      r.onChange = () => broadcast(r); return r.command(p.id, req.action as HgAction, partyOwnsRoom(io, "hg", r.code));
    });
    // 同一条连接上只认最近发出去的那几个时间，乱报的不收
    socket.on(HG_EVENTS.pong, (t: unknown) => { const id = socket.data.hgPlayerId as string | null, last = (socket.data.hgPing as number | undefined) ?? 0; if (!id || typeof t !== "number" || t <= last || t > performance.now()) return; socket.data.hgPing = t; (socket.data.hgRoom as HgRoom | null)?.heard(id, performance.now() - t); });
    socket.on("disconnect", leave);
  });
  return store;
}
