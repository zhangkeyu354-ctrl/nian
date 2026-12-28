import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { apply, coop, MAX, MODES, party, passLead, quit, replaceNav, setup, viewFor, waiting, type Mode, type Move, type State, type Team } from "../../../packages/landmarks/src/engine.ts";
import { deal } from "../../../packages/landmarks/src/deal.ts";
import { LD_EVENTS, type LdAction, type LdSettings, type LdSnapshot } from "../../../packages/landmarks/src/protocol.ts";
import { FINAL_MS, REVEAL_MS } from "../../../packages/landmarks/src/show.ts";
import { onEngineClose } from "./engine-close.ts";
import { cutName } from "./name.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 等的那个人断线满这么久，同伴可以替他，或者结束这局。 */
export const LD_OFFLINE_MS = 45_000;
/** 在线但想了这么久，同伴也可以替他。 */
export const LD_SLOW_MS = 180_000;

type Seat = { id: string; name: string; token: string; team: Team };
type LdFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: LdSettings; match: number; /** 下一局的向导，每队一个 */ navs: [string | null, string | null]; /** 这个房间玩过的地图和起始词 */ maps: string[]; words: string[] };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "ld:" + code;
const fail = (message: string): never => { throw Error(message); };
const cleanName = (v: unknown) => typeof v === "string" ? cutName(v.replace(/(?!\u200d)[\p{Cc}\p{Cf}]/gu, ""), 12) : "";
/** 大家一起商量时会同时点：标记位置、提犯规、拍板不看桌面版本，规则引擎自己会拦。拍板要对得上词，免得放错一步。 */
const together = (action: LdAction | undefined, s: State | null) => action?.type === "MARK" || action?.type === "OBJECT" || action?.type === "PLACE" && !!s?.clue && action.clue === s.clue;

export class LdRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  /** 终局演出到什么时候；派对房等演完再弹总结算 */
  showUntil = 0;
  private away = new Map<string, number>();
  /** 现在这一步从什么时候开始等。 */
  private since = { key: "", at: 0 };
  constructor(public file: LdFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { return this.file.state?.phase ?? "lobby"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && !!this.connections.get(p.id); }
  humansHere() { return this.file.players.some(p => this.live(p)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token) : undefined; }
  /** 下一局谁当向导：点过名的优先，不然是这队第一个人。 */
  nav(t: Team) { const f = this.file, list = f.settings.mode === "versus" ? f.players.filter(p => p.team === t) : t ? [] : f.players; return list.find(p => p.id === f.navs[t]) ?? list[0]; }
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
    if (this.playerCount >= MAX) fail("房间座位已满");
    const name = cleanName(raw) || fail("请填写昵称");
    return this.transact(() => {
      const seat: Seat = { id: randomBytes(12).toString("hex"), token: randomBytes(24).toString("hex"), name, team: this.file.players.filter(p => !p.team).length <= this.file.players.filter(p => p.team).length ? 0 : 1 };
      this.file.players.push(seat); this.file.hostId ??= seat.id; return { token: seat.token, playerId: seat.id };
    });
  }
  private play(seat: number, move: Move) { this.transact(() => apply(this.file.state ?? fail("请先开局"), seat, move)); if (this.phase === "over") this.showUntil = this.now() + REVEAL_MS + FINAL_MS; }
  private start() {
    const f = this.file, mode = f.settings.mode, versus = mode === "versus", n = f.players.length;
    if (n < MODES[mode].min) fail(versus ? "双队对抗至少要 4 个人" : "至少要 2 个人");
    if (versus && ([0, 1] as Team[]).some(t => f.players.filter(p => p.team === t).length < 2)) fail("每队至少要 2 个人");
    if (f.players.some(p => !this.live(p))) fail("请等所有玩家进入房间再开局");
    this.transact(() => {
      const d = deal(mode, f.maps, f.words, randomInt, f.settings.amuletMode), navs = (versus ? [0, 1] : [0]).map(t => f.players.indexOf(this.nav(t as Team)!));
      f.state = setup({ mode, map: d.map, words: d.words, teams: f.players.map(p => versus ? p.team : 0), navs, first: versus ? randomInt(2) as Team : 0, amuletMode: f.settings.amuletMode }); f.match++; this.showUntil = 0;
      f.maps = [...f.maps.filter(x => x !== d.mapId), d.mapId].slice(-120); f.words = [...f.words, ...d.words].slice(-240);
    });
  }
  /** 打完回到准备：向导换成同队的下一个人。 */
  private rotate() {
    const f = this.file, s = f.state!; s.navs.forEach((n, t) => { for (let k = 1; k <= f.players.length; k++) { const i = (n + k) % f.players.length; if (s.teams[i] === t) { f.navs[t as Team] = f.players[i].id; break; } } }); f.state = null;
  }
  command(id: string, action: LdAction, party_: boolean) {
    const f = this.file, isHost = id === (party_ ? this.partyHostId : f.hostId), seat = f.players.findIndex(p => p.id === id);
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = this.phase === "lobby", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    const setup_ = () => { if (!isHost || !lobby) fail("仅房主可以在开局前调整"); };
    switch (action.type) {
      case "START": if (!isHost || !lobby) fail("仅房主可以开局"); this.start(); return;
      case "RESTART":
        if (party_) fail("请回到房间开始下一局");
        if (!isHost || this.phase !== "over") fail("仅房主可以重开");
        this.transact(() => this.rotate()); return;
      case "SETTINGS": {
        setup_(); const settings = action.settings;
        if (!settings || typeof settings !== "object" || settings.mode === undefined && settings.amuletMode === undefined) fail("没有这种玩法");
        const mode = settings.mode === undefined ? f.settings.mode : settings.mode;
        if (typeof mode !== "string" || !Object.hasOwn(MODES, mode)) fail("没有这种玩法");
        if (settings.amuletMode !== undefined && (mode !== "versus" || settings.amuletMode !== "official" && settings.amuletMode !== "double-on-island")) fail("仅双队对抗可以调整护身符规则");
        // 离开双队对抗后清除变体；同一模式内保留，老存档缺省为官方规则。
        const amuletMode = settings.amuletMode ?? (f.settings.mode === "versus" ? f.settings.amuletMode : undefined) ?? "official";
        this.transact(() => { f.settings = mode === "versus" ? { mode, amuletMode } : { mode }; }); return;
      }
      case "NAV": { const p = target(); if (!lobby || !isHost && p.id !== id) fail("只能在开局前自己报名，或由房主指定"); this.transact(() => { f.navs[f.settings.mode === "versus" ? p.team : 0] = p.id; }); return; }
      case "TEAM": { const p = target(); if (!lobby || !isHost && p.id !== id) fail("只能换自己的队，或由房主调整"); if (action.team !== 0 && action.team !== 1) fail("没有这个队"); this.transact(() => { p.team = action.team; }); return; }
      case "SHUFFLE": setup_(); this.transact(() => { const l = f.players.map(p => ({ p, k: randomInt(1 << 30) })).sort((a, b) => a.k - b.k); l.forEach(({ p }, i) => { p.team = (i % 2) as Team; }); f.navs = [null, null]; }); return;
      case "KICK_OFFLINE":
        if (party_ || !isHost || !lobby || action.target === id) fail("只能在普通房准备阶段移出离线成员");
        if (this.live(target())) fail("该玩家已重新连接");
        this.leaveLobby(action.target); return;
      case "TRANSFER_HOST":
        if (party_ || !isHost || !lobby && this.phase !== "over") fail("只可在普通房候场或结算时转让房主");
        if (action.target === id || !this.live(target())) fail("只能转给在线的其他玩家");
        this.transact(() => { f.hostId = action.target; }); return;
      case "QUIT": if (!f.state || this.phase === "over") fail("现在没有进行中的对局"); if (!isHost && !this.stuck()) fail("只有房主能提前结束，或者等对方超时"); this.transact(() => quit(f.state!)); this.showUntil = this.now() + 4000; return;
      case "TAKE_MAP": case "PASS_LEAD": {
        const s = f.state ?? fail("请先开局"); if (!this.stuck()) fail("对方刚操作过，再等一会儿"); if (s.teams[seat] !== s.turn) fail("要由同队的人来换");
        if (action.type === "TAKE_MAP") { if (waiting(s)[0] !== s.navs[s.turn]) fail("现在不是在等向导"); this.transact(() => replaceNav(f.state!, seat)); }
        else { if (waiting(s)[0] === s.navs[s.turn]) fail("现在不是在等人拍板"); if (party(s, s.turn).length < 2) fail("只有对方能拍板，请等对方回来"); this.transact(() => passLead(f.state!)); } return;
      }
      default: this.play(seat, action);
    }
  }
  leaveLobby(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); f.navs = f.navs.map(x => x === id ? null : x) as LdFile["navs"]; if (f.hostId === id) f.hostId = f.players[0]?.id ?? null; }); }
  /** 现在这一步等了多久。别人标记位置不算动静，免得一直重新计时。 */
  private idleSince() {
    const s = this.file.state, key = s ? [this.file.match, s.steps.length, s.phase, s.clue, s.objection, waiting(s)[0]].join(":") : "";
    if (this.since.key !== key) this.since = { key, at: this.now() };
    return this.since.at;
  }
  private trackAway() { for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (!this.away.has(p.id)) this.away.set(p.id, this.now()); }
  private wait(): LdSnapshot["wait"] {
    const s = this.file.state, seat = s ? waiting(s)[0] : undefined; if (!s || seat === undefined) return null; this.trackAway();
    const p = this.file.players[seat], offline = !this.live(p), end = offline ? (this.away.get(p.id) ?? this.now()) + LD_OFFLINE_MS : this.idleSince() + LD_SLOW_MS;
    return { seat, offline, seconds: Math.max(0, Math.ceil((end - this.now()) / 1000)) };
  }
  private stuck() { return this.wait()?.seconds === 0; }
  /** 等待状态变了才重新发给大家：每秒的数字由前端自己数。 */
  waitKey() { const w = this.wait(); return w ? [w.seat, w.offline, w.seconds === 0].join() : ""; }
  snapshot(p?: Seat): LdSnapshot {
    const f = this.file, s = f.state, versus = s ? !coop(s) : f.settings.mode === "versus", next = ([0, 1] as Team[]).map(t => this.nav(t)?.id);
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), team: s ? s.teams[i] : versus ? x.team : 0, nav: s ? s.navs.includes(i) : next.includes(x.id) })),
      view: s ? viewFor(s, f.players.findIndex(x => x.id === p?.id)) : null, wait: this.wait(),
    };
  }
}

export class LdRooms {
  readonly rooms = new Map<string, LdRoom>();
  onPartyHostChanged?: (room: LdRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as LdFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) this.rooms.set(data.code, new LdRoom(data, directory, now));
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
    const now = this.now(), room = new LdRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { mode: "easy" }, match: 0, navs: [null, null], maps: [], words: [] }, this.directory, this.now);
    room.save(); this.rooms.set(code, room); if (intent) this.intents.set(intent, { code, at: now });
    return room;
  }
  createParty(names: string[], hostIndex: number) {
    const room = this.create();
    try {
      const seats = names.map(n => room.claim(n));
      room.file.hostId = seats[hostIndex]?.playerId ?? seats[0]?.playerId ?? null; room.save();
      return { code: room.code, seats, tokens: seats.map(p => p.token) };
    } catch (error) { this.drop(room.code); throw error; }
  }
  joinParty(code: string, name: string) { const room = this.get(code); return room?.phase === "lobby" && room.playerCount < MAX ? room.claim(name) : null; }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
export function attachLd(io: Server, directory: string, options: Options = {}) {
  const store = new LdRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "ld", code));
  const life = tokenRoomLifecycle(io, "ld", store.rooms, directory, channel, { socketPrefix: "ld", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: LdRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.ldRoom === r) socket.emit(LD_EVENTS.update, r.snapshot(r.me(socket.data.ldToken))); }
    seen.set(r.code, r.waitKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey()) broadcast(r); }
      catch (error) { console.error("ld wait", error instanceof Error ? error.message : "wait failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("ld cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 1000);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.ldRoom as LdRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.ldToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.ldRoom = null; socket.data.ldToken = null; socket.data.ldPlayerId = null; broadcast(previous);
    };
    const attach = (r: LdRoom, token: string | null) => {
      if (socket.data.ldRoom === r && socket.data.ldToken === token) return;
      leave(); socket.data.ldRoom = r; socket.data.ldToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.ldPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(LD_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(LD_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("ld:leave", req => { if (socket.data.ldRoom?.code === req.code) leave(); return {}; });
    on(LD_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "ld", r.code)) fail("请从房间进入");
      const seated = socket.data.ldRoom === r ? r.me(socket.data.ldToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(LD_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.ldRoom !== r || socket.data.ldToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && !together(req.action as LdAction | undefined, r.file.state)) fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as LdAction, partyOwnsRoom(io, "ld", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
