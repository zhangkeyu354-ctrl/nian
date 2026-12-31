import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { apply, score, setup, viewFor, waiting, type Move, type State } from "../../../packages/catan/src/engine.ts";
import { answer, safe, think } from "../../../packages/catan/src/bot.ts";
import { canVary, CK_MAPS, least, MAP_IDS, most } from "../../../packages/catan/src/sea.ts";
import { MAX, CT_EVENTS, PHRASES, spanOf, type Line, type CtAction, type CtSnapshot, type Pace, type Settings } from "../../../packages/catan/src/protocol.ts";
import { afterEmpty } from "./empty-table.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 验收脚本用：把电脑和停顿调快，正式环境不设。 */
const PACE = Number(process.env.CT_PACE) || 1;
/** 电脑动一下之前想多久 */
export const CT_BOT_MS = 1200;
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const CT_OFFLINE_MS = 45_000;
/** 每一步给多少秒，到点替他走最稳的一步 */
export const CT_LIMIT = { setup: 75, roll: 30, discard: 45, robber: 45, steal: 30, main: 120, pair: 75, gold: 45, port: 45, ask: 40, mate: 45, ride: 75, cart: 75, sail: 120, pirate: 45 } as const;
/** 自己回合里每动一下，至少还剩这么多秒 */
const CT_MORE = 40_000;
/** 电脑喊价后等真人回话多久 */
const CT_TALK = 14_000;
const DEFAULT: Settings = { map: "base", random: true, goal: 10, ck: false, pace: "normal" };
const RATE: Record<Pace, number> = { slow: 1.8, normal: 1, fast: .65 };

type Seat = { id: string; name: string; token: string; bot?: true };
type CtFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: Settings; match: number; chat: Line[]; said: number };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "ct:" + code;
const fail = (message: string): never => { throw Error(message); };
const clean = (v: unknown, n: number) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, n).join("") : "";
const cleanName = (v: unknown) => clean(v, 12);
/** 只有开局前改选项才核对版本。局里别人随时在动，能不能做由引擎判断。 */
const strict = (action: unknown) => ["START", "SETTINGS"].includes((action as CtAction | undefined)?.type ?? "");

export class CtRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  private spoke = new Map<string, number>();
  /** 现在这一步从什么时候开始、到什么时候为止。 */
  private step = { key: "", from: 0, until: 0, total: 0 };
  /** 每个座位的电脑下一次动手的时间 */
  private due = new Map<number, number>();
  private shownAt = 0;
  /** 前端已经演到第几条动静、演到什么时候 */
  private shown = 0;
  private ready = 0;
  private asks = 0;
  private offered = { id: 0, at: 0 };
  private empty = false;
  constructor(public file: CtFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { const s = this.file.state; return !s ? "lobby" : s.win !== null ? "over" : "play"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["老船长", "木匠阿福", "牧羊姑娘", "砖厂老板", "磨坊主", "矿工大叔", "港口商人"], used = this.file.players.map(p => p.name), name = "电脑·" + (names.find(n => !used.includes("电脑·" + n)) ?? names[0]);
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
    this.transact(() => { apply(this.file.state!, seat, move, randomInt); this.after(); });
  }
  private after() { if (this.file.state!.win !== null) this.shownAt = this.now(); }
  private setting(raw: Partial<Settings>) {
    const f = this.file, next = { ...f.settings }; if (!raw || typeof raw !== "object") fail("开局选项无效");
    if (raw.pace !== undefined) { if (!Object.hasOwn(RATE, raw.pace)) fail("没有这个节奏"); next.pace = raw.pace; }
    if (raw.random !== undefined) { if (typeof raw.random !== "boolean") fail("没有这个选项"); next.random = raw.random; }
    if (raw.goal !== undefined) { if (![8, 10, 12].includes(raw.goal)) fail("没有这个选项"); next.goal = raw.goal; }
    if (raw.map !== undefined) { if (!MAP_IDS.includes(raw.map)) fail("没有这个剧本"); next.map = raw.map; }
    if (raw.ck !== undefined) { if (typeof raw.ck !== "boolean") fail("没有这个选项"); next.ck = raw.ck; }
    // 城市与骑士只和基础图、新岸线、穿越沙漠合玩
    if (next.ck && !CK_MAPS.includes(next.map ?? "base")) { if (raw.ck) fail("这个剧本不能加城市与骑士"); next.ck = false; }
    for (const k of ["robin", "harbor", "cards"] as const) { if (raw[k] !== undefined) { if (typeof raw[k] !== "boolean") fail("没有这个选项"); next[k] = raw[k]; } if (next[k] && !canVary(k, next.map ?? "base", next.ck)) { if (raw[k]) fail("这个剧本不能加这个变化"); next[k] = false; } }
    this.transact(() => { f.settings = next; });
  }
  command(id: string, action: CtAction, party: boolean) {
    const f = this.file, hostId = party ? this.partyHostId : f.hostId, isHost = id === hostId, seat = f.players.findIndex(p => p.id === id), s = f.state;
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = !s, over = !!s && s.win !== null, target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    // 看结果时房主掉线了，别让一桌人干等
    const lead = isHost || over && !this.live(f.players.find(p => p.id === hostId)), n = f.players.length;
    switch (action.type) {
      case "START": {
        if (!lead || !lobby && (!over || party)) fail("仅房主可以开局"); const min = least(f.settings.map ?? "base", f.settings.ck); if (n < min) fail(`至少要 ${min} 个人，可以加电脑`); const cap = most(f.settings.map ?? "base"); if (n > cap) fail(`这个剧本最多 ${cap} 个人`); if (f.players.some(p => !this.live(p)) && lobby) fail("请等所有玩家进入房间再开局");
        this.transact(() => { const { random, goal, map, ck, robin, harbor, cards } = f.settings; f.state = setup(n, { random, goal, ...(map && map !== "base" ? { map } : {}), ...(ck ? { ck } : {}), ...(robin ? { robin } : {}), ...(harbor ? { harbor } : {}), ...(cards ? { cards } : {}) }, randomInt); f.match++; f.chat = []; this.shown = 0; this.ready = 0; }); return;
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
  private auto(i: number) { const p = this.file.players[i]; return !!p.bot || !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= CT_OFFLINE_MS; }
  /** 对一下表：先等前端把刚才的动静演完，再开始数这一步。 */
  private clock() {
    const s = this.file.state, now = this.now(); if (!s || s.win !== null) { this.step = { key: "", from: 0, until: 0, total: 0 }; return; }
    if (s.seq > this.shown) { const played = s.news.filter(q => q.id > this.shown).reduce((n, q) => n + spanOf(q), 0); this.shown = s.seq; this.ready = Math.max(this.ready, now) + Math.min(12_000, played) * PACE; }
    if (s.offer && s.offer.id !== this.offered.id) this.offered = { id: s.offer.id, at: now };
    const kind = s.phase === "main" && s.pair !== null ? "pair" : s.phase as Exclude<typeof s.phase, "over">, key = this.file.match + ":" + s.tick + ":" + kind + (s.phase === "setup" ? s.step + "/" + s.last : s.phase === "main" ? "" : s.phase === "ask" ? s.asks : s.rolls.reduce((a, b) => a + b, 0) + "/" + s.players[s.turn].knights), rate = RATE[this.file.settings.pace];
    if (this.step.key !== key) { const total = CT_LIMIT[kind] * 1000 * rate, from = Math.max(now, this.ready); this.step = { key, from, until: from + total, total }; this.due.clear(); this.asks = s.asks; return; }
    if (this.asks !== s.asks) { this.asks = s.asks; this.due.clear(); if (s.phase === "main") this.step.until = Math.max(this.step.until, Math.max(now, this.ready) + CT_MORE * rate); }
  }
  /** 电脑先想一想再动手；返回这一刻该不该动 */
  private think(seat: number, slot: number, ms: number) { const at = this.due.get(slot); if (at === undefined) { this.due.set(slot, this.now() + (ms + randomInt(700)) * PACE); return false; } void seat; return this.now() >= at; }
  /** 定时推进：电脑、断线代打、倒计时到点。返回画面有没有变。 */
  tick() {
    const s = this.file.state, now = this.now(); this.trackAway(); this.clock(); if (!s || s.win !== null) return false;
    if (!this.humansHere()) { this.empty = true; return false; }
    if (this.empty) { this.empty = false; this.step.until = afterEmpty(this.step.until, now); }
    // 有人喊价：电脑各自回话
    if (s.offer) for (let i = 0; i < s.n; i++) if (i !== s.offer.by && s.offer.ans[i] === null && this.auto(i) && this.think(i, 100 + i, 900 + i * 260)) { this.due.delete(100 + i); const m = answer(s, i); if (m) { this.play(i, m); return true; } }
    if (now < Math.max(this.step.from, this.ready)) return false; const late = now >= this.step.until;
    for (const i of waiting(s)) {
      const auto = this.auto(i); if (!auto && !late) continue;
      if (!late) {
        const o = s.offer; if (o && o.by === i) { const yes = o.ans.some((a, p) => p !== i && a && a !== "no"), open = o.ans.some((a, p) => a === null && p !== i && !this.auto(p)); if (open && now - this.offered.at < (yes ? 3500 : CT_TALK) * PACE || o.ans.some((a, p) => a === null && p !== i && this.auto(p))) continue; }
        if (!this.think(i, i, CT_BOT_MS)) continue; this.due.delete(i);
      }
      if (auto && !late) try { this.play(i, think(s, i, randomInt)!); return true; } catch { /* 换保底的走法 */ }
      this.play(i, safe(this.file.state!, i, randomInt)!); return true;
    }
    return false;
  }
  /** 在等谁变了才重新发，数字由前端自己数。 */
  waitKey() { const w = this.wait(); return w ? this.step.key + Math.round(this.step.until / 1000) + w.offline.join() : ""; }
  private wait(): CtSnapshot["wait"] {
    this.clock(); const s = this.file.state; if (!s || !this.step.key || !this.step.total) return null; const off = waiting(s).filter(i => { const p = this.file.players[i]; return p && !p.bot && !this.live(p) && !this.auto(i); }), total = Math.round(this.step.total / 1000);
    return { seconds: this.seconds(this.step.until), total, offline: off };
  }
  snapshot(p?: Seat): CtSnapshot {
    const f = this.file; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings, chat: f.chat,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(!x.bot && f.state && this.auto(i) ? { auto: true } : {}) })),
      view: f.state ? viewFor(f.state, f.players.findIndex(x => x.id === p?.id)) : null, wait: this.wait(), since: f.state && f.state.win !== null ? this.now() - this.shownAt : null,
    };
  }
}

export class CtRooms {
  readonly rooms = new Map<string, CtRoom>();
  onPartyHostChanged?: (room: CtRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as CtFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) { data.chat ??= []; data.settings = { ...DEFAULT, ...data.settings }; this.rooms.set(data.code, new CtRoom(data, directory, now)); }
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
    const now = this.now(), room = new CtRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: structuredClone(DEFAULT), match: 0, chat: [], said: 0 }, this.directory, this.now);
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
/** 按分数排名次；同分看路长、骑士。派对房得分：赢 3、第二 1 */
export const ctResult = (room: CtRoom) => { const s = room.file.state; if (!s || s.win === null) return null; const pts = s.players.map((_, i) => score(s, i)), ranking = pts.map((_, i) => i).sort((a, b) => (b === s.win ? 1 : 0) - (a === s.win ? 1 : 0) || pts[b] - pts[a] || s.len[b] - s.len[a] || s.players[b].knights - s.players[a].knights); return { ranking, points: pts.map((_, i) => i === s.win ? 3 : i === ranking[1] ? 1 : 0) }; };

export function attachCt(io: Server, directory: string, options: Options = {}) {
  const store = new CtRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "ct", code));
  const life = tokenRoomLifecycle(io, "ct", store.rooms, directory, channel, { socketPrefix: "ct", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: CtRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.ctRoom === r) socket.emit(CT_EVENTS.update, r.snapshot(r.me(socket.data.ctToken))); }
    seen.set(r.code, r.waitKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey()) broadcast(r); }
      catch (error) { console.error("ct tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("ct cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 200);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.ctRoom as CtRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.ctToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.ctRoom = null; socket.data.ctToken = null; socket.data.ctPlayerId = null; broadcast(previous);
    };
    const attach = (r: CtRoom, token: string | null) => {
      if (socket.data.ctRoom === r && socket.data.ctToken === token) return;
      leave(); socket.data.ctRoom = r; socket.data.ctToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.ctPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(CT_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(CT_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("ct:leave", req => { if (socket.data.ctRoom?.code === req.code) leave(); return {}; });
    on(CT_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "ct", r.code)) fail("请从房间进入");
      const seated = socket.data.ctRoom === r ? r.me(socket.data.ctToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(CT_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.ctRoom !== r || socket.data.ctToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && strict(req.action)) fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as CtAction, partyOwnsRoom(io, "ct", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
