import { cutName } from "./name.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { onEngineClose } from "./engine-close.ts";
import { randomBytes, randomInt } from "node:crypto";
import { storeSeen, seenBy, forgetSeen } from "./seen.ts";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { createJX, reduceJX, timeoutJX, viewForJX, assertInvariantsJX, isTopicMode, type JXState, type JXCommand } from "../../../packages/jinxo/src/index.ts";
import { finishMs } from "../../../packages/jinxo/src/show.ts";
import { JX_EVENTS, type JXAction, type JXSettings, type JXSnapshot, type JXAck } from "../../../packages/shared/src/jx-protocol.ts";

interface JXSeat { id: string; token: string; name: string; ready: boolean }
export interface JXFile {
  seen?: Record<string, string[]>;
  schema: 1;
  game: "jinxo";
  code: string;
  version: number;
  settings: JXSettings;
  players: JXSeat[];
  hostId?: string;
  usedCards?: string[];
  state: JXState | null;
  seq: Record<string, number>;
  /** 对一对、投票阶段的截止时间（有人掉线也不会卡住） */
  deadline?: number | null;
  deadlineKey?: string;
  createdAt: number;
  updatedAt: number;
}
export interface JXRoomOptions { allowFixedSeed?: boolean; clock?: () => number }
function ensure(value: unknown, message: string): asserts value {
  if (!value) throw Error(message);
}
export const JX_MATCH_MS = 45_000, JX_CONFIRM_MS = 20_000, JX_VOTE_MS = 20_000, JX_NEXT_MS = 60_000;
const codePattern = /^[A-HJ-NP-Z2-9]{4}$/;
export const JX_TOPIC_VOTE_MS = 40_000;
const gameFields: Record<string, string[]> = {
  CHOOSE_TOPIC: ["index"], TOPIC_VOTE: ["index", "cardId"],
  SUBMIT: ["answers"],
  CALL: ["cell"],
  PASS_CALL: [],
  CLAIM: ["cell"],
  CONFIRM: [],
  CHALLENGE: ["target"],
  VOTE: ["target", "ok"],
  NEXT_ROUND: [],
  REDRAW_TOPIC: [],
};
const fields: Record<string, string[]> = {
  ...gameFields,
  READY: [], SEEN: ["ids"], SET_SETTINGS: ["count", "topics", "topicBallot"], START: ["seed"], SWAP_SEAT: ["target"], LEAVE: [], KICK: ["target"], REMATCH: [],
};
function objectKeys(value: unknown, allowed: string[]) {
  ensure(value && typeof value === "object" && !Array.isArray(value), "请求格式不正确");
  ensure(Object.keys(value).every((k) => allowed.includes(k)), "请求含不允许的字段");
}

export class JXRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  /** 最后一喊、第三轮成绩和领奖台演到什么时候；派对房等演完再弹总结算 */
  showUntil = 0;
  constructor(public file: JXFile, public directory: string, public options: JXRoomOptions = {}) {
    ensure(file.schema === 1 && file.game === "jinxo" && codePattern.test(file.code), "房间存档格式无效");
    if (file.state) assertInvariantsJX(file.state);
  }
  static create(code: string, directory: string, options: JXRoomOptions = {}) {
    const now = options.clock?.() ?? Date.now();
    return new JXRoom({ schema: 1, game: "jinxo", code, version: 0, settings: { count: 4 }, players: [], state: null, seq: {}, createdAt: now, updatedAt: now }, directory, options);
  }
  me(token: unknown) {
    return typeof token === "string" ? this.file.players.find((p) => p.token === token) : undefined;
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
  action(token: string, seq: number, c: JXAction, now = this.options.clock?.() ?? Date.now(), callKey?: unknown) {
    const me = this.me(token);
    ensure(me, "入座凭证无效");
    ensure(c && typeof c === "object" && typeof c.type === "string" && Object.hasOwn(fields, c.type), "无法识别的游戏操作");
    objectKeys(c, ["type", ...fields[c.type]]);
    ensure(Number.isSafeInteger(seq) && seq > 0, "命令序号必须为正整数");
    if (seq <= this.file.seq[me.id]) return { changed: false };
    ensure(seq === this.file.seq[me.id] + 1, "命令序号不连续，请同步状态");
    // 新客户端将点击时的喊词标识随请求带来，拒绝弱网延迟跨到下一次喊词。
    // 老客户端没有此字段，仍兼容；既有服务端阶段截止和认领锁定始终生效。
    if (callKey !== undefined && ["CLAIM", "CHALLENGE", "CONFIRM", "VOTE"].includes(c.type)) {
      const state = this.file.state;
      ensure(state?.call && callKey === state.round + ":" + state.calledTexts.length, "这次喊词已经结束，请同步状态");
    }
    // 不依赖每秒 tick 的调度误差：截止时刻起，旧阶段的配对/质疑/确认/投票一律拒绝。
    if (this.file.deadline != null && ["TOPIC_VOTE", "CLAIM", "CHALLENGE", "CONFIRM", "VOTE"].includes(c.type)) {
      ensure(now < this.file.deadline, "本阶段时间已到，请等待下一阶段");
    }
    const seat = this.file.players.findIndex((p) => p.id === me.id);
    const hostId = this.file.hostId ?? this.file.players[0]?.id;
    if (["SET_SETTINGS", "START", "REMATCH", "KICK"].includes(c.type)) ensure(me.id === hostId, "只有房主可以操作");
    return this.transaction(now, () => {
      if (c.type === "SEEN") {
        storeSeen(this.file, me.id, (c as { ids: unknown }).ids);
      } else if (c.type === "REMATCH") {
        ensure(this.file.state?.phase === "FINISHED", "本局尚未结束");
        this.file.state = null;
        this.file.players.forEach((p) => (p.ready = false));
      } else if (c.type === "NEXT_ROUND") {
        ensure(this.file.state, "请先开始对局");
        this.file.state = reduceJX(this.file.state, { type: "NEXT_ROUND", seat, seq: this.file.state.seq[seat] + 1 });
        this.remember();
      } else if (this.file.state) {
        ensure(Object.hasOwn(gameFields, c.type), "对局中不能修改大厅设置或退出座位");
        this.file.state = reduceJX(this.file.state, { ...c, seat, seq: this.file.state.seq[seat] + 1 } as JXCommand);
        this.remember();
      } else
        switch (c.type) {
          case "SET_SETTINGS": {
            const n = c.count;
            ensure(Number.isInteger(n) && n >= 4 && n <= 8 && n >= this.file.players.length, "人数必须为 4–8 且不少于已入座人数");
            const topics = c.topics ?? this.file.settings.topics ?? "standard";
            ensure(isTopicMode(topics), "没有这种题目");
            ensure(c.topicBallot === undefined || typeof c.topicBallot === "boolean", "选题方式无效");
            const ballot = c.topicBallot ?? this.file.settings.topicBallot;
            this.file.settings = { count: n, topics, ...(ballot ? { topicBallot: true } : {}) };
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
            this.file.state = createJX(this.file.players.map((p) => p.name), { seed: c.seed ?? randomInt(0x100000000), topicMode: this.file.settings.topics, topicBallot: this.file.settings.topicBallot, avoid: [...(this.file.usedCards ?? []), ...seenBy(this.file, this.file.players.map((p) => p.id))] });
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
    if (st?.phase !== "FINISHED") this.showUntil = 0;
    else this.showUntil ||= now + finishMs(st.lastCall?.outcome);
    const key = st?.phase === "CHOOSE" && st.topicBallot ? "topic:" + st.card!.id : st && (st.phase === "MATCH" || st.phase === "VOTE" || (st.phase === "ROUND_END" && (st.nextReady?.length ?? 0) > 0)) ? `${st.round}:${st.history.length}:${st.phase}:${st.call?.awaitConfirm ? 1 : 0}` : "";
    if (key === (this.file.deadlineKey ?? "")) return;
    this.file.deadlineKey = key;
    this.file.deadline = key ? now + (st!.phase === "CHOOSE" ? JX_TOPIC_VOTE_MS : st!.phase === "ROUND_END" ? JX_NEXT_MS : st!.phase === "VOTE" ? (st!.manualBallot ? JX_VOTE_MS : 30_000) : st!.call?.awaitConfirm ? JX_CONFIRM_MS : JX_MATCH_MS) : null;
  }
  tick(now = this.options.clock?.() ?? Date.now()) {
    if (!this.file.deadline || now < this.file.deadline || !this.file.state) return false;
    return this.transaction(now, () => {
      this.file.state = timeoutJX(this.file.state!);
      this.file.deadlineKey = "";
      this.file.deadline = null; // 清掉已用过的截止时间，否则下一阶段会被立刻判超时/每秒空转广播
      this.resetDeadline(now);
      this.file.version++;
      return true;
    });
  }
  /** 记下这个房间已经用过的话题卡；整套用完一遍后重新开始记。 */
  private remember() {
    const s = this.file.state;
    if (!s) return;
    const used = new Set([...(this.file.usedCards ?? []), ...s.usedCards]);
    this.file.usedCards = used.size > 590 ? [...s.usedCards] : [...used];
  }
  snapshot(token?: string, now = this.options.clock?.() ?? Date.now()): JXSnapshot {
    const me = this.me(token), seat = me ? this.file.players.findIndex((p) => p.id === me.id) : null;
    return structuredClone({
      code: this.file.code,
      version: this.file.version,
      mySeat: seat,
      hostId: this.file.hostId ?? this.file.players[0]?.id ?? null,
      settings: this.file.settings,
      players: this.file.players.map((p, i) => ({ id: p.id, name: p.name, seat: i, ready: p.ready, connected: (this.connections.get(p.id) ?? 0) > 0 })),
      view: seat !== null && this.file.state ? viewForJX(this.file.state, seat) : null,
      ...(me ? { nextSeq: this.file.seq[me.id] + 1 } : {}),
      serverNow: now,
      deadline: this.file.deadline ?? null,
    });
  }
}

export function attachJinxO(
  io: Server,
  directory: string,
  opts: JXRoomOptions & { maxRooms: number; idleMs: number; tickMs?: number },
) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, JXRoom>();
  const clock = opts.clock ?? Date.now;
  for (const name of readdirSync(directory)) {
    if (!/^[A-HJ-NP-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const file = JSON.parse(
        readFileSync(join(directory, name), "utf8"),
      ) as JXFile;
      ensure(file.code + ".json" === name, "文件名不匹配");
      rooms.set(file.code, new JXRoom(file, directory, opts));
    } catch {
      console.warn("无法恢复JinxO房间", name);
    }
  }
  const channel = (code: string) => "jx:" + code;
  const lifecycle = tokenRoomLifecycle(io, "jx", rooms, directory, channel);
  const broadcast = (r: JXRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const socket = io.sockets.sockets.get(id);
      if (socket)
        socket.emit(JX_EVENTS.update, r.snapshot(socket.data.jxToken, clock()));
    }
  };
  const tick = () => {
    const now = clock();
    for (const [code, r] of rooms) {
      try {
        if (r.tick(now)) broadcast(r);
        if (
          now - r.file.updatedAt > opts.idleMs &&
          !io.sockets.adapter.rooms.get(channel(code))?.size
        ) {
          rmSync(join(directory, code + ".json"), { force: true });
          rooms.delete(code);
        }
      } catch {
        console.warn("JinxO房间计时或清理失败", code);
      }
    }
  };
  const timer = setInterval(tick, opts.tickMs ?? 1000);
  timer.unref();
  const close = () => clearInterval(timer);
  onEngineClose(io, close);
  io.on("connection", (socket: Socket) => {
    const leave = () => {
      const old = socket.data.jxRoom as JXRoom | undefined,
        id = socket.data.jxPlayerId as string | undefined;
      socket.data.jxRoom = undefined;
      socket.data.jxToken = undefined;
      socket.data.jxPlayerId = undefined;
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
    const attach = (r: JXRoom, token?: string) => {
      leave();
      const me = r.me(token);
      socket.data.jxRoom = r;
      socket.data.jxToken = me ? token : undefined;
      socket.data.jxPlayerId = me?.id;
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
          (ack as (r: JXAck) => void)({ ok: true, ...fn(req) });
        } catch (e) {
          const r = socket.data.jxRoom as JXRoom | undefined;
          (ack as (r: JXAck) => void)({
            ok: false,
            error: e instanceof Error ? e.message : "操作失败",
            ...(r?.me(socket.data.jxToken)
              ? { snapshot: r.snapshot(socket.data.jxToken, clock()) }
              : {}),
          });
        }
      });
    handle(JX_EVENTS.create, [], () => {
      ensure(rooms.size < opts.maxRooms, "房间数量已满");
      let code: string;
      do {
        code = Array.from(
          { length: 4 },
          () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
        ).join("");
      } while (rooms.has(code));
      const r = JXRoom.create(code, directory, opts);
      r.save(clock());
      rooms.set(code, r);
      return { code };
    });
    lifecycle.attach(socket, broadcast);
    handle(JX_EVENTS.join, ["code", "token"], (req) => {
      const r = find(req.code);
      if (req.token !== undefined && !r.me(req.token)) {
        attach(r);
        return { ok: false, replaced: true, error: "座位已在其他设备登录", snapshot: r.snapshot(undefined, clock()) };
      }
      attach(r, req.token);
      broadcast(r);
      return { snapshot: r.snapshot(req.token, clock()) };
    });
    handle(JX_EVENTS.claim, ["code", "name"], (req) => {
      const r = find(req.code);
      ensure(!r.me(socket.data.jxToken), "已经入座");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(r).request(name, socket)) return { pending: true };
      const claim = r.claim(req.name);
      attach(r, claim.token);
      broadcast(r);
      return { ...claim, snapshot: r.snapshot(claim.token, clock()) };
    });
    handle(
      JX_EVENTS.action,
      ["code", "token", "version", "seq", "action", "callKey"],
      (req: any) => {
        const r = find(req.code);
        ensure(
          socket.data.jxRoom === r &&
            socket.data.jxToken === req.token &&
            r.me(req.token),
          "请用原座位凭证重新连接房间",
        );
        
        const result = r.action(req.token, req.seq, req.action, clock(), req.callKey);
        if (!r.me(req.token)) leave();
        if (result.changed) broadcast(r);
        return { ...result, snapshot: r.snapshot(req.token, clock()) };
      },
    );
    socket.on("disconnect", leave);
  });
  return { rooms, tick, close };
}
