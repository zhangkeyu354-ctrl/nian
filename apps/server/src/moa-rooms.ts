import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { choose, timeout } from "../../../packages/modern-art/src/bot.ts";
import { BASE, cleanOpts, MAX, MIN } from "../../../packages/modern-art/src/data.ts";
import { advance, apply, auto, finals, ready, setup, viewFor, waiting, type Move, type State } from "../../../packages/modern-art/src/engine.ts";
import { BEAT, LIMIT, OFFLINE_MS, openMs, RATE } from "../../../packages/modern-art/src/pace.ts";
import { MOA_EVENTS, PHRASES, type Line, type MoaAction, type MoaSnapshot, type Settings } from "../../../packages/modern-art/src/protocol.ts";
import { afterEmpty } from "./empty-table.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 验收脚本用：把电脑和演出调快，正式环境不设。 */
const PACE = Number(process.env.MOA_PACE) || 1;
/** 电脑动手之前想多久，另加最多这么多零头 */
export const MOA_BOT_MS = [900, 1500] as const;
const DEFAULT: Settings = { ...BASE, pace: "normal" };

type Seat = { id: string; name: string; token: string; bot?: true };
type MoaFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: Settings; match: number; chat: Line[]; said: number };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "moa:" + code;
const fail = (message: string): never => { throw Error(message); };
const clean = (v: unknown, n: number) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, n).join("") : "";
const cleanName = (v: unknown) => clean(v, 12);
/** 只有开局前改选项才核对版本。局里能不能做由引擎判断。 */
const strict = (action: unknown) => ["START", "SETTINGS"].includes((action as MoaAction | undefined)?.type ?? "");

export class MoaRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  private spoke = new Map<string, number>();
  /** 现在这一步到什么时候为止。key 变了就重新算 */
  private step = { key: "", until: 0, total: 0, auto: false };
  /** 双拍问到什么时候。没人有画可配时早点往下走，但不能让人从倒计时看出来 */
  private pair = { lot: "", until: 0 };
  /** 每个电脑下一次动手的时间 */
  private due = new Map<number, number>();
  private empty = false;
  constructor(public file: MoaFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { const s = this.file.state; return !s ? "lobby" : s.step === "over" ? "over" : "play"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["阿柚", "木子", "老周", "小满", "栗子"], used = this.file.players.map(p => p.name);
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
  private play(seat: number, move: Move & { lot?: number }) {
    const s = this.file.state; if (!s) return fail("请先开局"); if (move.lot !== undefined && move.lot !== s.lots) fail("这一件已经过去了"); this.transact(() => apply(s, seat, move));
  }
  private setting(raw: Partial<Settings>) {
    const f = this.file; if (!raw || typeof raw !== "object") fail("开局选项无效"); const { pace, ...opts } = raw;
    if (pace !== undefined && !Object.hasOwn(RATE, pace)) fail("没有这个节奏"); const { pace: was, ...old } = f.settings, next = { ...cleanOpts(opts, old), pace: pace ?? was }; this.transact(() => { f.settings = next; });
  }
  /** 为什么现在不能开局 */
  private why() { const f = this.file; if (f.players.some(p => !this.live(p))) return "请等所有玩家进入房间再开局"; return f.players.length < MIN ? `至少要 ${MIN} 个人，可以加电脑` : ""; }
  private start(hostId: string | null) {
    const f = this.file, { pace: _, ...opts } = f.settings, host = f.players.findIndex(p => p.id === hostId);
    f.state = setup(f.players.length, opts, randomInt, opts.first === "host" && host >= 0 ? host : undefined); f.match++; f.chat = []; this.step.key = "";
  }
  command(id: string, action: MoaAction, party: boolean) {
    const f = this.file, hostId = party ? this.partyHostId : f.hostId, isHost = id === hostId, seat = f.players.findIndex(p => p.id === id), s = f.state;
    if (!action || typeof action !== "object") fail("请求格式错误");
    const lobby = !s, over = s?.step === "over", target = () => f.players.find(p => p.id === (action as { target?: string }).target) ?? fail("该玩家已离开房间");
    // 看结果时房主掉线了，别让一桌人干等
    const lead = isHost || over && !this.live(f.players.find(p => p.id === hostId));
    switch (action.type) {
      case "START": { if (!lead || !lobby && (!over || party)) fail("仅房主可以开局"); const why = this.why(); if (why && lobby) fail(why); this.transact(() => this.start(hostId)); return; }
      case "LOBBY": if (party) fail("请回到房间开始下一局"); if (!lead || !over) fail("等房主决定下一步"); this.transact(() => { f.state = null; }); return;
      case "SETTINGS": if (!isHost || !lobby) fail("仅房主可以调整"); this.setting(action.settings); return;
      case "ADD_BOT": if (!isHost || !lobby) fail("只有房主可以在开局前加电脑"); if (this.playerCount >= MAX) fail("房间座位已满"); this.transact(() => this.newBot()); return;
      case "REMOVE_BOT": if (!isHost || !lobby) fail("开局后不能移出电脑"); if (!target().bot) fail("这个座位不是电脑"); this.remove(action.target); return;
      case "READY": if (seat < 0 || !s) fail("请先坐下"); if (s!.step === "season") this.transact(() => ready(s!, seat)); return;
      case "KICK_OFFLINE": if (party || !isHost || !lobby || action.target === id) fail("只能在普通房准备阶段移出离线成员"); if (this.live(target())) fail("该玩家已重新连接"); this.remove(action.target); return;
      case "TRANSFER_HOST": if (party || !isHost || !lobby && !over) fail("只可在普通房候场或结算时转让房主"); if (action.target === id || target().bot || !this.live(target())) fail("只能转给在线的其他玩家"); this.transact(() => { f.hostId = action.target; }); return;
      case "SAY": {
        if (seat < 0 || !s) fail("请先坐下"); if (!Number.isInteger(action.n) || !PHRASES[action.n]) fail("没有这句话"); const now = this.now(); if (now - (this.spoke.get(id) ?? 0) < 900) fail("说慢一点"); this.spoke.set(id, now);
        this.transact(() => { f.chat = [...f.chat, { id: ++f.said, seat, n: action.n }].slice(-20); }); return;
      }
      default: if (seat < 0) fail("请先坐下"); this.play(seat, action as Move & { lot?: number });
    }
  }
  private remove(id: string) { this.transact(() => { const f = this.file; f.players = f.players.filter(p => p.id !== id); if (f.hostId === id) f.hostId = f.players.find(p => !p.bot)?.id ?? null; }); }
  leaveLobby(id: string) { this.remove(id); }
  /** 全桌都不在时不算任何人掉线多久：从有人回来起，还没到的人重新等满时间。 */
  private trackAway() {
    const empty = !this.humansHere();
    for (const p of this.file.players) if (this.live(p)) this.away.delete(p.id); else if (empty || !this.away.has(p.id)) this.away.set(p.id, this.now());
  }
  private auto(i: number) { const p = this.file.players[i]; return !!p.bot || !this.live(p) && this.now() - (this.away.get(p.id) ?? this.now()) >= OFFLINE_MS; }
  /** 现在这一步该给多久（毫秒） */
  private span(s: State): { ms: number; auto: boolean } {
    const a = auto(s), rate = RATE[this.file.settings.pace]; if (a) return { ms: (a === "reveal" ? openMs(s.lot!.bids) + BEAT.sold : BEAT[a]) * PACE * (a === "sold" || a === "reveal" || a === "stop" ? 1 : Math.min(1, rate)), auto: true };
    const l = s.lot, k = s.step === "bid" ? l!.type === "open" ? l!.by === null ? "open" : "hammer" : l!.type : s.step; return { ms: LIMIT[k as keyof typeof LIMIT] * 1000 * rate, auto: false };
  }
  /** 对一下表。暗标和双拍是大家一起写，有人交了不重新数；公开拍卖有人不跟也不重新数。 */
  private clock() {
    const s = this.file.state; if (!s || s.step === "over") { this.step = { key: "", until: 0, total: 0, auto: false }; return; }
    const l = s.lot, a = auto(s), key = [this.file.match, s.season, s.lots, s.step, l?.cards.length, s.step === "play" || s.step === "ghost" ? s.turn : 0, l && s.step === "bid" ? l.type === "open" ? l.bid : l.ask : 0, a].join(":"); if (this.step.key === key) return;
    const { ms, auto: free } = this.span(s); this.step = { key, until: this.now() + ms, total: ms, auto: free }; this.due.clear();
    const lot = this.file.match + ":" + s.lots; if (s.step === "pair" && this.pair.lot !== lot) this.pair = { lot, until: this.now() + LIMIT.pair * 1000 * RATE[this.file.settings.pace] };
  }
  /** 定时推进：演出、电脑、断线代打、倒计时到点。返回画面有没有变。 */
  tick() {
    const s = this.file.state, now = this.now(); this.trackAway(); this.clock(); if (!s || s.step === "over") return false;
    if (!this.humansHere()) { this.empty = true; return false; }
    if (this.empty) { this.empty = false; if (!this.step.auto) this.step.until = afterEmpty(this.step.until, now); }
    const late = now >= this.step.until;
    if (this.step.auto) { if (!late) return false; this.transact(() => advance(s, randomInt)); return true; }
    if (s.step === "season") {
      // 电脑和代打的人不用等，真人都看过了就往下走；到点也往下走
      const left = this.file.players.some((_, i) => !s.ready.includes(i) && !this.auto(i));
      if (left && !late) return false; this.transact(() => advance(s, randomInt)); return true;
    }
    const open = s.step === "bid" && s.lot!.type === "open", list = waiting(s);
    // 公开拍卖：到点没人再加就落槌
    if (late) { this.transact(() => { if (open) advance(s, randomInt); else for (const i of list) if (waiting(s).includes(i)) apply(s, i, (this.auto(i) ? choose : timeout)(viewFor(s, i), i, randomInt)); }); return true; }
    for (const i of list) {
      if (!this.auto(i)) continue;
      if (!this.due.has(i)) { const quick = s.step === "play" ? 1.5 : s.step === "bid" ? 1 : .8; this.due.set(i, now + (MOA_BOT_MS[0] + randomInt(MOA_BOT_MS[1])) * quick * PACE); continue; }
      if (now >= this.due.get(i)!) { this.due.delete(i); this.play(i, choose(viewFor(s, i), i, randomInt)); return true; }
    }
    return false;
  }
  /** 在等谁变了才重新发，数字由前端自己数。 */
  waitKey() { const w = this.wait(); return w ? this.step.key + w.offline : ""; }
  private wait(): MoaSnapshot["wait"] {
    this.clock(); const s = this.file.state; if (!s || !this.step.key) return null; const { until, total, auto: free } = this.step;
    if (s.step === "pair") return { left: Math.max(0, this.pair.until - this.now()), total: LIMIT.pair * 1000 * RATE[this.file.settings.pace], auto: false, offline: null };
    const gone = free || s.step === "season" || s.lot?.type === "open" && s.step === "bid" ? undefined : waiting(s).find(i => !this.live(this.file.players[i]) && !this.auto(i));
    return { left: Math.max(0, until - this.now()), total, auto: free, offline: gone ?? null };
  }
  snapshot(p?: Seat): MoaSnapshot {
    const f = this.file; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings, chat: f.chat,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(!x.bot && f.state && this.auto(i) ? { auto: true } : {}) })),
      view: f.state ? viewFor(f.state, p ? f.players.indexOf(p) : -1) : null, wait: this.wait(),
    };
  }
}

export class MoaRooms {
  readonly rooms = new Map<string, MoaRoom>();
  onPartyHostChanged?: (room: MoaRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as MoaFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) { data.chat ??= []; data.settings = { ...DEFAULT, ...data.settings }; this.rooms.set(data.code, new MoaRoom(data, directory, now)); }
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
    const now = this.now(), room = new MoaRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...DEFAULT }, match: 0, chat: [], said: 0 }, this.directory, this.now);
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
  drop(code: string) { if (this.rooms.delete(code)) rmSync(join(this.directory, code + ".json"), { force: true }); }
}
export function moaResult(room: MoaRoom) { const s = room.file.state; if (s?.step !== "over") return null; const { rank, winners } = finals(s); return { ranking: rank, winners }; }

export function attachMoa(io: Server, directory: string, options: Options = {}) {
  const store = new MoaRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "moa", code));
  const life = tokenRoomLifecycle(io, "moa", store.rooms, directory, channel, { socketPrefix: "moa", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: MoaRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.moaRoom === r) socket.emit(MOA_EVENTS.update, r.snapshot(r.me(socket.data.moaToken))); }
    seen.set(r.code, r.waitKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey()) broadcast(r); }
      catch (error) { console.error("moa tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("moa cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 100);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.moaRoom as MoaRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.moaToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.moaRoom = null; socket.data.moaToken = null; socket.data.moaPlayerId = null; broadcast(previous);
    };
    const attach = (r: MoaRoom, token: string | null) => {
      if (socket.data.moaRoom === r && socket.data.moaToken === token) return;
      leave(); socket.data.moaRoom = r; socket.data.moaToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.moaPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(MOA_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(MOA_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("moa:leave", req => { if (socket.data.moaRoom?.code === req.code) leave(); return {}; });
    on(MOA_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "moa", r.code)) fail("请从房间进入");
      const seated = socket.data.moaRoom === r ? r.me(socket.data.moaToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(MOA_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.moaRoom !== r || socket.data.moaToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && strict(req.action)) fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as MoaAction, partyOwnsRoom(io, "moa", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
