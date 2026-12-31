import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { PACKS, type Pack } from "../../../packages/muffin-time/src/cards.ts";
import { apply, beat, setup, size, viewFor, waitingFor, type Move, type State } from "../../../packages/muffin-time/src/engine.ts";
import { safe, think } from "../../../packages/muffin-time/src/bot.ts";
import { MAX, MIN, MT_EVENTS, PHRASES, type Line, type MtAction, type MtSnapshot, type Pace, type Settings } from "../../../packages/muffin-time/src/protocol.ts";
import { afterEmpty } from "./empty-table.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 验收脚本用：把电脑和停顿调快，正式环境不设。 */
const PACE = Number(process.env.MT_PACE) || 1;
/** 电脑动一下之前想多久 */
export const MT_BOT_MS = 1200;
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const MT_OFFLINE_MS = 45_000;
/** 一张牌打出来，没人能反击也要停这么久，让大家看清 */
export const MT_BEAT_MS = 1900;
/** 每一步给多少秒，到点替他选最稳的 */
export const MT_LIMIT = { turn: 60, window: 11, drop: 35, pick: 40, seat: 25, poll: 30, admit: 25, vote: 25, game: 25 } as const;
const DEFAULT: Settings = { packs: ["BASE", "PIE", "RAINBOW", "KS"], live: true, pace: "normal" };
const RATE: Record<Pace, number> = { slow: 1.8, normal: 1, fast: .65 };

type Seat = { id: string; name: string; token: string; bot?: true };
type MtFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: Settings; match: number; chat: Line[]; said: number };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "mt:" + code;
const fail = (message: string): never => { throw Error(message); };
const clean = (v: unknown, n: number) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, n).join("") : "";
const cleanName = (v: unknown) => clean(v, 12);
/** 只有开局前改选项才核对版本。局里别人随时在动，能不能做由引擎判断。 */
const strict = (action: unknown) => ["START", "SETTINGS"].includes((action as MtAction | undefined)?.type ?? "");

export class MtRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  private spoke = new Map<string, number>();
  /** 现在这一步从什么时候开始、到什么时候为止。 */
  private step = { key: "", from: 0, until: 0, total: 0 };
  /** 电脑下一次动手的时间 */
  private due = 0;
  private shownAt = 0;
  private empty = false;
  constructor(public file: MtFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { const s = this.file.state; return !s ? "lobby" : s.win !== null ? "over" : "play"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["可颂", "肉桂卷", "甜甜圈", "华夫", "泡芙", "麻薯", "布丁"], used = this.file.players.map(p => p.name), name = "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]);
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
    this.transact(() => { apply(this.file.state!, seat, move, randomInt, this.names()); this.after(); });
  }
  /** 出题要用昵称 */
  private names() { return this.file.players.map(p => p.name.replace(/^电脑·/, "")); }
  private after() { if (this.file.state!.win !== null) this.shownAt = this.now(); }
  private setting(raw: Partial<Settings>) {
    const f = this.file, next = { ...f.settings }; if (!raw || typeof raw !== "object") fail("开局选项无效");
    if (raw.pace !== undefined) { if (!Object.hasOwn(RATE, raw.pace)) fail("没有这个节奏"); next.pace = raw.pace; }
    if (raw.live !== undefined) { if (typeof raw.live !== "boolean") fail("开局选项无效"); next.live = raw.live; }
    if (raw.packs !== undefined) { if (!Array.isArray(raw.packs) || raw.packs.some(p => !Object.hasOwn(PACKS, p))) fail("没有这包牌"); next.packs = (Object.keys(PACKS) as Pack[]).filter(p => p === "BASE" || raw.packs!.includes(p)); }
    this.transact(() => { f.settings = next; });
  }
  command(id: string, action: MtAction, party: boolean) {
    const f = this.file, hostId = party ? this.partyHostId : f.hostId, isHost = id === hostId, seat = f.players.findIndex(p => p.id === id), s = f.state;
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = !s, over = !!s && s.win !== null, target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    // 看结果时房主掉线了，别让一桌人干等
    const lead = isHost || over && !this.live(f.players.find(p => p.id === hostId)), n = f.players.length;
    switch (action.type) {
      case "START": {
        if (!lead || !lobby && (!over || party)) fail("仅房主可以开局"); if (n < MIN) fail(`至少要 ${MIN} 个人，可以加电脑`); if (f.players.some(p => !this.live(p)) && lobby) fail("请等所有玩家进入房间再开局");
        this.transact(() => { const { packs, live } = f.settings; f.state = setup(n, { packs, live }, randomInt, Math.max(0, f.players.findIndex(p => p.id === hostId))); f.match++; f.chat = []; }); return;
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
      default: if (seat < 0) fail("请先坐下"); this.play(seat, action as Move);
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
  private auto(i: number) { const p = this.file.players[i]; return !!p.bot || !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= MT_OFFLINE_MS; }
  /** 对一下表：这一步从什么时候开始数。 */
  private clock() {
    const s = this.file.state, now = this.now(); if (!s || s.win !== null) { this.step = { key: "", from: 0, until: 0, total: 0 }; return; }
    const a = s.ask, key = [this.file.match, a ? "a" + s.asks : ["t", s.round, s.acts, +s.set].join("."), a?.k === "window" ? +!a.wait.length : ""].join(":"); if (this.step.key === key) return;
    if (a?.k === "window" && !a.wait.length) { this.step = { key, from: now + MT_BEAT_MS * PACE, until: Infinity, total: 0 }; return; }
    const total = MT_LIMIT[a?.k ?? "turn"] * 1000 * RATE[this.file.settings.pace], from = now + (a?.k === "window" ? 900 : s.round === 1 && !s.set ? 2600 : 600) * PACE;
    this.step = { key, from, until: from + total, total }; this.due = 0;
  }
  /** 定时推进：没人反击就结算、电脑、断线代打、倒计时到点。返回画面有没有变。 */
  tick() {
    const s = this.file.state, now = this.now(); this.trackAway(); this.clock(); if (!s || s.win !== null) return false;
    if (!this.humansHere()) { this.empty = true; return false; }
    if (this.empty) {
      this.empty = false;
      this.step.until = afterEmpty(this.step.until, now);
      // 无人能反击时 until 为 Infinity，恢复普通倒计时不会延后这张牌的演出。
      // 至少让第一个回来的玩家看完这一拍，再自动结算；不改变正常回合操作。
      if (s.ask?.k === "window" && !s.ask.wait.length) this.step.from = Math.max(this.step.from, now + MT_BEAT_MS * PACE);
    }
    if (now < this.step.from) return false;
    if (s.ask?.k === "window" && !s.ask.wait.length) { const c = this.caller(s); if (c >= 0) this.play(c, { type: "CALL" }); else this.transact(() => { beat(this.file.state!, randomInt, this.names()); this.after(); }); return true; }
    const late = now >= this.step.until, list = waitingFor(s);
    if (!late) { if (!this.due) { this.due = now + (MT_BOT_MS + randomInt(1000)) * PACE; return false; } if (now < this.due) return false; this.due = 0; }
    if (!s.ask || s.ask.k === "window") { const c = this.caller(s); if (c >= 0) { this.play(c, { type: "CALL" }); return true; } }
    // 大家一起答的，电脑一次全答完；轮流的一次走一步
    let moved = false;
    for (const i of list) if (this.auto(i) || late) { const v = viewFor(this.file.state!, i); if (!v.waiting.includes(i)) continue; this.act(i, this.auto(i) ? think(v, i, randomInt) : null, v); moved = true; if (this.file.state!.asks !== s.asks || this.file.state!.ask?.k !== s.ask?.k || !this.file.state!.ask) break; }
    return moved;
  }
  /** 正好凑够张数的电脑会喊「松饼时间」 */
  private caller(s: State) { return this.file.players.findIndex((_, i) => this.auto(i) && size(s, i) === s.goal && !s.called[i]); }
  /** 先照想好的走，走不通就用保底的办法 */
  private act(i: number, m: Move | null, v: ReturnType<typeof viewFor>) {
    if (m) try { this.play(i, m); return; } catch { /* 换保底的走法 */ }
    const back = safe(this.file.state!, v, i); if (back) this.play(i, back);
  }
  /** 在等谁变了才重新发，数字由前端自己数。 */
  waitKey() { const w = this.wait(); return w ? this.step.key + w.offline : ""; }
  private wait(): MtSnapshot["wait"] {
    this.clock(); const s = this.file.state; if (!s || !this.step.key || !this.step.total) return null; const off = waitingFor(s).find(i => { const p = this.file.players[i]; return !p.bot && !this.live(p) && !this.auto(i); }) ?? null, total = Math.round(this.step.total / 1000);
    return { seconds: Math.min(total, this.seconds(this.step.until)), total, offline: off };
  }
  snapshot(p?: Seat): MtSnapshot {
    const f = this.file; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings, chat: f.chat,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(!x.bot && f.state && this.auto(i) ? { auto: true } : {}) })),
      view: f.state ? viewFor(f.state, f.players.findIndex(x => x.id === p?.id)) : null, wait: this.wait(), since: f.state && f.state.win !== null ? this.now() - this.shownAt : null,
    };
  }
}

export class MtRooms {
  readonly rooms = new Map<string, MtRoom>();
  onPartyHostChanged?: (room: MtRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as MtFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) { data.chat ??= []; data.settings = { ...DEFAULT, ...data.settings }; this.rooms.set(data.code, new MtRoom(data, directory, now)); }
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
    const now = this.now(), room = new MtRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: structuredClone(DEFAULT), match: 0, chat: [], said: 0 }, this.directory, this.now);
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
  inherit(code: string, from: unknown) { const room = this.get(code), old = this.get(from); if (room && old && old !== room) room.transact(() => { room.file.settings = structuredClone(old.file.settings); room.file.match = old.file.match; }); }
  joinParty(code: string, name: string) { const room = this.get(code); return room && !room.file.state && room.playerCount < MAX ? room.claim(name) : null; }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
/** 赢家第一，其余按离目标张数的远近排；只有赢家得分，人越多分越多 */
export const mtResult = (room: MtRoom) => {
  const s = room.file.state; if (!s || s.win === null) return null; const w = s.win, off = (i: number) => i === w ? -1 : Math.abs(s.goal - size(s, i));
  return { ranking: s.hands.map((_, i) => i).sort((a, b) => off(a) - off(b)), points: s.hands.map((_, i) => i === w ? s.n : 0) };
};

export function attachMt(io: Server, directory: string, options: Options = {}) {
  const store = new MtRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "mt", code));
  const life = tokenRoomLifecycle(io, "mt", store.rooms, directory, channel, { socketPrefix: "mt", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: MtRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.mtRoom === r) socket.emit(MT_EVENTS.update, r.snapshot(r.me(socket.data.mtToken))); }
    seen.set(r.code, r.waitKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey()) broadcast(r); }
      catch (error) { console.error("mt tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("mt cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 200);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.mtRoom as MtRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.mtToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.mtRoom = null; socket.data.mtToken = null; socket.data.mtPlayerId = null; broadcast(previous);
    };
    const attach = (r: MtRoom, token: string | null) => {
      if (socket.data.mtRoom === r && socket.data.mtToken === token) return;
      leave(); socket.data.mtRoom = r; socket.data.mtToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.mtPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(MT_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(MT_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("mt:leave", req => { if (socket.data.mtRoom?.code === req.code) leave(); return {}; });
    on(MT_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "mt", r.code)) fail("请从房间进入");
      const seated = socket.data.mtRoom === r ? r.me(socket.data.mtToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(MT_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.mtRoom !== r || socket.data.mtToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && strict(req.action)) fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as MtAction, partyOwnsRoom(io, "mt", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
