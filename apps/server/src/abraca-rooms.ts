/** 出包魔法师（ab）和续作（aw）的房间：规则由传进来的 Rules 决定，这里只管座位、计时、电脑和存档。 */
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import type { Rules } from "../../../packages/abraca/src/rules.ts";
import { CLOCKS, SAYINGS, type Base, type RoomAction, type RoomSnapshot, type RoomWait } from "../../../packages/abraca/src/protocol.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 电脑动手前想一下，让真人看清桌面（演出时间另算） */
export const BOT_MS = 900;
/** 真人断线这么久还没回来，就替他走一步稳妥的；回来就停 */
export const OFFLINE_MS = 40_000;
/** 每轮结算没人点继续，到点自动进下一轮 */
export const REVIEW_MS = 45_000;
/** 普通房房主断线这么久，换在线的人当房主 */
export const HOST_MS = 45_000;
/** 最后的演出放完，派对房才弹总结算 */
export const SHOW_MS = 11_000;

type AnyRules = Rules<any, any, any, any>;
type Move = { type: string } & Record<string, unknown>;
type Seat = { id: string; name: string; token: string; bot?: true };
type Settings = Base & Record<string, unknown>;
type RoomFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: unknown; settings: Settings; match: number };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const BOTS = ["阿拉", "卡达", "布拉", "芝麻", "咕噜", "嘛咪"];
const fail = (message: string): never => { throw Error(message); };
const cleanName = (v: unknown) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, 12).join("") : "";

export class AbracaRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  private since = { key: "", at: 0 };
  /** 打完的时刻；重启后为 0，直接算演完 */
  private overAt = 0;
  constructor(public file: RoomFile, readonly rules: AnyRules, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { return this.file.state ? this.rules.phase(this.file.state) : "lobby"; }
  get playerCount() { return this.file.players.length; }
  get settled() { return this.phase === "over" && this.now() - this.overAt >= SHOW_MS; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" && token ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  save() {
    const f = this.file, target = join(this.directory, f.code + ".json");
    f.updatedAt = this.now(); mkdirSync(this.directory, { recursive: true });
    try { writeFileSync(target + ".tmp", JSON.stringify(f), { mode: 0o600 }); renameSync(target + ".tmp", target); }
    catch { rmSync(target + ".tmp", { force: true }); fail("保存房间失败，请重试"); }
  }
  transact<T>(change: () => T): T {
    const old = structuredClone(this.file), before = this.phase;
    try { const result = change(); this.file.version++; this.save(); if (before !== "over" && this.phase === "over") this.overAt = this.now(); return result; }
    catch (error) { this.file = old; throw error; }
  }
  claim(raw: unknown, party = false) {
    if (this.file.state) fail("这一局已经开始，等下一局再加入");
    if (this.playerCount >= this.rules.max) fail("房间座位已满");
    const name = cleanName(raw) || fail("请填写昵称");
    if (!party && this.file.players.some(p => p.name === name)) fail("这个昵称有人用了，换一个吧");
    return this.transact(() => {
      const seat: Seat = { id: randomBytes(12).toString("hex"), token: randomBytes(24).toString("hex"), name };
      this.file.players.push(seat); this.file.hostId ??= seat.id; return { token: seat.token, playerId: seat.id };
    });
  }
  private newBot() {
    const used = this.file.players.map(p => p.name), name = "电脑·" + (BOTS.find(n => !used.includes("电脑·" + n)) ?? BOTS[0]);
    this.file.players.push({ id: "bot-" + randomBytes(10).toString("hex"), token: randomBytes(24).toString("hex"), name, bot: true });
  }
  addBots(n: number) { for (let i = 0; i < n && this.playerCount < this.rules.max; i++) this.transact(() => this.newBot()); }
  settings(raw: unknown) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) fail("开局选项无效");
    const f = this.file, r = raw as Record<string, unknown>, next = { ...f.settings, ...this.rules.options(r, f.settings) } as Settings;
    if (r.clock !== undefined) { if (!CLOCKS.includes(r.clock as 0)) fail("开局选项无效"); next.clock = r.clock as number; }
    if (r.starterId !== undefined) { if (r.starterId !== null && !f.players.some(p => p.id === r.starterId)) fail("先手只能选在座的玩家"); next.starterId = r.starterId as string | null; }
    this.transact(() => { f.settings = next; });
  }
  play(seat: number, move: Move) { if (!this.file.state) fail("还没开局"); this.transact(() => this.rules.apply(this.file.state, seat, move, randomInt)); }
  command(id: string, action: RoomAction<Move, object>, party: boolean) {
    const f = this.file, isHost = id === (party ? this.partyHostId ?? f.hostId : f.hostId), seat = f.players.findIndex(p => p.id === id), lobby = !f.state;
    if (!action || typeof action !== "object" || typeof action.type !== "string") fail("请求格式错误");
    const target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("这位玩家已经离开");
    switch (action.type) {
      case "START": {
        if (!isHost || !lobby) fail("只有房主可以开局");
        if (f.players.length < this.rules.min) fail(`至少 ${this.rules.min} 人才能开局，可以加电脑`);
        if (f.players.some(p => !this.live(p))) fail("有人掉线了，等他回来或者先请他离开");
        this.transact(() => { const at = f.players.findIndex(p => p.id === f.settings.starterId); f.state = this.rules.setup(f.players.length, f.settings, at >= 0 ? at : randomInt(f.players.length), randomInt); f.match++; });
        return;
      }
      case "RESTART":
        if (party) fail("请回到房间开始下一局"); if (!isHost || this.phase !== "over") fail("只有房主可以再开一局");
        this.transact(() => { f.state = null; }); return;
      case "ADD_BOT":
        if (!isHost || !lobby) fail("只有房主可以在开局前加电脑"); if (this.playerCount >= this.rules.max) fail("房间座位已满");
        this.transact(() => this.newBot()); return;
      case "REMOVE_BOT":
        if (!isHost || !lobby) fail("开局后不能移走电脑"); if (!target().bot) fail("这个座位不是电脑");
        this.remove(target().id); return;
      case "KICK":
        if (party || !isHost || !lobby || target().id === id || target().bot) fail("只能在开局前请人离开");
        this.remove(target().id); return;
      case "TRANSFER_HOST":
        if (party || !isHost) fail("只有房主可以转让"); if (target().id === id || target().bot || !this.live(target())) fail("只能转给在线的其他玩家");
        this.transact(() => { f.hostId = target().id; }); return;
      case "SETTINGS": if (!isHost || !lobby) fail("只有房主能在开局前改"); this.settings((action as { settings?: unknown }).settings); return;
      default: if (seat < 0) fail("请先入座"); this.play(seat, action as Move);
    }
  }
  remove(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); if (f.settings.starterId === id) f.settings.starterId = null; if (f.hostId === id) f.hostId = f.players.find(p => !p.bot)?.id ?? null; }); this.connections.delete(id); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() { const empty = !this.humansHere(); for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now()); }
  /** 这一步从什么时候开始等；结算页整页算一步 */
  private started() {
    const s = this.file.state, key = this.file.match + ":" + (this.phase === "review" ? "r" + this.rules.round(s) : this.file.version);
    if (this.since.key !== key) this.since = { key, at: this.now() };
    return this.since.at;
  }
  private wait(): RoomWait | null {
    const s = this.file.state; if (!s || this.phase === "over") return null; const list = this.rules.waiting(s), start = this.started();
    if (this.phase === "review") return { kind: "review", seat: list[0] ?? 0, until: start + REVIEW_MS };
    const seat = list[0]!, p = this.file.players[seat]; if (!p || p.bot) return null;
    const clock = this.file.settings.clock ? start + this.rules.beat(s) + this.file.settings.clock * 1000 : Infinity;
    const gone = this.live(p) ? Infinity : Math.max((this.away.get(p.id) ?? this.now()) + OFFLINE_MS, start + this.rules.beat(s) + 3000);
    return gone < clock ? { kind: "offline", seat, until: gone } : clock < Infinity ? { kind: "turn", seat, until: clock } : null;
  }
  /** 定时推进：电脑、超时、断线、结算页自动继续、房主换人。返回画面有没有变。 */
  tick(think = BOT_MS) {
    const s = this.file.state, now = this.now(); this.trackAway();
    const host = this.file.players.find(p => p.id === this.file.hostId);
    if (!this.partyHostId && host && !this.live(host) && now - (this.away.get(host.id) ?? now) >= HOST_MS) {
      const next = this.file.players.find(p => !p.bot && this.live(p)); if (next) { this.transact(() => { this.file.hostId = next.id; }); return true; }
    }
    if (!s || this.phase === "over") return false;
    if (!this.humansHere()) { this.since = { key: "", at: 0 }; return false; }
    const start = this.started(), list = this.rules.waiting(s), w = this.wait();
    if (this.phase === "review") {
      const due = list.filter(i => this.file.players[i]!.bot || now >= w!.until); if (!due.length) return false;
      const round = this.rules.round(s); for (const i of due) if (this.phase === "review" && this.rules.round(this.file.state) === round) this.play(i, { type: "READY" });
      return true;
    }
    const seat = list[0]!;
    if (this.file.players[seat]!.bot) { if (now < start + this.rules.beat(s) + think) return false; this.play(seat, this.rules.bot(s, seat, randomInt)); return true; }
    if (!w || now < w.until) return false;
    this.play(seat, this.rules.idle(s, seat, randomInt)); return true;
  }
  waitKey() { const w = this.wait(); return w ? w.kind + w.seat + ":" + w.until : ""; }
  snapshot(p?: Seat): RoomSnapshot<unknown, object> {
    const f = this.file, me = p ? f.players.findIndex(x => x.id === p.id) : -1; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings,
      players: f.players.map(x => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}) })),
      view: f.state ? this.rules.view(f.state, me) : null, wait: this.humansHere() ? this.wait() : null, now: this.now(),
    };
  }
}

export class AbracaRooms {
  readonly rooms = new Map<string, AbracaRoom>();
  onPartyHostChanged?: (room: AbracaRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly rules: AnyRules, readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly busy: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as RoomFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) this.rooms.set(data.code, new AbracaRoom(data, rules, directory, now));
      } catch { /* 坏文件跳过，不影响其他房间 */ }
    }
    this.prune();
  }
  get(code: unknown) { return typeof code === "string" ? this.rooms.get(code.toUpperCase()) : undefined; }
  setPartyHost(code: string, id: string | null) { const room = this.get(code); if (!room || room.partyHostId === id) return; room.partyHostId = id; this.onPartyHostChanged?.(room); }
  prune() {
    const now = this.now();
    for (const [k, v] of this.intents) if (now - v.at > 600_000 || !this.get(v.code)) this.intents.delete(k);
    for (const [code, room] of this.rooms) if (!room.connections.size && now - room.file.updatedAt > this.idleMs && !this.busy(code)) this.drop(code);
  }
  create(requestId?: unknown) {
    const intent = typeof requestId === "string" && /^[a-f0-9]{32}$/.test(requestId) ? requestId : null, old = intent && this.intents.get(intent);
    if (old && this.get(old.code)) return this.get(old.code)!;
    if (this.rooms.size >= this.maxRooms) {
      // 满了就腾出没人连着、10 分钟没动过的旧房，最久没动的先走
      this.prune(); const now = this.now(), idle = [...this.rooms.values()].filter(r => !r.connections.size && now - r.file.updatedAt >= 600_000 && !this.busy(r.code)).sort((a, b) => a.file.updatedAt - b.file.updatedAt);
      for (const r of idle) { if (this.rooms.size < this.maxRooms) break; this.drop(r.code); }
    }
    if (this.rooms.size >= this.maxRooms) fail("房间已满，请稍后再试");
    let code: string; do code = Array.from({ length: 4 }, () => CHARS[randomInt(CHARS.length)]).join(""); while (this.rooms.has(code));
    const now = this.now(), room = new AbracaRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...this.rules.defaults, clock: 60, starterId: null }, match: 0 }, this.rules, this.directory, this.now);
    room.save(); this.rooms.set(code, room); if (intent) this.intents.set(intent, { code, at: now });
    return room;
  }
  createParty(names: string[], hostIndex: number, bots = 0, settings?: unknown) {
    const room = this.create();
    try {
      const seats = names.map(n => room.claim(n, true)); room.addBots(bots);
      room.file.hostId = seats[hostIndex]?.playerId ?? seats[0]?.playerId ?? null; room.save();
      if (settings && typeof settings === "object") room.settings({ ...settings, starterId: null });
      return { code: room.code, seats };
    } catch (error) { this.drop(room.code); throw error; }
  }
  joinParty(code: string, name: string) { const room = this.get(code); return room && !room.file.state && room.playerCount < this.rules.max ? room.claim(name, true) : null; }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}

export function attachAbraca(io: Server, rules: AnyRules, directory: string, options: Options = {}) {
  const game = rules.game, channel = (code: string) => game + ":" + code, R = game + "Room", T = game + "Token", P = game + "PlayerId";
  const store = new AbracaRooms(rules, directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, game, code));
  const life = tokenRoomLifecycle(io, game, store.rooms, directory, channel, { socketPrefix: game, remove: r => store.drop(r.code) });
  const seen = new Map<string, string>(), said = new Map<string, number>();
  const broadcast = (r: AbracaRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data[R] === r) socket.emit(game + ":update", r.snapshot(r.me(socket.data[T]))); }
    seen.set(r.code, r.waitKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey()) broadcast(r); }
      catch (error) { console.error(game + " tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) { nextPrune = Date.now() + 60_000; said.clear(); try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error(game + " cleanup", error instanceof Error ? error.message : "failed"); } }
  }, 250);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const old = socket.data[R] as AbracaRoom | undefined; if (!old) return;
      const id = old.me(socket.data[T])?.id;
      if (id) { const n = old.connections.get(id) ?? 0; if (n <= 1) old.connections.delete(id); else old.connections.set(id, n - 1); }
      socket.leave(channel(old.code)); socket.data[R] = socket.data[T] = socket.data[P] = null; broadcast(old);
    };
    const attach = (r: AbracaRoom, token: string | null) => {
      if (socket.data[R] === r && socket.data[T] === token) return;
      leave(); socket.data[R] = r; socket.data[T] = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data[P] = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(game + ":" + event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on("create", req => ({ code: store.create(req.requestId).code }));
    on("join", req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("leave", req => { if (socket.data[R]?.code === req.code) leave(); return {}; });
    on("claim", req => {
      const r = find(req.code); if (partyOwnsRoom(io, game, r.code)) fail("请从房间进入");
      const seated = socket.data[R] === r ? r.me(socket.data[T]) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on("act", req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位"), action = req.action as RoomAction<Move, object>;
      if (socket.data[R] !== r || socket.data[T] !== p.token) fail("请先重新确认座位");
      // 几个人同时点「继续」时版本会变，不能算过期
      if (req.version !== r.file.version && action?.type !== "READY") fail("桌面已更新，请再点一次");
      r.command(p.id, action, partyOwnsRoom(io, game, r.code)); broadcast(r); return {};
    });
    // 桌上起哄的短句：只转发编号，不进存档
    on("say", req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位"), now = Date.now();
      if (socket.data[R] !== r || !Number.isInteger(req.k) || (req.k as number) < 0 || (req.k as number) >= SAYINGS.length) fail("请求格式错误");
      if (now - (said.get(p.id) ?? 0) < 1200) fail("说得太快了"); said.set(p.id, now);
      io.to(channel(r.code)).emit(game + ":say", { seat: r.file.players.indexOf(p), k: req.k }); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
