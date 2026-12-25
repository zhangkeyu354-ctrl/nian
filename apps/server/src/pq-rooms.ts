import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { apply, COOP_MAX, limits, pass, ranking, setup, viewFor, waiting, type Mode, type Move, type State } from "../../../packages/petiquette/src/engine.ts";
import { botMove } from "../../../packages/petiquette/src/bot.ts";
import { showMs } from "../../../packages/petiquette/src/show.ts";
import { PACE, PQ_EVENTS, PQ_MAX, SHOW_LIMIT, TALK_MORE, type PqAction, type PqSettings, type PqSnapshot } from "../../../packages/petiquette/src/protocol.ts";
import { afterEmpty } from "./empty-table.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 断线满这么久就先不等他：不替他猜，这一轮算没挂。回来就接着玩。 */
export const PQ_OFFLINE_MS = 45_000;
const MOVES = ["PICK", "UNDO", "IDEA", "PEN", "SAY", "NEXT"];

type Seat = { id: string; name: string; token: string; bot?: true };
type PqFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: PqSettings; match: number };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "pq:" + code;
const fail = (message: string): never => { throw Error(message); };
const cleanName = (v: unknown) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, 12).join("") : "";

export class PqRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  /** 这一步的倒计时：hold 之前在播演出，不走字 */
  private step = { key: "", at: 0, hold: 0, end: 0, total: 0 };
  private emptyAt = 0;
  constructor(public file: PqFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { return this.file.state?.phase ?? "lobby"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["杏仁", "栗子", "松子", "榛果", "核桃"], used = this.file.players.map(p => p.name);
    const name = "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]);
    this.file.players.push({ id: "bot-" + randomBytes(10).toString("hex"), token: randomBytes(24).toString("hex"), name, bot: true });
  }
  /** 派对房开局时补电脑。 */
  addBots(n: number) { for (let i = 0; i < n && this.playerCount < PQ_MAX; i++) this.transact(() => this.newBot()); }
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
    if (this.playerCount >= PQ_MAX) fail("房间座位已满");
    const name = cleanName(raw) || fail("请填写昵称");
    return this.transact(() => {
      const seat: Seat = { id: randomBytes(12).toString("hex"), token: randomBytes(24).toString("hex"), name };
      this.file.players.push(seat); this.file.hostId ??= seat.id; return { token: seat.token, playerId: seat.id };
    });
  }
  /** 现在是第几局第几轮，过期的操作靠它拦 */
  at() { return this.file.match + ":" + (this.file.state?.round ?? 0); }
  /** 两个人只能一起猜；人够了照房主选的来 */
  mode(): Mode { return this.playerCount < limits("versus").min ? "coop" : this.file.settings.mode; }
  command(id: string, action: PqAction, party: boolean) {
    const f = this.file, isHost = id === (party ? this.partyHostId : f.hostId), seat = f.players.findIndex(p => p.id === id);
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = this.phase === "lobby", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    switch (action.type) {
      case "START": {
        if (!isHost || !lobby) fail("仅房主可以开局");
        if (f.players.length < 2) fail("至少要两个人，可以加电脑");
        if (f.players.some(p => !this.live(p))) fail("请等所有玩家进入房间再开局");
        const at = f.players.findIndex(p => p.id === f.settings.starterId), mode = this.mode();
        this.transact(() => { f.state = setup(f.players.length, { mode, rounds: f.settings.rounds || f.players.length }, randomInt, at >= 0 ? at : randomInt(f.players.length)); f.match++; }); return;
      }
      case "RESTART":
        if (party) fail("请回到房间开始下一局");
        if (!isHost || this.phase !== "over") fail("仅房主可以重开");
        this.transact(() => { f.state = null; }); return;
      case "ADD_BOT":
        if (!isHost || !lobby) fail("只有房主可以在开局前加电脑");
        if (this.playerCount >= PQ_MAX) fail("房间座位已满");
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
        if (raw.mode !== undefined) { if (raw.mode !== "versus" && raw.mode !== "coop") fail("开局选项无效"); next.mode = raw.mode; }
        if (raw.rounds !== undefined) { if (!Number.isInteger(raw.rounds) || raw.rounds < 0 || raw.rounds > COOP_MAX) fail("开局选项无效"); next.rounds = raw.rounds; }
        if (raw.pace !== undefined) { if (!Object.hasOwn(PACE, raw.pace)) fail("开局选项无效"); next.pace = raw.pace; }
        if (raw.starterId !== undefined) { if (raw.starterId !== null && !f.players.some(p => p.id === raw.starterId)) fail("只能选在座的玩家"); next.starterId = raw.starterId; }
        this.transact(() => { f.settings = next; }); return;
      }
      default: {
        if (!MOVES.includes((action as Move).type)) fail("没有这个操作");
        const s = f.state ?? fail("请先开局");
        if (action.type === "PEN" && f.players[action.seat] && !this.live(f.players[action.seat])) fail("他现在不在，换个人吧");
        if (action.type === "NEXT" && s.ready[seat]) return;
        this.transact(() => apply(this.file.state!, seat, action as Move, randomInt));
      }
    }
  }
  private remove(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); if (f.settings.starterId === id) f.settings.starterId = null; if (f.hostId === id) f.hostId = f.players.find(p => !p.bot)?.id ?? null; }); }
  leaveLobby(id: string) { this.remove(id); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() {
    const empty = !this.humansHere();
    for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now());
  }
  private gone(i: number) { const p = this.file.players[i]; return !p.bot && !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= PQ_OFFLINE_MS; }
  private clock() {
    const s = this.file.state; if (!s || s.phase === "over") return null;
    const now = this.now(), key = [this.file.match, s.round, s.phase, s.lead].join(":");
    if (this.step.key !== key) { const hold = now + showMs(s), total = s.phase === "show" ? SHOW_LIMIT : PACE[this.file.settings.pace] + (s.phase === "team" ? TALK_MORE : 0); this.step = { key, at: now, hold, end: hold + total * 1000, total }; }
    if (!this.humansHere()) { this.emptyAt ||= now; }
    else if (this.emptyAt) { const d = now - this.emptyAt; this.emptyAt = 0; this.step.at += d; this.step.hold += d; this.step.end = afterEmpty(this.step.end + d, now); }
    return this.step;
  }
  /** 定时推进：电脑、不在的人、到点。返回画面有没有变。 */
  tick() {
    this.trackAway(); const s = this.file.state, c = this.clock(), now = this.now();
    if (!s || !c || !this.humansHere() || now < c.hold) return false;
    const act = (fn: (s: State) => void) => { this.transact(() => fn(this.file.state!)); return true; }, wait = waiting(s);
    if (now >= c.end) return act(x => { for (const i of wait) if (x.phase === s.phase && waiting(x).includes(i)) pass(x, i, randomInt); });
    // 交牌的人不在，或者轮到电脑交、桌上却还有真人：换成真人来交
    if (s.phase === "team" && (this.gone(s.pen!) || this.file.players[s.pen!].bot && this.file.players.some((p, i) => !p.bot && i !== s.lead && !this.gone(i)))) { const ok = (i: number) => i !== s.lead && !this.gone(i), at = Array.from({ length: s.n }, (_, k) => (s.pen! + 1 + k) % s.n).filter(ok), to = at.find(i => !this.file.players[i].bot) ?? at[0]; return act(x => { if (to === undefined) pass(x, x.pen!, randomInt); else x.pen = to; }); }
    const gone = wait.find(i => this.gone(i)); if (gone !== undefined) return act(x => pass(x, gone, randomInt));
    for (let i = 0; i < s.n; i++) {
      if (!this.file.players[i].bot || s.phase === "team" && i === s.pen && now - this.moved < 2200) continue;
      // 每个电脑想的时间不一样长，别一起蹦出来
      const think = s.phase === "show" ? 300 : 1800 + (i * 2657 + s.round * 1931 + this.file.match * 977) % 5200; if (now - c.hold < think) continue;
      const move = botMove(viewFor(s, i), i, randomInt); if (!move) continue;
      if (move.type === "IDEA") this.moved = now; return act(x => apply(x, i, move, randomInt));
    }
    return false;
  }
  private moved = 0;
  snapshot(p?: Seat): PqSnapshot {
    const f = this.file, now = this.now(); this.trackAway(); const c = this.clock();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(f.state && this.gone(i) ? { away: true } : {}) })),
      view: f.state ? viewFor(f.state, p ? f.players.indexOf(p) : -1) : null,
      clock: c ? { seconds: Math.max(0, Math.ceil((c.end - Math.max(now, c.hold)) / 1000)), total: c.total, hold: Math.max(0, c.hold - now) } : null,
    };
  }
  /** 只有人不在、回来这类变化也要告诉大家 */
  awayKey() { return this.file.players.map((_, i) => +this.gone(i)).join(""); }
}

export class PqRooms {
  readonly rooms = new Map<string, PqRoom>();
  onPartyHostChanged?: (room: PqRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as PqFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) this.rooms.set(data.code, new PqRoom(data, directory, now));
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
    const now = this.now(), room = new PqRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { mode: "versus", rounds: 0, pace: "normal", starterId: null }, match: 0 }, this.directory, this.now);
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
  joinParty(code: string, name: string) { const room = this.get(code); return room?.phase === "lobby" && room.playerCount < PQ_MAX ? room.claim(name) : null; }
  /** 派对房再来一局：沿用上一局的玩法 */
  inherit(code: string, from: unknown) { const old = this.get(from), room = this.get(code); if (old && room) { room.file.settings = { ...old.file.settings, starterId: null }; room.save(); } }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
export const pqRanking = (room: PqRoom) => room.file.state?.phase === "over" ? { order: ranking(room.file.state), winners: room.file.state.winners } : null;

export function attachPq(io: Server, directory: string, options: Options = {}) {
  const store = new PqRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "pq", code));
  const life = tokenRoomLifecycle(io, "pq", store.rooms, directory, channel, { socketPrefix: "pq", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: PqRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.pqRoom === r) socket.emit(PQ_EVENTS.update, r.snapshot(r.me(socket.data.pqToken))); }
    seen.set(r.code, r.awayKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.awayKey()) broadcast(r); }
      catch (error) { console.error("pq tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("pq cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 250);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.pqRoom as PqRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.pqToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.pqRoom = null; socket.data.pqToken = null; socket.data.pqPlayerId = null; broadcast(previous);
    };
    const attach = (r: PqRoom, token: string | null) => {
      if (socket.data.pqRoom === r && socket.data.pqToken === token) return;
      leave(); socket.data.pqRoom = r; socket.data.pqToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.pqPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(PQ_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(PQ_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("pq:leave", req => { if (socket.data.pqRoom?.code === req.code) leave(); return {}; });
    on(PQ_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "pq", r.code)) fail("请从房间进入");
      const seated = socket.data.pqRoom === r ? r.me(socket.data.pqToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(PQ_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.pqRoom !== r || socket.data.pqToken !== p.token) fail("请先重新确认座位");
      const action = req.action as PqAction | undefined, move = MOVES.includes(action?.type ?? "");
      // 大家同时选牌，别人先动一步不该让我的操作作废；但必须是同一轮
      if (move ? req.at !== r.at() : req.version !== r.file.version) fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as PqAction, partyOwnsRoom(io, "pq", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
