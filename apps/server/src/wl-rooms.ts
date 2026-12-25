import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { apply, MAX, MIN, setup, viewFor, waiting, type Move, type State } from "../../../packages/woodland/src/engine.ts";
import { botMove, safeMove } from "../../../packages/woodland/src/bot.ts";
import { WL_DEFAULT, WL_EVENTS, beat, setupOf, type WlAction, type WlSettings, type WlSnapshot, type Pace } from "../../../packages/woodland/src/protocol.ts";
import { afterEmpty } from "./empty-table.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 电脑每一步之间停一下，让真人看清它做了什么。 */
export const WL_BOT_MS = 900;
/** 验收脚本用：把电脑和动画一起调快，正式环境不设。 */
const PACE = Number(process.env.WL_PACE) || 1;
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const WL_OFFLINE_MS = 45_000;
/** 每一步给多少秒。到点按最稳妥的走：能拿牌就拿牌，问到的事略过。 */
export const WL_LIMIT = { turn: 90, ask: 75 } as const;
const RATE: Record<Pace, number> = { slow: 1.7, normal: 1, fast: .65 };

type Seat = { id: string; name: string; token: string; bot?: true };
type WlFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: WlSettings; match: number };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "wl:" + code;
const fail = (message: string): never => { throw Error(message); };
const cleanName = (v: unknown) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, 12).join("") : "";
/** 只有开局前改选项才核对版本。局里别人随时在动，能不能做由引擎判断。 */
const strict = (action: unknown) => ["START", "SETTINGS"].includes((action as WlAction | undefined)?.type ?? "");

export class WlRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  /** 现在这一步从什么时候开始、到什么时候为止。 */
  private step = { key: "", from: 0, until: 0, total: 0 };
  /** 每个人什么时候会自己动：电脑和代打。 */
  private think = new Map<string, number>();
  /** 演到哪件事、什么时候演完。 */
  private shown = { match: -1, seq: 0, until: 0 };
  private empty = false;
  constructor(public file: WlFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { return this.file.state?.step ?? "lobby"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["守林人", "采菇人", "观鸟客", "老护林员", "猫头鹰"], used = this.file.players.map(p => p.name);
    const name = "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]);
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
    if (this.phase !== "lobby") fail("本局已开始，请等待下一局");
    if (this.playerCount >= MAX) fail("房间座位已满");
    const name = cleanName(raw) || fail("请填写昵称");
    return this.transact(() => {
      const seat: Seat = { id: randomBytes(12).toString("hex"), token: randomBytes(24).toString("hex"), name };
      this.file.players.push(seat); this.file.hostId ??= seat.id; return { token: seat.token, playerId: seat.id };
    });
  }
  private play(seat: number, move: Move) {
    if (!this.file.state) fail("请先开局");
    this.transact(() => apply(this.file.state!, seat, move, randomInt));
  }
  command(id: string, action: WlAction, party: boolean) {
    const f = this.file, isHost = id === (party ? this.partyHostId : f.hostId), seat = f.players.findIndex(p => p.id === id);
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = this.phase === "lobby", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    switch (action.type) {
      case "START":
        if (!isHost || !lobby) fail("仅房主可以开局");
        if (f.players.length < MIN) fail(`至少要 ${MIN} 个人，可以加电脑`);
        if (f.players.some(p => !this.live(p))) fail("请等所有玩家进入房间再开局");
        this.transact(() => { const at = f.players.findIndex(p => p.id === f.settings.starterId); f.state = setup(f.players.length, randomInt, at >= 0 ? at : randomInt(f.players.length), setupOf(f.settings)); f.match++; });
        return;
      case "RESTART":
        if (party) fail("请回到房间开始下一局");
        if (!isHost || this.phase !== "over") fail("仅房主可以重开");
        this.transact(() => { f.state = null; }); return;
      case "ADD_BOT":
        if (!isHost || !lobby) fail("只有房主可以在开局前加电脑");
        if (this.playerCount >= MAX) fail("房间座位已满");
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
        if (raw.pace !== undefined) { if (!Object.hasOwn(RATE, raw.pace)) fail("没有这个节奏"); next.pace = raw.pace; }
        if (raw.starterId !== undefined) { if (raw.starterId !== null && !f.players.some(p => p.id === raw.starterId)) fail("先手只能选在座的玩家"); next.starterId = raw.starterId; }
        for (const k of ["alpine", "edge", "caves"] as const) if (raw[k] !== undefined) { if (typeof raw[k] !== "boolean") fail("开局选项无效"); next[k] = raw[k]!; }
        if (raw.rare !== undefined) { if (!["off", "mix", "deal"].includes(raw.rare)) fail("开局选项无效"); next.rare = raw.rare; }
        this.transact(() => { f.settings = next; }); return;
      }
      default:
        this.play(seat, action);
    }
  }
  private remove(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); if (f.settings.starterId === id) f.settings.starterId = null; if (f.hostId === id) f.hostId = f.players.find(p => !p.bot)?.id ?? null; }); }
  leaveLobby(id: string) { this.remove(id); }
  private seconds(at: number) { return Math.max(0, Math.ceil((at - this.now()) / 1000)); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() {
    const empty = !this.humansHere();
    for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now());
  }
  private auto(i: number) { const p = this.file.players[i]; return !!p.bot || !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= WL_OFFLINE_MS; }
  /** 对一下表：新发生的事要演多久，这一步从什么时候开始数。 */
  private clock() {
    const s = this.file.state, now = this.now(); if (!s || s.step === "over") { this.step = { key: "", from: 0, until: 0, total: 0 }; return; }
    // 刚重启时旧事不重演
    if (this.shown.match !== this.file.match) this.shown = { match: this.file.match, seq: s.seq > 40 ? s.seq : 0, until: now };
    if (s.seq > this.shown.seq) { this.shown.until = Math.max(this.shown.until, now) + s.events.filter(e => e.n > this.shown.seq).reduce((a, e) => a + beat(e), 0) * PACE; this.shown.seq = s.seq; }
    const key = [this.file.match, s.turn, s.step, s.step === "den" ? s.actor : "", s.ask?.k ?? "", s.ask ? s.seq : 0].join(":");
    if (this.step.key !== key) { const total = WL_LIMIT[s.ask ? "ask" : "turn"] * 1000 * RATE[this.file.settings.pace], from = this.shown.until; this.step = { key, from, until: from + total, total }; this.think.clear(); }
  }
  /** 定时推进：电脑、断线代打、倒计时到点。返回画面有没有变。 */
  tick(think = WL_BOT_MS) {
    const s = this.file.state, now = this.now(); this.trackAway(); this.clock(); if (!s || s.step === "over") return false;
    if (!this.humansHere()) { this.empty = true; return false; }
    if (this.empty) { this.empty = false; this.step.until = afterEmpty(this.step.until, now); }
    if (now < this.step.from) return false;
    for (const i of waiting(s)) {
      const p = this.file.players[i], late = now >= this.step.until, auto = this.auto(i); if (!auto && !late) continue;
      let at = this.think.get(p.id); if (at === undefined) { at = now + (think + randomInt(600)) * PACE; this.think.set(p.id, at); } if (!late && now < at) continue;
      this.think.delete(p.id); const v = viewFor(s, i);
      try { this.play(i, auto ? botMove(v, randomInt) : safeMove(v)); } catch { this.play(i, safeMove(v)); }
      this.clock(); return true;
    }
    return false;
  }
  /** 在等谁变了才重新发，数字由前端自己数。 */
  waitKey() { const w = this.wait(); return w ? w.kind + w.seat + this.step.key : ""; }
  private wait(): WlSnapshot["wait"] {
    this.clock(); const s = this.file.state; if (!s || s.step === "over" || !this.step.key) return null; const seat = waiting(s)[0] ?? -1, total = Math.round(this.step.total / 1000), p = this.file.players[seat];
    if (p && !p.bot && !this.live(p) && !this.auto(seat)) { const at = Math.min(this.step.until, (this.away.get(p.id) ?? this.now()) + WL_OFFLINE_MS); return { kind: "offline", seat, seconds: this.seconds(at), total: WL_OFFLINE_MS / 1000 }; }
    return { kind: s.ask ? "ask" : "turn", seat, seconds: Math.min(total, this.seconds(this.step.until)), total };
  }
  snapshot(p?: Seat): WlSnapshot {
    const f = this.file; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(!x.bot && f.state && this.auto(i) ? { auto: true } : {}) })),
      view: f.state ? viewFor(f.state, f.players.findIndex(x => x.id === p?.id)) : null, wait: this.wait(),
    };
  }
}

export class WlRooms {
  readonly rooms = new Map<string, WlRoom>();
  onPartyHostChanged?: (room: WlRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as WlFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) { data.settings = { ...WL_DEFAULT, ...data.settings }; this.rooms.set(data.code, new WlRoom(data, directory, now)); }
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
    const now = this.now(), room = new WlRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...WL_DEFAULT }, match: 0 }, this.directory, this.now);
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
  inherit(code: string, from: unknown) {
    const room = this.get(code), old = this.get(from); if (!room || !old || old === room || old.file.state?.step !== "over") return; 
    room.transact(() => { room.file.settings = { ...old.file.settings, starterId: null }; });
  }
  joinParty(code: string, name: string) { const room = this.get(code); return room?.phase === "lobby" && room.playerCount < MAX ? room.claim(name) : null; }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
export const wlRanking = (room: WlRoom) => { const s = room.file.state; if (s?.step !== "over" || !s.result) return null; const { winners, scores } = s.result; return { order: scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]), winners, scores }; };

export function attachWl(io: Server, directory: string, options: Options = {}) {
  const store = new WlRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "wl", code));
  const life = tokenRoomLifecycle(io, "wl", store.rooms, directory, channel, { socketPrefix: "wl", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: WlRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.wlRoom === r) socket.emit(WL_EVENTS.update, r.snapshot(r.me(socket.data.wlToken))); }
    seen.set(r.code, r.waitKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey()) broadcast(r); }
      catch (error) { console.error("wl tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("wl cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 200);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.wlRoom as WlRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.wlToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.wlRoom = null; socket.data.wlToken = null; socket.data.wlPlayerId = null; broadcast(previous);
    };
    const attach = (r: WlRoom, token: string | null) => {
      if (socket.data.wlRoom === r && socket.data.wlToken === token) return;
      leave(); socket.data.wlRoom = r; socket.data.wlToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.wlPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(WL_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(WL_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("wl:leave", req => { if (socket.data.wlRoom?.code === req.code) leave(); return {}; });
    on(WL_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "wl", r.code)) fail("请从房间进入");
      const seated = socket.data.wlRoom === r ? r.me(socket.data.wlToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(WL_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.wlRoom !== r || socket.data.wlToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && strict(req.action)) fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as WlAction, partyOwnsRoom(io, "wl", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
