import { cutName } from "./name.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { MIN_PLAYERS, MAX_PLAYERS, createNN, reduceNN, timeoutNN, viewForNN, assertInvariants, type NNState, type Command } from "../../../packages/night-ninja/src/index.ts";
import { botMove } from "../../../packages/night-ninja/src/bot.ts";
import { NN_EVENTS as E, NN_EMOTES, type NNAction, type NNAfkVote, type NNSnapshot } from "../../../packages/shared/src/nn-protocol.ts";

/** 每个等待环节的时限（毫秒） */
export const NN_LIMITS = { draft: 45_000, decide: 30_000, pending: 45_000, react: 20_000, roundEnd: 60_000 };

interface Seat { id: string; name: string; token: string; ready: boolean; bot?: boolean }
export interface NNFile {
  schema: 1;
  game: "night-ninja";
  code: string;
  version: number;
  count: number;
  deadline: number | null;
  deadlineKey: string;
  players: Seat[];
  state: NNState | null;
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
/** 每种公开事件的演出时长（毫秒），和 apps/web/src/nn/director.ts 对应 */
const SHOW: Record<string, number> = { round: 2300, nightfall: 700, play: 950, look: 1050, aim: 900, spare: 800, reveal: 1450, kill: 2050, steal: 850, trade: 850, dig: 600, fizzle: 700, result: 0 };
/** 从 prev 到 next 客户端要演多久：人机等演完再动，真人的倒计时也从演完才开始算 */
export function showTime(prev: NNState | null, next: NNState | null) {
  if (!prev || !next || prev === next) return 0;
  let ms = 0, last = "";
  for (const l of next.log.slice(prev.log.length)) {
    const t = l.ev?.t;
    if (!t) continue;
    ms += t === "play" && last === "play" ? 160 : SHOW[t] ?? 0; // 同时亮牌是一起飞的
    last = t;
  }
  if (next.phase === "NIGHT" && next.night?.stage !== prev.night?.stage) ms += 1450;
  if (prev.draft?.step === 1 && next.draft?.step === 2) ms += 650;
  return Math.min(ms, 9000);
}
const GAME = new Set(["DRAFT_PICK", "DECIDE", "TARGET", "CHOOSE", "ACK"]);

export class NNRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  /** 客户端演到什么时候（只影响节奏，不存档） */
  showUntil = 0;
  constructor(public file: NNFile, public directory: string, public options: Options = {}) {}
  static create(code: string, directory: string, options: Options = {}) {
    ensure(/^[A-Z2-9]{4}$/.test(code), "房间号无效");
    return new NNRoom(
      { schema: 1, game: "night-ninja", code, version: 0, count: 6, deadline: null, deadlineKey: "", players: [], state: null, seq: {}, createdAt: Date.now(), updatedAt: Date.now() },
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
  action(token: string, version: number, seq: number, c: NNAction, now = Date.now()) {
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
    if (["SET_COUNT", "START", "REMATCH", "ADD_BOT", "REMOVE_BOT", "KICK", "TAKEOVER"].includes(c.type)) ensure(seat === host, "只有房主可以操作");
    return this.transaction(() => {
      const before = this.file.state;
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
        this.file.state = reduceNN(this.file.state, { ...(c as object), actor: seat } as Command);
      } else
        switch (c.type) {
          case "SET_COUNT": {
            const count = c.count;
            ensure(Number.isInteger(count) && count >= MIN_PLAYERS && count <= MAX_PLAYERS && count >= this.file.players.length, `人数须为${MIN_PLAYERS}至${MAX_PLAYERS}且不少于已入座人数`);
            this.file.count = count;
            break;
          }
          case "ADD_BOT": {
            ensure(this.file.players.length < this.file.count, "房间已满");
            const used = new Set(this.file.players.map((p) => p.name));
            const name = ["🤖影", "🤖雾", "🤖霜", "🤖岚", "🤖萤", "🤖枭", "🤖隼", "🤖蛛", "🤖狐", "🤖鸦"].find((n) => !used.has(n)) ?? "人机";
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
            this.file.state = createNN(this.file.players.map((p) => p.name), { seed: c.seed ?? randomInt(0x100000000) });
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
      this.addShow(before, now);
      this.resetDeadline(now);
      this.file.version++;
      return { changed: true };
    });
  }
  /** 当前在等什么：用来决定倒计时是否重置 */
  private waitKey(): [string, number] {
    const st = this.file.state;
    if (!st || st.phase === "FINISHED") return ["", 0];
    if (st.phase === "DRAFT") return [`${st.round}:draft:${st.draft?.step}`, NN_LIMITS.draft];
    if (st.phase === "ROUND_END") return [`${st.round}:end`, NN_LIMITS.roundEnd];
    const nt = st.night!;
    const pd = nt.pending;
    if (!pd) return [`${st.round}:${nt.stage}:decide`, NN_LIMITS.decide];
    return [`${st.round}:${nt.stage}:${pd.type}:${pd.seat}:${"card" in pd ? pd.card : ""}`, pd.type === "REACT" ? NN_LIMITS.react : NN_LIMITS.pending];
  }
  private addShow(before: NNState | null, now: number) {
    const ms = showTime(before, this.file.state);
    if (ms) this.showUntil = Math.max(this.showUntil, now) + ms;
  }
  resetDeadline(now = Date.now()) {
    const [key, ms] = this.waitKey();
    if (key !== this.file.deadlineKey) {
      this.file.deadlineKey = key;
      this.file.deadline = key ? Math.max(now, Math.min(this.showUntil, now + 9000)) + ms : null;
    }
  }
  /** 倒计时到了：替没操作的人做默认选择 */
  tick(now = Date.now()) {
    if (!this.file.state || !this.file.deadline || now < this.file.deadline) return false;
    return this.transaction(() => {
      const before = this.file.state!;
      this.file.state = timeoutNN(before);
      this.addShow(before, now);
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
    // 选牌、决定亮不亮时不拖拉；轮到人机结算时，等大家看完上一段演出再动
    const quick = st.phase !== "NIGHT" || !st.night?.pending;
    if (now < this.showUntil + (quick ? 0 : 350) || now - this.file.updatedAt < (quick ? 450 : 900)) return false;
    for (let seat = 0; seat < this.file.players.length; seat++) {
      if (!this.file.players[seat]?.bot) continue;
      const cmd = botMove(st, seat);
      if (!cmd) continue;
      return this.transaction(() => {
        this.file.state = reduceNN(st, cmd);
        this.addShow(st, now);
        this.resetDeadline(now);
        this.file.version++;
        return true;
      });
    }
    return false;
  }
  snapshot(token?: string, now = Date.now()): NNSnapshot {
    const me = this.me(token);
    const kicked = !me && this.isKicked(token);
    const seat = me ? this.file.players.findIndex((p) => p.id === me.id) : -1;
    const v = this.file.vote && this.file.state && this.file.state.phase !== "FINISHED" && now < this.file.vote.expiresAt ? this.file.vote : null;
    const vote: NNAfkVote | null = !kicked && v ? { target: v.target, by: v.by, yes: [...v.yes], need: this.voteNeed(v.target), expiresAt: v.expiresAt } : null;
    return {
      code: this.file.code,
      version: this.file.version,
      mySeat: kicked ? null : (me?.id ?? null),
      hostId: this.hostId(),
      count: this.file.count,
      players: this.file.players.map((p, seat) => ({ id: p.id, name: p.name, seat, ready: p.ready, bot: !!p.bot, connected: (this.connections.get(p.id) ?? 0) > 0 })),
      view: !kicked && me && this.file.state ? viewForNN(this.file.state, seat) : null,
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

export function attachNightNinja(io: Server, directory: string, opts: { maxRooms: number; idleMs: number; allowFixedSeed?: boolean }) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, NNRoom>();
  for (const name of readdirSync(directory)) {
    if (!/^[A-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const f = JSON.parse(readFileSync(join(directory, name), "utf8")) as NNFile;
      ensure(f.schema === 1 && f.game === "night-ninja" && f.code + ".json" === name && f.count >= MIN_PLAYERS && f.count <= MAX_PLAYERS && Array.isArray(f.players), "存档结构无效");
      if (f.state) assertInvariants(f.state);
      rooms.set(f.code, new NNRoom(f, directory, opts));
    } catch {
      console.warn("无法恢复忍者之夜房间", name);
    }
  }
  const channel = (code: string) => "nn:" + code;
  const lifecycle = tokenRoomLifecycle(io, "nn", rooms, directory, channel, { hostId: (r) => r.hostId() });
  const broadcast = (r: NNRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const s = io.sockets.sockets.get(id);
      if (s) s.emit(E.update, r.snapshot(s.data.nnToken));
    }
  };
  const botTimer = setInterval(() => {
    for (const r of rooms.values())
      try {
        if (r.expireVote() || r.tick() || r.botTick()) broadcast(r);
      } catch (e) {
        console.warn("忍者之夜人机出错", r.file.code, e);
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
      const r = socket.data.nnRoom as NNRoom | undefined;
      if (r) {
        const p = r.me(socket.data.nnToken);
        if (p) r.connections.set(p.id, Math.max(0, (r.connections.get(p.id) ?? 1) - 1));
        socket.leave(channel(r.file.code));
        broadcast(r);
      }
      socket.data.nnRoom = undefined;
      socket.data.nnToken = undefined;
    };
    const attach = (r: NNRoom, token?: string) => {
      leave();
      socket.data.nnRoom = r;
      socket.data.nnToken = token;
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
      const r = NNRoom.create(code, directory, opts);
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
      ensure(!r.me(socket.data.nnToken), "已经入座");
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
      ensure(socket.data.nnRoom === r && socket.data.nnToken === req.token && r.me(req.token), "请重新连接房间");
      try {
        const change = r.action(req.token, req.version, req.seq, req.action);
        if (change.changed) {
          if (!r.me(req.token)) attach(r);
          broadcast(r);
        }
        return { consumed: change.changed, snapshot: r.snapshot(socket.data.nnToken) };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "操作失败", consumed: false, snapshot: r.snapshot(req.token) };
      }
    });
    let lastEmote = 0;
    handle(E.emote, (req) => {
      const r = socket.data.nnRoom as NNRoom | undefined;
      const me = r?.me(socket.data.nnToken);
      ensure(r && me, "请先入座");
      ensure((NN_EMOTES as readonly string[]).includes(req.emoji), "表情无效");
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
