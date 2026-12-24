import { cutName } from "./name.ts";
import { attachedRoomReclaim } from "./reclaim.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { MIN_PLAYERS, MAX_PLAYERS, defaultTarget, waiting, createHD, reduceHD, timeoutHD, viewForHD, assertInvariants, type HDState, type Command } from "../../../packages/criminal-dance/src/index.ts";
import { botMove } from "../../../packages/criminal-dance/src/bot.ts";
import { HD_EVENTS as E, HD_EMOTES, type HDAction, type HDAfkVote, type HDSnapshot } from "../../../packages/shared/src/hd-protocol.ts";

/** 每个等待环节的时限（毫秒） */
export const HD_LIMITS = { turn: 40_000, pending: 40_000, roundEnd: 60_000 };

interface Seat { id: string; name: string; token: string; ready: boolean; bot?: boolean }
export interface HDFile {
  schema: 1;
  game: "criminal-dance";
  code: string;
  version: number;
  count: number;
  /** 目标分（0=只打一局）；undefined=按人数默认 */
  target?: number;
  boy?: boolean;
  deadline: number | null;
  deadlineKey: string;
  players: Seat[];
  state: HDState | null;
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
const GAME = new Set(["PLAY", "TARGET", "PICK", "ACK"]);

export class HDRoom {
  connections = new Map<string, number>();
  constructor(public file: HDFile, public directory: string, public options: Options = {}) {}
  static create(code: string, directory: string, options: Options = {}) {
    ensure(/^[A-Z2-9]{4}$/.test(code), "房间号无效");
    return new HDRoom(
      { schema: 1, game: "criminal-dance", code, version: 0, count: 5, deadline: null, deadlineKey: "", players: [], state: null, seq: {}, createdAt: Date.now(), updatedAt: Date.now() },
      directory,
      options,
    );
  }
  get code() { return this.file.code; }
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
  action(token: string, version: number, seq: number, c: HDAction, now = Date.now()) {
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
    if (["SET_COUNT", "SET_OPTIONS", "START", "REMATCH", "ADD_BOT", "REMOVE_BOT", "KICK", "TAKEOVER"].includes(c.type)) ensure(seat === host, "只有房主可以操作");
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
        this.file.state = reduceHD(this.file.state, { ...(c as object), actor: seat } as Command);
      } else
        switch (c.type) {
          case "SET_COUNT": {
            const count = c.count;
            ensure(Number.isInteger(count) && count >= MIN_PLAYERS && count <= MAX_PLAYERS && count >= this.file.players.length, `人数须为${MIN_PLAYERS}至${MAX_PLAYERS}且不少于已入座人数`);
            this.file.count = count;
            break;
          }
          case "SET_OPTIONS": {
            if (c.target !== undefined) {
              ensure(c.target === null || c.target === 0 || c.target === 5 || c.target === 10, "目标分无效");
              this.file.target = c.target === null ? undefined : c.target;
            }
            if (c.boy !== undefined) this.file.boy = !!c.boy;
            break;
          }
          case "ADD_BOT": {
            ensure(this.file.players.length < this.file.count, "房间已满");
            const used = new Set(this.file.players.map((p) => p.name));
            const name = ["🤖福尔摩", "🤖柯南", "🤖金田一", "🤖波洛", "🤖马普尔", "🤖明智", "🤖狄仁杰"].find((n) => !used.has(n)) ?? "人机";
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
            this.file.state = createHD(this.file.players.map((p) => p.name), { seed: c.seed ?? randomInt(0x100000000), target: this.file.target ?? defaultTarget(this.file.players.length), boy: !!this.file.boy });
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
      this.resetDeadline(now);
      this.file.version++;
      return { changed: true };
    });
  }
  /** 当前在等什么：用来决定倒计时是否重置 */
  private waitKey(): [string, number] {
    const st = this.file.state;
    if (!st || st.phase === "FINISHED") return ["", 0];
    if (st.phase === "ROUND_END") return [`${st.round}:end`, HD_LIMITS.roundEnd];
    const pd = st.pending;
    return [`${st.round}:${st.plays}:${pd ? pd.type + ":" + waiting(st).join(",") : "turn:" + st.turn}`, pd ? HD_LIMITS.pending : HD_LIMITS.turn];
  }
  resetDeadline(now = Date.now()) {
    const [key, ms] = this.waitKey();
    if (key !== this.file.deadlineKey) {
      this.file.deadlineKey = key;
      this.file.deadline = key ? now + ms : null;
    }
  }
  /** 倒计时到了：替没操作的人做默认选择 */
  tick(now = Date.now()) {
    if (!this.file.state || !this.file.deadline || now < this.file.deadline) return false;
    return this.transaction(() => {
      this.file.state = timeoutHD(this.file.state!);
      this.file.deadlineKey = "";
      this.file.deadline = null; // 清掉已用过的截止时间，否则下一阶段会被立刻判超时/每秒空转广播
      this.resetDeadline(now);
      this.file.version++;
      return true;
    });
  }
  /** 轮到人机时自动行动；返回是否有变化 */
  botTick(now = Date.now()) {
    const st = this.file.state;
    if (!st || st.phase === "FINISHED") return false;
    if (now - this.file.updatedAt < (st.pending ? 1100 : 1500)) return false;
    for (let seat = 0; seat < this.file.players.length; seat++) {
      if (!this.file.players[seat]?.bot) continue;
      const cmd = botMove(st, seat);
      if (!cmd) continue;
      return this.transaction(() => {
        this.file.state = reduceHD(st, cmd);
        this.resetDeadline(now);
        this.file.version++;
        return true;
      });
    }
    return false;
  }
  snapshot(token?: string, now = Date.now()): HDSnapshot {
    const me = this.me(token);
    const kicked = !me && this.isKicked(token);
    const seat = me ? this.file.players.findIndex((p) => p.id === me.id) : -1;
    const v = this.file.vote && this.file.state && this.file.state.phase !== "FINISHED" && now < this.file.vote.expiresAt ? this.file.vote : null;
    const vote: HDAfkVote | null = !kicked && v ? { target: v.target, by: v.by, yes: [...v.yes], need: this.voteNeed(v.target), expiresAt: v.expiresAt } : null;
    return {
      code: this.file.code,
      version: this.file.version,
      mySeat: kicked ? null : (me?.id ?? null),
      hostId: this.hostId(),
      count: this.file.count,
      target: this.file.target ?? defaultTarget(this.file.count),
      boy: !!this.file.boy,
      players: this.file.players.map((p, seat) => ({ id: p.id, name: p.name, seat, ready: p.ready, bot: !!p.bot, connected: (this.connections.get(p.id) ?? 0) > 0 })),
      view: !kicked && me && this.file.state ? viewForHD(this.file.state, seat) : null,
      serverNow: now,
      deadline: this.file.deadline ?? null,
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

export function attachCriminalDance(io: Server, directory: string, opts: { maxRooms: number; idleMs: number; allowFixedSeed?: boolean; belongsToParty?: (code: string) => boolean; isPartySeat?: (code: string, playerId: string, token: string) => boolean }) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, HDRoom>();
  for (const name of readdirSync(directory)) {
    if (!/^[A-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const f = JSON.parse(readFileSync(join(directory, name), "utf8")) as HDFile;
      ensure(f.schema === 1 && f.game === "criminal-dance" && f.code + ".json" === name && f.count >= MIN_PLAYERS && f.count <= MAX_PLAYERS && Array.isArray(f.players), "存档结构无效");
      if (f.state) assertInvariants(f.state);
      rooms.set(f.code, new HDRoom(f, directory, opts));
    } catch {
      console.warn("无法恢复犯人在跳舞房间", name);
    }
  }
  const channel = (code: string) => "hd:" + code;
  const reclaims = attachedRoomReclaim<HDRoom>(io, "hd", channel, room => room.save(), {
    host: room => room.hostId(), tokenSession: true,
    find: code => rooms.get(code), isPartySeat: opts.isPartySeat,
  });
  const broadcast = (r: HDRoom) => {
    reclaims.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const s = io.sockets.sockets.get(id);
      if (s) s.emit(E.update, r.snapshot(s.data.hdToken));
    }
  };
  const botTimer = setInterval(() => {
    for (const r of rooms.values())
      try {
        if (r.expireVote() || r.tick() || r.botTick()) broadcast(r);
      } catch (e) {
        console.warn("犯人在跳舞人机出错", r.file.code, e);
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
      const r = socket.data.hdRoom as HDRoom | undefined;
      if (r) {
        const p = r.me(socket.data.hdToken);
        if (p) r.connections.set(p.id, Math.max(0, (r.connections.get(p.id) ?? 1) - 1));
        socket.leave(channel(r.file.code));
        broadcast(r);
      }
      socket.data.hdRoom = undefined;
      socket.data.hdToken = undefined;
    };
    const attach = (r: HDRoom, token?: string) => {
      leave();
      socket.data.hdRoom = r;
      socket.data.hdToken = token;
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
      const r = HDRoom.create(code, directory, opts);
      r.save();
      rooms.set(code, r);
      return { code };
    });
    handle(E.join, (req) => {
      const r = find(req.code);
      if (req.token && !r.me(req.token) && r.isKicked(req.token)) {
        attach(r, req.token);
        return { snapshot: r.snapshot(req.token) };
      }
      const token = r.me(req.token) ? req.token : undefined;
      attach(r, token);
      broadcast(r);
      if (req.token && !token) return { ok: false, error: "座位已在其他设备登录", snapshot: r.snapshot(), replaced: true };
      return { snapshot: r.snapshot(token) };
    });
    handle("room:version:hd", req => {
      const r = find(req.code);
      ensure(socket.data.hdRoom === r, "请重新连接房间");
      return { version: r.file.version };
    });
    handle(E.claim, (req) => {
      const r = find(req.code);
      ensure(!r.me(socket.data.hdToken), "已经入座");
      const name = cutName(String(req.name ?? ""), 12);
      if (reclaims.forRoom(r).request(name, socket)) return { pending: true };
      const claim = r.claim(name);
      attach(r, claim.token);
      broadcast(r);
      return { ...claim, snapshot: r.snapshot(claim.token) };
    });
    handle("seat:reclaim-decide:hd", req => {
      const r = find(req.code);
      const ok = typeof req.id === "string" && typeof req.allow === "boolean" && reclaims.decide(r, req.id, socket, req.allow);
      if (ok) broadcast(r);
      return { ok };
    });
    handle(E.dissolve, (req) => {
      const r = find(req.code);
      const hs = r.hostSeat();
      const owner = hs >= 0 ? r.file.players[hs] : undefined;
      ensure(owner && !owner.bot && socket.data.hdRoom === r && socket.data.hdToken === req.token && r.me(req.token) === owner, "只有房主可以解散房间");
      ensure(!opts.belongsToParty?.(r.code), "请先回到房间");
      rmSync(join(directory, r.code + ".json"), { force: true });
      rooms.delete(r.code);
      reclaims.detachDissolvedRoom(r, E.dissolved);
      return {};
    });
    handle(E.action, (req) => {
      const r = find(req.code);
      ensure(socket.data.hdRoom === r && socket.data.hdToken === req.token && r.me(req.token), "请重新连接房间");
      try {
        const change = r.action(req.token, req.version, req.seq, req.action);
        if (change.changed) {
          if (!r.me(req.token)) attach(r);
          broadcast(r);
        }
        return { consumed: change.changed, snapshot: r.snapshot(socket.data.hdToken) };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "操作失败", consumed: false, snapshot: r.snapshot(req.token) };
      }
    });
    let lastEmote = 0;
    handle(E.emote, (req) => {
      const r = socket.data.hdRoom as HDRoom | undefined;
      const me = r?.me(socket.data.hdToken);
      ensure(r && me, "请先入座");
      ensure((HD_EMOTES as readonly string[]).includes(req.emoji), "表情无效");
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
