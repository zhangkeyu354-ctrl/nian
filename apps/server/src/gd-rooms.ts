import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { apply, DEFAULT as BASE, ranking, seatsOf, setup, teamOf, viewFor, waiting, type Move, type State } from "../../../packages/guandan/src/engine.ts";
import { power } from "../../../packages/guandan/src/cards.ts";
import { safe, think } from "../../../packages/guandan/src/bot.ts";
import { FACES, GD_EVENTS, MAX, PHRASES, SECS, spanOf, TOSSES, type GdAction, type GdSnapshot, type Line, type Settings } from "../../../packages/guandan/src/protocol.ts";
import { afterEmpty } from "./empty-table.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 验收脚本用：把电脑和停顿调快，正式环境不设。 */
const PACE = Number(process.env.GD_PACE) || 1;
/** 电脑动一下之前想多久 */
export const GD_BOT_MS = 650;
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const GD_OFFLINE_MS = 45_000;
/** 出牌和还牌限时由房主定；看这一副的结果给这么多秒 */
export const GD_SCORE_S = 40;
/** 连着这么多次没动，就先由电脑代打，点一下就能接回来 */
export const GD_STRIKES = 2;
const DEFAULT: Settings = { ...BASE, secs: 60 };

type Seat = { id: string; name: string; token: string; bot?: true };
type GdFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: Settings; match: number; chat: Line[]; said: number };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "gd:" + code;
const fail = (message: string): never => { throw Error(message); };
const clean = (v: unknown, n: number) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, n).join("") : "";
const cleanName = (v: unknown) => clean(v, 12);
/** 只有开局前改选项才核对版本。局里别人随时在动，能不能做由引擎判断。 */
const strict = (action: unknown) => ["START", "SETTINGS"].includes((action as GdAction | undefined)?.type ?? "");

export class GdRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  private spoke = new Map<string, number>();
  /** 自己点了托管，或者连着几次没动 */
  private hosted = new Set<string>();
  private strikes = new Map<string, number>();
  /** 现在这一步从什么时候开始、到什么时候为止。 */
  private step = { key: "", from: 0, until: 0, total: 0 };
  /** 电脑下一次动手的时间 */
  private due = 0;
  /** 前端已经演到第几条动静 */
  private shown = 0;
  private empty = false;
  /** 电脑挨了扔，过一会儿回敬 */
  private payback: { at: number; seat: number; line: Omit<Line, "id" | "seat"> }[] = [];
  /** 每人最近扔东西的时间，防刷屏 */
  private threw = new Map<string, number[]>();
  constructor(public file: GdFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { const s = this.file.state; return !s ? "lobby" : s.phase === "over" ? "over" : "play"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["老周", "卷毛嫂", "陈老师", "小赵", "大厨", "掌柜的", "丸子"], used = this.file.players.map(p => p.name), name = "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]);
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
    if (this.playerCount >= MAX) fail("房间座位已满"); if (this.playerCount >= seatsOf(this.file.settings.mode)) { if (this.file.settings.mode === "up") this.file.settings.mode = "six"; else fail("房间座位已满"); }
    const name = cleanName(raw) || fail("请填写昵称");
    return this.transact(() => {
      const seat: Seat = { id: randomBytes(12).toString("hex"), token: randomBytes(24).toString("hex"), name };
      this.file.players.push(seat); this.file.hostId ??= seat.id; return { token: seat.token, playerId: seat.id };
    });
  }
  private play(seat: number, move: Move) {
    if (!this.file.state) fail("请先开局");
    this.transact(() => apply(this.file.state!, seat, move, randomInt));
    // 有人掼了炸弹，桌上的电脑偶尔接一句：挨炸的喊疼，搭档叫好
    const s = this.file.state!, bomb = s.news.filter(n => n.k === "play" && n.by === seat).at(-1); if (move.type !== "PLAY" || !bomb?.play || !power(bomb.play, s.decks) || this.payback.length || randomInt(10) > 3) return;
    const bots = this.file.players.flatMap((p, i) => p.bot && i !== seat ? [i] : []); if (!bots.length) return; const who = bots[randomInt(bots.length)], nice = teamOf(s, who) === teamOf(s, seat);
    this.payback.push({ at: this.now() + 1900, seat: who, /* 团团转的搭档是暗的，说话不能露底 */ line: { n: s.opts.mode === "turn" ? [6, 10, 14][randomInt(3)] : nice ? [1, 6, 14][randomInt(3)] : [4, 5, 15][randomInt(3)] } });
  }
  private setting(raw: Partial<Settings>) {
    const f = this.file, next = { ...f.settings }; if (!raw || typeof raw !== "object") fail("开局选项无效");
    const pick = <K extends keyof Settings>(k: K, list: readonly Settings[K][]) => { if (raw[k] === undefined) return; if (!list.includes(raw[k] as Settings[K])) fail("没有这个选项"); next[k] = raw[k] as Settings[K]; };
    pick("secs", SECS); pick("mode", ["up", "turn", "six"]); pick("start", [2, 5, 8, 10, 14]); pick("hands", [0, 1, 4, 8]); pick("big", [3, 4]);
    for (const k of ["tribute", "shuffle", "back", "memo"] as const) pick(k, [true, false]);
    if (next.mode === "turn" && !next.hands) next.hands = 4; if (f.players.length > seatsOf(next.mode)) fail("现在的人数坐不下这种玩法");
    this.transact(() => { f.settings = next; });
  }
  command(id: string, action: GdAction, party: boolean) {
    const f = this.file, hostId = party ? this.partyHostId : f.hostId, isHost = id === hostId, seat = f.players.findIndex(p => p.id === id), s = f.state;
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = !s, over = s?.phase === "over", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    // 看结果时房主掉线了，别让一桌人干等
    const lead = isHost || over && !this.live(f.players.find(p => p.id === hostId)), n = f.players.length;
    switch (action.type) {
      case "START": {
        if (!lead || !lobby && (!over || party)) fail("仅房主可以开局"); if (!n) fail("请先坐下"); if (f.players.some(p => !this.live(p)) && lobby) fail("请等所有玩家进入房间再开局");
        this.transact(() => { const { secs: _, ...opts } = f.settings; while (f.players.length < seatsOf(opts.mode)) this.newBot(); f.state = setup(opts, randomInt); f.match++; f.chat = []; this.shown = 0; this.hosted.clear(); this.strikes.clear(); }); return;
      }
      case "MIX": if (!isHost || !lobby) fail("只有房主可以在开局前换座位"); this.transact(() => { for (let i = n - 1; i > 0; i--) { const j = randomInt(i + 1); [f.players[i], f.players[j]] = [f.players[j], f.players[i]]; } }); return;
      case "SWAP": {
        if (!isHost || !lobby) fail("只有房主可以在开局前换座位"); const { a, b } = action; if (![a, b].every(x => Number.isInteger(x) && x >= 0 && x < n) || a === b) fail("没有这个座位"); this.transact(() => { [f.players[a], f.players[b]] = [f.players[b], f.players[a]]; }); return;
      }
      case "AUTO": if (seat < 0 || !s || over) fail("现在不能托管"); if (action.on) this.hosted.add(id); else { this.hosted.delete(id); this.strikes.delete(id); } this.transact(() => {}); return;
      case "LOBBY": if (party) fail("请回到房间开始下一局"); if (!lead || !over) fail("等房主决定下一步"); this.transact(() => { f.state = null; }); return;
      case "SETTINGS": if (!isHost || !lobby) fail("仅房主可以调整"); this.setting(action.settings); return;
      case "ADD_BOT": if (!isHost || !lobby) fail("只有房主可以在开局前加电脑"); if (this.playerCount >= seatsOf(f.settings.mode)) fail("房间座位已满"); this.transact(() => this.newBot()); return;
      case "REMOVE_BOT": if (!isHost || !lobby) fail("开局后不能移出电脑"); if (!target().bot) fail("这个座位不是电脑"); this.remove(action.target); return;
      case "KICK_OFFLINE": if (party || !isHost || !lobby || action.target === id) fail("只能在普通房准备阶段移出离线成员"); if (this.live(target())) fail("该玩家已重新连接"); this.remove(action.target); return;
      case "TRANSFER_HOST": if (party || !isHost || !lobby && !over) fail("只可在普通房候场或结算时转让房主"); if (action.target === id || target().bot || !this.live(target())) fail("只能转给在线的其他玩家"); this.transact(() => { f.hostId = action.target; }); return;
      case "SAY": {
        if (seat < 0 || !s) fail("请先坐下"); if (!Number.isInteger(action.n) || !PHRASES[action.n]) fail("没有这句话"); const now = this.now(); if (now - (this.spoke.get(id) ?? 0) < 900) fail("说慢一点"); this.spoke.set(id, now);
        this.line({ seat, n: action.n }); return;
      }
      case "FACE": {
        if (seat < 0 || !s) fail("请先坐下"); if (!Number.isInteger(action.n) || !FACES[action.n]) fail("没有这个表情"); const now = this.now(); if (now - (this.spoke.get(id) ?? 0) < 900) fail("慢一点"); this.spoke.set(id, now);
        this.line({ seat, n: action.n, k: "face" }); return;
      }
      case "TOSS": {
        const { n: what, to } = action; if (seat < 0 || !s) fail("请先坐下"); if (!Number.isInteger(what) || !TOSSES[what] || !Number.isInteger(to) || !f.players[to] || to === seat) fail("扔不到那边");
        // 可以连着扔，但十秒里最多十次
        const now = this.now(), past = (this.threw.get(id) ?? []).filter(t => now - t < 10_000); if (past.length >= 10 || now - (past.at(-1) ?? 0) < 250) fail("手歇一下"); this.threw.set(id, [...past, now]);
        this.line({ seat, n: what, k: "toss", to });
        if (f.players[to].bot && !this.payback.some(q => q.seat === to) && randomInt(10) < 7) this.payback.push({ at: now + 1100 + randomInt(900), seat: to, line: what < 3 ? randomInt(3) ? { k: "toss", n: randomInt(3), to: seat } : { k: "face", n: 4 + randomInt(2) } : randomInt(2) ? { k: "toss", n: 3 + randomInt(3), to: seat } : { k: "face", n: randomInt(2) } });
        return;
      }
      default: if (seat < 0) fail("请先坐下"); this.play(seat, action as Move); this.strikes.delete(id);
    }
  }
  private line(l: Omit<Line, "id">) { this.transact(() => { const f = this.file; f.chat = [...f.chat, { id: ++f.said, ...l }].slice(-30); }); }
  private remove(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); if (f.hostId === id) f.hostId = f.players.find(p => !p.bot)?.id ?? null; }); }
  leaveLobby(id: string) { const was = this.playerCount; this.remove(id); if (was > 4 && this.playerCount === 4 && this.file.settings.mode === "six") { this.file.settings.mode = "up"; this.save(); } }
  private seconds(at: number) { return Math.max(0, Math.ceil((at - this.now()) / 1000)); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() {
    const empty = !this.humansHere();
    for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now());
  }
  private away45(i: number) { const p = this.file.players[i]; return !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= GD_OFFLINE_MS; }
  private auto(i: number) { const p = this.file.players[i]; return !!p.bot || this.hosted.has(p.id) || this.away45(i); }
  /** 对一下表：先等前端把刚才的动静演完，再开始数这一步。 */
  private clock() {
    const s = this.file.state, now = this.now(); if (!s || s.phase === "over") { this.step = { key: "", from: 0, until: 0, total: 0 }; return; }
    // 看结果和还牌时，别人先点了不重新计时
    const key = this.file.match + ":" + (s.phase === "play" ? s.step : s.hand + s.phase); if (this.step.key === key) return; const played = s.news.filter(q => q.id > this.shown).reduce((n, q) => n + spanOf(q, s.decks), 0); this.shown = s.seq;
    const total = (s.phase === "score" ? GD_SCORE_S : this.file.settings.secs) * 1000, from = now + Math.min(6000, played) * PACE; this.step = { key, from, until: from + total, total }; this.due = 0;
  }
  /** 定时推进：电脑、断线代打、倒计时到点。返回画面有没有变。 */
  tick() {
    const s = this.file.state, now = this.now(); this.trackAway(); this.clock(); if (!s) { this.payback = []; return false; }
    const q = this.payback.findIndex(x => now >= x.at); if (q >= 0) { const [x] = this.payback.splice(q, 1); if (this.file.players[x.seat]?.bot) { this.line({ seat: x.seat, ...x.line }); return true; } }
    if (s.phase === "over") return false;
    if (!this.humansHere()) { this.empty = true; return false; }
    if (this.empty) { this.empty = false; this.step.until = afterEmpty(this.step.until, now); }
    if (now < this.step.from) return false; const list = waiting(s), late = now >= this.step.until, i = late ? list[0] : list.find(p => this.auto(p)); if (i === undefined) return false; const seat = this.file.players[i], auto = this.auto(i);
    if (!late) { if (!this.due) { this.due = now + (GD_BOT_MS + randomInt(700)) * PACE; return false; } if (now < this.due) return false; this.due = 0; }
    if (auto) try { this.play(i, think(s, i, randomInt)!); return true; } catch { /* 换保底的走法 */ }
    this.play(i, safe(this.file.state!, i)!); if (!auto && s.phase === "play") { const n = (this.strikes.get(seat.id) ?? 0) + 1; this.strikes.set(seat.id, n); if (n >= GD_STRIKES) this.hosted.add(seat.id); } return true;
  }
  /** 在等谁变了才重新发，数字由前端自己数。 */
  waitKey() { const w = this.wait(); return w ? this.step.key + w.offline : ""; }
  private wait(): GdSnapshot["wait"] {
    this.clock(); const s = this.file.state; if (!s || !this.step.key || !this.step.total) return null; const off = waiting(s).find(i => !this.file.players[i].bot && !this.live(this.file.players[i]) && !this.auto(i)) ?? null, total = Math.round(this.step.total / 1000);
    return { seconds: Math.min(total + Math.ceil(Math.max(0, this.step.from - this.now()) / 1000), this.seconds(this.step.until)), total, offline: off };
  }
  snapshot(p?: Seat): GdSnapshot {
    const f = this.file; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings, chat: f.chat,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(!x.bot && f.state && this.auto(i) ? { auto: this.hosted.has(x.id) ? "self" as const : "away" as const } : {}) })),
      view: f.state ? viewFor(f.state, f.players.findIndex(x => x.id === p?.id)) : null, wait: this.wait(),
    };
  }
}

export class GdRooms {
  readonly rooms = new Map<string, GdRoom>();
  onPartyHostChanged?: (room: GdRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as GdFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) { data.chat ??= []; data.settings = { ...DEFAULT, ...data.settings }; this.rooms.set(data.code, new GdRoom(data, directory, now)); }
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
    const now = this.now(), room = new GdRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: structuredClone(DEFAULT), match: 0, chat: [], said: 0 }, this.directory, this.now);
    room.save(); this.rooms.set(code, room); if (intent) this.intents.set(intent, { code, at: now });
    return room;
  }
  createParty(names: string[], hostIndex: number, bots = 0) {
    const room = this.create();
    try {
      const seats = names.map(n => room.claim(n)); if (names.length + bots > 4) room.file.settings.mode = "six"; room.addBots(bots);
      room.file.hostId = seats[hostIndex]?.playerId ?? seats[0]?.playerId ?? null; room.save();
      return { code: room.code, seats, tokens: seats.map(p => p.token) };
    } catch (error) { this.drop(room.code); throw error; }
  }
  /** 派对房再来一局：选项接着上一桌 */
  inherit(code: string, from: unknown) { const room = this.get(code), old = this.get(from); if (room && old && old !== room) room.transact(() => { room.file.settings = { ...old.file.settings, mode: seatsOf(old.file.settings.mode) === seatsOf(room.file.settings.mode) ? old.file.settings.mode : room.file.settings.mode }; room.file.match = old.file.match; }); }
  joinParty(code: string, name: string) { const room = this.get(code); return room && !room.file.state && room.playerCount < seatsOf(room.file.settings.mode) ? room.claim(name) : null; }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
/** 升级赛赢的一队每人 2 分；团团转按个人总分排 */
export const gdResult = (room: GdRoom) => { const s = room.file.state; if (!s || s.phase !== "over") return null; return { ranking: ranking(s), points: s.hands.map((_, i) => s.winner === null ? s.points[i] : teamOf(s, i) === s.winner ? 2 : 0) }; };

export function attachGd(io: Server, directory: string, options: Options = {}) {
  const store = new GdRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "gd", code));
  const life = tokenRoomLifecycle(io, "gd", store.rooms, directory, channel, { socketPrefix: "gd", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: GdRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.gdRoom === r) socket.emit(GD_EVENTS.update, r.snapshot(r.me(socket.data.gdToken))); }
    seen.set(r.code, r.waitKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey()) broadcast(r); }
      catch (error) { console.error("gd tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("gd cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 200);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.gdRoom as GdRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.gdToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.gdRoom = null; socket.data.gdToken = null; socket.data.gdPlayerId = null; broadcast(previous);
    };
    const attach = (r: GdRoom, token: string | null) => {
      if (socket.data.gdRoom === r && socket.data.gdToken === token) return;
      leave(); socket.data.gdRoom = r; socket.data.gdToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.gdPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(GD_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(GD_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("gd:leave", req => { if (socket.data.gdRoom?.code === req.code) leave(); return {}; });
    on(GD_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "gd", r.code)) fail("请从房间进入");
      const seated = socket.data.gdRoom === r ? r.me(socket.data.gdToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(GD_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.gdRoom !== r || socket.data.gdToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && strict(req.action)) fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as GdAction, partyOwnsRoom(io, "gd", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
