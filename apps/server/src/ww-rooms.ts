import { afterEmpty } from "./empty-table.ts";
import { cutName } from "./name.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { onEngineClose } from "./engine-close.ts";
import { randomBytes, randomInt } from "node:crypto";
import { storeSeen, seenBy, forgetSeen } from "./seen.ts";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { createWW, reduceWW, timeoutWW, viewForWW, MIN_PLAYERS, MAX_PLAYERS, QUESTIONS, qid, type WWState, type WWCommand } from "../../../packages/wits-wagers/src/index.ts";
import { WW_EVENTS, type WWAction, type WWAfkVote, type WWSettings, type WWSnapshot, type WWAck } from "../../../packages/shared/src/ww-protocol.ts";

interface WWSeat { id: string; token: string; name: string; ready: boolean; bot?: boolean }
export interface WWFile {
  seen?: Record<string, string[]>;
  schema: 1;
  game: "wits-wagers";
  code: string;
  version: number;
  settings: WWSettings;
  players: WWSeat[];
  hostId?: string;
  usedQuestions?: (string | number)[];
  state: WWState | null;
  seq: Record<string, number>;
  /** 猜词、判断、发霉运卡、结算页的截止时间（有人掉线也不会卡住） */
  deadline?: number | null;
  deadlineKey?: string;
  vote?: { target: number; by: number; yes: number[]; expiresAt: number } | null;
  kicked?: string[];
  createdAt: number;
  updatedAt: number;
}
export interface WWRoomOptions { allowFixedSeed?: boolean; clock?: () => number }
function ensure(value: unknown, message: string): asserts value {
  if (!value) throw Error(message);
}
export const WW_PHASE_MS: Record<string, number> = { ANSWER: 60_000, BET: 60_000, REVEAL: 30_000 };
const codePattern = /^[A-HJ-NP-Z2-9]{4}$/;
const gameFields: Record<string, string[]> = {
  ANSWER: ["value"],
  BET: ["bets"],
  DONE_BET: [],
  SKIP: [],
  NEXT: [],
};
const fields: Record<string, string[]> = {
  ...gameFields,
  READY: [], ADD_BOT: [], SEEN: ["ids"], SET_SETTINGS: ["count"], START: ["seed"], SWAP_SEAT: ["target"], LEAVE: [], KICK: ["target"], REMATCH: [],
  TAKEOVER: ["seat"], VOTE_KICK: ["seat"], VOTE_NO: [],
};
function objectKeys(value: unknown, allowed: string[]) {
  ensure(value && typeof value === "object" && !Array.isArray(value), "请求格式不正确");
  ensure(Object.keys(value).every((k) => allowed.includes(k)), "请求含不允许的字段");
}

export class WWRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  constructor(public file: WWFile, public directory: string, public options: WWRoomOptions = {}) {
    ensure(file.schema === 1 && file.game === "wits-wagers" && codePattern.test(file.code), "房间存档格式无效");
  }
  static create(code: string, directory: string, options: WWRoomOptions = {}) {
    const now = options.clock?.() ?? Date.now();
    return new WWRoom({ schema: 1, game: "wits-wagers", code, version: 0, settings: { count: 4 }, players: [], state: null, seq: {}, createdAt: now, updatedAt: now }, directory, options);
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
  expireVote(now = this.options.clock?.() ?? Date.now()) {
    if (this.file.vote && now >= this.file.vote.expiresAt) {
      return this.transaction(now, () => {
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
    this.file.hostId = this.hostId() ?? undefined;
  }
  private transaction<T>(now: number, fn: () => T): T {
    const previous = structuredClone(this.file);
    try {
      const r = fn();
      this.save(now);
      return r;
    } catch (e) {
      this.file = previous;
      throw e;
    }
  }
  save(now = this.options.clock?.() ?? Date.now()) {
    this.file.updatedAt = now;
    const path = join(this.directory, this.file.code + ".json");
    try {
      mkdirSync(this.directory, { recursive: true });
      writeFileSync(path + ".tmp", JSON.stringify(this.file), { mode: 0o600 });
      renameSync(path + ".tmp", path);
    } catch {
      try { rmSync(path + ".tmp", { force: true }); } catch {}
      throw Error("房间保存失败，请重试");
    }
  }
  claim(name: unknown) {
    ensure(!this.file.state, "对局已开始，不能新入座");
    ensure(typeof name === "string" && name.trim().length > 0, "请填写昵称");
    ensure(this.file.players.length < this.file.settings.count, "房间已满");
    return this.transaction(this.options.clock?.() ?? Date.now(), () => {
      const p = { id: randomBytes(12).toString("hex"), token: randomBytes(32).toString("hex"), name: cutName(name, 12), ready: false };
      this.file.players.push(p);
      this.file.seq[p.id] = 0;
      this.file.hostId ??= p.id;
      this.file.version++;
      return { token: p.token, playerId: p.id };
    });
  }
  action(token: string, seq: number, c: WWAction, now = this.options.clock?.() ?? Date.now()) {
    const me = this.me(token);
    ensure(me, "入座凭证无效");
    ensure(c && typeof c === "object" && typeof c.type === "string" && Object.hasOwn(fields, c.type), "无法识别的游戏操作");
    objectKeys(c, ["type", ...fields[c.type]]);
    ensure(Number.isSafeInteger(seq) && seq > 0, "命令序号必须为正整数");
    if (seq <= this.file.seq[me.id]) return { changed: false };
    ensure(seq === this.file.seq[me.id] + 1, "命令序号不连续，请同步状态");
    const seat = this.file.players.findIndex((p) => p.id === me.id);
    const hostId = this.hostId();
    if (["SET_SETTINGS", "START", "REMATCH", "KICK", "ADD_BOT", "TAKEOVER"].includes(c.type)) ensure(me.id === hostId, "只有房主可以操作");
    return this.transaction(now, () => {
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
      } else if (c.type === "SEEN") {
        storeSeen(this.file, me.id, (c as { ids: unknown }).ids);
      } else if (c.type === "REMATCH") {
        ensure(this.file.state?.phase === "FINISHED", "本局尚未结束");
        this.file.state = null;
        this.file.vote = null;
        this.file.kicked = [];
        this.file.players.forEach((p) => (p.ready = !!p.bot));
      } else if (this.file.state) {
        ensure(Object.hasOwn(gameFields, c.type), "对局中不能修改大厅设置或退出座位");
        this.file.state = reduceWW(this.file.state, { ...c, seat, seq: this.file.state.seq[seat] + 1 } as WWCommand);
        this.remember();
      } else
        switch (c.type) {
          case "SET_SETTINGS": {
            const n = c.count;
            ensure(Number.isInteger(n) && n >= MIN_PLAYERS && n <= MAX_PLAYERS && n >= this.file.players.length, `人数必须为 ${MIN_PLAYERS}–${MAX_PLAYERS} 且不少于已入座人数`);
            this.file.settings = { count: n };
            break;
          }
          case "ADD_BOT": {
            ensure(this.file.players.length < this.file.settings.count, "房间已满");
            const used = new Set(this.file.players.map((p) => p.name));
            const name = WW_BOT_NAMES.find((n) => !used.has(n)) ?? "人机";
            const bot = { id: randomBytes(12).toString("hex"), token: "bot:" + randomBytes(16).toString("hex"), name, ready: true, bot: true };
            this.file.players.push(bot);
            this.file.seq[bot.id] = 0;
            break;
          }
          case "READY":
            me.ready = !me.ready;
            break;
          case "SWAP_SEAT": {
            const t = c.target;
            ensure(Number.isInteger(t) && t >= 0 && t < this.file.players.length && t !== seat, "不能换到这个座位");
            [this.file.players[seat], this.file.players[t]] = [this.file.players[t], this.file.players[seat]];
            break;
          }
          case "START": {
            ensure(this.file.players.length === this.file.settings.count && this.file.players.every((p) => p.ready), "人数未满或有人尚未准备");
            ensure(c.seed === undefined || this.options.allowFixedSeed, "生产房间不能指定种子");
            this.file.vote = null;
            this.file.kicked = [];
            this.file.state = createWW(this.file.players.map((p) => p.name), { seed: c.seed ?? randomInt(0x100000000), avoid: [...(this.file.usedQuestions ?? []), ...seenBy(this.file, this.file.players.map((p) => p.id))] });
            this.remember();
            break;
          }
          case "KICK": {
            const t = c.target;
            ensure(Number.isInteger(t) && this.file.players[t] && this.file.players[t].id !== me.id, "不能移出这个座位");
            const gone = this.file.players.splice(t, 1)[0];
            forgetSeen(this.file, gone.id);
            delete this.file.seq[gone.id];
            break;
          }
          case "LEAVE": {
            this.file.players.splice(seat, 1);
            forgetSeen(this.file, me.id);
            if (this.file.hostId === me.id) this.file.hostId = this.file.players[0]?.id;
            delete this.file.seq[me.id];
            break;
          }
          default:
            throw Error("请先开始对局");
        }
      if (this.file.seq[me.id] !== undefined) this.file.seq[me.id] = seq;
      this.resetDeadline(now);
      this.file.version++;
      return { changed: true };
    });
  }
  private resetDeadline(now: number) {
    const st = this.file.state;
    const key = st && WW_PHASE_MS[st.phase] ? `${st.qn}:${st.round.qi}:${st.phase}` : "";
    if (key !== (this.file.deadlineKey ?? "")) {
      this.file.deadlineKey = key;
      this.file.deadline = key ? now + WW_PHASE_MS[st!.phase] : null;
    }
  }
  tick(now = this.options.clock?.() ?? Date.now()) {
    return this.botTick(now) || this.timerTick(now);
  }
  /** 人机：答案 = 真实答案加随机误差；下注押离自己答案最近的格子，从第 2 题起偶尔加点筹码 */
  private botTick(now: number) {
    const st = this.file.state;
    if (!st || st.phase === "FINISHED") return false;
    const bots = this.file.players.map((p, i) => (p.bot ? i : -1)).filter((i) => i >= 0);
    if (!bots.length) return false;
    const humans = this.file.players.map((_, i) => i).filter((i) => !bots.includes(i));
    const r = st.round;
    const start = this.file.deadline ? this.file.deadline - (WW_PHASE_MS[st.phase] ?? 0) : this.file.updatedAt;
    const since = now - start;
    for (const b of bots) {
      let n = (st.seed ^ Math.imul(st.qn + 3, 2654435761) ^ Math.imul(b + 7, 40503)) >>> 0;
      const rnd = () => ((n = (Math.imul(n ^ (n >>> 15), 2246822507) + 0x9e3779b9) >>> 0) % 10000) / 10000;
      const wait = 6_000 + rnd() * 16_000;
      const run = (cmds: Record<string, unknown>[]) =>
        this.transaction(now, () => {
          let s2 = this.file.state!;
          for (const c of cmds) s2 = reduceWW(s2, { ...c, seat: b, seq: s2.seq[b] + 1 } as WWCommand);
          this.file.state = s2;
          this.remember();
          this.resetDeadline(now);
          this.file.version++;
          return true;
        });
      if (st.phase === "ANSWER" && r.answers[b] === null) {
        if (since < wait && !(humans.every((i) => r.answers[i] !== null) && since > 2_500)) continue;
        const truth = QUESTIONS[r.qi].a;
        const g = (rnd() + rnd() + rnd() - 1.5) * 0.7;
        let v = Math.max(0, truth * Math.pow(10, g));
        const mag = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(v, 1))) - 1));
        v = Math.round(v / mag) * mag;
        if (!Number.isInteger(truth)) v = Math.round(truth * Math.pow(10, g) * 10) / 10;
        return run([{ type: "ANSWER", value: v }]);
      }
      if (st.phase === "BET" && !r.done[b]) {
        if (since < wait && !(humans.every((i) => r.done[i]) && since > 2_500)) continue;
        const mine = r.answers[b];
        const filled = r.slots.map((sl, i) => ({ i, v: sl.value })).filter((x) => x.i > 0 && x.v !== null) as { i: number; v: number }[];
        const dist = (v: number) => Math.abs(Math.log10((v + 1) / ((mine ?? v) + 1)));
        filled.sort((x, y) => dist(x.v) - dist(y.v));
        const first = filled[0]?.i ?? 0;
        const second = rnd() < 0.25 ? 0 : (filled[1]?.i ?? first);
        const extra = st.qn > 0 && st.chips[b] > 0 && rnd() < 0.5 ? Math.floor(st.chips[b] * (0.15 + rnd() * 0.3)) : 0;
        return run([{ type: "BET", bets: [{ slot: first, extra }, { slot: second, extra: 0 }] }, { type: "DONE_BET" }]);
      }
      if (st.phase === "REVEAL" && !st.ready.includes(b) && now - this.file.updatedAt > 2_000 + rnd() * 1_500) return run([{ type: "NEXT" }]);
    }
    return false;
  }
  /** 全桌都掉线后第一个人回来：答题、下注至少再留一会儿，等后面的人连上。 */
  welcomeBack(now: number) {
    const phase = this.file.state?.phase, deadline = this.file.deadline;
    if ((phase !== "ANSWER" && phase !== "BET") || !deadline || afterEmpty(deadline, now) === deadline) return;
    this.transaction(now, () => { this.file.deadline = afterEmpty(deadline, now); this.file.version++; });
  }
  private timerTick(now: number) {
    if (!this.file.state || !this.file.deadline || now < this.file.deadline) return false;
    return this.transaction(now, () => {
      this.file.state = timeoutWW(this.file.state!);
      this.file.deadlineKey = "";
      this.file.deadline = null; // 清掉已用过的截止时间，否则下一阶段会被立刻判超时/每秒空转广播
      this.remember();
      this.resetDeadline(now);
      this.file.version++;
      return true;
    });
  }
  /** 记下这个房间已经出过的题；题库用完一遍后重新开始记。 */
  private remember() {
    const s = this.file.state;
    if (!s) return;
    const mine = [...s.order.map(qid), ...(s.burned ?? [])];
    const used = new Set([...(this.file.usedQuestions ?? []).filter((x): x is string => typeof x === "string"), ...mine]);
    this.file.usedQuestions = used.size > QUESTIONS.length - 20 ? mine : [...used];
  }
  snapshot(token?: string, now = this.options.clock?.() ?? Date.now()): WWSnapshot {
    const me = this.me(token), kicked = !me && this.isKicked(token), seat = !kicked && me ? this.file.players.findIndex((p) => p.id === me.id) : null;
    const v = this.file.vote && this.file.state && this.file.state.phase !== "FINISHED" && now < this.file.vote.expiresAt ? this.file.vote : null;
    const vote: WWAfkVote | null = !kicked && v ? { target: v.target, by: v.by, yes: [...v.yes], need: this.voteNeed(v.target), expiresAt: v.expiresAt } : null;
    return structuredClone({
      code: this.file.code,
      version: this.file.version,
      mySeat: kicked ? null : seat,
      hostId: this.hostId(),
      settings: this.file.settings,
      players: this.file.players.map((p, i) => ({ id: p.id, name: p.name, seat: i, ready: p.ready, bot: !!p.bot, connected: (this.connections.get(p.id) ?? 0) > 0 })),
      view: !kicked && seat !== null && this.file.state ? viewForWW(this.file.state, seat) : null,
      ...(me && !kicked ? { nextSeq: this.file.seq[me.id] + 1 } : {}),
      serverNow: now,
      deadline: this.file.deadline ?? null,
      vote,
      ...(kicked ? { kicked: true } : {}),
    });
  }
}

export function attachWitsWagers(
  io: Server,
  directory: string,
  opts: WWRoomOptions & { maxRooms: number; idleMs: number; tickMs?: number },
) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, WWRoom>();
  const clock = opts.clock ?? Date.now;
  for (const name of readdirSync(directory)) {
    if (!/^[A-HJ-NP-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const file = JSON.parse(
        readFileSync(join(directory, name), "utf8"),
      ) as WWFile;
      ensure(file.code + ".json" === name, "文件名不匹配");
      rooms.set(file.code, new WWRoom(file, directory, opts));
    } catch {
      console.warn("无法恢复一智千金房间", name);
    }
  }
  const channel = (code: string) => "ww:" + code;
  const lifecycle = tokenRoomLifecycle(io, "ww", rooms, directory, channel, { hostId: (r) => r.hostId() });
  const broadcast = (r: WWRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const socket = io.sockets.sockets.get(id);
      if (socket)
        socket.emit(WW_EVENTS.update, r.snapshot(socket.data.wwToken, clock()));
    }
  };
  const tick = () => {
    const now = clock();
    for (const [code, r] of rooms) {
      try {
        if (r.expireVote(now) || r.tick(now)) broadcast(r);
        if (
          now - r.file.updatedAt > opts.idleMs &&
          !io.sockets.adapter.rooms.get(channel(code))?.size
        ) {
          rmSync(join(directory, code + ".json"), { force: true });
          rooms.delete(code);
        }
      } catch {
        console.warn("一智千金房间计时或清理失败", code);
      }
    }
  };
  const timer = setInterval(tick, opts.tickMs ?? 1000);
  timer.unref();
  const close = () => clearInterval(timer);
  onEngineClose(io, close);
  io.on("connection", (socket: Socket) => {
    const leave = () => {
      const old = socket.data.wwRoom as WWRoom | undefined,
        id = socket.data.wwPlayerId as string | undefined;
      socket.data.wwRoom = undefined;
      socket.data.wwToken = undefined;
      socket.data.wwPlayerId = undefined;
      if (old) {
        socket.leave(channel(old.file.code));
        if (id) {
          const count = Math.max(0, (old.connections.get(id) ?? 1) - 1);
          if (count) old.connections.set(id, count);
          else old.connections.delete(id);
        }
        broadcast(old);
      }
    };
    const attach = (r: WWRoom, token?: string) => {
      leave();
      const me = r.me(token);
      socket.data.wwRoom = r;
      socket.data.wwToken = me || r.isKicked(token) ? token : undefined;
      socket.data.wwPlayerId = me?.id;
      if (me && !r.connections.size) r.welcomeBack(clock());
      if (me) r.connections.set(me.id, (r.connections.get(me.id) ?? 0) + 1);
      socket.join(channel(r.file.code));
    };
    const find = (code: unknown) => {
      ensure(
        typeof code === "string" && codePattern.test(code.toUpperCase()),
        "房间号不正确",
      );
      const r = rooms.get(code.toUpperCase());
      ensure(r, "房间不存在");
      return r;
    };
    const handle = (
      event: string,
      allowed: string[],
      fn: (req: any) => object,
    ) =>
      socket.on(event, (req: unknown, ack: unknown) => {
        if (typeof ack !== "function") return;
        try {
          objectKeys(req, allowed);
          (ack as (r: WWAck) => void)({ ok: true, ...fn(req) });
        } catch (e) {
          const r = socket.data.wwRoom as WWRoom | undefined;
          (ack as (r: WWAck) => void)({
            ok: false,
            error: e instanceof Error ? e.message : "操作失败",
            ...(r?.me(socket.data.wwToken)
              ? { snapshot: r.snapshot(socket.data.wwToken, clock()) }
              : {}),
          });
        }
      });
    handle(WW_EVENTS.create, [], () => {
      ensure(rooms.size < opts.maxRooms, "房间数量已满");
      let code: string;
      do {
        code = Array.from(
          { length: 4 },
          () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
        ).join("");
      } while (rooms.has(code));
      const r = WWRoom.create(code, directory, opts);
      r.save(clock());
      rooms.set(code, r);
      return { code };
    });
    lifecycle.attach(socket, broadcast);
    handle(WW_EVENTS.join, ["code", "token"], (req) => {
      const r = find(req.code);
      if (req.token !== undefined && !r.me(req.token)) {
        if (r.isKicked(req.token)) {
          attach(r, req.token);
          return { snapshot: r.snapshot(req.token, clock()) };
        }
        attach(r);
        return { ok: false, replaced: true, error: "座位已在其他设备登录", snapshot: r.snapshot(undefined, clock()) };
      }
      attach(r, req.token);
      broadcast(r);
      return { snapshot: r.snapshot(req.token, clock()) };
    });
    handle(WW_EVENTS.claim, ["code", "name"], (req) => {
      const r = find(req.code);
      ensure(!r.me(socket.data.wwToken), "已经入座");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(r).request(name, socket)) return { pending: true };
      const claim = r.claim(req.name);
      attach(r, claim.token);
      broadcast(r);
      return { ...claim, snapshot: r.snapshot(claim.token, clock()) };
    });
    handle(
      WW_EVENTS.action,
      ["code", "token", "version", "seq", "action"],
      (req: any) => {
        const r = find(req.code);
        ensure(
          socket.data.wwRoom === r &&
            socket.data.wwToken === req.token &&
            r.me(req.token),
          "请用原座位凭证重新连接房间",
        );
        
        const result = r.action(req.token, req.seq, req.action, clock());
        if (!r.me(req.token)) leave();
        if (result.changed) broadcast(r);
        return { ...result, snapshot: r.snapshot(req.token, clock()) };
      },
    );
    socket.on("disconnect", leave);
  });
  return { rooms, broadcast, tick, close };
}

const WW_BOT_NAMES = ["人机老算", "人机估估", "人机千金", "人机赌神", "人机稳稳", "人机多多"];
