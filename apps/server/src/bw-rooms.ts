import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { DEFAULT, MAX, problem, settings, type Settings } from "../../../packages/millions/src/data.ts";
import { actors, advance, setup, viewFor, type Move, type State, type View } from "../../../packages/millions/src/engine.ts";
import { botMove, newMind, observe, remember, type Mind } from "../../../packages/millions/src/bot.ts";
import { OFFLINE_MS, PACE, type Phase } from "../../../packages/millions/src/pace.ts";
import { BW_EVENTS, type BwAction, type BwSnapshot } from "../../../packages/millions/src/protocol.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";


const PING_MS = 3000;
const rand = () => randomInt(0x100000000) / 0x100000000;
const speed = process.env.NODE_ENV === "test" ? Math.max(1, Number(process.env.BW_FAST) || 1) : 1;
/** 看图脚本用：电脑坐着不动 */
const QUIET = process.env.BW_QUIET_BOTS === "1";
/** 电脑想多久再动 */
const BOT_MS: Partial<Record<Phase, number>> = { choose: 700, say: 1900, talk: 1500, vote: 700, name: 2200, steal: 2200, tally: 500 };
type Seat = { id: string; name: string; token: string; bot?: true };
type BwFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: Settings; match: number; left: number | null; /** 表决打断谈判时，记住谈判还剩多久 */ kept: number | null };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "bw:" + code;
const fail = (message: string): never => { throw Error(message); };
const clean = (v: unknown, n: number) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, n).join("") : "";
const cleanName = (v: unknown) => clean(v, 12);
export class BwRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  /** 画面变了就叫它，由外面发给每个人 */
  onChange: () => void = () => {};
  private away = new Map<string, number>();

  private since: number | null = null;
  private botAt = 0;
  private awayKey = "";
  /** 每个座位的电脑记得什么。只放在内存里，重启后从头记 */
  private minds: Mind[] = [];
  constructor(public file: BwFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { const s = this.file.state; return !s ? "lobby" : s.phase === "over" ? "over" : "play"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["小月", "阿哲", "糯米", "大树", "可乐", "豆包","泡芙", "汤圆", "丸子", "芝麻", "橘子", "栗子"], used = this.file.players.map(p => p.name);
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

  private think(i: number, v: View) { return this.minds[i] = observe(this.minds[i] ?? newMind(), v, rand); }
  private clockFor(s: State) { const t = s.phase === "talk" ? s.rules.talk * 1000 : PACE[s.phase]; return t ? t / speed : null; }
  private step(i: number, m: Move | null) {
    const f = this.file, old = f.state!, left = this.remaining();
    this.transact(() => {
      const s = f.state = advance(old, i, m, rand); if (s.step === old.step) { f.left = left; return; }
      const back = s.phase === "talk" && old.phase === "vote"; f.left = back ? f.kept : this.clockFor(s); f.kept = s.phase === "vote" ? left : null;
    });
    this.since = this.now(); if (m === null || this.file.state!.step !== old.step) this.botAt = this.now() + this.delay();
  }
  private delay() { return (BOT_MS[this.file.state?.phase ?? "talk"] ?? 1000) / speed; }
  private remaining() { const t = this.file.left; return t === null ? null : Math.max(0, t - (this.since === null ? 0 : this.now() - this.since)); }
  stop() { this.file.left = this.remaining(); this.since = null; }
  private start() { const f = this.file; f.state = setup(f.settings, this.playerCount, rand, randomInt(this.playerCount)); f.match++; f.left = this.clockFor(f.state); f.kept = null; }
  command(id: string, action: BwAction, party: boolean): object {
    const f = this.file, hostId = party ? this.partyHostId : f.hostId, isHost = id === hostId, seat = f.players.findIndex(p => p.id === id), s = f.state;
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = !s, over = s?.phase === "over", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    // 看结果时房主掉线了，别让一桌人干等
    const lead = isHost || over && !this.live(f.players.find(p => p.id === hostId));
    switch (action.type) {

      case "START": {
        if (!lead || !lobby && (!over || party)) fail("仅房主可以开局");
        const why = problem(f.settings, this.playerCount); if (why) fail(why);
        this.minds = []; this.transact(() => this.start()); this.since = this.now(); this.botAt = this.now() + this.delay(); break;
      }
      case "LOBBY": if (party) fail("请回到房间开始下一局"); if (!lead || !over) fail("等房主决定下一步"); this.transact(() => { f.state = null; }); break;
      case "SETTINGS": if (!isHost || !lobby) fail("仅房主可以调整"); this.transact(()=>{f.settings=settings(action.settings, f.settings)}); break;
      case "ADD_BOT": if (!isHost || !lobby) fail("只有房主可以在开局前加电脑"); if (this.playerCount >= MAX) fail("房间座位已满"); this.transact(() => this.newBot()); break;
      case "REMOVE_BOT": if (!isHost || !lobby) fail("开局后不能移出电脑"); if (!target().bot) fail("这个座位不是电脑"); this.remove(action.target); break;
      case "KICK_OFFLINE": if (party || !isHost || !lobby || action.target === id) fail("只能在普通房准备阶段移出离线成员"); if (this.live(target())) fail("该玩家已重新连接"); this.remove(action.target); break;
      case "TRANSFER_HOST": if (party || !isHost || !lobby && !over) fail("只可在普通房候场或结算时转让房主"); if (action.target === id || target().bot || !this.live(target())) fail("只能转给在线的其他玩家"); this.transact(() => { f.hostId = action.target; }); break;

      default:
        if (!s || over || seat < 0) fail("当前不能这样操作");
        if (!actors(s!).includes(seat)) fail("现在不用你操作");
        if (this.remaining() === 0) { this.tick(); fail("时间到了"); }
        this.step(seat, action);
    }
    this.onChange(); return {};
  }
  private remove(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); if (f.hostId === id) f.hostId = f.players.find(p => !p.bot)?.id ?? null; }); }
  leaveLobby(id: string) { this.remove(id); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() {
    const empty = !this.humansHere();
    for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now());
  }
  /** 这个座位现在由电脑打 */
  private plays(i: number) { const p = this.file.players[i]; return !!p.bot && !QUIET || !p.bot && !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= OFFLINE_MS; }

  /** 返回画面要不要重发 */
  tick() {
    this.trackAway();
    const f = this.file, s = f.state, now = this.now(), key = f.players.map((p, i) => [this.live(p), this.plays(i)].join()).join("|"), changed = key !== this.awayKey;
    this.awayKey = key;
    if (!s || s.over && s.phase === "over") return changed;
    if (!this.humansHere()) { if (this.since !== null) { this.stop(); this.save(); } return changed; }
    if (this.since === null) { this.since = now; this.botAt = now + this.delay(); }
    if (this.remaining() === 0) { this.step(-1, null); return true; }
    if (now >= this.botAt) {
      const list = actors(s).filter(j => this.plays(j)), from = list.length ? randomInt(list.length) : 0;
      // 谈判时随机挑一个电脑开口，没话说就轮到下一个
      for (let k = 0; k < list.length; k++) {
        const i = list[(from + k) % list.length], v = viewFor(s, i), m = botMove(v, i, this.think(i, v), rand); if (!m) continue;
        this.step(i, m); this.minds[i] = remember(this.minds[i], m, v); this.botAt = now + this.delay() * (.6 + rand() * .8); return true;
      }
      this.botAt = now + this.delay();
    }
    return changed;
  }
  snapshot(p?: Seat): BwSnapshot {
    const f = this.file, me = p ? f.players.indexOf(p) : -1;
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings, problem: f.state ? "" : problem(f.settings, this.playerCount),
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), bot: x.bot, auto: !x.bot && this.plays(i) })),
      view: f.state ? viewFor(f.state, me) : null, left: this.remaining(), waiting: !!f.state && !f.state.over && this.since === null,
    };
  }
}
export class BwRooms {
  readonly rooms = new Map<string, BwRoom>();
  onPartyHostChanged?: (room: BwRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as BwFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) { data.left ??= null; data.kept ??= null; data.settings = { ...DEFAULT, ...data.settings }; this.rooms.set(data.code, new BwRoom(data, directory, now)); }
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
    const now = this.now(), room = new BwRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...DEFAULT }, match: 0, left: null, kept: null }, this.directory, this.now);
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
  joinParty(code: string, name: string) { const room = this.get(code); return room && !room.file.state && room.playerCount < MAX ? room.claim(name) : null; }
  drop(code: string) { this.rooms.get(code)?.stop(); if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}

export function bwResult(room: BwRoom) {
  const s = room.file.state; if (!s?.over || s.phase !== "over") return null;
  const { winners } = s.over;
  return { winners, ranking: s.cash.map((_, p) => p).sort((a, b) => Number(winners.includes(b)) - Number(winners.includes(a)) || s.cash[b] - s.cash[a]) };
}
export function attachBw(io: Server, directory: string, options: Options = {}) {
  const store = new BwRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "bw", code));
  const life = tokenRoomLifecycle(io, "bw", store.rooms, directory, channel, { socketPrefix: "bw", remove: r => store.drop(r.code) });
  const broadcast = (r: BwRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.bwRoom === r) socket.emit(BW_EVENTS.update, r.snapshot(r.me(socket.data.bwToken))); }
  };
  store.onPartyHostChanged = broadcast;
  const safe = (fn: () => void) => { try { fn(); } catch (error) { console.error("bw tick", error instanceof Error ? error.message : "tick failed"); } };
  let nextPrune = 0, nextPing = 0;
  const loop = setInterval(() => {
    const now = Date.now(), ping = now >= nextPing; if (ping) nextPing = now + PING_MS - 200;
    for (const r of store.rooms.values()) safe(() => { r.onChange = () => broadcast(r); if (r.tick()) broadcast(r); if (ping && r.humansHere()) for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const s = io.sockets.sockets.get(id); if (s?.data.bwPlayerId) s.emit(BW_EVENTS.ping, { t: performance.now(), rtt: 0 }); } });
    if (now >= nextPrune) { nextPrune = now + 60_000; safe(() => store.prune()); }
  }, Math.max(10,100/speed));
  loop.unref(); onEngineClose(io, () => { clearInterval(loop); for (const r of store.rooms.values()) safe(() => { r.stop(); if (r.phase === "play") r.save(); }); });
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.bwRoom as BwRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.bwToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.bwRoom = null; socket.data.bwToken = null; socket.data.bwPlayerId = null; previous.tick(); broadcast(previous);
    };
    const attach = (r: BwRoom, token: string | null) => {
      if (socket.data.bwRoom === r && socket.data.bwToken === token) return;
      leave(); socket.data.bwRoom = r; socket.data.bwToken = token; socket.data.bwPing = 0; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.bwPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); r.onChange = () => broadcast(r); r.tick(); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(BW_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(BW_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("bw:leave", req => { if (socket.data.bwRoom?.code === req.code) leave(); return {}; });
    on(BW_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "bw", r.code)) fail("请从房间进入");
      const seated = socket.data.bwRoom === r ? r.me(socket.data.bwToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(BW_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.bwRoom !== r || socket.data.bwToken !== p.token) fail("请先重新确认座位");
      // 局里只看是不是同一步：谈判、选身份、看结果都是大家同时点的。候场改选项也常碰上有人进来，都不算过期
      const a = req.action as { type?: string } | undefined, type = a?.type ?? "", s = r.file.state;
      const fresh = !s || r.phase === "over" ? req.version === r.file.version || type === "SETTINGS" || type === "START" : req.step === s.step;
      if (!fresh) fail("桌面已更新，请再点一次");
      r.onChange = () => broadcast(r); r.command(p.id, req.action as BwAction, partyOwnsRoom(io, "bw", r.code)); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
