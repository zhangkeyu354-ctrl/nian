import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { choose } from "../../../packages/wandering-towers/src/bot.ts";
import { BASE, cleanOpts, MAX, MIN } from "../../../packages/wandering-towers/src/data.ts";
import { apply, setup, viewFor, waiting, type Move, type State } from "../../../packages/wandering-towers/src/engine.ts";
import { last, LIMIT, OFFLINE_MS, RATE } from "../../../packages/wandering-towers/src/pace.ts";
import { WFT_EVENTS, PHRASES, type Line, type WftAction, type WftSnapshot, type Settings } from "../../../packages/wandering-towers/src/protocol.ts";
import { afterEmpty } from "./empty-table.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

/** 验收脚本用：把电脑和演出调快，正式环境不设。 */
const PACE = Number(process.env.WFT_PACE) || 1;
/** 电脑动手之前想多久，另加最多这么多零头 */
export const WFT_BOT_MS = [700, 900] as const;
const DEFAULT: Settings = { ...BASE, pace: "normal" };

type Seat = { id: string; name: string; token: string; bot?: true };
type WftFile = { schema: 1; code: string; createdAt: number; updatedAt: number; version: number; hostId: string | null; players: Seat[]; state: State | null; settings: Settings; match: number; chat: Line[]; said: number };
type Options = { clock?: () => number; maxRooms?: number; idleMs?: number };

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const channel = (code: string) => "wft:" + code;
const fail = (message: string): never => { throw Error(message); };
const clean = (v: unknown, n: number) => typeof v === "string" ? Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu, "")).slice(0, n).join("") : "";
const cleanName = (v: unknown) => clean(v, 12);
/** 只有开局前改选项才核对版本。局里能不能做由引擎判断。 */
const strict = (action: unknown) => ["START", "SETTINGS"].includes((action as WftAction | undefined)?.type ?? "");

export class WftRoom {
  connections = new Map<string, number>();
  partyHostId: string | null = null;
  private away = new Map<string, number>();
  private spoke = new Map<string, number>();
  /** 现在这一步到什么时候为止。key 变了就重新算 */
  private step = { key: "", until: 0, total: 0 };
  /** 刚才那些动作要演到什么时候，演完才催人、电脑才动 */
  private show = 0;
  /** 每个电脑下一次动手的时间 */
  private due = new Map<number, number>();
  private empty = false;
  constructor(public file: WftFile, readonly directory: string, readonly now: () => number) {}
  get code() { return this.file.code; }
  get phase() { const s = this.file.state; return !s ? "lobby" : s.step === "over" ? "over" : "play"; }
  get playerCount() { return this.file.players.length; }
  live(p: Seat | undefined) { return !!p && (!!p.bot || !!this.connections.get(p.id)); }
  humansHere() { return this.file.players.some(p => !p.bot && !!this.connections.get(p.id)); }
  me(token: unknown) { return typeof token === "string" ? this.file.players.find(x => x.token === token && !x.bot) : undefined; }
  private newBot() {
    const names = ["阿柚", "木子", "老周", "小满", "栗子", "豆豆"], used = this.file.players.map(p => p.name);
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
  /** 走一步，并算出画面要演多久 */
  private play(seat: number, move: Move & { at?: number }) {
    const s = this.file.state; if (!s) return fail("请先开局"); if (move.at !== undefined && move.at !== s.seq) fail("桌面刚变过，请再点一次"); const was = s.seq;
    this.transact(() => apply(s, seat, move, randomInt)); this.show = Math.max(this.now(), this.show) + s.ev.filter(e => e.id > was).reduce((a, e) => a + last(e), 0) * RATE[this.file.settings.pace] * PACE;
  }
  private setting(raw: Partial<Settings>) {
    const f = this.file; if (!raw || typeof raw !== "object") fail("开局选项无效"); const { pace, ...opts } = raw;
    if (pace !== undefined && !Object.hasOwn(RATE, pace)) fail("没有这个节奏"); const { pace: was, ...old } = f.settings, next = { ...cleanOpts(opts, old), pace: pace ?? was }; this.transact(() => { f.settings = next; });
  }
  /** 为什么现在不能开局 */
  private why() { const f = this.file; if (f.players.some(p => !this.live(p))) return "请等所有玩家进入房间再开局"; return f.players.length < MIN ? "先坐下一个人" : ""; }
  private start(hostId: string | null) {
    const f = this.file, { pace: _, ...opts } = f.settings, host = f.players.findIndex(p => p.id === hostId);
    f.state = setup(f.players.length, opts, randomInt, opts.first === "host" && host >= 0 ? host : undefined); f.match++; f.chat = []; this.step.key = ""; this.show = this.now() + 2600 * PACE;
  }
  command(id: string, action: WftAction, party: boolean) {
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
      case "KICK_OFFLINE": if (party || !isHost || !lobby || action.target === id) fail("只能在普通房准备阶段移出离线成员"); if (this.live(target())) fail("该玩家已重新连接"); this.remove(action.target); return;
      case "TRANSFER_HOST": if (party || !isHost || !lobby && !over) fail("只可在普通房候场或结算时转让房主"); if (action.target === id || target().bot || !this.live(target())) fail("只能转给在线的其他玩家"); this.transact(() => { f.hostId = action.target; }); return;
      case "SAY": {
        if (seat < 0 || !s) fail("请先坐下"); if (!Number.isInteger(action.n) || !PHRASES[action.n]) fail("没有这句话"); const now = this.now(); if (now - (this.spoke.get(id) ?? 0) < 900) fail("说慢一点"); this.spoke.set(id, now);
        this.transact(() => { f.chat = [...f.chat, { id: ++f.said, seat, n: action.n }].slice(-20); }); return;
      }
      default: if (seat < 0) fail("请先坐下"); this.play(seat, action as Move & { at?: number });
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
  /** 对一下表：每走一步重新数，演出的时间另加。大家一起表态时，有人交了不重新数 */
  private clock() {
    const s = this.file.state; if (!s || s.step === "over") { this.step = { key: "", until: 0, total: 0 }; return; }
    const kind = s.step === "ask" ? s.ask!.kind : s.step, key = [this.file.match, s.seq, kind].join(":"); if (this.step.key === key) return;
    const total = LIMIT[kind] * 1000 * (this.file.settings.pace === "fast" ? .7 : this.file.settings.pace === "slow" ? 1.5 : 1); this.step = { key, until: Math.max(this.now(), this.show) + total, total }; this.due.clear();
  }
  /** 定时推进：电脑、断线代打、倒计时到点。返回画面有没有变。 */
  tick() {
    const s = this.file.state, now = this.now(); this.trackAway(); this.clock(); if (!s || s.step === "over") return false;
    if (!this.humansHere()) { this.empty = true; return false; }
    if (this.empty) { this.empty = false; this.step.until = afterEmpty(this.step.until, now); }
    const late = now >= this.step.until;
    for (const i of waiting(s)) {
      if (!late) {
        if (!this.auto(i)) continue;
        if (!this.due.has(i)) { this.due.set(i, Math.max(now, this.show) + (WFT_BOT_MS[0] + randomInt(WFT_BOT_MS[1])) * PACE); continue; } if (now < this.due.get(i)!) continue;
      }
      // 到点没动的人：问要不要插手的当作不插手，别的由电脑走一步
      this.due.delete(i); const quiet = late && !this.auto(i) && s.step === "ask" && ["window", "again", "ward", "free", "precise"].includes(s.ask!.kind); this.play(i, quiet ? { type: "PASS" } : choose(viewFor(s, i), i, randomInt)); return true;
    }
    return false;
  }
  /** 在等谁变了才重新发，数字由前端自己数。 */
  waitKey() { const w = this.wait(); return w ? this.step.key + w.offline : ""; }
  private wait(): WftSnapshot["wait"] {
    this.clock(); const s = this.file.state; if (!s || !this.step.key) return null; const now = this.now(), gone = waiting(s).find(i => !this.live(this.file.players[i]) && !this.auto(i));
    return { left: Math.max(0, this.step.until - now), total: this.step.total, hold: Math.max(0, this.show - now), offline: gone ?? null };
  }
  snapshot(p?: Seat): WftSnapshot {
    const f = this.file; this.trackAway();
    return {
      code: f.code, version: f.version, mySeat: p?.id ?? null, match: f.match, settings: f.settings, chat: f.chat,
      players: f.players.map((x, i) => ({ id: x.id, name: x.name, online: this.live(x), host: x.id === (this.partyHostId ?? f.hostId), ...(x.bot ? { bot: true } : {}), ...(!x.bot && f.state && this.auto(i) ? { auto: true } : {}) })),
      view: f.state ? viewFor(f.state, p ? f.players.indexOf(p) : -1) : null, wait: this.wait(),
    };
  }
}

export class WftRooms {
  readonly rooms = new Map<string, WftRoom>();
  onPartyHostChanged?: (room: WftRoom) => void;
  private intents = new Map<string, { code: string; at: number }>();
  constructor(readonly directory: string, readonly now: () => number = Date.now, readonly maxRooms = 300, readonly idleMs = 6 * 60 * 60 * 1000, private readonly protectedRoom: (code: string) => boolean = () => false) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory)) {
      if (!file.endsWith(".json") || !CODE.test(file.slice(0, -5))) continue;
      try {
        const data = JSON.parse(readFileSync(join(directory, file), "utf8")) as WftFile;
        if (data.schema === 1 && file === data.code + ".json" && Array.isArray(data.players)) { data.chat ??= []; data.settings = { ...DEFAULT, ...data.settings }; this.rooms.set(data.code, new WftRoom(data, directory, now)); }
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
    const now = this.now(), room = new WftRoom({ schema: 1, code, createdAt: now, updatedAt: now, version: 0, hostId: null, players: [], state: null, settings: { ...DEFAULT }, match: 0, chat: [], said: 0 }, this.directory, this.now);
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
export function wftResult(room: WftRoom) { const s = room.file.state; if (s?.step !== "over") return null; const { rank, win } = s.result!; return { ranking: rank, winners: win }; }

export function attachWft(io: Server, directory: string, options: Options = {}) {
  const store = new WftRooms(directory, options.clock, options.maxRooms, options.idleMs, code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "wft", code));
  const life = tokenRoomLifecycle(io, "wft", store.rooms, directory, channel, { socketPrefix: "wft", remove: r => store.drop(r.code) });
  const seen = new Map<string, string>();
  const broadcast = (r: WftRoom) => {
    for (const id of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) { const socket = io.sockets.sockets.get(id); if (socket?.data.wftRoom === r) socket.emit(WFT_EVENTS.update, r.snapshot(r.me(socket.data.wftToken))); }
    seen.set(r.code, r.waitKey());
  };
  store.onPartyHostChanged = broadcast;
  let nextPrune = 0;
  const loop = setInterval(() => {
    for (const r of store.rooms.values()) {
      try { if (r.tick() || r.file.state && r.humansHere() && seen.get(r.code) !== r.waitKey()) broadcast(r); }
      catch (error) { console.error("wft tick", error instanceof Error ? error.message : "tick failed"); }
    }
    if (Date.now() >= nextPrune) {
      nextPrune = Date.now() + 60_000;
      try { store.prune(); for (const code of seen.keys()) if (!store.rooms.has(code)) seen.delete(code); } catch (error) { console.error("wft cleanup", error instanceof Error ? error.message : "cleanup failed"); }
    }
  }, 100);
  loop.unref(); onEngineClose(io, () => clearInterval(loop));
  io.on("connection", (socket: Socket) => {
    const find = (code: unknown) => store.get(code) ?? fail("没有找到房间");
    const leave = () => {
      const previous = socket.data.wftRoom as WftRoom | undefined; if (!previous) return;
      const id = previous.me(socket.data.wftToken)?.id;
      if (id) { const n = previous.connections.get(id) ?? 0; if (n <= 1) previous.connections.delete(id); else previous.connections.set(id, n - 1); }
      socket.leave(channel(previous.code)); socket.data.wftRoom = null; socket.data.wftToken = null; socket.data.wftPlayerId = null; broadcast(previous);
    };
    const attach = (r: WftRoom, token: string | null) => {
      if (socket.data.wftRoom === r && socket.data.wftToken === token) return;
      leave(); socket.data.wftRoom = r; socket.data.wftToken = token; socket.join(channel(r.code));
      const id = r.me(token)?.id ?? null; socket.data.wftPlayerId = id; if (id) r.connections.set(id, (r.connections.get(id) ?? 0) + 1); broadcast(r);
    };
    const on = (event: string, fn: (req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...fn(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}) }); }
      catch (e) { const error = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(error) ? error : "操作未完成，请重试" }); }
    });
    life.attach(socket, broadcast);
    on(WFT_EVENTS.create, req => ({ code: store.create(req.requestId).code }));
    on(WFT_EVENTS.join, req => { const r = find(req.code), p = r.me(req.token); attach(r, p?.token ?? null); return { snapshot: r.snapshot(p), replaced: !!req.token && !p }; });
    on("wft:leave", req => { if (socket.data.wftRoom?.code === req.code) leave(); return {}; });
    on(WFT_EVENTS.claim, req => {
      const r = find(req.code); if (partyOwnsRoom(io, "wft", r.code)) fail("请从房间进入");
      const seated = socket.data.wftRoom === r ? r.me(socket.data.wftToken) : null; if (seated) return { token: seated.token };
      const name = cleanName(req.name); if (name && life.forRoom(r).request(name, socket)) return { pending: true };
      const { token } = r.claim(name); attach(r, token); return { token };
    });
    on(WFT_EVENTS.act, req => {
      const r = find(req.code), p = r.me(req.token) ?? fail("请先重新确认座位");
      if (socket.data.wftRoom !== r || socket.data.wftToken !== p.token) fail("请先重新确认座位");
      if (req.version !== r.file.version && strict(req.action)) fail("桌面已更新，请再点一次");
      r.command(p.id, req.action as WftAction, partyOwnsRoom(io, "wft", r.code)); broadcast(r); return {};
    });
    socket.on("disconnect", leave);
  });
  return store;
}
