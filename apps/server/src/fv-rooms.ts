import { cutName } from "./name.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { MIN_PLAYERS, MAX_PLAYERS, DEFAULT_TARGET, waiting, createFV, reduceFV, timeoutFV, viewForFV, assertInvariants, trailMs, type FVState, type Command } from "../../../packages/flip7-vengeance/src/index.ts";
import { botMove } from "../../../packages/flip7-vengeance/src/bot.ts";
import { FV_EVENTS as E, FV_EMOTES, type FVAction, type FVSnapshot, type FVVoteState } from "../../../packages/shared/src/fv-protocol.ts";

/** 每个等待环节的时限（毫秒） */
export const FV_LIMITS = { turn: 45_000, pending: 40_000, roundEnd: 45_000 };

interface Seat { id: string; name: string; token: string; ready: boolean; bot?: boolean }
export interface FVFile {
  schema: 1;
  game: "flip7v";
  code: string;
  version: number;
  count: number;
  /** 目标分；undefined=200 */
  target?: number;
  /** 残酷模式 */
  brutal?: boolean;
  deadline: number | null;
  deadlineKey: string;
  players: Seat[];
  state: FVState | null;
  seq: Record<string, number>;
  createdAt: number;
  updatedAt: number;
  vote?: FVVoteState | null;
  kicked?: string[];
}
const VOTE_MS = 60_000;
interface Options { allowFixedSeed?: boolean }
function ensure(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
const GAME = new Set(["HIT", "STAY", "GIVE", "PICK", "REVENGE", "ACK"]);

export class FVRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  /** 桌上的演出要播到什么时候：人机等到这时再动，倒计时也从这时算起 */
  showUntil = 0;
  private showing(before: FVState | null, now: number) {
    const s = this.file.state;
    if (s && s !== before) this.showUntil = Math.max(now, this.showUntil) + trailMs(s.trail, before?.beats ?? 0);
  }
  constructor(public file: FVFile, public directory: string, public options: Options = {}) {}
  static create(code: string, directory: string, options: Options = {}) {
    ensure(/^[A-Z2-9]{4}$/.test(code), "房间号无效");
    return new FVRoom(
      { schema: 1, game: "flip7v", code, version: 0, count: 4, deadline: null, deadlineKey: "", players: [], state: null, seq: {}, createdAt: Date.now(), updatedAt: Date.now() },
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
    return typeof token === "string" && !!this.file.state && this.file.state.phase !== "FINISHED" && !!this.file.kicked?.includes(token);
  }
  private voteNeed(target: number): number {
    const humans = this.file.players.filter((p, i) => i !== target && !p.bot).length;
    return Math.max(1, Math.floor(humans / 2) + 1);
  }
  private pruneVote(now = Date.now()): boolean {
    const v = this.file.vote;
    if (!v) return false;
    if (now >= v.expiresAt || !this.file.state || this.file.state.phase === "FINISHED") {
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
  action(token: string, version: number, seq: number, c: FVAction, now = Date.now()) {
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
    if (["SET_COUNT", "SET_OPTIONS", "START", "REMATCH", "ADD_BOT", "REMOVE_BOT", "KICK", "TAKEOVER"].includes(c.type)) ensure(isHost, "只有房主可以操作");
    return this.transaction(() => {
      if (c.type === "TAKEOVER" || c.type === "VOTE_KICK" || c.type === "VOTE_NO") {
        ensure(this.file.state && this.file.state.phase !== "FINISHED", "请先开始对局");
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
        ensure(this.file.state?.phase === "FINISHED", "本局尚未结束");
        this.file.state = null;
        this.file.vote = null;
        this.file.kicked = [];
        this.file.players.forEach((p) => (p.ready = !!p.bot));
      } else if (this.file.state) {
        ensure(GAME.has(c.type), "对局进行中不能修改大厅设置");
        const before = this.file.state;
        this.file.state = reduceFV(before, { ...(c as object), actor: seat } as Command);
        this.showing(before, now);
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
              ensure(c.target === null || c.target === 100 || c.target === 200 || c.target === 300, "目标分无效");
              this.file.target = c.target === null ? undefined : c.target;
            }
            if (c.brutal !== undefined) {
              ensure(typeof c.brutal === "boolean", "模式无效");
              this.file.brutal = c.brutal;
            }
            break;
          }
          case "ADD_BOT": {
            ensure(this.file.players.length < this.file.count, "房间已满");
            const used = new Set(this.file.players.map((p) => p.name));
            const name = ["🤖阿坏", "🤖顺手", "🤖记仇", "🤖搅局", "🤖算盘", "🤖黑手", "🤖莽夫", "🤖稳稳", "🤖笑笑"].find((n) => !used.has(n)) ?? "人机";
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
            this.file.state = createFV(this.file.players.map((p) => p.name), { seed: c.seed ?? randomInt(0x100000000), target: this.file.target ?? DEFAULT_TARGET, brutal: !!this.file.brutal });
            this.showUntil = 0;
            this.showing(null, now);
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
      this.resetDeadline(now);
      this.file.version++;
      return { changed: true };
    });
  }
  /** 当前在等什么：用来决定倒计时是否重置 */
  private waitKey(): [string, number] {
    const st = this.file.state;
    if (!st || st.phase === "FINISHED") return ["", 0];
    if (st.phase === "ROUND_END") return [`${st.round}:end`, FV_LIMITS.roundEnd];
    // moves 每有一步操作就变，同一个人连着做几个决定时，每个决定都有自己的时间
    return [`${st.round}:${st.moves}`, st.pending ? FV_LIMITS.pending : FV_LIMITS.turn];
  }
  resetDeadline(now = Date.now()) {
    const [key, ms] = this.waitKey();
    if (key !== this.file.deadlineKey) {
      this.file.deadlineKey = key;
      this.file.deadline = key ? Math.max(now, this.showUntil) + ms : null;
    }
  }
  /** 倒计时到了：替没操作的人做默认选择 */
  tick(now = Date.now()) {
    if (!this.file.state || !this.file.deadline || now < this.file.deadline) return false;
    return this.transaction(() => {
      const before = this.file.state!;
      this.file.state = timeoutFV(before);
      this.showing(before, now);
      this.file.deadlineKey = "";
      this.file.deadline = null; // 清掉已用过的截止时间，否则下一阶段会被立刻判超时/每秒空转广播
      this.resetDeadline(now);
      this.file.version++;
      return true;
    });
  }
  /** 轮到人机时自动行动；返回是否有变化 */
  botTick(now = Date.now()) {
    if (this.file.vote && now >= this.file.vote.expiresAt) {
      this.transaction(() => { this.file.vote = null; this.file.version++; });
      return true;
    }
    const st = this.file.state;
    if (!st || st.phase === "FINISHED") return false;
    if (now - this.file.updatedAt < (st.phase === "ROUND_END" ? 1500 : 900)) return false;
    if (now < this.showUntil + (st.phase === "ROUND_END" ? 900 : st.pending ? 700 : 500)) return false;
    for (let seat = 0; seat < this.file.players.length; seat++) {
      if (!this.file.players[seat]?.bot) continue;
      const cmd = botMove(st, seat);
      if (!cmd) continue;
      return this.transaction(() => {
        this.file.state = reduceFV(st, cmd);
        this.showing(st, now);
        this.resetDeadline(now);
        this.file.version++;
        return true;
      });
    }
    return false;
  }
  snapshot(token?: string, now = Date.now()): FVSnapshot {
    const me = this.me(token);
    const kicked = !me && this.isKicked(token);
    const seat = me ? this.file.players.findIndex((p) => p.id === me.id) : -1;
    const vote = this.file.vote && now < this.file.vote.expiresAt && this.file.state && this.file.state.phase !== "FINISHED" ? this.file.vote : null;
    return {
      code: this.file.code,
      version: this.file.version,
      mySeat: kicked ? null : (me?.id ?? null),
      hostId: this.hostId(),
      count: this.file.count,
      target: this.file.target ?? DEFAULT_TARGET,
      brutal: !!this.file.brutal,
      players: this.file.players.map((p, seat) => ({ id: p.id, name: p.name, seat, ready: p.ready, bot: !!p.bot, connected: !!p.bot || (this.connections.get(p.id) ?? 0) > 0 })),
      view: kicked ? null : (me && this.file.state ? viewForFV(this.file.state, seat) : null),
      serverNow: now,
      deadline: this.file.deadline ?? null,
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

export function attachFlip7V(io: Server, directory: string, opts: { maxRooms: number; idleMs: number; allowFixedSeed?: boolean }) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, FVRoom>();
  for (const name of readdirSync(directory)) {
    if (!/^[A-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const f = JSON.parse(readFileSync(join(directory, name), "utf8")) as FVFile;
      ensure(f.schema === 1 && f.game === "flip7v" && f.code + ".json" === name && f.count >= MIN_PLAYERS && f.count <= MAX_PLAYERS && Array.isArray(f.players), "存档结构无效");
      if (f.state) assertInvariants(f.state);
      rooms.set(f.code, new FVRoom(f, directory, opts));
    } catch {
      console.warn("无法恢复Flip 7 复仇版房间", name);
    }
  }
  const channel = (code: string) => "fv:" + code;
  const lifecycle = tokenRoomLifecycle(io, "fv", rooms, directory, channel, { hostId: (r) => r.hostId() });
  const broadcast = (r: FVRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const s = io.sockets.sockets.get(id);
      if (s) s.emit(E.update, r.snapshot(s.data.fvToken));
    }
  };
  const botTimer = setInterval(() => {
    for (const r of rooms.values())
      try {
        if (r.tick() || r.botTick()) broadcast(r);
      } catch (e) {
        console.warn("Flip 7 复仇版人机出错", r.file.code, e);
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
      const r = socket.data.fvRoom as FVRoom | undefined;
      if (r) {
        const p = r.me(socket.data.fvToken);
        if (p) r.connections.set(p.id, Math.max(0, (r.connections.get(p.id) ?? 1) - 1));
        socket.leave(channel(r.file.code));
        broadcast(r);
      }
      socket.data.fvRoom = undefined;
      socket.data.fvToken = undefined;
    };
    const attach = (r: FVRoom, token?: string) => {
      leave();
      socket.data.fvRoom = r;
      socket.data.fvToken = token;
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
      const r = FVRoom.create(code, directory, opts);
      r.save();
      rooms.set(code, r);
      return { code };
    });
    lifecycle.attach(socket, broadcast);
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
      ensure(!r.me(socket.data.fvToken), "已经入座");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(r).request(name, socket)) return { pending: true };
      const claim = r.claim(req.name);
      attach(r, claim.token);
      broadcast(r);
      return { ...claim, snapshot: r.snapshot(claim.token) };
    });
    handle(E.action, (req) => {
      const r = find(req.code);
      ensure(socket.data.fvRoom === r && socket.data.fvToken === req.token && r.me(req.token), "请重新连接房间");
      try {
        const change = r.action(req.token, req.version, req.seq, req.action);
        if (change.changed) {
          if (!r.me(req.token)) attach(r);
          broadcast(r);
        }
        return { consumed: change.changed, snapshot: r.snapshot(socket.data.fvToken) };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "操作失败", consumed: false, snapshot: r.snapshot(req.token) };
      }
    });
    let lastEmote = 0;
    handle(E.emote, (req) => {
      const r = socket.data.fvRoom as FVRoom | undefined;
      const me = r?.me(socket.data.fvToken);
      ensure(r && me, "请先入座");
      ensure((FV_EMOTES as readonly string[]).includes(req.emoji), "表情无效");
      const now = Date.now();
      ensure(now - lastEmote > 1200, "发太快了");
      lastEmote = now;
      const seat = r.file.players.findIndex((p) => p.id === me.id);
      io.to(channel(r.file.code)).emit(E.emoted, { seat, emoji: req.emoji, at: now });
      return {};
    });
    socket.on("disconnect", leave);
  });
  return { rooms, broadcast, close: () => (clearInterval(timer), clearInterval(botTimer)) };
}
