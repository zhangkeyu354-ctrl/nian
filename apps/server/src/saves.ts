import { createHash, randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Server, Socket } from "socket.io";
import { SAVE_EVENTS, type SaveCard } from "../../../packages/shared/src/saves-protocol.ts";
import { deviceFromCookie } from "./device.ts";

/**
 * 关卡类游戏通用的存档（2026-12-25，站长要求）：打过的关记在「这一桌人」名下，下次其中任何一个人开房间都能接着打。
 * 认人靠每台设备的随机编号（cookie zl_d，见 device.ts），存盘前打乱，不存原编号。换了手机、清了浏览器，用 6 位存档码。
 * 存的是关与关之间的进度，不是一局打到一半的牌面；一局之内的断线接回由各游戏的房间存档负责。
 * 接入办法见 docs/关卡存档接入办法.md。
 */
export interface SaveSeat { player: string; name: string; /** 存档里归他的位置（英雄、座位），下次按这个对回去 */ slot?: string }
interface Mate { device: string; name: string; slot?: string }
interface Meta { id: string; game: string; code: string; /** 正在用这份存档的房间；别的房间接走以后，旧房间再存就另起一份 */ room: string | null; crew: Mate[]; since: number; at: number; title: string; detail: string }
interface SaveFile extends Meta { schema: 1; data: unknown }

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DAY = 24 * 3600_000;
/** 这么久没人碰就清掉 */
const KEEP_MS = 400 * DAY;
const MAX_SAVES = 5000, MAX_CREW = 12, SHOWN = 6;

export const deviceKey = (id: string) => createHash("sha256").update("zl-save:" + id).digest("hex").slice(0, 24);
const deviceOf = (socket: Socket) => { const d = deviceFromCookie(socket.handshake.headers.cookie, "9999-12-31"); return d && deviceKey(d.id); };

export class SaveStore {
  private index = new Map<string, Meta>();
  /** 每份存档上次写下的内容，没变就不重复写盘 */
  private last = new Map<string, string>();
  constructor(readonly directory: string, readonly now: () => number = Date.now) {
    mkdirSync(directory, { recursive: true });
    for (const name of readdirSync(directory)) {
      if (!/^[a-f0-9]{16}\.json$/.test(name)) continue;
      try {
        const { data: _data, schema, ...meta } = JSON.parse(readFileSync(join(directory, name), "utf8")) as SaveFile;
        if (schema === 1 && meta.id + ".json" === name && Array.isArray(meta.crew)) this.index.set(meta.id, meta);
      } catch { console.warn("跳过读不出来的关卡存档", name); }
    }
    this.prune();
  }
  private path(id: string) { return join(this.directory, id + ".json"); }
  private put(meta: Meta, data: unknown) {
    const target = this.path(meta.id);
    writeFileSync(target + ".tmp", JSON.stringify({ schema: 1, ...meta, data } satisfies SaveFile), { mode: 0o600 });
    renameSync(target + ".tmp", target);
    this.index.set(meta.id, meta);
  }
  private drop(id: string) { this.index.delete(id); this.last.delete(id); rmSync(this.path(id), { force: true }); }
  prune() {
    const now = this.now();
    for (const m of [...this.index.values()]) if (now - m.at > KEEP_MS) this.drop(m.id);
    if (this.index.size > MAX_SAVES) for (const m of [...this.index.values()].sort((a, b) => a.at - b.at).slice(0, this.index.size - MAX_SAVES)) this.drop(m.id);
  }
  bound(room: string) { for (const m of this.index.values()) if (m.room === room) return m; return null; }
  byCode(game: string, code: string) { for (const m of this.index.values()) if (m.game === game && m.code === code) return m; return null; }
  read(id: string): unknown { try { return (JSON.parse(readFileSync(this.path(id), "utf8")) as SaveFile).data; } catch { return null; } }
  /** 这些设备参加过的存档：今天到场的人越多越靠前，其次看哪份最近玩过 */
  of(game: string, devices: string[]) {
    const here = (m: Meta) => m.crew.filter(c => devices.includes(c.device)).length;
    return [...this.index.values()].filter(m => m.game === game && m.title && here(m)).sort((a, b) => here(b) - here(a) || b.at - a.at);
  }
  private newCode(game: string, prefer?: string | null) {
    if (prefer && /^[A-Z0-9]{6}$/.test(prefer) && !this.byCode(game, prefer)) return prefer;
    let code: string; do code = Array.from({ length: 6 }, () => CHARS[randomInt(CHARS.length)]).join(""); while (this.byCode(game, code));
    return code;
  }
  /** 存下这个房间的进度，返回存档码。title 为空表示还没打出进度，先不给人看。写盘失败不能让对局停下来。 */
  write(game: string, room: string, data: unknown, label: { title: string; detail?: string }, crew: Mate[], prefer?: string | null): string | null {
    const old = this.bound(room);
    try {
      const mates = new Map((old?.crew ?? []).map(c => [c.device, c]));
      for (const c of crew) { mates.delete(c.device); mates.set(c.device, c); }
      const meta: Meta = { id: old?.id ?? randomBytes(8).toString("hex"), game, code: old?.code ?? this.newCode(game, prefer), room, crew: [...mates.values()].slice(-MAX_CREW), since: old?.since ?? this.now(), at: this.now(), title: label.title, detail: label.detail ?? "" };
      // 人的先后会变，内容没变就不写
      const seen = JSON.stringify([data, meta.title, meta.detail, [...meta.crew].sort((a, b) => a.device < b.device ? -1 : 1)]);
      if (old && this.last.get(old.id) === seen) return old.code;
      this.put(meta, data); this.last.set(meta.id, seen);
      return meta.code;
    } catch (error) { console.warn("关卡存档没写进去", game, String(error)); return old?.code ?? null; }
  }
  /** 房间接着用这份存档；返回撤销办法 */
  bind(id: string, room: string) {
    const target = this.index.get(id), before = this.bound(room); if (!target) throw Error("这份存档不在了");
    if (before === target) return () => {};
    const owner = target.room, set = (m: Meta | null, to: string | null) => { if (m) this.put({ ...m, room: to }, this.read(m.id)); };
    set(before, null); set(target, room);
    return () => { set(this.index.get(id) ?? null, owner); set(before && this.index.get(before.id) || null, room); };
  }
  /** 房间从头开始：原来那份留着，之后另存一份 */
  release(room: string) { const m = this.bound(room); if (m) this.put({ ...m, room: null }, this.read(m.id)); }
}

const stores = new Map<string, SaveStore>();
/** 同一个目录只开一份；各游戏传自己的房间目录，存档放在它旁边的 saves/ */
export function saveStoreBeside(roomDirectory: string) {
  const dir = resolve(roomDirectory, "..", "saves"), hit = stores.get(dir);
  if (hit) return hit;
  const made = new SaveStore(dir); stores.set(dir, made);
  setInterval(() => made.prune(), DAY).unref();
  return made;
}

export interface SaveGame<D> {
  game: string;
  store: SaveStore;
  /** Socket.IO 频道名 */
  channel(code: string): string;
  /** 这条连接坐在哪个房间哪个座位；没坐下返回 null */
  seat(socket: Socket): (SaveSeat & { code: string }) | null;
  /** key 要能分清先后用了同一个房号的两个房间，通常是 房号:创建时间；open 是现在能不能读档（还没开局） */
  room(code: string): { key: string; host: string | null; open: boolean } | null;
  /** 检查读出来的内容，旧版本缺的字段在这里补上；认不出来返回 null */
  clean(data: unknown): D | null;
  label(data: D): { title: string; detail?: string };
  /** 把进度装进还没开局的房间，存盘并广播。slots 是 座位 → 上次的位置。装不了就抛中文错误，不能留下改了一半的房间 */
  load(code: string, data: D, slots: Map<string, string>, saveCode: string): void;
  /** 以前自己存过一套的游戏，用旧存档码找 */
  old?(saveCode: string): unknown;
}
export interface SaveLink<D> {
  /** 进度有变化就调用，返回存档码；内容没变不会重复写盘 */
  write(code: string, data: D, prefer?: string | null): string | null;
  /** 房主选了从头开始 */
  release(code: string): void;
}

const games = new WeakMap<Server, Map<string, SaveGame<never>>>();
const fail = (message: string): never => { throw Error(message); };

export function attachSaves<D>(io: Server, def: SaveGame<D>): SaveLink<D> {
  let all = games.get(io);
  if (!all) { all = new Map(); games.set(io, all); listen(io, all); }
  all.set(def.game, def as unknown as SaveGame<never>);
  return {
    write(code, data, prefer) { const room = def.room(code); return room && def.store.write(def.game, room.key, data, def.label(data), present(io, def, code).map(({ device, name, slot }) => ({ device, name, ...(slot ? { slot } : {}) })), prefer); },
    release(code) { const room = def.room(code); if (room) def.store.release(room.key); },
  };
}

/** 现在坐在房间里、认得出设备的人 */
function present<D>(io: Server, def: SaveGame<D>, code: string) {
  const out: (SaveSeat & { device: string })[] = [];
  for (const id of io.sockets.adapter.rooms.get(def.channel(code)) ?? []) {
    const socket = io.sockets.sockets.get(id), seat = socket && def.seat(socket), device = socket && deviceOf(socket);
    if (seat && device && seat.code === code) out.push({ player: seat.player, name: seat.name, slot: seat.slot, device });
  }
  return out;
}

function listen(io: Server, all: Map<string, SaveGame<never>>) {
  const card = (m: Meta, here: string[]): SaveCard => ({ id: m.id, code: m.code, title: m.title, detail: m.detail, at: m.at, names: m.crew.map(c => c.name), here: m.crew.filter(c => here.includes(c.device)).length });
  io.on("connection", socket => {
    let tries: number[] = [];
    const on = (event: string, fn: (def: SaveGame<never>, seat: SaveSeat & { code: string }, req: Record<string, unknown>) => object) => socket.on(event, (raw: unknown, ack: unknown) => {
      if (typeof ack !== "function") return;
      try {
        const req = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>, def = all.get(String(req.game)) ?? fail("这款游戏没有存档"), seat = def.seat(socket);
        if (!seat || seat.code !== req.code) fail("请先坐下");
        ack({ ok: true, ...fn(def, seat!, req) });
      } catch (e) { const m = e instanceof Error ? e.message : ""; ack({ ok: false, error: /^\p{Script=Han}/u.test(m) ? m : "读档没成功，请再试一次" }); }
    });
    on(SAVE_EVENTS.list, (def, seat) => {
      const room = def.room(seat.code) ?? fail("没有找到房间"), here = present(io, def, seat.code).map(p => p.device), mine = deviceOf(socket), host = room.host === seat.player;
      // 房主看得到全桌人的存档；其他人只看得到自己参加过的
      const list = def.store.of(def.game, host ? here : mine ? [mine] : []).filter(m => m.room !== room.key).slice(0, SHOWN);
      return { host, open: room.open, saves: list.map(m => card(m, here)) };
    });
    on(SAVE_EVENTS.load, (def, seat, req) => {
      const room = def.room(seat.code) ?? fail("没有找到房间"), people = present(io, def, seat.code);
      if (room.host !== seat.player) fail("只有房主可以接着上次打");
      if (!room.open) fail("这一局已经开始了");
      let meta: Meta | null = null, raw: unknown = null, code = "";
      if (typeof req.id === "string") meta = def.store.of(def.game, people.map(p => p.device)).find(m => m.id === req.id) ?? null;
      else {
        const now = Date.now(); tries = tries.filter(t => now - t < 60_000); if (tries.length >= 10) fail("试得太快了，请过一分钟再试"); tries.push(now);
        code = String(req.saveCode ?? "").trim().toUpperCase(); if (!/^[A-Z0-9]{6}$/.test(code)) fail("存档码是 6 位字母和数字");
        meta = def.store.byCode(def.game, code); if (!meta) raw = def.old?.(code) ?? null;
      }
      if (!meta && !raw) fail(code ? "找不到这个存档码，请核对一下" : "这份存档不在了，请刷新再看");
      const data = def.clean(meta ? def.store.read(meta.id) : raw) ?? fail("这份存档读不出来了");
      const slots = new Map<string, string>();
      for (const p of people) { const slot = meta?.crew.find(c => c.device === p.device)?.slot; if (slot) slots.set(p.player, slot); }
      if (!meta) { def.store.release(room.key); def.load(seat.code, data, slots, code); return {}; }
      const undo = def.store.bind(meta.id, room.key);
      try { def.load(seat.code, data, slots, meta.code); } catch (error) { undo(); throw error; }
      return {};
    });
  });
}
