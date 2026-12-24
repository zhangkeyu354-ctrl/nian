import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { apply, ARTHUR, ranking, setup, viewFor, waiting, type Move, type State } from "../../../packages/miams/src/engine.ts";
import { botMove, safeMove } from "../../../packages/miams/src/bot.ts";
import { beatMs } from "../../../packages/miams/src/show.ts";
import { MI_EVENTS, MI_MAX, type MiAction, type MiSettings, type MiSnapshot } from "../../../packages/miams/src/protocol.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 电脑每一步之间停一下，让真人看清它做了什么。 */
export const MI_BOT_MS = 650;
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const MI_OFFLINE_MS = 45_000;
/** 别人的叉一直没划，到点由电脑代划，不让全桌等。 */
export const MI_CROSS_MS = 60_000;
/** 在线但很久没动，同桌可以请电脑代走这一回合。 */
export const MI_SLOW_MS = 120_000;

/** rival = 官方单人模式里掷红骰的对手亚瑟，坐 1 号位，回到准备就离开。 */
type Seat = { id: string; name: string; token: string; bot?: true; rival?: true };
type MiFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: MiSettings; match: number };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "mi:" + code;
const fail = (message: string): never => { throw Error(message); };
const cleanName = (v: unknown) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, 12).join("") : "";
/** 划叉是大家同时做的：别人先动了一步，不该让我的操作作废。重复提交由「这格已经标过」「已经买过」拦住。 */
const together = (s: State | null, action: unknown) => { const t = (action as MiAction | undefined)?.type; return !!s && (t === "CROSS" || s.phase === "finish" && (t === "BUY" && s.players.some((p, i) => i !== s.actor && p.pend.length) || t === "DONE")); };

export class MiRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  private takeover = new Set<string>();
  /** 现在这一步从什么时候开始等。 */
  private since = { key: "", at: 0 };
  /** 上一次局面变化是什么时候，电脑照这个等动画演完。 */
  private moved = { v: -1, at: 0 };
  constructor(public file: MiFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { return this.file.state?.phase ?? "lobby"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["桂圆", "山楂", "话梅", "柚子", "芒果"], used = this.file.players.map(p => p.name);
    const name = "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]);
    this.file.players.push({ id: "bot-" + randomBytes(10).toString("hex"), token: randomBytes(24).toString("hex"), name, bot: true });
  }
  /** 派对房开局时补电脑。 */
  addBots(n: number) { for (let i = 0; i < n && this.playerCount < MI_MAX; i++) this.transact(() => this.newBot()); }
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
    if (this.playerCount >= MI_MAX) fail("房间座位已满");
    const name = cleanName(raw) || fail("请填写昵称");
    return this.transact(() => {
      const seat: Seat = { id: randomBytes(12).toString("hex"), token: randomBytes(24).toString("hex"), name };
      this.file.players.push(seat); this.file.hostId ??= seat.id; return { token: seat.token, playerId: seat.id };
    });
  }
  private play(seat: number, move: Move) {
    const s = this.file.state ?? fail("请先开局"), actor = s.actor, round = s.round;
    this.transact(() => apply(this.file.state!, seat, move, randomInt));
    const now = this.file.state!; if (now.actor !== actor || now.round !== round) this.takeover.delete(this.file.players[actor].id);
  }
  command(id: string, action: MiAction, party: boolean) {
    const f = this.file, isHost = id === (party ? this.partyHostId : f.hostId), seat = f.players.findIndex(p => p.id === id);
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = this.phase === "lobby", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    switch (action.type) {
      case "START":
        if (!isHost || !lobby) fail("仅房主可以开局");
        this.takeover.clear();
        if (f.players.length === 1) {
          // 一个人开局就是官方单人模式：亚瑟坐 1 号位先走
          this.transact(() => {
            f.state = setup(2, f.settings, randomInt, 0, f.settings.solo); f.match++;
            f.players.push({ id: "bot-" + randomBytes(10).toString("hex"), token: randomBytes(24).toString("hex"), name: ARTHUR, bot: true, rival: true });
          });
          return;
        }
        if (f.players.some(p => !this.live(p))) fail("请等所有玩家进入房间再开局");
        this.transact(() => { const at = f.players.findIndex(p => p.id === f.settings.starterId); f.state = setup(f.players.length, f.settings, randomInt, at >= 0 ? at : randomInt(f.players.length)); f.match++; });
        return;
      case "RESTART":
        if (party) fail("请回到房间开始下一局");
        if (!isHost || this.phase !== "over") fail("仅房主可以重开");
        this.transact(() => { f.state = null; f.players = f.players.filter(p => !p.rival); }); return;
      case "ADD_BOT":
        if (!isHost || !lobby) fail("只有房主可以在开局前加电脑");
        if (this.playerCount >= MI_MAX) fail("房间座位已满");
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
        if (raw.sameSheet !== undefined) { if (typeof raw.sameSheet !== "boolean") fail("开局选项无效"); next.sameSheet = raw.sameSheet; }
        if (raw.solo !== undefined) { if (![0, 1, 2].includes(raw.solo)) fail("开局选项无效"); next.solo = raw.solo; }
        if (raw.starterId !== undefined) { if (raw.starterId !== null && !f.players.some(p => p.id === raw.starterId)) fail("先手只能选在座的玩家"); next.starterId = raw.starterId; }
        this.transact(() => { f.settings = next; }); return;
      }
      case "TAKEOVER": {
        if (!this.slow().includes(action.seat) || action.seat === seat) fail("对方刚操作过，再等一会儿");
        this.takeover.add(f.players[action.seat].id); return;
      }
      default:
        this.takeover.delete(id); this.play(seat, action);
    }
  }
  private remove(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); if (f.settings.starterId === id) f.settings.starterId = null; if (f.hostId === id) f.hostId = f.players.find(p => !p.bot)?.id ?? null; }); }
  leaveLobby(id: string) { this.remove(id); }
  /** 现在这一步等了多久。别人划叉不算动静，免得一直重新计时。 */
  private idleSince() {
    const s = this.file.state, key = s ? [this.file.match, s.round, s.actor, s.phase, s.rolls, s.bought, s.players[s.actor].cards.length, s.players[s.actor].pend.length].join(":") : "";
    if (this.since.key !== key) this.since = { key, at: this.now() };
    return this.since.at;
  }
  /** 在线但太久没动的座位。 */
  private slow() {
    const s = this.file.state; if (!s || this.now() - this.idleSince() < MI_SLOW_MS) return [];
    return waiting(s).filter(i => i === s.actor && !this.file.players[i].bot && this.live(this.file.players[i]) && !this.takeover.has(this.file.players[i].id));
  }
  private seconds(at: number) { return Math.max(0, Math.ceil((at - this.now()) / 1000)); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() {
    const empty = !this.humansHere();
    for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now());
  }
  private auto(i: number) { const p = this.file.players[i]; return !!p.bot || this.takeover.has(p.id) || !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= MI_OFFLINE_MS; }
  /** 定时推进：电脑、断线代打、结算页到点继续。返回画面有没有变。 */
  tick(think = MI_BOT_MS) {
    const s = this.file.state, delay = think + (s ? beatMs(s.events) : 0); this.trackAway();
    if (!s || s.phase === "over" || !this.humansHere()) { this.since = { key: "", at: 0 }; return false; }
    const now = this.now(), idle = now - this.idleSince(); if (this.moved.v !== this.file.version) this.moved = { v: this.file.version, at: now };
    if (now - this.moved.at < delay) return false;
    const seat = waiting(s).find(i => this.auto(i) || s.players[i].pend.length && i !== s.actor && idle >= MI_CROSS_MS);
    if (seat === undefined) return false;
    const move = botMove(s, seat) ?? safeMove(s, seat);
    if (!move) return false;
    try { this.play(seat, move); } catch { const other = safeMove(s, seat); if (!other) return false; this.play(seat, other); }
    return true;
  }
  /** 倒计时要不要重新发给大家：每秒只变一次数字，由前端自己数。 */
  waitKey() { const w = this.wait(); return w ? w.kind + ("seat" in w ? w.seat : "") : ""; }
  slowKey() { return this.slow().join(","); }
  private wait(): MiSnapshot["wait"] {
    const s = this.file.state; if (!s || s.phase === "over") return null;
    const seat = waiting(s).find(i => { const p = this.file.players[i]; return !p.bot && !this.live(p); });
    if (seat === undefined) {
      const slow = waiting(s).find(i => i !== s.actor && !this.file.players[i].bot);
      return slow === undefined || waiting(s).includes(s.actor) ? null : { kind: "cross", seat: slow, seconds: this.seconds(this.idleSince() + MI_CROSS_MS) };
    }
    if (this.auto(seat)) return null;
    return { kind: "offline", seat, seconds: this.seconds((this.away.get(this.file.players[seat].id) ?? this.now()) + MI_OFFLINE_MS) };
  }
  snapshot(p?: Seat): MiSnapshot {
    const f = this.file; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(!x.bot && f.state && this.auto(i) ? { auto: true } : {}) })),
      view: f.state ? viewFor(f.state) : null, wait: this.wait(), slow: this.slow(),
    };
  }
}

export class MiRooms {
  readonly rooms = new Map<string, MiRoom>();
  onPartyHostChanged?: (room: MiRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as MiFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) this.rooms.set(data.code, new MiRoom(data, directory, now));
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
    const now = this.now(), room = new MiRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { sameSheet: false, starterId: null, solo: 0 }, match: 0 }, this.directory, this.now);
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
  joinParty(code: string, name: string) { const room = this.get(code); return room?.phase === "lobby" && room.playerCount < MI_MAX ? room.claim(name) : null; }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
export const miRanking = (room: MiRoom) => room.file.state?.phase === "over" ? { order: ranking(room.file.state), winners: room.file.state.winners } : null;

export function attachMi(io: Server, directory: string, options: Options = {}) {
  const store = new MiRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "mi", code));
  const life = tokenRoomLifecycle(io, "mi", store.rooms, directory, channel, { socketPrefix: "mi", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: MiRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.miRoom === r) socket.emit(MI_EVENTS.update, r.snapshot(r.me(socket.data.miToken))); }
    seen.set(r.code, r.waitKey() + "/" + r.slowKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey() + "/" + r.slowKey()) broadcast(r); }
      catch (error) { console.error("mi tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("mi cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 250);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.miRoom as MiRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.miToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.miRoom = null; socket.data.miToken = null; socket.data.miPlayerId = null; broadcast(previous);
    };
    const attach = (r: MiRoom, token: string | null) => {
      if (socket.data.miRoom === r && socket.data.miToken === token) return;
      leave(); socket.data.miRoom = r; socket.data.miToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.miPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(MI_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(MI_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("mi:leave", req => { if (socket.data.miRoom?.code === req.code) leave(); return {}; });
    on(MI_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "mi", r.code)) fail("请从房间进入");
      const seated = socket.data.miRoom === r ? r.me(socket.data.miToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(MI_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.miRoom !== r || socket.data.miToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && !together(r.file.state, req.action) && (req.action as MiAction | undefined)?.type !== "TAKEOVER") fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as MiAction, partyOwnsRoom(io, "mi", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
