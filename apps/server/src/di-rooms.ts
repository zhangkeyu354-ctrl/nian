import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import type { Server, Socket } from "socket.io";
import { DI, DI_INK_BATCH_LIMIT, type InkBatchReply, type Chat, type InkDelivery, type PlayerAction, type ReplayRound, type RoomSettings } from "../../../packages/shared/src/di-protocol.ts";
import { appendInk, emptyPage, type Book, type Page } from "../../../packages/drawing-impostor/src/ink.ts";
import { advance, approve, awards, customPrompt, DEFAULT_RULES, hintFrame, legalSize, matchView, putBallot, ROOM_MAX, ROOM_MIN, roundOf, scopeOf, startMatch, validateRules, type Match, type Person, type Prompt } from "../../../packages/drawing-impostor/src/rules.ts";
import { onEngineClose } from "./engine-close.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { loadPromptDeck } from "./di-deck.ts";

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const tableChannel = (code: string) => "di:" + code;
type Seat = Person & { token: string; ready: boolean };
type Journal = Omit<InkDelivery, "code">;
// Only each active seat/round is budgeted; finished rounds are compressed independently.
const MAX_SEAT_ROUND_BYTES = 1_200_000;
type File = {
  format: 1; code: string; version: number; updatedAt: number; hostId: string; party: boolean;
  players: Seat[]; prompts: Record<string, Prompt>; rules: RoomSettings; game: Match | null;
  books: Record<number, Book>; recent: string[];
};
export const defaultSettings: RoomSettings = { ...DEFAULT_RULES, capacity: ROOM_MAX, publicRoom: false };
export function roomSettings(v: Partial<RoomSettings>): RoomSettings {
  if (typeof v.capacity !== "number" || !Number.isInteger(v.capacity) || v.capacity < ROOM_MIN || v.capacity > ROOM_MAX ||
    typeof v.publicRoom !== "boolean") throw Error("房间设置无效");
  return { ...validateRules(v), capacity: v.capacity, publicRoom: v.publicRoom };
}
function asCode(v: unknown) {
  const code = typeof v === "string" ? v.trim().toUpperCase() : "";
  if (!ROOM_RE.test(code)) throw Error("请输入 6 位房号");
  return code;
}
export class DIRoom {
  readonly connections = new Map<string, Set<string>>();
  readonly writers = new Map<string, string>();
  readonly chat: Chat[] = [];
  readonly pending: Journal[] = [];
  readonly offline = new Map<string, number>();
  readonly inkQueue: InkDelivery[] = [];
  private lastChat = new Map<string, number>();
  private pageBytes = new WeakMap<Page, number>();
  private frozen: { match: string; round: number; book: Book } | undefined;
  constructor(public file: File, readonly directory: string, readonly pack: ReturnType<typeof loadPromptDeck>) {}
  get code() { return this.file.code; }
  get finished() { return this.file.game?.phase === "RESULT"; }
  get path() { return join(this.directory, this.code + ".json"); }
  get journalPath() { return this.path + ".ink"; }
  get onlineCount() { return this.file.players.filter(p => this.connections.get(p.id)?.size).length; }
  get currentBook() {
    const m = this.file.game;
    if (!m || m.phase === "ROLE" || m.phase === "RESULT") return {};
    return this.bookFor(roundOf(m).index, true);
  }
  // Kept as a current-round diagnostic, never a global lifetime limiter.
  get totalSize() { return JSON.stringify(this.currentBook).length; }
  private get archiveDir() { return join(this.directory, this.code + ".books"); }
  private archivePath(match: string, round: number) {
    if (!/^[0-9a-f-]{36}$/i.test(match) || !Number.isInteger(round) || round < 1) throw Error("画册编号无效");
    return join(this.archiveDir, match + "." + round + ".json.gz");
  }
  private bookFor(round: number, cache = false): Book {
    const m = this.file.game;
    if (!m) return {};
    const livingBook = this.file.books[round];
    if (livingBook) return livingBook;
    if (this.frozen?.match === m.id && this.frozen.round === round) return this.frozen.book;
    const path = this.archivePath(m.id, round);
    if (!existsSync(path)) return {};
    const book = JSON.parse(gunzipSync(readFileSync(path), { maxOutputLength: 25_000_000 }).toString("utf8")) as Book;
    if (cache) this.frozen = { match: m.id, round, book };
    return book;
  }
  private archive(round: number, cache: boolean) {
    const m = this.file.game, book = this.file.books[round];
    if (!m || !book) return;
    const path = this.archivePath(m.id, round);
    mkdirSync(this.archiveDir, { recursive: true, mode: 0o700 });
    writeFileSync(path + ".tmp", gzipSync(JSON.stringify(book), { level: 1 }), { mode: 0o600 });
    renameSync(path + ".tmp", path);
    // The archive is durable before the pointer disappears from the next atomic snapshot.
    delete this.file.books[round];
    if (cache) this.frozen = { match: m.id, round, book };
  }
  migrateBooks() {
    const m = this.file.game;
    if (!m) return;
    const current = roundOf(m).index;
    const stale = Object.keys(this.file.books).map(Number).filter(n => n !== current || m.phase !== "DRAW");
    stale.forEach(n => this.archive(n, false));
    if (stale.length) this.save();
  }
  get isIdle() { return !this.onlineCount; }
  player(token: unknown) { return typeof token === "string" && token ? this.file.players.find(p => p.token === token) : undefined; }
  claim(input: unknown, ready = false) {
    if (this.file.game && !this.finished) throw Error("本局已开始，先看画或等下一局");
    if (this.file.players.length >= this.file.rules.capacity) throw Error("房间已经坐满");
    const name = typeof input === "string" ? input.normalize("NFC").trim() : "";
    if (!name || Array.from(name).length > 16 || /[\p{Cc}\p{Cf}]/u.test(name)) throw Error("请输入 1 到 16 个可见字符作为昵称");
    if (this.file.players.some(p => p.name.toLowerCase() === name.toLowerCase())) throw Error("这个名字已被使用");
    const taken = new Set(this.file.players.map(p => p.style));
    let style = 0;
    while (taken.has(style)) style++;
    const p: Seat = { id: randomBytes(9).toString("hex"), token: randomBytes(32).toString("hex"), name, style, ready };
    this.file.players.push(p);
    if (!this.file.hostId) this.file.hostId = p.id;
    this.offline.set(p.id, Date.now());
    this.save();
    return p;
  }
  get displayStatus() { return this.finished ? "finished" : this.file.game ? "playing" : "waiting"; }
  getChatChannel(id: string | null): Chat["channel"] {
    if (!this.file.game || this.finished) return "lobby";
    return id && this.file.game.actors[id] && !this.file.game.actors[id]!.out ? "table" : "audience";
  }
  snapshot(token?: unknown) {
    const f = this.file, now = Date.now(), me = this.player(token)?.id ?? null, channel = this.getChatChannel(me);
    return {
      code: f.code, version: f.version, me, hostId: f.hostId, settings: f.rules, party: f.party, testPack: this.pack.test,
      promptPacks: [...new Set(this.pack.prompts.flatMap(p => p.pack ? [p.pack] : []))].map(name => ({ name, size: this.pack.prompts.filter(p => p.pack === name).length })),
      seats: f.players.map((p, seat) => ({
        id: p.id, name: p.name, style: p.style, seat, online: !!this.connections.get(p.id)?.size,
        ready: p.ready, suppliedPrompt: !!f.prompts[p.id],
      })),
      view: f.game ? matchView(f.game, me, now) : null, serverNow: now,
      chat: me ? this.chat.filter(c => c.channel === channel).slice(-35) : [],
      awards: this.finished && f.game ? awards(f.game) : null,
    };
  }
  save() {
    this.file.version++;
    this.file.updatedAt = Date.now();
    writeFileSync(this.path + ".tmp", JSON.stringify(this.file), { mode: 0o600 });
    renameSync(this.path + ".tmp", this.path);
    // If interrupted before truncation the monotonic page revision avoids duplicated ink at load.
    writeFileSync(this.journalPath, "", { mode: 0o600 });
    this.pending.length = 0;
  }
  flushInk() {
    if (!this.pending.length) return;
    appendFileSync(this.journalPath, this.pending.map(op => JSON.stringify(op) + "\n").join(""), { mode: 0o600 });
    this.pending.length = 0;
  }
  remove() {
    rmSync(this.path, { force: true });
    rmSync(this.journalPath, { force: true });
    rmSync(this.archiveDir, { recursive: true, force: true });
  }
  restoreInk() {
    if (!existsSync(this.journalPath)) return;
    for (const line of readFileSync(this.journalPath, "utf8").split("\n")) {
      if (!line) continue;
      try {
        const j = JSON.parse(line) as Journal, game = this.file.game;
        // An older journal can survive a crash after the finish snapshot/archival beat.
        if (!game || game.phase !== "DRAW" || j.match !== game.id || !game.actors[j.seat] || roundOf(game).index !== j.round) continue;
        const book = this.file.books[j.round] ??= {};
        const page = book[j.seat] ??= emptyPage();
        if (j.ink.revision !== page.revision + 1) continue;
        page.ops.push(j.ink);
        page.revision = j.ink.revision;
      } catch { /* Ignore incomplete last record after restart. */ }
    }
  }
  maybeTransfer(now: number) {
    if (this.file.party || this.file.game && !this.finished) return false;
    const old = this.file.hostId;
    if (this.connections.get(old)?.size || now - (this.offline.get(old) ?? now) < 45_000) return false;
    const newHost = this.file.players.find(p => this.connections.get(p.id)?.size);
    if (!newHost || newHost.id === old) return false;
    this.file.hostId = newHost.id;
    this.save();
    return true;
  }
  requireHost(p: Seat) {
    if (this.file.hostId !== p.id) throw Error("只有房主能做这项操作");
  }
  start(p: Seat, now: number) {
    this.requireHost(p);
    if (this.file.game) throw Error("请先回准备席");
    const seats = this.file.players.filter(s => this.connections.get(s.id)?.size);
    if (!legalSize(seats.length, this.file.rules.impostors)) throw Error("现在的人数与内鬼设置不匹配");
    if (seats.some(s => s.id !== p.id && !s.ready)) throw Error("还有朋友没准备好");
    if (this.file.rules.pack && !this.pack.prompts.some(p => p.pack === this.file.rules.pack)) throw Error("请重新选择题包");
    const f = this.file, prompts = this.pack.prompts.concat(Object.entries(f.prompts).map(([author, saved]) => customPrompt(saved.text, author)));
    f.game = startMatch(seats.map(({ id, name, style }) => ({ id, name, style })), f.rules, prompts, randomInt(0, 2 ** 32), randomUUID(), now, f.recent);
    f.books = {};
    this.frozen = undefined;
    this.pageBytes = new WeakMap();
    this.chat.length = 0;
    this.save();
  }
  ink(p: Seat, scope: unknown, action: unknown, now: number) {
    const m = this.file.game;
    if (!m || m.phase !== "DRAW" || scope !== scopeOf(m) || (m.until ?? 0) <= now || !m.actors[p.id] || m.actors[p.id]!.out) throw Error("这张纸已收笔");
    const round = roundOf(m).index, book = this.file.books[round] ??= {};
    const page = book[p.id] ??= emptyPage();
    const { ink, accepted } = appendInk(page, action, now, a => {
      const used = this.pageBytes.get(page) ?? page.ops.reduce((bytes, op) => bytes + Buffer.byteLength(JSON.stringify(op)) + 1, 0);
      const upcoming = Buffer.byteLength(JSON.stringify({ ...a, revision: page.revision + 1, at: now })) + 1;
      if (used + upcoming > MAX_SEAT_ROUND_BYTES) throw Error("你的本轮画纸容量已满，下一轮会恢复");
      this.pageBytes.set(page, used + upcoming);
    });
    if (accepted) {
      const j = { match: m.id, round, seat: p.id, ink };
      this.pending.push(j);
      this.inkQueue.push({ ...j, code: this.code });
    }
    return { ink, revision: page.revision };
  }
  step(now: number) {
    const m = this.file.game;
    if (!m) return false;
    const before = m.phase, round = roundOf(m).index;
    if (advance(m, now)) {
      if (before === "DRAW") this.archive(round, true);
      if (this.finished || round !== roundOf(m).index) this.frozen = undefined;
      if (this.finished) this.file.recent = [...this.file.recent, ...m.used].slice(-12);
      this.save();
      return true;
    }
    const hint = hintFrame(m, now);
    if (m.phase === "DRAW" && hint !== m.lastHintFrame) {
      m.lastHintFrame = hint;
      this.file.version++;
      return true;
    }
    return false;
  }
  action(p: Seat, scope: unknown, input: PlayerAction, now: number) {
    if (!input || typeof input !== "object") throw Error("操作无效");
    const f = this.file, m = f.game;
    switch (input.type) {
      case "SETTINGS": {
        this.requireHost(p);
        if (m) throw Error("开局后不能改房规");
        const next = roomSettings({ ...f.rules, ...input.settings, ...(f.party ? { publicRoom: false } : {}) });
        if (next.pack && !this.pack.prompts.some(p => p.pack === next.pack)) throw Error("题包不存在");
        if (next.capacity < f.players.length) throw Error("不能把上限设得比已入座人数少");
        f.rules = next;
        break;
      }
      case "READY":
        if (m || typeof input.ready !== "boolean") throw Error("开局后不能取消准备");
        p.ready = input.ready;
        break;
      case "PROFILE": {
        if (m) throw Error("请在准备区更改昵称与头像");
        const name = typeof input.name === "string" ? input.name.normalize("NFC").trim() : "";
        if (!name || Array.from(name).length > 16 || /[\p{Cc}\p{Cf}]/u.test(name) ||
          f.players.some(x => x.id !== p.id && x.name.toLowerCase() === name.toLowerCase()) ||
          !Number.isInteger(input.style) || input.style < 0 || input.style > 11) throw Error("昵称或头像不可用，请检查重名");
        p.name = name;
        p.style = input.style;
        break;
      }
      case "KICK":
        this.requireHost(p);
        if (m || f.party || typeof input.seat !== "string" || input.seat === p.id || !f.players.some(x => x.id === input.seat)) throw Error("不能移出这个座位");
        f.players = f.players.filter(x => x.id !== input.seat);
        delete f.prompts[input.seat];
        break;
      case "PROMPT":
        if (m || f.rules.prompts !== "friends") throw Error("现在不能出自订题");
        if (input.text === "") delete f.prompts[p.id];
        else f.prompts[p.id] = customPrompt(input.text, p.id);
        break;
      case "START":
        this.start(p, now);
        return;
      case "ACK_PHASE":
        if (!m || scope !== scopeOf(m)) throw Error("这一步已结束");
        approve(m, p.id);
        break;
      case "SELECT":
        if (!m || scope !== scopeOf(m) || typeof input.lock !== "boolean" || (input.target !== null && typeof input.target !== "string")) throw Error("这一票已过时");
        putBallot(m, p.id, input.target, input.lock, now);
        break;
      case "REMATCH":
        this.requireHost(p);
        if (!this.finished) throw Error("请先结束这局");
        if (f.party) throw Error("派对房请走上方「派对房」或「同一批人再来」");
        f.game = null;
        f.books = {};
        f.prompts = {};
        this.frozen = undefined;
        this.pageBytes = new WeakMap();
        f.players.forEach(s => { s.ready = false; });
        this.chat.length = 0;
        break;
      case "CHAT": {
        const channel = this.getChatChannel(p.id);
        if (input.channel !== undefined && input.channel !== channel) throw Error("聊天频道已切换，消息没有发出。");
        if (typeof input.text !== "string") throw Error("请输入文字");
        const text = input.text.trim().replace(/[\p{Cc}\p{Cf}]/gu, " ");
        if (!text || Array.from(text).length > 160) throw Error("请输入 1 至 160 字");
        if (now - (this.lastChat.get(p.id) ?? 0) < 450) throw Error("发送过快");
        this.lastChat.set(p.id, now);
        this.chat.push({ id: randomBytes(6).toString("hex"), name: p.name, text, at: now, channel });
        if (this.chat.length > 120) this.chat.shift();
        this.file.version++;
        return;
      }
      case "LEAVE":
        if (f.party) throw Error("派对房请使用上方的回房操作");
        if (m && !this.finished) return; // Rejoinable until match ends; this is not a gameplay elimination.
        f.players = f.players.filter(s => s.id !== p.id);
        delete f.prompts[p.id];
        if (p.id === f.hostId) f.hostId = f.players.find(s => this.connections.get(s.id)?.size)?.id ?? f.players[0]?.id ?? "";
        break;
      default:
        throw Error("操作不支持");
    }
    this.save();
    if (input.type === "REMATCH") rmSync(this.archiveDir, { recursive: true, force: true });
  }
  replay(p: Seat, round: unknown): ReplayRound {
    const m = this.file.game;
    if (!m || !this.finished || !m.actors[p.id]) throw Error("本局结束后，参赛者才能翻画册");
    const r = m.records.find(x => x.index === round);
    if (!r) throw Error("没有这个回合");
    const unpack = (record: typeof r.dayVotes) => Object.entries(record ?? {}).map(([by, b]) => ({ by, target: b.target, at: b.at }));
    return {
      round: r.index, prompt: r.prompt.text, author: r.prompt.author ? m.actors[r.prompt.author]?.name ?? null : null,
      inkStartedAt: r.inkStartedAt, drawDuration: m.rules.draw * 1000, book: this.bookFor(r.index),
      votes: unpack(r.dayVotes), nightVotes: unpack(r.nightVotes), day: r.day, night: r.night, winner: m.winner,
    };
  }
}
export function attachDrawingImpostor(io: Server, directory: string, options: { maxRooms?: number; idleMs?: number } = {}) {
  const roomMax = options.maxRooms ?? 100, idleMs = options.idleMs ?? 3_600_000;
  const pack = loadPromptDeck(), rooms = new Map<string, DIRoom>();
  mkdirSync(directory, { recursive: true });
  for (const file of readdirSync(directory)) {
    const code = file.endsWith(".json") ? file.slice(0, -5) : "";
    if (!ROOM_RE.test(code)) continue;
    try {
      const saved = JSON.parse(readFileSync(join(directory, file), "utf8")) as File;
      if (saved.format !== 1 || saved.code !== code) continue;
      const r = new DIRoom(saved, directory, pack);
      if (Date.now() - saved.updatedAt > idleMs) { r.remove(); continue; }
      saved.players.forEach(p => r.offline.set(p.id, Date.now()));
      r.restoreInk();
      r.migrateBooks();
      rooms.set(code, r);
    } catch (e) { console.warn("画里有鬼：跳过损坏的房间记录", code, e); }
  }
  const lifecycle = tokenRoomLifecycle(io, "di", rooms, directory, tableChannel, { remove: r => r.remove() });
  const prune = (now: number) => {
    for (const [code, r] of rooms) if (!r.onlineCount && now - r.file.updatedAt > idleMs) {
      if (io.sockets.adapter.rooms.get(tableChannel(r.code))?.size) continue;
      r.remove();
      rooms.delete(code);
    }
  };
  const create = (settings: RoomSettings, party: boolean) => {
    prune(Date.now());
    if (rooms.size >= roomMax) throw Error("新房间暂时已满，请稍后再试");
    let code: string;
    do { code = Array.from({ length: 6 }, () => CHARS[randomInt(CHARS.length)]).join(""); } while (rooms.has(code));
    const r = new DIRoom({ format: 1, code, hostId: "", updatedAt: Date.now(), version: 0,
      party, players: [], prompts: {}, rules: roomSettings(settings), game: null, recent: [], books: {} }, directory, pack);
    rooms.set(code, r);
    return r;
  };
  const broadcast = (r: DIRoom) => {
    for (const sid of io.sockets.adapter.rooms.get(tableChannel(r.code)) ?? []) {
      const s = io.sockets.sockets.get(sid);
      if (s && s.data.diRoom === r) s.emit(DI.update, r.snapshot(s.data.diToken));
    }
  };
  const timer = setInterval(() => {
    const now = Date.now();
    for (const r of rooms.values()) {
      if (r.inkQueue.length) io.to(tableChannel(r.code)).emit(DI.inkEvent, r.inkQueue.splice(0));
      if (r.step(now) || r.maybeTransfer(now)) broadcast(r);
    }
  }, 60);
  const flush = setInterval(() => {
    for (const r of rooms.values()) r.flushInk();
  }, 800);
  const pruneTimer = setInterval(() => prune(Date.now()), 60_000);
  [timer, flush, pruneTimer].forEach(t => t.unref());
  onEngineClose(io, () => { [timer, flush, pruneTimer].forEach(t => clearInterval(t)); for (const r of rooms.values()) r.flushInk(); });
  function find(value: unknown) {
    const r = rooms.get(asCode(value));
    if (!r) throw Error("房间不存在或已结束");
    return r;
  }
  const list = () => [...rooms.values()].filter(r => r.file.rules.publicRoom && !r.file.party && r.onlineCount).slice(0, 50)
    .map(r => ({ code: r.code, online: r.onlineCount, occupied: r.file.players.length, capacity: r.file.rules.capacity, impostors: r.file.rules.impostors, phase: r.displayStatus }));
  io.on("connection", socket => {
    lifecycle.attach(socket, broadcast);
    const detach = (s: Socket, emit = true) => {
      const r = s.data.diRoom as DIRoom | undefined, p = r?.player(s.data.diToken);
      s.data.diRoom = undefined;
      s.data.diToken = undefined;
      s.data.diPlayerId = undefined;
      if (!r) return;
      s.leave(tableChannel(r.code));
      if (p) {
        r.connections.get(p.id)?.delete(s.id);
        if (!r.connections.get(p.id)?.size) {
          r.offline.set(p.id, Date.now());
          r.file.version++;
        }
        if (r.writers.get(p.id) === s.id) r.writers.delete(p.id);
      }
      if (emit) broadcast(r);
    };
    const bind = (r: DIRoom, p?: Seat) => {
      const previous = p && r.writers.get(p.id);
      if (previous && previous !== socket.id) {
        const old = io.sockets.sockets.get(previous);
        if (old) { old.emit(DI.replaced, { code: r.code }); detach(old, false); }
      }
      detach(socket, false);
      if (p) {
        r.connections.set(p.id, new Set([socket.id]));
        r.writers.set(p.id, socket.id);
        r.offline.delete(p.id);
      }
      socket.data.diToken = p?.token;
      socket.data.diPlayerId = p?.id;
      socket.data.diRoom = r;
      socket.join(tableChannel(r.code));
      r.file.version++;
      broadcast(r);
    };
    function attached(req: Record<string, unknown>) {
      const r = find(req.code);
      if (socket.data.diRoom !== r) throw Error("请重新连接房间");
      return r;
    }
    function auth(req: Record<string, unknown>) {
      const r = attached(req), token = socket.data.diToken, p = r.player(token);
      if (!p || req.token !== token || r.writers.get(p.id) !== socket.id) throw Error("此座位未连接");
      if (r.step(Date.now())) broadcast(r);
      return { r, p };
    }
    let inkAt = 0, inkCount = 0, inkBytes = 0;
    const handle = (event: string, fn: (req: Record<string, unknown>) => object) => {
      socket.on(event, (value: unknown, ack: unknown) => {
        if (typeof ack !== "function") return;
        try {
          const req = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
          ack({ ok: true, ...fn(req) });
        } catch (e) { ack({ ok: false, error: e instanceof Error ? e.message : "操作未完成" }); }
      });
    };
    handle(DI.list, () => ({ rooms: list() }));
    handle(DI.create, req => {
      const r = create(roomSettings({ ...defaultSettings, ...(typeof req.settings === "object" ? req.settings as Partial<RoomSettings> : {}) }), false);
      try {
        const p = r.claim(req.name);
        bind(r, p);
        return { snapshot: r.snapshot(p.token), token: p.token, book: {} };
      } catch (e) { rooms.delete(r.code); r.remove(); throw e; }
    });
    handle(DI.enter, req => {
      const r = find(req.code), p = r.player(req.token);
      if (!p && (io.sockets.adapter.rooms.get(tableChannel(r.code))?.size ?? 0) >= 40 && socket.data.diRoom !== r) throw Error("观众已满");
      r.step(Date.now());
      bind(r, p);
      return { snapshot: r.snapshot(p?.token), book: r.currentBook, replaced: !!req.token && !p };
    });
    handle(DI.claim, req => {
      const r = attached(req);
      if (r.player(socket.data.diToken)) throw Error("你已经坐下了");
      if (r.file.party) throw Error("请从派对房取得座位");
      const name = typeof req.name === "string" ? req.name.trim() : "";
      if (name && r.file.players.some(p => p.name === name) && lifecycle.forRoom(r).request(name, socket)) {
        return { pending: true, snapshot: r.snapshot(), book: r.currentBook };
      }
      const p = r.claim(req.name);
      bind(r, p);
      return { token: p.token, snapshot: r.snapshot(p.token), book: r.currentBook };
    });
    handle(DI.action, req => {
      const { r, p } = auth(req), action = req.action as PlayerAction;
      const kicked = action?.type === "KICK" ? r.writers.get(action.seat) : undefined;
      r.action(p, req.scope, action, Date.now());
      if (kicked && action.type === "KICK") {
        const old = io.sockets.sockets.get(kicked);
        if (old) { old.emit(DI.left, { code: r.code }); detach(old, false); }
        r.writers.delete(action.seat);
        r.connections.delete(action.seat);
        r.offline.delete(action.seat);
      }
      if (action?.type === "LEAVE") { detach(socket); return { left: true }; }
      r.step(Date.now());
      broadcast(r);
      return { snapshot: r.snapshot(p.token) };
    });
    const allowInk = (now: number, added: number, bytes: number) => {
      if (now >= inkAt + 1000) { inkCount = 0; inkBytes = 0; inkAt = now; }
      if (inkCount + added > 54 || inkBytes + bytes > 95_000) return Math.max(50, 1000 - (now - inkAt));
      inkCount += added;
      inkBytes += bytes;
      return 0;
    };
    handle(DI.ink, req => {
      const now = Date.now(), bytes = Buffer.byteLength(JSON.stringify(req));
      if (bytes > 10_000 || allowInk(now, 1, bytes)) throw Error("画笔同步太快，正在重新校对");
      const { r, p } = auth(req);
      return r.ink(p, req.scope, req.action, now);
    });
    handle(DI.inkBatch, (req): InkBatchReply => {
      const now = Date.now(), batch = req.actions;
      if (!Array.isArray(batch) || batch.length < 1 || batch.length > DI_INK_BATCH_LIMIT) throw Error("画笔批次无效");
      const bytes = Buffer.byteLength(JSON.stringify(req));
      if (bytes > 24_000) throw Error("画笔批次过大");
      const { r, p } = auth(req);
      const retryAfter = allowInk(now, batch.length, bytes);
      if (retryAfter) return { retryAfter };
      const results: NonNullable<InkBatchReply["results"]> = [];
      // Socket.IO delivers frames in order. Run each bounded batch synchronously in input order.
      for (const action of batch) {
        const id = typeof action?.id === "string" ? action.id : "";
        try { results.push({ id, ink: r.ink(p, req.scope, action, now).ink }); }
        catch (e) { results.push({ id, error: e instanceof Error ? e.message : "画笔未送达" }); }
      }
      return { results };
    });
    handle(DI.page, req => {
      const r = attached(req), game = r.file.game;
      if (!game || req.match !== game.id || req.round !== roundOf(game).index || typeof req.seat !== "string" || !game.actors[req.seat]) throw Error("画纸已换");
      return { page: r.currentBook[req.seat] ?? emptyPage() };
    });
    handle(DI.replay, req => {
      const { r, p } = auth(req);
      if (req.match !== r.file.game?.id) throw Error("本局已收起来");
      return { replay: r.replay(p, req.round) };
    });
    socket.on("disconnect", () => detach(socket));
  });
  return { rooms, create, list, broadcast };
}
export type DIStore = ReturnType<typeof attachDrawingImpostor>;
