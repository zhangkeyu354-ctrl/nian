import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { aimOf, apply, CLOCK, MAX, MIN, setup, TOKEN_IDS, tokenFits, viewFor, waiting, type Move, type State } from "../../../packages/take-time/src/engine.ts";
import { botMove, type Think } from "../../../packages/take-time/src/bot.ts";
import { cleanBook, emptyBook, frontier, mergeBook, chapterOf, doneCount, nextClock, tokenOpen, TT_DEFAULT, TT_EVENTS, unlocked, type Book, type Line, type Pace, type Progress, type TtAction, type TtSettings, type TtSnapshot } from "../../../packages/take-time/src/protocol.ts";
import { afterEmpty } from "./empty-table.ts";
import { onEngineClose } from "./engine-close.ts";
import { attachSaves, saveStoreBeside, type SaveLink, type SaveStore } from "./saves.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 电脑放牌前想多久。没说话的游戏，停顿本身会被人当成线索，所以每张都差不多。 */
export const TT_BOT_MS = 2200;
/** 第一张谁都可以放：先给真人这么久，没人动电脑才放。 */
export const TT_FIRST_MS = 15_000;
/** 验收脚本用：把电脑调快，正式环境不设。 */
const PACE = Number(process.env.TT_PACE) || 1;
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const TT_OFFLINE_MS = 45_000;
/** 每一步给多少秒。讨论到点就都算看过牌；放牌到点由电脑替他放一张。 */
export const TT_LIMIT = { talk: 300, first: 120, play: 120, drop: 60 } as const;
const RATE: Record<Pace, number> = { slow: 2, normal: 1, fast: .5 };
/** 发牌、翻牌要演一会儿，倒计时等演完再走 */
const SHOW = { deal: 1800, play: 700, spin: 900, bird: 700 };

type Seat = { id: string; name: string; token: string; bot?: true };
type TtFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: TtSettings; match: number; book: Book; /** 这一关上次没过，下次多几次明放 */ bonus: number; /** 这一桌过了哪几关，派对房记分用 */ won: string[]; closed: boolean; chat: Line[]; said: number; /** 关卡存档码，见 saves.ts */ saveCode?: string | null };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "tt:" + code;
const fail = (message: string): never => { throw Error(message); };
const saveKey = (f: TtFile) => `tt:${f.code}:${f.createdAt}`;
/** 旧存档或改坏的内容，只留认得的 */
export function cleanProgress(raw: unknown): Progress | null {
  const r = raw as Partial<Progress> | null; if (!r || typeof r !== "object") return null;
  const book = cleanBook(r.book, TOKEN_IDS), free = r.free === true; if (!Object.keys(book.tried).length) return null;
  const clock = typeof r.clock === "string" && Object.hasOwn(CLOCK, r.clock) && unlocked(book, free, r.clock) ? r.clock : frontier(book);
  return { book, free, clock, tokens: TOKEN_IDS.filter(t => Array.isArray(r.tokens) && r.tokens.includes(t) && tokenFits(t, CLOCK[clock]) && tokenOpen(book, free, t)), bonus: Number.isInteger(r.bonus) ? Math.max(0, Math.min(3, r.bonus!)) : 0 };
}
const progressLabel = (p: Progress) => Object.keys(p.book.tried).length ? { title: `接下来：${p.clock.replace("M", "幻")} ${chapterOf(p.clock).name}`, detail: `解开了 ${doneCount(p.book)} 面钟` } : { title: "" };
const clean = (v: unknown, n: number) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, n).join("") : "";
const cleanName = (v: unknown) => clean(v, 12);
/** 只有开局前改选项才核对版本。局里别人随时在动，能不能做由引擎判断。 */
const strict = (action: unknown) => ["START", "SETTINGS"].includes((action as TtAction | undefined)?.type ?? "");

export class TtRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  /** 联机时由 attachTt 接上 */
  saves: SaveLink<Progress> | null = null;
  private away = new Map<string, number>();
  private spoke = new Map<string, number>();
  /** 现在这一步从什么时候开始、到什么时候为止。 */
  private step = { key: "", from: 0, until: 0, total: 0 };
  /** 电脑想好的牌，等它停顿完再放 */
  private plan: { key: string; seat: number; at: number; think: Think } | null = null;
  private overAt = 0;
  private empty = false;
  constructor(public file: TtFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  /** 派对房里一关接一关，点了「结束这一桌」才算打完 */
  get phase() { const s = this.file.state; return !s ? "lobby" : s.step === "over" && this.partyHostId && !this.file.closed ? "review" : s.step; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["老钟匠", "小发条", "摆摆"], used = this.file.players.map(p => p.name), name = "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]);
    this.file.players.push({ id: "bot-" + randomBytes(10).toString("hex"), token: randomBytes(24).toString("hex"), name, bot: true });
  }
  /** 派对房开局时补电脑。 */
  addBots(n: number) { for (let i = 0; i < n && this.playerCount < MAX; i++) this.transact(() => this.newBot()); }
  /** 下次接着打要用的东西：过了这面就停在下一面 */
  progress(): Progress {
    const f = this.file, r = f.state?.step === "over" ? f.state.result : null, clock = r?.pass || !f.state && f.won.includes(f.settings.clock) ? nextClock(f.settings.clock) ?? f.settings.clock : f.settings.clock;
    return { book: f.book, clock, free: f.settings.free, bonus: f.bonus, tokens: f.settings.tokens.filter(t => tokenFits(t, CLOCK[clock])) };
  }
  /** 读档：和房主自己带来的进度合在一起，不会变少 */
  resume(p: Progress, saveCode: string) {
    if (this.file.state) fail("这一局已经开始了");
    this.transact(() => { const f = this.file; f.book = mergeBook(p.book, f.book); f.settings = { ...f.settings, clock: p.clock, tokens: [...p.tokens], free: p.free }; f.bonus = p.bonus; f.saveCode = saveCode; });
  }
  save() {
    // 在这个房间里打过，或者读过档，才算这一桌的进度；只带来自己的进度还不算
    if (this.saves && (this.file.saveCode || Object.keys(this.file.book.tried).length && this.file.match)) this.file.saveCode = this.saves.write(this.code, this.progress(), this.file.saveCode) ?? this.file.saveCode;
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
    this.transact(() => {
      const f = this.file, s = f.state!; apply(s, seat, move); if (s.step !== "over") return;
      const id = s.clock; f.book.tried[id] = (f.book.tried[id] ?? 0) + 1; this.overAt = this.now();
      if (s.result!.pass) { f.bonus = 0; f.book.done[id] = { n: s.n, tokens: [...s.tokens] }; if (!f.won.includes(id)) f.won.push(id); } else f.bonus = Math.min(3, s.bonus + 1);
    });
  }
  private deal(clock: string) {
    const f = this.file, s = f.settings; if (clock !== s.clock) f.bonus = 0; s.clock = clock; s.tokens = s.tokens.filter(t => tokenFits(t, CLOCK[clock]));
    f.state = setup(f.players.length, clock, s.tokens, f.bonus, randomInt); f.match++; f.chat = []; f.closed = false; this.plan = null;
  }
  private setting(raw: Partial<TtSettings>) {
    const f = this.file, next = { ...f.settings }; if (!raw || typeof raw !== "object") fail("开局选项无效");
    if (raw.pace !== undefined) { if (!Object.hasOwn(RATE, raw.pace)) fail("没有这个节奏"); next.pace = raw.pace; }
    if (raw.free !== undefined) { if (typeof raw.free !== "boolean") fail("开局选项无效"); next.free = raw.free; }
    if (raw.clock !== undefined) { if (typeof raw.clock !== "string" || !Object.hasOwn(CLOCK, raw.clock)) fail("没有这面钟"); next.clock = raw.clock; }
    if (raw.tokens !== undefined) { if (!Array.isArray(raw.tokens)) fail("开局选项无效"); next.tokens = TOKEN_IDS.filter(t => raw.tokens!.includes(t)); if (next.tokens.some(t => !tokenOpen(f.book, next.free, t))) fail("这枚标记还没解锁"); }
    if (!unlocked(f.book, next.free, next.clock)) { if (raw.clock) fail("先打过前一关，才能来这里"); next.clock = "1-1"; }
    next.tokens = next.tokens.filter(t => tokenFits(t, CLOCK[next.clock]) && tokenOpen(f.book, next.free, t));
    this.transact(() => { if (next.clock !== f.settings.clock) f.bonus = 0; f.settings = next; });
  }
  command(id: string, action: TtAction, party: boolean) {
    const f = this.file, hostId = party ? this.partyHostId : f.hostId, isHost = id === hostId, seat = f.players.findIndex(p => p.id === id), s = f.state;
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = !s, over = s?.step === "over", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    // 看结果时房主掉线了，别让一桌人干等
    const lead = isHost || over && !this.live(f.players.find(p => p.id === hostId)), full = () => { if (f.players.length < MIN) fail(`至少要 ${MIN} 个人，可以加电脑`); if (lobby && f.players.some(p => !this.live(p))) fail("请等所有玩家进入房间再开局"); };
    switch (action.type) {
      case "START": if (!isHost || !lobby) fail("仅房主可以开局"); full(); this.transact(() => this.deal(f.settings.clock)); return;
      case "RETRY": case "NEXT": {
        if (!lead || !over) fail("等房主决定下一步"); if (f.closed) fail("这一桌已经结束了"); const to = action.type === "RETRY" ? s!.clock : nextClock(s!.clock) ?? fail("后面没有了"); this.transact(() => this.deal(to)); return;
      }
      case "LOBBY": if (party) fail("请回到房间开始下一局"); if (!lead || !over) fail("等房主决定下一步"); this.transact(() => { f.state = null; }); return;
      case "FINISH": if (!party) fail("普通房可以直接回准备页"); if (!lead || !over) fail("等房主决定下一步"); this.transact(() => { f.closed = true; }); return;
      case "SETTINGS": if (over ? !lead : !isHost || !lobby) fail("仅房主可以调整"); if (f.closed) fail("这一桌已经结束了"); this.setting(action.settings); if (over && action.settings.clock) this.transact(() => this.deal(f.settings.clock)); return;
      case "BOOK": if (!isHost || !lobby) fail("仅房主可以带进度"); { const mine = cleanBook(action.book, TOKEN_IDS); this.transact(() => { f.book = mergeBook(f.book, mine); }); } return;
      case "ADD_BOT": if (!isHost || !lobby) fail("只有房主可以在开局前加电脑"); if (this.playerCount >= MAX) fail("房间座位已满"); this.transact(() => this.newBot()); return;
      case "REMOVE_BOT": if (!isHost || !lobby) fail("开局后不能移出电脑"); if (!target().bot) fail("这个座位不是电脑"); this.remove(action.target); return;
      case "KICK_OFFLINE": if (party || !isHost || !lobby || action.target === id) fail("只能在普通房准备阶段移出离线成员"); if (this.live(target())) fail("该玩家已重新连接"); this.remove(action.target); return;
      case "TRANSFER_HOST": if (party || !isHost || !lobby && !over) fail("只可在普通房候场或结算时转让房主"); if (action.target === id || target().bot || !this.live(target())) fail("只能转给在线的其他玩家"); this.transact(() => { f.hostId = action.target; }); return;
      case "SAY": {
        if (seat < 0 || !s) fail("请先坐下"); if (s!.step === "place") fail("看过牌以后不能再商量"); if (s!.step === "talk" && s!.looked[seat]) fail("你已经看过牌，不能再参与讨论");
        const text = clean(action.text, 60) || fail("写点什么再发"), now = this.now(); if (now - (this.spoke.get(id) ?? 0) < 700) fail("说慢一点"); this.spoke.set(id, now);
        this.transact(() => { f.chat = [...f.chat, { id: ++f.said, seat, text }].slice(-60); }); return;
      }
      case "AIMS": {
        if (seat < 0 || s?.step !== "talk" || s.looked[seat]) fail("讨论的时候才能填"); const aim = aimOf(s!.clock, s!.pointer) ?? fail("指针放在这里很难排出来，换个位置再填");
        this.transact(() => { f.state!.plan = [...aim]; }); return;
      }
      default: if (seat < 0) fail("请先坐下"); this.play(seat, action);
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
  private auto(i: number) { const p = this.file.players[i]; return !!p.bot || !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= TT_OFFLINE_MS; }
  private kind() { const s = this.file.state!; return s.step === "talk" ? "talk" as const : s.held ? "drop" as const : s.turn === null ? "first" as const : "play" as const; }
  /** 对一下表：这一步从什么时候开始数。 */
  private clock() {
    const s = this.file.state, now = this.now(); if (!s || s.step === "over") { this.step = { key: "", from: 0, until: 0, total: 0 }; return; }
    const key = [this.file.match, s.step, s.placed.length, s.held ? "h" : ""].join(":"); if (this.step.key === key) return;
    const total = TT_LIMIT[this.kind()] * 1000 * RATE[this.file.settings.pace], tail = s.events.slice(-4), show = s.step === "talk" ? SHOW.deal : s.placed.length ? SHOW.play + (tail.some(e => e.t === "spin") ? SHOW.spin : 0) + (tail.some(e => e.t === "bird") ? SHOW.bird : 0) : 400, from = now + show * PACE;
    this.step = { key, from, until: from + total, total }; this.plan = null;
  }
  /** 定时推进：电脑、断线代打、倒计时到点。返回画面有没有变。 */
  tick() {
    const s = this.file.state, now = this.now(); this.trackAway(); this.clock(); if (!s || s.step === "over") return false;
    if (!this.humansHere()) { this.empty = true; return false; }
    if (this.empty) { this.empty = false; this.step.until = afterEmpty(this.step.until, now); }
    if (now < this.step.from) return false; const late = now >= this.step.until, list = waiting(s);
    if (s.step === "talk") {
      const people = this.file.players.some((_, i) => !this.auto(i) && !s.looked[i]);
      // 电脑等真人都看了牌才看，这样不会显得在催人
      for (const i of list) if (late || !people && this.auto(i)) { this.play(i, { type: "LOOK" }); return true; } return false;
    }
    if (!this.plan) {
      const able = list.filter(i => late || this.auto(i)); if (!able.length) return false; let best: { seat: number; think: Think } | null = null;
      for (const i of able) { const t = botMove(viewFor(s, i), i, randomInt); if (t && (!best || t.sure > best.think.sure)) best = { seat: i, think: t }; } if (!best) return false;
      const first = this.kind() === "first", alone = !this.file.players.some((_, i) => !this.auto(i));
      this.plan = { key: this.step.key, ...best, at: late ? now : now + (first && !alone ? TT_FIRST_MS : TT_BOT_MS + randomInt(500)) * PACE };
    }
    if (!late && now < this.plan.at) return false; const p = this.plan; this.plan = null; this.play(p.seat, p.think.move); return true;
  }
  /** 在等谁变了才重新发，数字由前端自己数。 */
  waitKey() { const w = this.wait(); return w ? w.kind + w.seat + this.step.key : ""; }
  private wait(): TtSnapshot["wait"] {
    this.clock(); const s = this.file.state; if (!s || s.step === "over" || !this.step.key) return null; const kind = this.kind(), seat = kind === "talk" || kind === "first" ? -1 : waiting(s)[0] ?? -1, total = Math.round(this.step.total / 1000), p = this.file.players[seat];
    if (p && !p.bot && !this.live(p) && !this.auto(seat)) { const at = Math.min(this.step.until, (this.away.get(p.id) ?? this.now()) + TT_OFFLINE_MS); return { kind: "offline", seat, seconds: this.seconds(at), total: TT_OFFLINE_MS / 1000 }; }
    return { kind, seat, seconds: Math.min(total, this.seconds(this.step.until)), total };
  }
  snapshot(p?: Seat): TtSnapshot {
    const f = this.file; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings, book: f.book, chat: f.chat, closed: f.closed, saveCode: f.saveCode ?? null,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(!x.bot && f.state && this.auto(i) ? { auto: true } : {}) })),
      view: f.state ? viewFor(f.state, f.players.findIndex(x => x.id === p?.id)) : null, wait: this.wait(), ended: f.state?.step === "over" ? this.now() - this.overAt : null,
    };
  }
}

export class TtRooms {
  readonly rooms = new Map<string, TtRoom>();
  onPartyHostChanged?: (room: TtRoom) => void;
  /** 联机时由 attachTt 接上 */
  saves: { store: SaveStore; link: SaveLink<Progress> } | null = null;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as TtFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) { data.book ??= emptyBook(); data.won ??= []; data.chat ??= []; data.settings = { ...TT_DEFAULT, ...data.settings }; this.rooms.set(data.code, new TtRoom(data, directory, now)); }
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
    const now = this.now(), room = new TtRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...TT_DEFAULT }, match: 0, book: emptyBook(), bonus: 0, won: [], closed: false, chat: [], said: 0 }, this.directory, this.now);
    room.saves = this.saves?.link ?? null; room.save(); this.rooms.set(code, room); if (intent) this.intents.set(intent, { code, at: now });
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
  /** 派对房再开一桌：接着上一桌的进度往下打 */
  inherit(code: string, from: unknown) {
    const room = this.get(code), old = this.get(from); if (!room || !old || old === room || !old.file.closed) return; const f = old.file, saved = this.saves?.store.bound(saveKey(f)); if (saved) this.saves!.store.bind(saved.id, saveKey(room.file)); const last = f.state, next = last?.result?.pass ? nextClock(last.clock) : null;
    room.transact(() => { room.file.saveCode = saved?.code ?? null; room.file.settings = { ...f.settings, tokens: [...f.settings.tokens], clock: next ?? last?.clock ?? f.settings.clock }; room.file.settings.tokens = room.file.settings.tokens.filter(t => tokenFits(t, CLOCK[room.file.settings.clock])); room.file.book = structuredClone(f.book); room.file.bonus = next ? 0 : f.bonus; });
  }
  joinParty(code: string, name: string) { const room = this.get(code); return room && !room.file.state && room.playerCount < MAX ? room.claim(name) : null; }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
/** 合作游戏：这一桌过了几关，大家都得几分，最多和人数一样多 */
export const ttScore = (room: TtRoom) => room.file.closed ? Math.min(room.playerCount, room.file.won.length) : null;

export function attachTt(io: Server, directory: string, options: Options = {}) {
  const store = new TtRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "tt", code));
  const life = tokenRoomLifecycle(io, "tt", store.rooms, directory, channel, { socketPrefix: "tt", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: TtRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.ttRoom === r) socket.emit(TT_EVENTS.update, r.snapshot(r.me(socket.data.ttToken))); }
    seen.set(r.code, r.waitKey());
  };
  store.onPartyHostChanged = broadcast;
  const saves = saveStoreBeside(directory);
  store.saves = { store: saves, link: attachSaves<Progress>(io, {
    game: "tt", store: saves, channel, clean: cleanProgress, label: progressLabel,
    seat: socket => { const r = socket.data.ttRoom as TtRoom | undefined, p = r?.me(socket.data.ttToken); return r && p ? { code: r.code, player: p.id, name: p.name } : null; },
    room: code => { const r = store.get(code); return r ? { key: saveKey(r.file), host: r.partyHostId ?? r.file.hostId, open: !r.file.state } : null; },
    load: (code, p, _slots, saveCode) => { const r = store.get(code)!; r.resume(p, saveCode); broadcast(r); },
  }) };
  for (const r of store.rooms.values()) r.saves = store.saves.link;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey()) broadcast(r); }
      catch (error) { console.error("tt tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("tt cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 200);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.ttRoom as TtRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.ttToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.ttRoom = null; socket.data.ttToken = null; socket.data.ttPlayerId = null; broadcast(previous);
    };
    const attach = (r: TtRoom, token: string | null) => {
      if (socket.data.ttRoom === r && socket.data.ttToken === token) return;
      leave(); socket.data.ttRoom = r; socket.data.ttToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.ttPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(TT_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(TT_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("tt:leave", req => { if (socket.data.ttRoom?.code === req.code) leave(); return {}; });
    on(TT_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "tt", r.code)) fail("请从房间进入");
      const seated = socket.data.ttRoom === r ? r.me(socket.data.ttToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(TT_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.ttRoom !== r || socket.data.ttToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && strict(req.action)) fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as TtAction, partyOwnsRoom(io, "tt", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
