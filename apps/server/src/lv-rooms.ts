import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { apply, cleanOptions, EDITIONS, MOD_IDS, ranking, setup, viewFor, waiting, type EditionId, type Move, type State } from "../../../packages/las-vegas/src/engine.ts";
import { botMove, safeMove } from "../../../packages/las-vegas/src/bot.ts";
import { beatMs } from "../../../packages/las-vegas/src/show.ts";
import { LV_DEFAULT, LV_EVENTS, LV_MAX, type LvAction, type LvSettings, type LvSnapshot } from "../../../packages/las-vegas/src/protocol.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 电脑每一步之间停一下，让真人看清它做了什么。 */
export const LV_BOT_MS = 650;
/** 验收脚本用：把电脑和动画一起调快，正式环境不设。 */
const PACE = Number(process.env.LV_PACE) || 1;
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const LV_OFFLINE_MS = 45_000;
/** 看本轮结果最多停这么久，到点自动开下一轮。 */
export const LV_REST_MS = 45_000;
/** 在线但很久没动，同桌可以请电脑代走这一回合。 */
export const LV_SLOW_MS = 120_000;

type Seat = { id: string; name: string; token: string; bot?: true };
type LvFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: LvSettings; match: number };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "lv:" + code;
const fail = (message: string): never => { throw Error(message); };
const cleanName = (v: unknown) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, 12).join("") : "";
/** 看完本轮结果是大家同时点的：别人先点了，不该让我的作废。重复点由引擎拦住。 */
const together = (s: State | null, action: unknown) => s?.phase === "rest" && (action as LvAction | undefined)?.type === "READY";
/** 人数超过现在选的版本，就换到坐得下的版本。 */
const fit = (f: LvFile) => { const n = f.players.length; if (n <= EDITIONS[f.settings.edition].max) return; f.settings = { ...f.settings, edition: n <= 6 ? "new" : "classic" }; };

export class LvRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  private takeover = new Set<string>();
  /** 现在这一步从什么时候开始等。 */
  private since = { key: "", at: 0 };
  /** 上一次局面变化是什么时候，电脑照这个等动画演完。 */
  private moved = { v: -1, at: 0 };
  constructor(public file: LvFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { return this.file.state?.phase ?? "lobby"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["阿财", "老千", "幸子", "骰王", "梅姐", "大班", "小费"], used = this.file.players.map(p => p.name);
    const name = "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]);
    this.file.players.push({ id: "bot-" + randomBytes(10).toString("hex"), token: randomBytes(24).toString("hex"), name, bot: true }); fit(this.file);
  }
  /** 派对房开局时补电脑。 */
  addBots(n: number) { for (let i = 0; i < n && this.playerCount < LV_MAX; i++) this.transact(() => this.newBot()); }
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
    if (this.playerCount >= LV_MAX) fail("房间座位已满");
    const name = cleanName(raw) || fail("请填写昵称");
    return this.transact(() => {
      const seat: Seat = { id: randomBytes(12).toString("hex"), token: randomBytes(24).toString("hex"), name };
      this.file.players.push(seat); this.file.hostId ??= seat.id; fit(this.file); return { token: seat.token, playerId: seat.id };
    });
  }
  private play(seat: number, move: Move) {
    const s = this.file.state ?? fail("请先开局"), key = s.actor + ":" + s.round;
    this.transact(() => apply(this.file.state!, seat, move, randomInt));
    const now = this.file.state!; if (now.actor + ":" + now.round !== key) this.takeover.clear();
  }
  command(id: string, action: LvAction, party: boolean) {
    const f = this.file, isHost = id === (party ? this.partyHostId : f.hostId), seat = f.players.findIndex(p => p.id === id);
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = this.phase === "lobby", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    switch (action.type) {
      case "START":
        if (!isHost || !lobby) fail("仅房主可以开局");
        this.takeover.clear();
        if (f.players.length < 2) fail("至少要 2 个人，可以加电脑");
        if (f.players.some(p => !this.live(p))) fail("请等所有玩家进入房间再开局");
        this.transact(() => { const at = f.players.findIndex(p => p.id === f.settings.starterId); f.state = setup(f.players.length, cleanOptions(f.settings, f.players.length), randomInt, at >= 0 ? at : randomInt(f.players.length)); f.match++; });
        return;
      case "RESTART":
        if (party) fail("请回到房间开始下一局");
        if (!isHost || this.phase !== "over") fail("仅房主可以重开");
        this.transact(() => { f.state = null; }); return;
      case "ADD_BOT":
        if (!isHost || !lobby) fail("只有房主可以在开局前加电脑");
        if (this.playerCount >= LV_MAX) fail("房间座位已满");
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
        if (raw.edition !== undefined) { if (!Object.hasOwn(EDITIONS, raw.edition)) fail("没有这个版本"); const e = EDITIONS[raw.edition as EditionId]; if (this.playerCount > e.max) fail(`${e.name}最多 ${e.max} 人`); next.edition = raw.edition; if (raw.edition === "new" && this.playerCount >= 5) next.slot = true; }
        if (raw.tiles !== undefined) { if (!Number.isInteger(raw.tiles) || raw.tiles < 0 || raw.tiles > 6) fail("特别玩法选 0 到 6 块"); next.tiles = raw.tiles; }
        if (raw.mods !== undefined) { if (!Array.isArray(raw.mods) || raw.mods.some(m => !MOD_IDS.includes(m))) fail("开局选项无效"); next.mods = MOD_IDS.filter(m => raw.mods!.includes(m)); }
        for (const k of ["neutral", "slot", "cards", "open"] as const) if (raw[k] !== undefined) { if (typeof raw[k] !== "boolean") fail("开局选项无效"); next[k] = raw[k]; }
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
  /** 现在这一步等了多久。别人点继续不算动静，免得一直重新计时。 */
  private idleSince() {
    const s = this.file.state, key = s ? [this.file.match, s.round, s.actor, s.phase, s.ask?.k, s.ask?.seat, s.phase === "rest" ? "" : this.file.version].join(":") : "";
    if (this.since.key !== key) this.since = { key, at: this.now() };
    return this.since.at;
  }
  /** 在线但太久没动的座位。 */
  private slow() {
    const s = this.file.state; if (!s || this.now() - this.idleSince() < LV_SLOW_MS) return [];
    return waiting(s).filter(i => s.phase !== "rest" && !this.file.players[i].bot && this.live(this.file.players[i]) && !this.takeover.has(this.file.players[i].id));
  }
  private seconds(at: number) { return Math.max(0, Math.ceil((at - this.now()) / 1000)); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() {
    const empty = !this.humansHere();
    for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now());
  }
  private auto(i: number) { const p = this.file.players[i]; return !!p.bot || this.takeover.has(p.id) || !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= LV_OFFLINE_MS; }
  /** 定时推进：电脑、断线代打、结算页到点继续。返回画面有没有变。 */
  tick(think = LV_BOT_MS) {
    const s = this.file.state, delay = (think + (s ? beatMs(s.events) : 0)) * PACE; this.trackAway();
    if (!s || s.phase === "over" || !this.humansHere()) { this.since = { key: "", at: 0 }; return false; }
    const now = this.now(), idle = now - this.idleSince(); if (this.moved.v !== this.file.version) this.moved = { v: this.file.version, at: now };
    if (now - this.moved.at < delay) return false;
    const seat = waiting(s).find(i => this.auto(i) || s.phase === "rest" && idle >= LV_REST_MS);
    if (seat === undefined) return false;
    const move = botMove(viewFor(s, seat), seat) ?? safeMove(s, seat);
    if (!move) return false;
    try { this.play(seat, move); } catch { const other = safeMove(s, seat); if (!other) return false; this.play(seat, other); }
    return true;
  }
  /** 倒计时要不要重新发给大家：每秒只变一次数字，由前端自己数。 */
  waitKey() { const w = this.wait(); return w ? w.kind + ("seat" in w ? w.seat : "") : ""; }
  slowKey() { return this.slow().join(","); }
  private wait(): LvSnapshot["wait"] {
    const s = this.file.state; if (!s || s.phase === "over") return null;
    if (s.phase === "rest") return { kind: "rest", seat: -1, seconds: this.seconds(this.idleSince() + LV_REST_MS) };
    const seat = waiting(s).find(i => { const p = this.file.players[i]; return !p.bot && !this.live(p); }); if (seat === undefined) {
      // 仅展示已有的代走门槛。到点仍由其他玩家决定是否代走。
      const active = waiting(s).find(i => !this.auto(i));
      if (active === undefined) return null;
      return { kind: "slow", seat: active, seconds: this.seconds(this.idleSince() + LV_SLOW_MS) };
    }
    if (this.auto(seat)) return null;
    return { kind: "offline", seat, seconds: this.seconds((this.away.get(this.file.players[seat].id) ?? this.now()) + LV_OFFLINE_MS) };
  }
  snapshot(p?: Seat): LvSnapshot {
    const f = this.file; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(!x.bot && f.state && this.auto(i) ? { auto: true } : {}) })),
      view: f.state ? viewFor(f.state, f.players.findIndex(x => x.id === p?.id)) : null, wait: this.wait(), slow: this.slow(),
    };
  }
}

export class LvRooms {
  readonly rooms = new Map<string, LvRoom>();
  onPartyHostChanged?: (room: LvRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as LvFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) this.rooms.set(data.code, new LvRoom(data, directory, now));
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
    const now = this.now(), room = new LvRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...LV_DEFAULT }, match: 0 }, this.directory, this.now);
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
  joinParty(code: string, name: string) { const room = this.get(code); return room?.phase === "lobby" && room.playerCount < LV_MAX ? room.claim(name) : null; }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
export const lvRanking = (room: LvRoom) => room.file.state?.phase === "over" ? { order: ranking(room.file.state), winners: room.file.state.winners } : null;

export function attachLv(io: Server, directory: string, options: Options = {}) {
  const store = new LvRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "lv", code));
  const life = tokenRoomLifecycle(io, "lv", store.rooms, directory, channel, { socketPrefix: "lv", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: LvRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.lvRoom === r) socket.emit(LV_EVENTS.update, r.snapshot(r.me(socket.data.lvToken))); }
    seen.set(r.code, r.waitKey() + "/" + r.slowKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey() + "/" + r.slowKey()) broadcast(r); }
      catch (error) { console.error("lv tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("lv cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 250);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.lvRoom as LvRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.lvToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.lvRoom = null; socket.data.lvToken = null; socket.data.lvPlayerId = null; broadcast(previous);
    };
    const attach = (r: LvRoom, token: string | null) => {
      if (socket.data.lvRoom === r && socket.data.lvToken === token) return;
      leave(); socket.data.lvRoom = r; socket.data.lvToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.lvPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(LV_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(LV_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("lv:leave", req => { if (socket.data.lvRoom?.code === req.code) leave(); return {}; });
    on(LV_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "lv", r.code)) fail("请从房间进入");
      const seated = socket.data.lvRoom === r ? r.me(socket.data.lvToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(LV_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.lvRoom !== r || socket.data.lvToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && !together(r.file.state, req.action) && (req.action as LvAction | undefined)?.type !== "TAKEOVER") fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as LvAction, partyOwnsRoom(io, "lv", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
