// 画物语房间服务器（照喵电感应 md-rooms.ts 的结构）：服务器权威，客户端只收到 viewForHW 的结果。
import { cutName } from "./name.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { onEngineClose } from "./engine-close.ts";
import { randomBytes, randomInt } from "node:crypto";
import { storeSeen, seenBy, forgetSeen } from "./seen.ts";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { createHW, reduceHW, timeoutHW, viewForHW, assertInvariantsHW, MIN_PLAYERS, MAX_PLAYERS, TARGETS, DEFAULT_TARGET, handSize, CARDS, VARIANTS, isVariant, variantAllows, type HWVariant, type HWState, type HWCommand } from "../../../packages/hua-wu-yu/src/index.ts";
import { openMs, revealPlan, FINAL_MS } from "../../../packages/hua-wu-yu/src/show.ts";
import { HW_EVENTS, type HWAction, type HWSettings, type HWSnapshot, type HWAck } from "../../../packages/shared/src/hw-protocol.ts";

interface HWSeat { id: string; token: string; name: string; ready: boolean }
export interface HWFile {
  seen?: Record<string, string[]>;
  schema: 1;
  game: "hua-wu-yu";
  code: string;
  version: number;
  settings: HWSettings;
  players: HWSeat[];
  hostId?: string;
  /** 这个房间已经发出过的牌，再来一局时排到牌堆最后 */
  usedCards?: string[];
  state: HWState | null;
  seq: Record<string, number>;
  deadline?: number | null;
  deadlineKey?: string;
  createdAt: number;
  updatedAt: number;
}
export interface HWRoomOptions { allowFixedSeed?: boolean; clock?: () => number }
function ensure(value: unknown, message: string): asserts value {
  if (!value) throw Error(message);
}
/** 各阶段时限（方案 H4）：说书 120 秒、出牌 60 秒、投票 60 秒、揭晓 25 秒 */
export const HW_PHASE_MS: Record<string, number> = { TELL: 120_000, SUBMIT: 60_000, VOTE: 60_000, REVEAL: 25_000 };
/** 这一阶段实际给多久：摊图、揭晓的演出不占大家的时间 */
export function phaseMs(s: HWState) {
  const show = s.phase === "VOTE" ? openMs(s.table.length) : s.phase === "REVEAL" ? revealPlan(s.log[s.log.length - 1]).end : 0;
  return HW_PHASE_MS[s.phase] + show;
}
const codePattern = /^[A-HJ-NP-Z2-9]{4}$/;
const gameFields: Record<string, string[]> = {
  TELL: ["card", "clue"],
  SUBMIT: ["cards"],
  VOTE: ["slot", "slot2"],
  NEXT: [],
};
const fields: Record<string, string[]> = {
  ...gameFields,
  READY: [], SEEN: ["ids"], SET_SETTINGS: ["count", "mode", "target", "variant"], START: ["seed"], SWAP_SEAT: ["target"], LEAVE: [], KICK: ["target"], REMATCH: [],
};
function objectKeys(value: unknown, allowed: string[]) {
  ensure(value && typeof value === "object" && !Array.isArray(value), "请求格式不正确");
  ensure(Object.keys(value).every((k) => allowed.includes(k)), "请求含不允许的字段");
}
/** 有插画的卡够这一桌整局用时只发有插画的卡，否则全部卡（没插画的显示文字卡）一起用。 */
export function poolFor(count: number, variant: HWVariant = "classic") {
  const art = CARDS.filter((c) => c.art).map((c) => c.id);
  // 有图的卡够发完手牌再补一轮时只用有图的卡，否则混入文字卡
  return art.length >= count * (handSize(count, variant) + 1) ? art : CARDS.map((c) => c.id);
}

export class HWRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  /** 领奖台演到什么时候；派对房等演完再弹总结算 */
  showUntil = 0;
  constructor(public file: HWFile, public directory: string, public options: HWRoomOptions = {}) {
    ensure(file.schema === 1 && file.game === "hua-wu-yu" && codePattern.test(file.code), "房间存档格式无效");
    if (file.state) assertInvariantsHW(file.state);
  }
  static create(code: string, directory: string, options: HWRoomOptions = {}) {
    const now = options.clock?.() ?? Date.now();
    return new HWRoom({ schema: 1, game: "hua-wu-yu", code, version: 0, settings: { count: 4, mode: "text", target: DEFAULT_TARGET }, players: [], state: null, seq: {}, createdAt: now, updatedAt: now }, directory, options);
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
  action(token: string, seq: number, c: HWAction, now = this.options.clock?.() ?? Date.now()) {
    const me = this.me(token);
    ensure(me, "入座凭证无效");
    ensure(c && typeof c === "object" && typeof c.type === "string" && Object.hasOwn(fields, c.type), "无法识别的游戏操作");
    objectKeys(c, ["type", ...fields[c.type]]);
    ensure(Number.isSafeInteger(seq) && seq > 0, "命令序号必须为正整数");
    if (seq <= this.file.seq[me.id]) return { changed: false };
    ensure(seq === this.file.seq[me.id] + 1, "命令序号不连续，请同步状态");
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
      } else if (this.file.state) {
        ensure(Object.hasOwn(gameFields, c.type), "对局中不能修改大厅设置或退出座位");
        this.file.state = reduceHW(this.file.state, { ...c, seat, seq: this.file.state.seq[seat] + 1 } as HWCommand);
        this.remember();
      } else
        switch (c.type) {
          case "SET_SETTINGS": {
            const n = c.count;
            ensure(Number.isInteger(n) && n >= MIN_PLAYERS && n <= MAX_PLAYERS && n >= this.file.players.length, `人数必须为 ${MIN_PLAYERS}–${MAX_PLAYERS} 且不少于已入座人数`);
            ensure(c.mode === "text" || c.mode === "voice", "模式无效");
            ensure((TARGETS as readonly number[]).includes(c.target), "终局分数只能是 20、30 或 40");
            const variant = c.variant ?? this.file.settings.variant ?? "classic";
            ensure(isVariant(variant), "玩法无效");
            const vi = VARIANTS.find((v) => v.id === variant)!;
            ensure(variantAllows(variant, n), `${vi.name}模式只能 ${vi.counts.length > 3 ? vi.counts[0] + "–" + vi.counts[vi.counts.length - 1] : vi.counts.join("、")} 人玩`);
            this.file.settings = { count: n, mode: c.mode, target: c.target, variant };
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
            const n = this.file.players.length;
            this.file.state = createHW(this.file.players.map((p) => p.name), {
              seed: c.seed ?? randomInt(0x100000000),
              mode: this.file.settings.mode,
              variant: this.file.settings.variant ?? "classic",
              target: this.file.settings.target,
              pool: poolFor(n, this.file.settings.variant ?? "classic"),
              avoid: [...(this.file.usedCards ?? []), ...seenBy(this.file, this.file.players.map((p) => p.id))],
            });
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
    const key = st && HW_PHASE_MS[st.phase] ? `${st.round}:${st.log.length}:${st.phase}` : "";
    if (key !== (this.file.deadlineKey ?? "")) {
      this.file.deadlineKey = key;
      this.file.deadline = key ? now + phaseMs(st!) : null;
      if (st?.phase === "FINISHED") this.showUntil = now + FINAL_MS;
    }
  }
  tick(now = this.options.clock?.() ?? Date.now()) {
    if (!this.file.state || !this.file.deadline || now < this.file.deadline) return false;
    return this.transaction(now, () => {
      this.file.state = timeoutHW(this.file.state!);
      this.file.deadlineKey = "";
      this.file.deadline = null; // 清掉已用过的截止时间，否则下一阶段会被立刻判超时
      this.remember();
      this.resetDeadline(now);
      this.file.version++;
      return true;
    });
  }
  /** 记下这个房间已经发出过的牌；整副牌快用完一遍后重新开始记。 */
  private remember() {
    const s = this.file.state;
    if (!s) return;
    const used = new Set([...(this.file.usedCards ?? []), ...s.dealt]);
    this.file.usedCards = used.size > CARDS.length - 60 ? [...s.dealt] : [...used];
  }
  snapshot(token?: string, now = this.options.clock?.() ?? Date.now()): HWSnapshot {
    const me = this.me(token), seat = me ? this.file.players.findIndex((p) => p.id === me.id) : null;
    return structuredClone({
      code: this.file.code,
      version: this.file.version,
      mySeat: seat,
      hostId: this.file.hostId ?? this.file.players[0]?.id ?? null,
      settings: this.file.settings,
      players: this.file.players.map((p, i) => ({ id: p.id, name: p.name, seat: i, ready: p.ready, connected: (this.connections.get(p.id) ?? 0) > 0 })),
      view: seat !== null && this.file.state ? viewForHW(this.file.state, seat) : null,
      ...(me ? { nextSeq: this.file.seq[me.id] + 1 } : {}),
      serverNow: now,
      deadline: this.file.deadline ?? null,
    });
  }
}

export function attachHuaWuYu(
  io: Server,
  directory: string,
  opts: HWRoomOptions & { maxRooms: number; idleMs: number; tickMs?: number },
) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, HWRoom>();
  const clock = opts.clock ?? Date.now;
  for (const name of readdirSync(directory)) {
    if (!/^[A-HJ-NP-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const file = JSON.parse(readFileSync(join(directory, name), "utf8")) as HWFile;
      ensure(file.code + ".json" === name, "文件名不匹配");
      rooms.set(file.code, new HWRoom(file, directory, opts));
    } catch {
      console.warn("无法恢复画物语房间", name);
    }
  }
  const channel = (code: string) => "hw:" + code;
  const lifecycle = tokenRoomLifecycle(io, "hw", rooms, directory, channel);
  const broadcast = (r: HWRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const socket = io.sockets.sockets.get(id);
      if (socket) socket.emit(HW_EVENTS.update, r.snapshot(socket.data.hwToken, clock()));
    }
  };
  const tick = () => {
    const now = clock();
    for (const [code, r] of rooms) {
      try {
        if (r.tick(now)) broadcast(r);
        if (now - r.file.updatedAt > opts.idleMs && !io.sockets.adapter.rooms.get(channel(code))?.size) {
          rmSync(join(directory, code + ".json"), { force: true });
          rooms.delete(code);
        }
      } catch {
        console.warn("画物语房间计时或清理失败", code);
      }
    }
  };
  const timer = setInterval(tick, opts.tickMs ?? 1000);
  timer.unref();
  const close = () => clearInterval(timer);
  onEngineClose(io, close);
  io.on("connection", (socket: Socket) => {
    const leave = () => {
      const old = socket.data.hwRoom as HWRoom | undefined,
        id = socket.data.hwPlayerId as string | undefined;
      socket.data.hwRoom = undefined;
      socket.data.hwToken = undefined;
      socket.data.hwPlayerId = undefined;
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
    const attach = (r: HWRoom, token?: string) => {
      leave();
      const me = r.me(token);
      socket.data.hwRoom = r;
      socket.data.hwToken = me ? token : undefined;
      socket.data.hwPlayerId = me?.id;
      if (me) r.connections.set(me.id, (r.connections.get(me.id) ?? 0) + 1);
      socket.join(channel(r.file.code));
    };
    const find = (code: unknown) => {
      ensure(typeof code === "string" && codePattern.test(code.toUpperCase()), "房间号不正确");
      const r = rooms.get(code.toUpperCase());
      ensure(r, "房间不存在");
      return r;
    };
    const handle = (event: string, allowed: string[], fn: (req: any) => object) =>
      socket.on(event, (req: unknown, ack: unknown) => {
        if (typeof ack !== "function") return;
        try {
          objectKeys(req, allowed);
          (ack as (r: HWAck) => void)({ ok: true, ...fn(req) });
        } catch (e) {
          const r = socket.data.hwRoom as HWRoom | undefined;
          (ack as (r: HWAck) => void)({
            ok: false,
            error: e instanceof Error ? e.message : "操作失败",
            ...(r?.me(socket.data.hwToken) ? { snapshot: r.snapshot(socket.data.hwToken, clock()) } : {}),
          });
        }
      });
    handle(HW_EVENTS.create, [], () => {
      ensure(rooms.size < opts.maxRooms, "房间数量已满");
      let code: string;
      do {
        code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)]).join("");
      } while (rooms.has(code));
      const r = HWRoom.create(code, directory, opts);
      r.save(clock());
      rooms.set(code, r);
      return { code };
    });
    lifecycle.attach(socket, broadcast);
    handle(HW_EVENTS.join, ["code", "token"], (req) => {
      const r = find(req.code);
      if (req.token !== undefined && !r.me(req.token)) {
        attach(r);
        return { ok: false, replaced: true, error: "座位已在其他设备登录", snapshot: r.snapshot(undefined, clock()) };
      }
      attach(r, req.token);
      broadcast(r);
      return { snapshot: r.snapshot(req.token, clock()) };
    });
    handle(HW_EVENTS.claim, ["code", "name"], (req) => {
      const r = find(req.code);
      ensure(!r.me(socket.data.hwToken), "已经入座");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(r).request(name, socket)) return { pending: true };
      const claim = r.claim(req.name);
      attach(r, claim.token);
      broadcast(r);
      return { ...claim, snapshot: r.snapshot(claim.token, clock()) };
    });
    handle(HW_EVENTS.action, ["code", "token", "version", "seq", "action"], (req: any) => {
      const r = find(req.code);
      ensure(socket.data.hwRoom === r && socket.data.hwToken === req.token && r.me(req.token), "请用原座位凭证重新连接房间");
      const result = r.action(req.token, req.seq, req.action, clock());
      if (!r.me(req.token)) leave();
      if (result.changed) broadcast(r);
      return { ...result, snapshot: r.snapshot(req.token, clock()) };
    });
    socket.on("disconnect", leave);
  });
  return { rooms, tick, close };
}
