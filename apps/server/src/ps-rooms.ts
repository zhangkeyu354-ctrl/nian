import { cutName } from "./name.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import {
  createPS,
  reducePS,
  viewForPS,
  waitingFor,
  assertInvariants,
  type PSState,
  type Command,
} from "../../../packages/presages/src/index.ts";
import { botMove } from "../../../packages/presages/src/bot.ts";
import { PS_EVENTS as E, PS_EMOTES, type PSAction, type PSAfkVote, type PSSnapshot } from "../../../packages/shared/src/ps-protocol.ts";

interface Seat { id: string; name: string; token: string; ready: boolean; bot?: boolean }
export interface PSFile {
  schema: 1;
  game: "presages";
  code: string;
  version: number;
  count: number;
  players: Seat[];
  state: PSState | null;
  seq: Record<string, number>;
  vote?: { target: number; by: number; yes: number[]; expiresAt: number } | null;
  kicked?: string[];
  createdAt: number;
  updatedAt: number;
}
interface Options { allowFixedSeed?: boolean }
function ensure(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
const GAME = new Set(["PLAY", "PICK", "NEXT_ROUND"]);

export class PSRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  constructor(public file: PSFile, public directory: string, public options: Options = {}) {}
  static create(code: string, directory: string, options: Options = {}) {
    ensure(/^[A-Z2-9]{4}$/.test(code), "房间号无效");
    return new PSRoom(
      { schema: 1, game: "presages", code, version: 0, count: 4, players: [], state: null, seq: {}, createdAt: Date.now(), updatedAt: Date.now() },
      directory,
      options,
    );
  }
  me(token: unknown) {
    return typeof token === "string" ? this.file.players.find((p) => p.token === token) : undefined;
  }
  hostSeat() {
    return this.file.players.findIndex((p) => !p.bot);
  }
  hostId() {
    const s = this.hostSeat();
    return s >= 0 ? this.file.players[s].id : null;
  }
  isKicked(token: unknown) {
    return typeof token === "string" && !!this.file.kicked?.includes(token);
  }
  voteNeed(target: number) {
    const others = this.file.players.filter((p, i) => !p.bot && i !== target).length;
    return Math.max(1, Math.floor(others / 2) + 1);
  }
  expireVote(now = Date.now()) {
    if (this.file.vote && now >= this.file.vote.expiresAt) {
      return this.transaction(() => {
        this.file.vote = null;
        this.file.version++;
        return true;
      });
    }
    return false;
  }
  private takeover(target: number) {
    const p = this.file.players[target];
    ensure(p && !p.bot, "这个座位不能托管");
    this.file.kicked = [...(this.file.kicked ?? []), p.token].slice(-40);
    p.bot = true;
    p.token = "bot:" + randomBytes(16).toString("hex");
    delete this.file.seq[p.id];
    this.file.vote = null;
  }
  private transaction<T>(fn: () => T): T {
    const previous = this.file;
    this.file = structuredClone(previous);
    try {
      const r = fn();
      this.save();
      return r;
    } catch (e) {
      this.file = previous;
      throw e;
    }
  }
  claim(name: unknown) {
    ensure(!this.file.state, "对局已开始");
    ensure(typeof name === "string" && name.trim().length > 0, "请填写昵称");
    ensure(this.file.players.length < this.file.count, "房间已满");
    return this.transaction(() => {
      const p = { id: randomBytes(12).toString("hex"), token: randomBytes(32).toString("hex"), name: cutName(name, 12), ready: false };
      this.file.players.push(p);
      this.file.version++;
      return { token: p.token, playerId: p.id };
    });
  }
  action(token: string, version: number, seq: number, c: PSAction, now = Date.now()) {
    const me = this.me(token);
    ensure(me, "入座凭证无效");
    ensure(c && typeof c === "object" && typeof c.type === "string", "无效操作");
    ensure(!("actor" in c), "不能指定身份");
    ensure(Number.isSafeInteger(seq) && seq > 0, "seq必须为正整数");
    const previous = this.file.seq[me.id] ?? 0;
    if (seq <= previous) return { changed: false };
    ensure(seq === previous + 1, "操作序号不连续，请同步状态");
    ensure(version === this.file.version, "状态已更新，请重新同步");
    const seat = this.file.players.findIndex((p) => p.id === me.id);
    const host = this.hostSeat();
    if (["SET_SETTINGS", "START", "REMATCH", "ADD_BOT", "REMOVE_BOT", "KICK", "TAKEOVER"].includes(c.type)) ensure(seat === host, "只有房主可以操作");
    return this.transaction(() => {
      if (this.file.vote && now >= this.file.vote.expiresAt) this.file.vote = null;
      if (c.type === "TAKEOVER") {
        ensure(this.file.state && this.file.state.phase !== "FINISHED", "当前不能托管");
        ensure(Number.isInteger(c.seat) && c.seat !== seat && this.file.players[c.seat] && !this.file.players[c.seat].bot, "不能托管这个座位");
        this.takeover(c.seat);
      } else if (c.type === "VOTE_KICK") {
        ensure(this.file.state && this.file.state.phase !== "FINISHED", "当前不能发起投票");
        ensure(Number.isInteger(c.seat) && c.seat !== seat && this.file.players[c.seat] && !this.file.players[c.seat].bot, "不能对这个座位投票");
        const v = this.file.vote;
        if (v) {
          ensure(v.target === c.seat, "当前已有正在进行的托管投票");
          if (!v.yes.includes(seat)) v.yes.push(seat);
        } else {
          this.file.vote = { target: c.seat, by: seat, yes: [seat], expiresAt: now + 60_000 };
        }
        if (this.file.vote && this.file.vote.yes.length >= this.voteNeed(c.seat)) this.takeover(c.seat);
      } else if (c.type === "VOTE_NO") {
        const v = this.file.vote;
        if (v) {
          if (v.target === seat || v.by === seat) this.file.vote = null;
          else {
            v.yes = v.yes.filter((s) => s !== seat);
            if (!v.yes.length) this.file.vote = null;
          }
        }
      } else if (c.type === "REMATCH") {
        ensure(this.file.state?.phase === "FINISHED", "本局尚未结束");
        this.file.state = null;
        this.file.vote = null;
        this.file.kicked = [];
        this.file.players.forEach((p) => (p.ready = !!p.bot));
      } else if (this.file.state) {
        ensure(GAME.has(c.type), "对局进行中不能修改大厅设置");
        this.file.state = reducePS(this.file.state, { ...(c as object), actor: seat } as Command);
      } else
        switch (c.type) {
          case "SET_SETTINGS": {
            const count = c.count ?? this.file.count;
            ensure(Number.isInteger(count) && count >= 4 && count <= 6 && count >= this.file.players.length, "人数须为4至6且不少于已入座人数");
            this.file.count = count;
            break;
          }
          case "ADD_BOT": {
            ensure(this.file.players.length < this.file.count, "房间已满");
            const used = new Set(this.file.players.map((p) => p.name));
            const name = ["人机星象", "人机月影", "人机塔罗", "人机占星", "人机微光"].find((n) => !used.has(n)) ?? "人机";
            this.file.players.push({ id: randomBytes(12).toString("hex"), token: "bot:" + randomBytes(16).toString("hex"), name, ready: true, bot: true });
            break;
          }
          case "REMOVE_BOT": {
            ensure(this.file.players[c.seat]?.bot, "这个座位不是人机");
            this.file.players.splice(c.seat, 1);
            break;
          }
          case "READY":
            this.file.players[seat].ready = !this.file.players[seat].ready;
            break;
          case "START":
            ensure(this.file.players.length === this.file.count && this.file.players.every((p) => p.ready), "人数未满或有人尚未准备");
            ensure(c.seed === undefined || this.options.allowFixedSeed, "生产房间不能指定随机种子");
            this.file.vote = null;
            this.file.kicked = [];
            this.file.state = createPS(this.file.players.map((p) => p.name), { seed: c.seed ?? randomInt(0x100000000) });
            break;
          case "KICK": {
            ensure(Number.isInteger(c.seat) && c.seat !== seat && this.file.players[c.seat], "不能移出这个座位");
            const gone = this.file.players.splice(c.seat, 1)[0];
            delete this.file.seq[gone.id];
            break;
          }
          case "LEAVE":
            this.file.players.splice(seat, 1);
            break;
          default:
            throw Error("请先开始对局");
        }
      this.file.seq[me.id] = seq;
      this.file.version++;
      return { changed: true };
    });
  }
  /** 轮到人机时自动行动；返回是否有变化 */
  botTick(now = Date.now()) {
    const st = this.file.state;
    if (!st || st.phase === "FINISHED") return false;
    if (st.phase !== "PLAY") return false;
    const who = waitingFor(st).find((i) => this.file.players[i]?.bot);
    if (who === undefined || now - this.file.updatedAt < 1800) return false;
    return this.transaction(() => {
      this.file.state = reducePS(st, botMove(st, who));
      this.file.version++;
      return true;
    });
  }
  snapshot(token?: string, now = Date.now()): PSSnapshot {
    const me = this.me(token);
    const kicked = !me && this.isKicked(token);
    const seat = me ? this.file.players.findIndex((p) => p.id === me.id) : -1;
    const v = this.file.vote && this.file.state && this.file.state.phase !== "FINISHED" && now < this.file.vote.expiresAt ? this.file.vote : null;
    const vote: PSAfkVote | null = !kicked && v ? { target: v.target, by: v.by, yes: [...v.yes], need: this.voteNeed(v.target), expiresAt: v.expiresAt } : null;
    return {
      code: this.file.code,
      version: this.file.version,
      mySeat: kicked ? null : (me?.id ?? null),
      hostId: this.hostId(),
      count: this.file.count,
      players: this.file.players.map((p, seat) => ({ id: p.id, name: p.name, seat, ready: p.ready, bot: !!p.bot, connected: (this.connections.get(p.id) ?? 0) > 0 })),
      view: !kicked && me && this.file.state ? viewForPS(this.file.state, seat) : null,
      serverNow: now,
      ...(me && !kicked ? { nextSeq: (this.file.seq[me.id] ?? 0) + 1 } : {}),
      vote,
      ...(kicked ? { kicked: true } : {}),
    };
  }
  save() {
    this.file.updatedAt = Date.now();
    mkdirSync(this.directory, { recursive: true });
    const path = join(this.directory, this.file.code + ".json");
    writeFileSync(path + ".tmp", JSON.stringify(this.file), { mode: 0o600 });
    renameSync(path + ".tmp", path);
  }
}

export function attachPresages(io: Server, directory: string, opts: { maxRooms: number; idleMs: number; allowFixedSeed?: boolean }) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, PSRoom>();
  for (const name of readdirSync(directory)) {
    if (!/^[A-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const f = JSON.parse(readFileSync(join(directory, name), "utf8")) as PSFile;
      ensure(f.schema === 1 && f.game === "presages" && f.code + ".json" === name && f.count >= 4 && f.count <= 6 && Array.isArray(f.players), "存档结构无效");
      if (f.state) assertInvariants(f.state);
      rooms.set(f.code, new PSRoom(f, directory, opts));
    } catch {
      console.warn("无法恢复奥秘小队房间", name);
    }
  }
  const channel = (code: string) => "ps:" + code;
  const lifecycle = tokenRoomLifecycle(io, "ps", rooms, directory, channel, { hostId: (r) => r.hostId() });
  const broadcast = (r: PSRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const s = io.sockets.sockets.get(id);
      if (s) s.emit(E.update, r.snapshot(s.data.psToken));
    }
  };
  const botTimer = setInterval(() => {
    for (const r of rooms.values())
      try {
        if (r.expireVote() || r.botTick()) broadcast(r);
      } catch (e) {
        console.warn("奥秘小队人机出错", r.file.code, e);
      }
  }, 300);
  botTimer.unref();
  const timer = setInterval(() => {
    for (const [code, r] of rooms)
      if (Date.now() - r.file.updatedAt > opts.idleMs && !io.sockets.adapter.rooms.get(channel(code))?.size) {
        rooms.delete(code);
        rmSync(join(directory, code + ".json"), { force: true });
      }
  }, 60_000);
  timer.unref();
  io.on("connection", (socket: Socket) => {
    const leave = () => {
      const r = socket.data.psRoom as PSRoom | undefined;
      if (r) {
        const p = r.me(socket.data.psToken);
        if (p) r.connections.set(p.id, Math.max(0, (r.connections.get(p.id) ?? 1) - 1));
        socket.leave(channel(r.file.code));
        broadcast(r);
      }
      socket.data.psRoom = undefined;
      socket.data.psToken = undefined;
    };
    const attach = (r: PSRoom, token?: string) => {
      leave();
      socket.data.psRoom = r;
      socket.data.psToken = token;
      const p = r.me(token);
      if (p) r.connections.set(p.id, (r.connections.get(p.id) ?? 0) + 1);
      socket.join(channel(r.file.code));
    };
    const handle = (event: string, fn: (req: any) => object) =>
      socket.on(event, (req: any, ack: any) => {
        if (typeof ack !== "function") return;
        try {
          ack({ ok: true, ...fn(req ?? {}) });
        } catch (e) {
          ack({ ok: false, error: e instanceof Error ? e.message : "操作失败" });
        }
      });
    const find = (code: unknown) => {
      const r = typeof code === "string" ? rooms.get(code.toUpperCase()) : undefined;
      ensure(r, "房间不存在");
      return r;
    };
    handle(E.create, () => {
      ensure(rooms.size < opts.maxRooms, "房间数量已满");
      let code: string;
      do code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)]).join("");
      while (rooms.has(code));
      const r = PSRoom.create(code, directory, opts);
      r.save();
      rooms.set(code, r);
      return { code };
    });
    handle(E.join, (req) => {
      const r = find(req.code);
      if (req.token !== undefined && !r.me(req.token)) {
        if (r.isKicked(req.token)) {
          attach(r, req.token);
          return { snapshot: r.snapshot(req.token) };
        }
        attach(r);
        return { ok: false, replaced: true, error: "座位已在其他设备登录", snapshot: r.snapshot() };
      }
      attach(r, req.token);
      broadcast(r);
      return { snapshot: r.snapshot(req.token) };
    });
    handle(E.claim, (req) => {
      const r = find(req.code);
      ensure(!r.me(socket.data.psToken), "已经入座");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(r).request(name, socket)) return { pending: true };
      const claim = r.claim(req.name);
      attach(r, claim.token);
      broadcast(r);
      return { ...claim, snapshot: r.snapshot(claim.token) };
    });
    lifecycle.attach(socket, broadcast);
    handle(E.action, (req) => {
      const r = find(req.code);
      ensure(socket.data.psRoom === r && socket.data.psToken === req.token && r.me(req.token), "请重新连接房间");
      try {
        const change = r.action(req.token, req.version, req.seq, req.action);
        if (change.changed) {
          if (!r.me(req.token)) attach(r);
          broadcast(r);
        }
        return { consumed: change.changed, snapshot: r.snapshot(socket.data.psToken) };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "操作失败", consumed: false, snapshot: r.snapshot(req.token) };
      }
    });
    let lastEmote = 0;
    handle(E.emote, (req) => {
      const r = socket.data.psRoom as PSRoom | undefined;
      const me = r?.me(socket.data.psToken);
      ensure(r && me, "请先入座");
      ensure((PS_EMOTES as readonly string[]).includes(req.emoji), "表情无效");
      const now = Date.now();
      ensure(now - lastEmote > 1200, "发太快了");
      lastEmote = now;
      const seat = r.file.players.findIndex((p) => p.id === me.id);
      io.to(channel(r.file.code)).emit(E.emoted, { seat, emoji: req.emoji, at: now });
      return {};
    });
    socket.on("disconnect", leave);
  });
  return { rooms, close: () => (clearInterval(timer), clearInterval(botTimer)) };
}
