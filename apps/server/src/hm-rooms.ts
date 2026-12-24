import { cutName } from "./name.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { createHm, applyHm, viewHm, type HmState, type HmSide } from "../../../packages/shared/src/hm/engine.ts";
import { hmBotStep } from "../../../packages/shared/src/hm/bot.ts";
import { HM_EVENTS as E, HM_EMOTES, type HMAction, type HMSnapshot, type HMVoteState } from "../../../packages/shared/src/hm-protocol.ts";

interface Seat { id: string; name: string; token: string; ready: boolean; bot?: boolean }
export interface HMFile {
  schema: 1;
  game: "harmonies";
  code: string;
  version: number;
  count: number;
  players: Seat[];
  state: HmState | null;
  side: HmSide;
  spirits: boolean;
  pulse?: boolean; trex?: boolean; sanctuaries?: boolean; sprites?: boolean;
  seq: Record<string, number>;
  createdAt: number;
  updatedAt: number;
  vote?: HMVoteState | null;
  kicked?: string[];
  turnKey?: string;
  turnAt?: number;
}
const expansionKeys = ["pulse", "trex", "sanctuaries", "sprites"] as const;
function roomConfig(f: HMFile) {
  return { side: f.side ?? "A", spirits: !!f.spirits, pulse: !!f.pulse, trex: !!f.trex,
    sanctuaries: !!f.sanctuaries, sprites: !!f.sprites };
}
const VOTE_MS = 60_000;
/** 每回合限时：超时由人机替他把这一回合走完，防止整桌卡住。 */
export const HM_TURN_MS = 120_000;
interface Options { allowFixedSeed?: boolean }
function ensure(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
const GAME = new Set(["take", "place", "draft", "settle", "spirit", "sanctuary", "undo", "end"]);

export class HMRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  constructor(public file: HMFile, public directory: string, public options: Options = {}) {}
  static create(code: string, directory: string, options: Options = {}) {
    ensure(/^[A-Z2-9]{4}$/.test(code), "房间号无效");
    return new HMRoom(
      { schema: 1, game: "harmonies", code, version: 0, count: 2, side: "A", spirits: false, players: [], state: null, seq: {}, createdAt: Date.now(), updatedAt: Date.now() },
      directory,
      options,
    );
  }
  me(token: unknown) {
    return typeof token === "string" ? this.file.players.find((p) => p.token === token) : undefined;
  }
  hostSeat(): number {
    return this.file.players.findIndex((p) => !p.bot);
  }
  hostId(): string | null {
    const i = this.hostSeat();
    return i >= 0 ? this.file.players[i].id : null;
  }
  isKicked(token: unknown): boolean {
    return typeof token === "string" && !!this.file.state && this.file.state.phase !== "ended" && !!this.file.kicked?.includes(token);
  }
  private voteNeed(target: number): number {
    const humans = this.file.players.filter((p, i) => i !== target && !p.bot).length;
    return Math.max(1, Math.floor(humans / 2) + 1);
  }
  private pruneVote(now = Date.now()): boolean {
    const v = this.file.vote;
    if (!v) return false;
    if (now >= v.expiresAt || !this.file.state || this.file.state.phase === "ended") {
      this.file.vote = null;
      return true;
    }
    return false;
  }
  private doTakeover(target: number) {
    const p = this.file.players[target];
    ensure(p && !p.bot, "这个座位已经是人机了");
    if (p.token) {
      this.file.kicked = [...(this.file.kicked ?? []).filter((t) => t !== p.token), p.token].slice(-40);
    }
    p.bot = true;
    p.token = "bot:" + randomBytes(16).toString("hex");
    delete this.file.seq[p.id];
    this.connections.delete(p.id);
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
  action(token: string, version: number, seq: number, c: HMAction, now = Date.now(), partyManaged = false) {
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
    const isHost = seat === this.hostSeat();
    if (["SET_SETTINGS", "START", "REMATCH", "ADD_BOT", "REMOVE_BOT", "KICK", "TAKEOVER"].includes(c.type)) ensure(isHost, "只有房主可以操作");
    return this.transaction(() => {
      if (c.type === "TAKEOVER" || c.type === "VOTE_KICK" || c.type === "VOTE_NO") {
        ensure(this.file.state && this.file.state.phase !== "ended", "请先开始对局");
        this.pruneVote(now);
        if (c.type === "TAKEOVER") {
          ensure(Number.isInteger(c.seat) && c.seat >= 0 && c.seat < this.file.players.length && c.seat !== seat, "不能接替自己或无效座位");
          this.doTakeover(c.seat);
        } else if (c.type === "VOTE_KICK") {
          ensure(Number.isInteger(c.seat) && c.seat >= 0 && c.seat < this.file.players.length && c.seat !== seat, "不能对自己投票");
          ensure(!this.file.players[c.seat]?.bot, "不能对人机投票");
          const cur = this.file.vote;
          ensure(!cur || cur.target === c.seat, "现在已经有投票在进行中");
          if (!cur) {
            const need = this.voteNeed(c.seat);
            if (need <= 1) this.doTakeover(c.seat);
            else this.file.vote = { target: c.seat, by: seat, yes: [seat], need, expiresAt: now + VOTE_MS };
          } else {
            if (!cur.yes.includes(seat)) cur.yes.push(seat);
            if (cur.yes.length >= cur.need) this.doTakeover(c.seat);
          }
        } else {
          const cur = this.file.vote;
          if (cur) {
            if (cur.target === seat || cur.by === seat) this.file.vote = null;
            else {
              cur.yes = cur.yes.filter((s) => s !== seat);
              if (!cur.yes.length) this.file.vote = null;
            }
          }
        }
        this.file.seq[me.id] = seq;
        this.file.version++;
        return { changed: true };
      }
      if (c.type === "REMATCH") {
        ensure(this.file.state?.phase === "ended", "本局尚未结束");
        // 派对用新子桌逐局记分，不能覆盖同一子桌已经结束的赛果。
        ensure(!partyManaged, "请用房间的「同一批人再来」。");
        this.file.state = null;
        this.file.vote = null;
        this.file.kicked = [];
        this.file.players.forEach((p) => (p.ready = !!p.bot));
      } else if (this.file.state) {
        ensure(GAME.has(c.type), "对局进行中不能修改大厅设置");
        this.file.state = applyHm(this.file.state, me.id, c as never);
      } else
        switch (c.type) {
          case "SET_SETTINGS": {
            const count = c.count ?? this.file.count;
            ensure(Number.isInteger(count) && count >= 1 && count <= 4 && count >= this.file.players.length, "人数须为1至4且不少于已入座人数");
            this.file.count = count;
            if (c.side !== undefined) { ensure(["A","B","C","D"].includes(c.side), "版图面无效"); this.file.side = c.side; }
            if (c.spirits !== undefined) this.file.spirits = !!c.spirits;
            for (const k of expansionKeys) if (c[k] !== undefined) {
              ensure(typeof c[k] === "boolean", "扩展开关无效"); this.file[k] = c[k];
            }
            break;
          }
          case "ADD_BOT": {
            ensure(this.file.players.length < this.file.count, "房间已满");
            const used = new Set(this.file.players.map((p) => p.name));
            const name = ["人机小狐", "人机小鹿", "人机小獭"].find((n) => !used.has(n)) ?? "人机";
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
            {
              let seed = (c.seed ?? randomInt(0x100000000)) >>> 0;
              const rng = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
              this.file.state = createHm(this.file.players.map((p) => p.id), roomConfig(this.file), rng);
            }
            break;
          case "KICK": {
            ensure(Number.isInteger(c.seat) && c.seat >= 0 && c.seat !== seat && this.file.players[c.seat], "不能移出这个座位");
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
    if (this.file.vote && now >= this.file.vote.expiresAt) {
      this.transaction(() => { this.file.vote = null; this.file.version++; });
      return true;
    }
    const st = this.file.state;
    if (!st || st.phase === "ended") return false;
    const seat = this.file.players[st.active];
    if (!seat) return false;
    const key = st.active + ":" + st.players[st.active].turns;
    if (this.file.turnKey !== key) {
      return this.transaction(() => { this.file.turnKey = key; this.file.turnAt = now; this.file.version++; return true; });
    }
    const timedOut = !seat.bot && now - (this.file.turnAt ?? now) > HM_TURN_MS;
    if (!seat.bot && !timedOut) return false;
    if (now - this.file.updatedAt < (timedOut ? 350 : 1050)) return false;
    return this.transaction(() => {
      this.file.state = applyHm(st, seat.id, hmBotStep(st));
      if (timedOut) { const last = this.file.state.log.at(-1); if (last) last.auto = true; }
      this.file.version++;
      return true;
    });
  }
  snapshot(token?: string, now = Date.now()): HMSnapshot {
    const me = this.me(token);
    const kicked = !me && this.isKicked(token);
    const seat = me ? this.file.players.findIndex((p) => p.id === me.id) : -1;
    const vote = this.file.vote && now < this.file.vote.expiresAt && this.file.state && this.file.state.phase !== "ended" ? this.file.vote : null;
    return {
      code: this.file.code,
      version: this.file.version,
      mySeat: kicked ? null : (me?.id ?? null),
      hostId: this.hostId(),
      count: this.file.count,
      players: this.file.players.map((p, seat) => ({ id: p.id, name: p.name, seat, ready: p.ready, bot: !!p.bot, connected: !!p.bot || (this.connections.get(p.id) ?? 0) > 0 })),
      view: kicked ? null : (this.file.state ? viewHm(this.file.state, me?.id ?? "") : null),
      ...roomConfig(this.file),
      turnEndsAt: this.file.state && this.file.state.phase === "playing" && this.file.turnAt ? this.file.turnAt + HM_TURN_MS : null,
      serverNow: now,
      vote: kicked ? null : vote,
      ...(kicked ? { kicked: true } : {}),
      ...(me && !kicked ? { nextSeq: (this.file.seq[me.id] ?? 0) + 1 } : {}),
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

export function attachHarmonies(io: Server, directory: string, opts: { maxRooms: number; idleMs: number; allowFixedSeed?: boolean }) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, HMRoom>();
  for (const name of readdirSync(directory)) {
    if (!/^[A-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const f = JSON.parse(readFileSync(join(directory, name), "utf8")) as HMFile;
      ensure(f.schema === 1 && f.game === "harmonies" && f.code + ".json" === name && f.count >= 1 && f.count <= 4 && Array.isArray(f.players), "存档结构无效");
      rooms.set(f.code, new HMRoom(f, directory, opts));
    } catch {
      console.warn("无法恢复自然和弦房间", name);
    }
  }
  const channel = (code: string) => "hm:" + code;
  const lifecycle = tokenRoomLifecycle(io, "hm", rooms, directory, channel, { hostId: (r) => r.hostId() });
  const broadcast = (r: HMRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const s = io.sockets.sockets.get(id);
      if (s) s.emit(E.update, r.snapshot(s.data.hmToken));
    }
  };
  const botTimer = setInterval(() => {
    for (const r of rooms.values())
      try {
        if (r.botTick()) broadcast(r);
      } catch (e) {
        console.warn("自然和弦人机出错", r.file.code, e);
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
      const r = socket.data.hmRoom as HMRoom | undefined;
      if (r) {
        const p = r.me(socket.data.hmToken);
        if (p) r.connections.set(p.id, Math.max(0, (r.connections.get(p.id) ?? 1) - 1));
        socket.leave(channel(r.file.code));
        broadcast(r);
      }
      socket.data.hmRoom = undefined;
      socket.data.hmToken = undefined;
    };
    const attach = (r: HMRoom, token?: string) => {
      leave();
      socket.data.hmRoom = r;
      socket.data.hmToken = token;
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
      const r = HMRoom.create(code, directory, opts);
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
      ensure(!r.me(socket.data.hmToken), "已经入座");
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
      ensure(socket.data.hmRoom === r && socket.data.hmToken === req.token && r.me(req.token), "请重新连接房间");
      try {
        const partyManaged = req.action?.type === "REMATCH" && partyOwnsRoom(io, "hm", r.code);
        const change = r.action(req.token, req.version, req.seq, req.action, Date.now(), partyManaged);
        if (change.changed) {
          if (!r.me(req.token)) attach(r);
          broadcast(r);
        }
        return { consumed: change.changed, snapshot: r.snapshot(socket.data.hmToken) };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "操作失败", consumed: false, snapshot: r.snapshot(req.token) };
      }
    });
    let lastEmote = 0;
    handle(E.emote, (req) => {
      const r = socket.data.hmRoom as HMRoom | undefined;
      const me = r?.me(socket.data.hmToken);
      ensure(r && me, "请先入座");
      ensure((HM_EMOTES as readonly string[]).includes(req.emoji), "表情无效");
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
