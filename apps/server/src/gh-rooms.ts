import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { apply, DEFAULTS, ranking, RIVAL_NAME, setup, viewFor, waiting, type Move, type Player, type State } from "../../../packages/grand-hotel/src/engine.ts";
import { botMove, safeMove } from "../../../packages/grand-hotel/src/bot.ts";
import { beatMs } from "../../../packages/grand-hotel/src/show.ts";
import { GH_EVENTS, GH_MAX, type GhAction, type GhSettings, type GhSnapshot } from "../../../packages/grand-hotel/src/protocol.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 电脑每一步之间停一下，让真人看清它做了什么。 */
export const GH_BOT_MS = 520;
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const GH_OFFLINE_MS = 45_000;
/** 皇帝结算页没人点继续时，到点自动继续。 */
export const GH_REVIEW_MS = 90_000;
/** 在线但很久没动，同桌可以请电脑代走这一回合。 */
export const GH_SLOW_MS = 180_000;

/** rival = 官方单人模式里照指令卡走的对手，回到准备就离开。 */
type Seat = { id: string; name: string; token: string; bot?: true; rival?: true };
type GhFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: GhSettings; match: number };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };
type Undo = { seat: number; state: State } | { seat: number; player: Player };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "gh:" + code;
const fail = (message: string): never => { throw Error(message); };
const cleanName = (v: unknown) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, 12).join("") : "";
/** 几位玩家可以同时操作的阶段：别人先动了一步，不该让我的操作作废。 */
const together = (s: State | null) => !!s && ["draft", "rooms0", "emperor", "review"].includes(s.phase);

export class GhRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  /** 撤回只留在内存里：服务器重启后本回合不能撤回，但对局不受影响。 */
  private undo: Undo[] = [];
  private away = new Map<string, number>();
  private takeover = new Set<string>();
  /** 现在这一步从什么时候开始等。 */
  private since = { key: "", at: 0 };
  constructor(public file: GhFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { return this.file.state?.phase ?? "lobby"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["门童", "领班", "琴师", "厨娘", "花匠", "管家"], used = this.file.players.map(p => p.name);
    const name = "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]);
    this.file.players.push({ id: "bot-" + randomBytes(10).toString("hex"), token: randomBytes(24).toString("hex"), name, bot: true });
  }
  /** 派对房开局时补电脑。 */
  addBots(n: number) { for (let i = 0; i < n && this.playerCount < GH_MAX; i++) this.transact(() => this.newBot()); }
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
    if (this.playerCount >= GH_MAX) fail("房间座位已满");
    const name = cleanName(raw) || fail("请填写昵称");
    return this.transact(() => {
      const seat: Seat = { id: randomBytes(12).toString("hex"), token: randomBytes(24).toString("hex"), name };
      this.file.players.push(seat); this.file.hostId ??= seat.id; return { token: seat.token, playerId: seat.id };
    });
  }
  /** 走一步并记下能不能撤回。 */
  private play(seat: number, move: Move) {
    const s = this.file.state ?? fail("请先开局"), phase = s.phase, reveal = s.reveal, round = s.round;
    const before: Undo | null = phase === "turn" && move.type !== "END" && move.type !== "PASS" ? { seat, state: structuredClone(s) }
      : phase === "rooms0" ? { seat, player: structuredClone(s.players[seat]) } : null;
    this.transact(() => apply(this.file.state!, seat, move, randomInt));
    const now = this.file.state!;
    if (now.phase !== phase || now.round !== round || now.reveal !== reveal || phase === "turn" && now.actor !== seat) this.undo = [];
    else if (before) { this.undo.push(before); if (this.undo.length > 40) this.undo.shift(); }
    if (phase === "turn" && (now.phase !== "turn" || now.actor !== seat)) this.takeover.delete(this.file.players[seat].id);
  }
  undoable(seat: number) { const s = this.file.state; return s?.phase === "turn" && s.actor !== seat ? 0 : this.undo.filter(u => u.seat === seat).length; }
  private takeBack(seat: number) {
    if (!this.undoable(seat)) fail("没有能撤回的步骤：翻出新牌、掷骰之后不能撤回");
    const i = this.undo.findLastIndex(u => u.seat === seat), u = this.undo[i];
    this.transact(() => {
      if ("state" in u) this.file.state = structuredClone(u.state); else this.file.state!.players[seat] = structuredClone(u.player);
      this.file.state!.events = [{ t: "undo", p: seat }];
    });
    this.undo.splice(i, 1);
  }
  command(id: string, action: GhAction, party: boolean) {
    const f = this.file, isHost = id === (party ? this.partyHostId : f.hostId), seat = f.players.findIndex(p => p.id === id);
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = this.phase === "lobby", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    switch (action.type) {
      case "START":
        if (!isHost || !lobby) fail("仅房主可以开局");
        if (f.players.length === 1) {
          // 一个人开局就是官方单人模式：对手坐 1 号位，照指令卡走
          this.undo = []; this.takeover.clear();
          this.transact(() => {
            f.state = setup(2, f.settings, randomInt, 0, f.settings.solo ?? 1); f.match++;
            f.players.push({ id: "bot-" + randomBytes(10).toString("hex"), token: randomBytes(24).toString("hex"), name: RIVAL_NAME(f.state.opts), bot: true, rival: true });
          });
          return;
        }
        if (f.players.some(p => !this.live(p))) fail("请等所有玩家进入房间再开局");
        this.undo = []; this.takeover.clear();
        this.transact(() => { const at = f.players.findIndex(p => p.id === f.settings.starterId); f.state = setup(f.players.length, f.settings, randomInt, at >= 0 ? at : randomInt(f.players.length)); f.match++; });
        return;
      case "RESTART":
        if (party) fail("请回到房间开始下一局");
        if (!isHost || this.phase !== "over") fail("仅房主可以重开");
        this.transact(() => { f.state = null; f.players = f.players.filter(p => !p.rival); }); return;
      case "ADD_BOT":
        if (!isHost || !lobby) fail("只有房主可以在开局前加电脑");
        if (this.playerCount >= GH_MAX) fail("房间座位已满");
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
        for (const k of Object.keys(DEFAULTS) as (keyof typeof DEFAULTS)[]) if (raw[k] !== undefined) { if (typeof raw[k] !== "boolean") fail("开局选项无效"); next[k] = raw[k]!; }
        if (raw.solo !== undefined) { if (![1, 2, 3].includes(raw.solo)) fail("开局选项无效"); next.solo = raw.solo; }
        if (raw.starterId !== undefined) { if (raw.starterId !== null && !f.players.some(p => p.id === raw.starterId)) fail("先手只能选在座的玩家"); next.starterId = raw.starterId; }
        this.transact(() => { f.settings = next; }); return;
      }
      case "UNDO": this.takeBack(seat); return;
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
  private idleSince() {
    const s = this.file.state, key = this.file.match + ":" + (s?.phase === "review" ? "review" + s.round : this.file.version);
    if (this.since.key !== key) this.since = { key, at: this.now() };
    return this.since.at;
  }
  /** 在线但太久没动的座位。 */
  private slow() {
    const s = this.file.state; if (!s || s.phase === "review" || this.now() - this.idleSince() < GH_SLOW_MS) return [];
    return waiting(s).filter(i => !this.file.players[i].bot && this.live(this.file.players[i]) && !this.takeover.has(this.file.players[i].id));
  }
  private seconds(at: number) { return Math.max(0, Math.ceil((at - this.now()) / 1000)); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() {
    const empty = !this.humansHere();
    for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now());
  }
  private auto(i: number) { const p = this.file.players[i]; return !!p.bot || this.takeover.has(p.id) || !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= GH_OFFLINE_MS; }
  /** 定时推进：电脑、断线代打、结算页到点继续。返回画面有没有变。 */
  tick(think = GH_BOT_MS) {
    // 单人对手一回合分几步走，步与步之间不用再想
    const s = this.file.state, delay = (s?.solo?.left.length ? Math.min(think, 120) : think) + (s ? beatMs(s.events) : 0); this.trackAway();
    if (!s || s.phase === "over" || !this.humansHere()) { this.since = { key: "", at: 0 }; return false; }
    const idle = this.now() - this.idleSince(), list = waiting(s);
    if (s.phase === "review") {
      const due = list.filter(i => this.auto(i) || idle >= GH_REVIEW_MS); if (!due.length || idle < delay) return false;
      for (const i of due) if (this.file.state?.phase === "review") this.play(i, { type: "READY" });
      return true;
    }
    const seat = list.find(i => this.auto(i));
    if (seat === undefined || idle < delay) return false;
    const move = botMove(s, seat) ?? safeMove(s, seat);
    if (!move) return false;
    try { this.play(seat, move); } catch { const other = safeMove(s, seat); if (!other) return false; this.play(seat, other); }
    return true;
  }
  /** 倒计时要不要重新发给大家：每秒只变一次数字，由前端自己数。 */
  waitKey() { const w = this.wait(); return w ? w.kind + ("seat" in w ? w.seat : "") : ""; }
  slowKey() { return this.slow().join(","); }
  private wait(): GhSnapshot["wait"] {
    const s = this.file.state; if (!s || s.phase === "over") return null;
    if (s.phase === "review") return { kind: "review", seconds: this.seconds(this.idleSince() + GH_REVIEW_MS) };
    const seat = waiting(s).find(i => { const p = this.file.players[i]; return !p.bot && !this.live(p); });
    if (seat === undefined || this.auto(seat)) return null;
    return { kind: "offline", seat, seconds: this.seconds((this.away.get(this.file.players[seat].id) ?? this.now()) + GH_OFFLINE_MS) };
  }
  snapshot(p?: Seat): GhSnapshot {
    const f = this.file, me = p ? f.players.findIndex(x => x.id === p.id) : -1; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(!x.bot && f.state && this.auto(i) ? { auto: true } : {}) })),
      view: f.state ? viewFor(f.state, me) : null, undo: me >= 0 ? this.undoable(me) : 0, wait: this.wait(), slow: this.slow(),
    };
  }
}

export class GhRooms {
  readonly rooms = new Map<string, GhRoom>();
  onPartyHostChanged?: (room: GhRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as GhFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) this.rooms.set(data.code, new GhRoom(data, directory, now));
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
    const now = this.now(), room = new GhRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...DEFAULTS, starterId: null }, match: 0 }, this.directory, this.now);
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
  joinParty(code: string, name: string) { const room = this.get(code); return room?.phase === "lobby" && room.playerCount < GH_MAX ? room.claim(name) : null; }
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
export const ghRanking = (room: GhRoom) => room.file.state?.phase === "over" ? { order: ranking(room.file.state), winners: room.file.state.winners } : null;

export function attachGh(io: Server, directory: string, options: Options = {}) {
  const store = new GhRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "gh", code));
  const life = tokenRoomLifecycle(io, "gh", store.rooms, directory, channel, { socketPrefix: "gh", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: GhRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.ghRoom === r) socket.emit(GH_EVENTS.update, r.snapshot(r.me(socket.data.ghToken))); }
    seen.set(r.code, r.waitKey() + "/" + r.slowKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey() + "/" + r.slowKey()) broadcast(r); }
      catch (error) { console.error("gh tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("gh cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 250);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.ghRoom as GhRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.ghToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.ghRoom = null; socket.data.ghToken = null; socket.data.ghPlayerId = null; broadcast(previous);
    };
    const attach = (r: GhRoom, token: string | null) => {
      if (socket.data.ghRoom === r && socket.data.ghToken === token) return;
      leave(); socket.data.ghRoom = r; socket.data.ghToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.ghPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(GH_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(GH_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("gh:leave", req => { if (socket.data.ghRoom?.code === req.code) leave(); return {}; });
    on(GH_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "gh", r.code)) fail("请从房间进入");
      const seated = socket.data.ghRoom === r ? r.me(socket.data.ghToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(GH_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.ghRoom !== r || socket.data.ghToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && !together(r.file.state) && (req.action as GhAction | undefined)?.type !== "TAKEOVER") fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as GhAction, partyOwnsRoom(io, "gh", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
