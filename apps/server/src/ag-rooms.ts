import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import type { AgTable } from "../../../packages/agricola/src/table.ts";
import { AG_EVENTS, AG_MAX, DECKS, DEFAULTS, OLD_DECKS, OLD_EXTRA, type AgAction, type AgSettings, type AgSnapshot, type Deck, type OldDeck } from "../../../packages/agricola/src/protocol.ts";
import type { Step } from "../../../packages/agricola/src/bot.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 电脑每一步之间停一下，让真人看清它做了什么。 */
export const AG_BOT_MS = 520;
/** 电脑每次最多想这么久。 */
const AG_THINK_MS = 70;
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const AG_OFFLINE_MS = 45_000;
/** 在线但很久没动，同桌可以请电脑代走这一回合。 */
export const AG_SLOW_MS = 180_000;

type Seat = { id: string; name: string; token: string; bot?: true };
type AgFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; /** 牌局本体在另一个文件里，这里只记走到哪了。order = 牌局里从先手起每一位坐在第几个座位 */ state: { phase: "play" | "over"; order: number[]; totals?: number[]; /** 剩的建材，同分时比 */ spare?: number[] } | null; settings: AgSettings; match: number };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

/** 规则程序有 3.5 MB，等到有人玩农场主才装进内存。 */
type Program = typeof import("../../../packages/agricola/src/table.ts");
let engine: Promise<Program> | null = null, ready: Program | null = null;
export function loadAg() {
  return engine ??= import("../../../packages/agricola/src/table.ts").then(m => { ready = m; return m; }, (e: unknown) => { engine = null; throw e; });
}

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "ag:" + code;
const fail = (message: string): never => { throw Error(message); };
const cleanName = (v: unknown) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, 12).join("") : "";
/** 这些阶段大家同时选，别人先动了一步，不该让我的操作作废。 */
const TOGETHER = ["draft", "parent-selection"];
/** 牌局多久存一次盘：每步都存太费，几秒内的几步合成一次。 */
const SAVE_MS = 3000;
/** 没人在桌上这么久，就把牌局从内存里放下，有人回来再读。 */
const UNLOAD_MS = 600_000;

export class AgRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private table: AgTable | null = null;
  private dirty = 0;
  private quiet = 0;
  private stuck = "";
  private away = new Map<string, number>();
  private takeover = new Set<string>();
  /** 现在这一步从什么时候开始等。 */
  private since = { key: "", at: 0 };
  constructor(public file: AgFile, readonly directory: string, readonly now: () => number) { /* 重启后存盘可能比玩家看到的旧几步，版本号要跳过去 */ if (file.state) file.version += 1000; }
  get code() { return this.file.code; }
  get phase() { return this.file.state?.phase ?? "lobby"; }
  private get tableFile() { return join(this.directory, this.file.code + ".table.json"); }
  /** 牌局本体；不在内存里就从盘上读。规则程序还没装好时返回 null。 */
  game(): AgTable | null {
    if (this.table || !this.file.state) return this.table;
    if (!ready) { void loadAg().catch(() => {}); return null; }
    return this.table = ready.AgTable.load(JSON.parse(readFileSync(this.tableFile, "utf8")));
  }
  /** 第几位玩家在牌局里排第几。先手排第一。 */
  at(seat: number) { return this.file.state ? this.file.state.order.indexOf(seat) : seat; }
  seatAt(i: number) { return this.file.players[this.file.state?.order[i] ?? i]; }
  flush() {
    if (!this.dirty || !this.table) return;
    writeFileSync(this.tableFile + ".tmp", JSON.stringify(this.table.save()), { mode: 0o600 }); renameSync(this.tableFile + ".tmp", this.tableFile);
    this.save(); this.dirty = 0;
  }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["牧羊人", "磨坊主", "陶匠", "木匠", "面包师", "渔夫"], used = this.file.players.map(p => p.name);
    const name = "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]);
    this.file.players.push({ id: "bot-" + randomBytes(10).toString("hex"), token: randomBytes(24).toString("hex"), name, bot: true });
  }
  /** 派对房开局时补电脑。 */
  addBots(n: number) { for (let i = 0; i < n && this.playerCount < AG_MAX; i++) this.transact(() => this.newBot()); }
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
    if (this.playerCount >= AG_MAX) fail("房间座位已满");
    const name = cleanName(raw) || fail("请填写昵称");
    return this.transact(() => {
      const seat: Seat = { id: randomBytes(12).toString("hex"), token: randomBytes(24).toString("hex"), name };
      this.file.players.push(seat); this.file.hostId ??= seat.id; return { token: seat.token, playerId: seat.id };
    });
  }
  private moved() {
    const t = this.table!, state = this.file.state!; this.file.version++; this.dirty ||= this.now();
    if (t.over && state.phase !== "over") { state.phase = "over"; Object.assign(state, t.totals()); this.flush(); }
  }
  private play(i: number, step: Step) {
    const t = this.game() ?? fail("牌桌正在打开，请稍等"), before = t.core.state.currentPlayerIndex;
    t.act(i, step); this.moved();
    if (t.core.state.currentPlayerIndex !== before) this.takeover.delete(this.seatAt(i).id);
  }
  private begin(first: number) {
    const f = this.file, n = f.players.length, s = f.settings, solo = n === 1, team = s.team && n === 4, ring = f.players.map((_, i) => i);
    // 组队时队友要对坐：把第一个座位的队友换到第三位
    if (team && s.mate !== 2) { ring.splice(ring.indexOf(s.mate), 1); ring.splice(2, 0, s.mate); }
    const order = ring.map((_, i) => ring[(i + ring.indexOf(first)) % n]);
    const old = s.old && !s.family;
    if (old && solo) fail("旧版牌至少要 2 个人");
    const open = () => (ready ?? fail("牌桌正在打开，请稍等")).AgTable.start(randomInt(2 ** 31), {
      playerCount: n, playerNames: order.map(i => f.players[i].name), enableTeamPlay: team, ...(old ? { cardEdition: "classic" as const, classicDeckIds: [...s.oldDecks, ...OLD_EXTRA] } : { deckIds: s.decks }), enableParentCards: s.parents, draftParents: s.parents && s.draftParents && !solo, enableThroughTheSeasons: s.seasons, enableFarmersOfTheMoor: s.moor, enableMoorBalanceRules: s.moor && s.balance, enableSnakeOpening: s.snake && !solo, enableIrrigation: s.water,
      ...(solo && s.choose7 && !s.family ? { soloHandMode: "choose-7" as const } : {}), ...(!solo && s.draft && !s.family ? { draftMode: "simultaneous" as const, draftPoolSize: s.draft } : {}),
    }, s.family);
    let table: ReturnType<typeof open>;
    try { table = open(); } catch (e) { if ((e as Error).name === "CardPoolInsufficientError") fail("这几副牌不够这么多人发，请多选一副，或者把轮抽调少"); throw e; }
    this.takeover.clear(); this.stuck = "";
    this.transact(() => { f.state = { phase: "play", order }; f.match++; });
    this.table = table; this.dirty = this.now(); this.flush();
  }
  command(id: string, action: AgAction, party: boolean) {
    const f = this.file, isHost = id === (party ? this.partyHostId : f.hostId), seat = f.players.findIndex(p => p.id === id);
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = this.phase === "lobby", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    switch (action.t) {
      case "START":
        if (!isHost || !lobby) fail("仅房主可以开局");
        if (f.settings.team && this.playerCount !== 4) fail("组队要正好 4 个人");
        if (f.players.some(p => !this.live(p))) fail("请等所有玩家进入房间再开局");
        { const at = f.players.findIndex(p => p.id === f.settings.starterId); this.begin(at >= 0 ? at : randomInt(f.players.length)); }
        return;
      case "RESTART":
        if (party) fail("请回到房间开始下一局");
        if (!isHost || this.phase !== "over") fail("仅房主可以重开");
        this.transact(() => { f.state = null; }); this.table?.core.dispose(); this.table = null; this.dirty = 0; return;
      case "ADD_BOT":
        if (!isHost || !lobby) fail("只有房主可以在开局前加电脑");
        if (this.playerCount >= AG_MAX) fail("房间座位已满");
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
        for (const k of ["family", "choose7", "parents", "draftParents", "seasons", "moor", "balance", "snake", "team", "water", "old"] as const) if (raw[k] !== undefined) { if (typeof raw[k] !== "boolean") fail("开局选项无效"); next[k] = raw[k]!; }
        if (raw.draft !== undefined) { if (![0, 7, 8, 9, 10].includes(raw.draft)) fail("开局选项无效"); next.draft = raw.draft; }
        if (raw.mate !== undefined) { if (![1, 2, 3].includes(raw.mate)) fail("开局选项无效"); next.mate = raw.mate; }
        if (raw.decks !== undefined) { const want = raw.decks as unknown; if (!Array.isArray(want)) fail("开局选项无效"); const decks = DECKS.filter(d => (want as Deck[]).includes(d)); if (!decks.length) fail("至少留一副牌"); next.decks = decks; }
        if (raw.oldDecks !== undefined) { const want = raw.oldDecks as unknown; if (!Array.isArray(want)) fail("开局选项无效"); const decks = OLD_DECKS.filter(d => (want as OldDeck[]).includes(d)); if (!decks.length) fail("至少留一副牌"); next.oldDecks = decks; }
        if (raw.starterId !== undefined) { if (raw.starterId !== null && !f.players.some(p => p.id === raw.starterId)) fail("先手只能选在座的玩家"); next.starterId = raw.starterId; }
        // 灌溉只能和不发手牌一起玩，也不和别的扩展混：后点的算数
        if (raw.water) { next.family = true; next.moor = next.seasons = next.parents = next.team = false; }
        else if (!next.family || next.moor || next.seasons || next.parents || next.team) next.water = false;
        // 旧版牌不和扩展混，也是后点的算数
        if (raw.old) next.moor = next.seasons = next.parents = false; else if (next.moor || next.seasons || next.parents) next.old = false;
        this.transact(() => { f.settings = next; }); return;
      }
      case "TAKEOVER": {
        const i = this.at(f.players.findIndex(p => p.id === action.target)); if (action.target === id || !this.slow().includes(i)) fail("对方刚操作过，再等一会儿");
        this.takeover.add(action.target); return;
      }
      default:
        if (!f.state) fail("请先开局"); if (f.state!.phase === "over") fail("这一局已经结束");
        this.takeover.delete(id); this.play(this.at(seat), action);
    }
  }
  private remove(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); if (f.settings.starterId === id) f.settings.starterId = null; if (f.hostId === id) f.hostId = f.players.find(p => !p.bot)?.id ?? null; }); }
  leaveLobby(id: string) { this.remove(id); }
  private idleSince() {
    const key = this.file.match + ":" + this.file.version; if (this.since.key !== key) this.since = { key, at: this.now() };
    return this.since.at;
  }
  /** 在线但太久没动的人（按牌局里的顺序）。 */
  private slow() {
    if (this.phase !== "play" || !this.table || this.now() - this.idleSince() < AG_SLOW_MS) return [];
    return this.table.waiting().filter(i => { const p = this.seatAt(i); return !p.bot && this.live(p) && !this.takeover.has(p.id); });
  }
  private seconds(at: number) { return Math.max(0, Math.ceil((at - this.now()) / 1000)); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() {
    const empty = !this.humansHere();
    for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now());
  }
  private auto(i: number) { const p = this.seatAt(i); return !!p.bot || this.takeover.has(p.id) || !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= AG_OFFLINE_MS; }
  /** 定时推进：电脑和断线代打；顺手存盘，没人时放下牌局。返回画面有没有变。 */
  tick(think = AG_BOT_MS, quick = false) {
    this.trackAway();
    if (this.dirty && this.now() - this.dirty >= SAVE_MS) this.flush();
    if (this.connections.size) this.quiet = 0; else if (this.table) { this.quiet ||= this.now(); if (this.now() - this.quiet > UNLOAD_MS) { this.flush(); this.table.core.dispose(); this.table = null; this.quiet = 0; } }
    if (this.phase !== "play" || !this.humansHere()) { this.since = { key: "", at: 0 }; return false; }
    const t = this.game(), i = t?.waiting().find(x => this.auto(x)); if (!t || i === undefined) return false;
    const key = this.file.match + ":" + this.file.version; if (this.stuck === key) return false;
    // 电脑分几次想，每次只占一小会儿，不耽误别的房间
    if (!quick && !t.ponder(i, AG_THINK_MS) || this.now() - this.idleSince() < think) return false;
    const before = t.core.state.currentPlayerIndex;
    if (!t.auto(i, quick)) { this.stuck = key; console.error("ag bot stuck", this.code, JSON.stringify(t.core.getState().interaction).slice(0, 400)); return false; }
    this.moved(); if (t.core.state.currentPlayerIndex !== before) this.takeover.delete(this.seatAt(i).id);
    return true;
  }
  /** 倒计时要不要重新发给大家：每秒只变一次数字，由前端自己数。 */
  waitKey() { return String(this.wait()?.seat ?? ""); }
  slowKey() { return this.slow().join(","); }
  private wait(): AgSnapshot["wait"] {
    if (this.phase !== "play" || !this.table) return null;
    const seat = this.table.waiting().find(i => { const p = this.seatAt(i); return !p.bot && !this.live(p); });
    if (seat === undefined || this.auto(seat)) return null;
    return { seat, seconds: this.seconds((this.away.get(this.seatAt(seat).id) ?? this.now()) + AG_OFFLINE_MS) };
  }
  snapshot(p?: Seat): AgSnapshot {
    const f = this.file, t = this.game(), order = f.players.map((_, i) => this.seatAt(i)); this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings,
      players: order.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(!x.bot && this.phase === "play" && this.auto(i) ? { auto: true } : {}) })),
      view: t?.view(p ? order.findIndex(x => x.id === p.id) : -1) ?? null, wait: this.wait(), slow: this.slow(),
    };
  }
  quote(id: string, key: unknown, edges: unknown, partner = false) {
    const i = this.at(this.file.players.findIndex(p => p.id === id)), t = this.game();
    if (!t || i < 0 || !t.waiting().includes(i) || typeof key !== "string" || !Array.isArray(edges) || edges.length > 60 || !edges.every(e => typeof e === "string")) return fail("现在不能修围栏");
    return t.quote(i, key, edges as string[], partner);
  }
  /** 一起赢的可以有几位。按座位（不是先后手）给出名次。 */
  ranking() {
    const s = this.file.state; if (s?.phase !== "over" || !s.totals) return null;
    const total = (seat: number) => s.totals![this.at(seat)], spare = (seat: number) => s.spare?.[this.at(seat)] ?? 0, order = this.file.players.map((_, i) => i).sort((a, b) => total(b) - total(a) || spare(b) - spare(a)), best = total(order[0]), most = spare(order[0]);
    return { order, winners: order.filter(i => total(i) === best && spare(i) === most) };
  }
}

export class AgRooms {
  readonly rooms = new Map<string, AgRoom>();
  onPartyHostChanged?: (room: AgRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as AgFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) this.rooms.set(data.code, new AgRoom(data, directory, now));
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
    const now = this.now(), room = new AgRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...DEFAULTS, decks: [...DECKS] }, match: 0 }, this.directory, this.now);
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
  joinParty(code: string, name: string) { const room = this.get(code); return room?.phase === "lobby" && room.playerCount < AG_MAX ? room.claim(name) : null; }
  drop(code: string) { if (this.rooms.delete(code)) for (const end of [".json", ".table.json"]) rmSync(join(this.directory, code + end), { force: true }); }
  flush() { for (const r of this.rooms.values()) try { r.flush(); } catch { /* 关机时尽力存 */ } }
}
export function attachAg(io: Server, directory: string, options: Options = {}) {
  const store = new AgRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "ag", code));
  const life = tokenRoomLifecycle(io, "ag", store.rooms, directory, channel, { socketPrefix: "ag", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: AgRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.agRoom === r) socket.emit(AG_EVENTS.update, r.snapshot(r.me(socket.data.agToken))); }
    seen.set(r.code, r.waitKey() + "/" + r.slowKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey() + "/" + r.slowKey()) broadcast(r); }
      catch (error) { console.error("ag tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("ag cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 250);
  loop.unref(); onEngineClose(io, () => { clearInterval(loop); store.flush(); });
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.agRoom as AgRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.agToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.agRoom = null; socket.data.agToken = null; socket.data.agPlayerId = null; broadcast(previous);
    };
    const attach = (r: AgRoom, token: string | null) => {
      if (socket.data.agRoom === r && socket.data.agToken === token) return;
      leave(); socket.data.agRoom = r; socket.data.agToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.agPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, async (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { await loadAg(); if (!socket.connected) return; ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "现在不能这样走，换一个试试" }); }
    });
    life.attach(socket, broadcast);
    on(AG_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(AG_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("ag:leave", req => { if (socket.data.agRoom?.code === req.code) leave(); return {}; });
    on(AG_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "ag", r.code)) fail("请从房间进入");
      const seated = socket.data.agRoom === r ? r.me(socket.data.agToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(AG_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.agRoom !== r || socket.data.agToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && !TOGETHER.includes(r.game()?.core.state.phase ?? "") && (req.action as AgAction | undefined)?.t !== "TAKEOVER") fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as AgAction, partyOwnsRoom(io, "ag", r.code)); broadcast(r); return {};
    });
    on(AG_EVENTS.quote, req => { const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位"); return { price: r.quote(p.id, req.key, req.edges, req.partner === true) }; });
    socket.on("disconnect", leave);
  });
  return store;
}
