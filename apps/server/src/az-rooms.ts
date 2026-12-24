import { cutName } from "./name.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { applyAz, azSettings, botAz, createAz, editionOf, legalAz, paceOf, viewAz, waitingAz, type AzLevel, type AzMove, type AzSettings, type AzState } from "../../../packages/shared/src/az/index.ts";
import { AZ_EVENTS as E, AZ_EMOTES, type AZAction, type AZSnapshot, type AZVoteState } from "../../../packages/shared/src/az-protocol.ts";

interface Seat { id: string; name: string; token: string; ready: boolean; bot?: AzLevel }
export interface AZFile {
  schema: 1;
  game: "azul";
  code: string;
  version: number;
  count: number;
  players: Seat[];
  settings: AzSettings;
  state: AzState | null;
  seq: Record<string, number>;
  createdAt: number;
  updatedAt: number;
  vote?: AZVoteState | null;
  kicked?: string[];
  /** 每个正在等的座位从什么时候开始计时 */
  clock?: Record<number, number>;
  /** 牌桌还在演动画，人机先别动 */
  holdUntil?: number;
}
const VOTE_MS = 60_000;
/** 每一步限时：超时由人机替他走这一步，防止整桌卡住。 */
export const AZ_TURN_MS = 120_000;
/** 只给自动测试用：人机等演出的时间打几折 */
const PACE = Number(process.env.AZ_TEST_PACE ?? 1) || 1;
/** 事件只带最近一段，够牌桌演完一轮结算 */
const trim = <T extends { events: unknown[] }>(v: T): T => ({ ...v, events: v.events.slice(-60) });
interface Options { allowFixedSeed?: boolean }
function ensure(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
export class AZRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  constructor(public file: AZFile, public directory: string, public options: Options = {}) {}
  static create(code: string, directory: string, options: Options = {}) {
    ensure(/^[A-Z2-9]{4}$/.test(code), "房间号无效");
    return new AZRoom(
      { schema: 1, game: "azul", code, version: 0, count: 2, settings: azSettings(), players: [], state: null, seq: {}, createdAt: Date.now(), updatedAt: Date.now() },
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
    p.bot = "normal";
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
  action(token: string, version: number, seq: number, c: AZAction, now = Date.now(), partyManaged = false) {
    const me = this.me(token);
    ensure(me, "入座凭证无效");
    ensure(c && typeof c === "object" && typeof c.type === "string", "无效操作");
    ensure(!("actor" in c), "不能指定身份");
    ensure(Number.isSafeInteger(seq) && seq > 0, "seq必须为正整数");
    const previous = this.file.seq[me.id] ?? 0;
    if (seq <= previous) return { changed: false };
    ensure(seq === previous + 1, "操作序号不连续，请同步状态");
    // 贴墙时几个人同时操作，版本号会被别人推着走；走法本身由规则核对，不靠版本号
    ensure(c.type === "PLAY" || version === this.file.version, "状态已更新，请重新同步");
    const seat = this.file.players.findIndex((p) => p.id === me.id);
    const isHost = seat === this.hostSeat();
    if (["SET_SETTINGS", "START", "REMATCH", "ADD_BOT", "BOT_LEVEL", "REMOVE_BOT", "KICK", "TAKEOVER"].includes(c.type)) ensure(isHost, "只有房主可以操作");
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
        ensure(c.type === "PLAY", "对局进行中不能修改大厅设置");
        ensure(c.move && typeof c.move === "object", "无效操作");
        this.play(seat, c.move, now);
      } else
        switch (c.type) {
          case "SET_SETTINGS": {
            const settings = c.settings === undefined ? this.file.settings : azSettings(c.settings), ed = editionOf(settings.edition)!, n = this.file.players.length;
            ensure(n <= ed.max, `${ed.name}最多 ${ed.max} 人，先请多出的人离座`);
            const count = c.count ?? Math.max(ed.min, Math.min(ed.max, this.file.count));
            ensure(Number.isInteger(count) && count >= ed.min && count <= ed.max && count >= n, `${ed.name}是 ${ed.min === ed.max ? ed.min : ed.min + " 到 " + ed.max} 人`);
            this.file.count = count; this.file.settings = settings;
            break;
          }
          case "ADD_BOT": {
            ensure(this.file.players.length < this.file.count, "房间已满");
            const used = new Set(this.file.players.map((p) => p.name));
            const level: AzLevel = c.level === "hard" ? "hard" : "normal", name = ["人机阿青", "人机小釉", "人机老窑"].find((n) => !used.has(n)) ?? "人机";
            this.file.players.push({ id: randomBytes(12).toString("hex"), token: "bot:" + randomBytes(16).toString("hex"), name, ready: true, bot: level });
            break;
          }
          case "BOT_LEVEL": {
            ensure(this.file.players[c.seat]?.bot, "这个座位不是人机");
            this.file.players[c.seat].bot = c.level === "hard" ? "hard" : "normal";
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
            this.file.state = createAz(this.file.players.map((p) => p.id), this.file.settings, (c.seed ?? randomInt(0x100000000)) >>> 0);
            this.file.clock = undefined;
            this.file.holdUntil = now + (paceOf(this.file.state.events) + 800) * PACE;
            this.tick(-1, now);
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
    const hold = this.file.holdUntil ?? 0, clock = this.file.clock ?? {};
    if (now < hold) return false;
    for (const seat of waitingAz(st)) {
      const p = this.file.players[seat], late = !p.bot && now - Math.max(clock[seat] ?? now, hold) > AZ_TURN_MS;
      if (!p.bot && !late) continue;
      return this.transaction(() => {
        let move: AzMove;
        try { move = botAz(st, seat, p.bot || "normal"); this.play(seat, move, now); }
        catch (e) { console.warn("花砖物语人机走法无效，改走第一个可行走法", this.file.code, st.edition, e); this.play(seat, legalAz(st, seat)[0], now); }
        if (late) { const e = this.file.state!.events.findLast((x) => x.seat === seat); if (e) e.auto = true; }
        this.file.version++;
        return true;
      });
    }
    return false;
  }
  private play(seat: number, move: AzMove, now: number) {
    const before = this.file.state!.eventNo;
    this.file.state = applyAz(this.file.state!, seat, move);
    this.file.holdUntil = now + paceOf(this.file.state.events.filter((e) => e.n > before)) * PACE;
    this.tick(seat, now);
  }
  /** 更新计时：刚走完的人重新计时，还在等的人接着算 */
  private tick(actor: number, now: number) {
    const old = this.file.clock ?? {};
    this.file.clock = Object.fromEntries(waitingAz(this.file.state!).map((i) => [i, i !== actor && old[i] ? old[i] : now]));
  }
  snapshot(token?: string, now = Date.now()): AZSnapshot {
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
      players: this.file.players.map((p, seat) => ({ id: p.id, name: p.name, seat, ready: p.ready, ...(p.bot ? { bot: p.bot } : {}), connected: !!p.bot || (this.connections.get(p.id) ?? 0) > 0 })),
      settings: this.file.settings,
      view: kicked || !this.file.state ? null : trim(viewAz(this.file.state, seat)),
      waiting: this.file.state ? waitingAz(this.file.state) : [],
      endsAt: Object.fromEntries(Object.entries(this.file.clock ?? {}).map(([i, at]) => [i, Math.max(at, this.file.holdUntil ?? 0) + AZ_TURN_MS])),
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

export function attachAzul(io: Server, directory: string, opts: { maxRooms: number; idleMs: number; allowFixedSeed?: boolean }) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, AZRoom>();
  for (const name of readdirSync(directory)) {
    if (!/^[A-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const f = JSON.parse(readFileSync(join(directory, name), "utf8")) as AZFile;
      ensure(f.schema === 1 && f.game === "azul" && f.code + ".json" === name && f.count >= 2 && f.count <= 4 && Array.isArray(f.players) && !!editionOf(f.settings?.edition), "存档结构无效");
      rooms.set(f.code, new AZRoom(f, directory, opts));
    } catch {
      console.warn("无法恢复花砖物语房间", name);
    }
  }
  const channel = (code: string) => "az:" + code;
  const lifecycle = tokenRoomLifecycle(io, "az", rooms, directory, channel, { hostId: (r) => r.hostId() });
  const broadcast = (r: AZRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const s = io.sockets.sockets.get(id);
      if (s) s.emit(E.update, r.snapshot(s.data.azToken));
    }
  };
  const botTimer = setInterval(() => {
    for (const r of rooms.values())
      try {
        if (r.botTick()) broadcast(r);
      } catch (e) {
        console.warn("花砖物语人机出错", r.file.code, e);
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
      const r = socket.data.azRoom as AZRoom | undefined;
      if (r) {
        const p = r.me(socket.data.azToken);
        if (p) r.connections.set(p.id, Math.max(0, (r.connections.get(p.id) ?? 1) - 1));
        socket.leave(channel(r.file.code));
        broadcast(r);
      }
      socket.data.azRoom = undefined;
      socket.data.azToken = undefined;
    };
    const attach = (r: AZRoom, token?: string) => {
      leave();
      socket.data.azRoom = r;
      socket.data.azToken = token;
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
      const r = AZRoom.create(code, directory, opts);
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
      ensure(!r.me(socket.data.azToken), "已经入座");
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
      ensure(socket.data.azRoom === r && socket.data.azToken === req.token && r.me(req.token), "请重新连接房间");
      try {
        const partyManaged = req.action?.type === "REMATCH" && partyOwnsRoom(io, "az", r.code);
        const change = r.action(req.token, req.version, req.seq, req.action, Date.now(), partyManaged);
        if (change.changed) {
          if (!r.me(req.token)) attach(r);
          broadcast(r);
        }
        return { consumed: change.changed, snapshot: r.snapshot(socket.data.azToken) };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "操作失败", consumed: false, snapshot: r.snapshot(req.token) };
      }
    });
    let lastEmote = 0;
    handle(E.emote, (req) => {
      const r = socket.data.azRoom as AZRoom | undefined;
      const me = r?.me(socket.data.azToken);
      ensure(r && me, "请先入座");
      ensure((AZ_EMOTES as readonly string[]).includes(req.emoji), "表情无效");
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
