import { cutName } from "./name.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { onEngineClose } from "./engine-close.ts";
import { randomBytes, randomInt } from "node:crypto";
import { storeSeen, seenBy, forgetSeen } from "./seen.ts";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { IMAGES, createTW, reduceTW, timeoutTW, viewForTW, assertInvariantsTW, type TWState, type TWCommand } from "../../../packages/twins/src/index.ts";
import { FINAL_MS, holdMs } from "../../../packages/twins/src/show.ts";
import { TW_EVENTS, type TWAction, type TWSettings, type TWSnapshot, type TWAck } from "../../../packages/shared/src/tw-protocol.ts";

interface TWSeat { id: string; token: string; name: string; ready: boolean; bot?: boolean }
export interface TWFile {
  seen?: Record<string, string[]>;
  schema: 1;
  game: "twins";
  code: string;
  version: number;
  settings: TWSettings;
  players: TWSeat[];
  hostId?: string;
  usedCards?: string[];
  state: TWState | null;
  seq: Record<string, number>;
  /** 对一对、投票阶段的截止时间（有人掉线也不会卡住） */
  deadline?: number | null;
  deadlineKey?: string;
  /** 配对阶段等待在线玩家加载本轮图片的最晚截止时间与已就绪玩家 ID */
  imageWaitUntil?: number | null;
  imagesReady?: string[];
  createdAt: number;
  updatedAt: number;
}
export interface TWRoomOptions { allowFixedSeed?: boolean; clock?: () => number }
function ensure(value: unknown, message: string): asserts value {
  if (!value) throw Error(message);
}
export const TW_PAIR_MS = 90_000, TW_GRACE_MS = 1_500, TW_NEXT_MS = 60_000, TW_IMAGE_WAIT_MS = 12_000;
const codePattern = /^[A-HJ-NP-Z2-9]{4}$/;
const gameFields: Record<string, string[]> = {
  PAIR: ["a", "b"],
  UNPAIR: ["slot"],
  SUBMIT: [],
  REVEAL_NEXT: [],
  REVEAL_ALL: [],
  NEXT_ROUND: [],
};
const fields: Record<string, string[]> = {
  ...gameFields,
  READY: [], ADD_BOT: [], SEEN: ["ids"], IMAGES_READY: [], SET_SETTINGS: ["count"], START: ["seed"], SWAP_SEAT: ["target"], LEAVE: [], KICK: ["target"], REMATCH: [],
};
function objectKeys(value: unknown, allowed: string[]) {
  ensure(value && typeof value === "object" && !Array.isArray(value), "请求格式不正确");
  ensure(Object.keys(value).every((k) => allowed.includes(k)), "请求含不允许的字段");
}

export class TWRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  /** 颁奖演出演到什么时候；派对房等演完再弹总结算 */
  showUntil = 0;
  constructor(public file: TWFile, public directory: string, public options: TWRoomOptions = {}) {
    ensure(file.schema === 1 && file.game === "twins" && codePattern.test(file.code), "房间存档格式无效");
    if (file.state) assertInvariantsTW(file.state);
  }
  static create(code: string, directory: string, options: TWRoomOptions = {}) {
    const now = options.clock?.() ?? Date.now();
    return new TWRoom({ schema: 1, game: "twins", code, version: 0, settings: { count: 4 }, players: [], state: null, seq: {}, createdAt: now, updatedAt: now }, directory, options);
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
  action(token: string, seq: number, c: TWAction, now = this.options.clock?.() ?? Date.now()) {
    const me = this.me(token);
    ensure(me, "入座凭证无效");
    ensure(c && typeof c === "object" && typeof c.type === "string" && Object.hasOwn(fields, c.type), "无法识别的游戏操作");
    objectKeys(c, ["type", ...fields[c.type]]);
    ensure(Number.isSafeInteger(seq) && seq > 0, "命令序号必须为正整数");
    if (seq <= this.file.seq[me.id]) return { changed: false };
    ensure(seq === this.file.seq[me.id] + 1, "命令序号不连续，请同步状态");
    const seat = this.file.players.findIndex((p) => p.id === me.id);
    const hostId = this.file.hostId ?? this.file.players[0]?.id;
    if (["SET_SETTINGS", "START", "REMATCH", "KICK", "ADD_BOT", "REVEAL_NEXT", "REVEAL_ALL"].includes(c.type)) ensure(me.id === hostId, "只有房主可以操作");
    return this.transaction(now, () => {
      if (c.type === "SEEN") {
        storeSeen(this.file, me.id, (c as { ids: unknown }).ids);
      } else if (c.type === "IMAGES_READY") {
        if (this.file.state?.phase === "PAIRING" && !this.file.deadline) {
          const ready = new Set(this.file.imagesReady ?? []);
          ready.add(me.id);
          this.file.imagesReady = [...ready];
          if (this.connectedHumans().every((id) => ready.has(id))) {
            this.file.imageWaitUntil = null;
            this.file.deadline = now + TW_PAIR_MS + TW_GRACE_MS;
          }
        }
      } else if (c.type === "REMATCH") {
        ensure(this.file.state?.phase === "FINISHED", "本局尚未结束");
        this.file.state = null;
        this.file.players.forEach((p) => (p.ready = !!p.bot));
      } else if (c.type === "NEXT_ROUND") {
        ensure(this.file.state, "请先开始对局");
        this.file.state = reduceTW(this.file.state, { type: "NEXT_ROUND", seat, seq: this.file.state.seq[seat] + 1 });
        this.remember();
      } else if (this.file.state) {
        ensure(Object.hasOwn(gameFields, c.type), "对局中不能修改大厅设置或退出座位");
        this.file.state = reduceTW(this.file.state, { ...c, seat, seq: this.file.state.seq[seat] + 1 } as TWCommand);
        this.remember();
      } else
        switch (c.type) {
          case "SET_SETTINGS": {
            const n = c.count;
            ensure(Number.isInteger(n) && n >= 3 && n <= 8 && n >= this.file.players.length, "人数必须为 3–8 且不少于已入座人数");
            this.file.settings = { count: n };
            break;
          }
          case "ADD_BOT": {
            ensure(this.file.players.length < this.file.settings.count, "房间已满");
            const used = new Set(this.file.players.map((p) => p.name));
            const name = TW_BOT_NAMES.find((n) => !used.has(n)) ?? "人机";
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
            this.file.state = createTW(this.file.players.map((p) => p.name), { seed: c.seed ?? randomInt(0x100000000), avoid: [...(this.file.usedCards ?? []), ...seenBy(this.file, this.file.players.map((p) => p.id))] });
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
  private connectedHumans() {
    return this.file.players.filter((p) => !p.bot && (this.connections.get(p.id) ?? 0) > 0).map((p) => p.id);
  }
  maybeFinishImageWait(now = this.options.clock?.() ?? Date.now()) {
    if (this.file.state?.phase !== "PAIRING" || this.file.deadline || !this.file.imageWaitUntil) return false;
    const ready = new Set(this.file.imagesReady ?? []);
    if (this.connectedHumans().every((id) => ready.has(id))) {
      return this.transaction(now, () => {
        this.file.imageWaitUntil = null;
        this.file.deadline = now + TW_PAIR_MS + TW_GRACE_MS;
        this.file.version++;
        return true;
      });
    }
    return false;
  }
  private resetDeadline(now: number) {
    const st = this.file.state;
    const key = st && st.phase !== "FINISHED" ? `${st.round}:${st.phase}:${st.revealIndex}` : "";
    if (key === (this.file.deadlineKey ?? "")) return;
    this.file.deadlineKey = key;
    this.file.imageWaitUntil = null;
    this.file.imagesReady = undefined;
    if (!key) {
      if (st) this.showUntil = now + FINAL_MS;
      this.file.deadline = null;
      return;
    }
    if (st!.phase === "PAIRING") {
      // 有在线真人玩家时先等待本轮图片加载完再开始 90 秒倒计时（最长等 12 秒，避免卡住）
      if (this.connectedHumans().length > 0) {
        this.file.deadline = null;
        this.file.imageWaitUntil = now + TW_IMAGE_WAIT_MS;
        this.file.imagesReady = [];
      } else {
        this.file.deadline = now + TW_PAIR_MS + TW_GRACE_MS;
      }
      return;
    }
    // 揭晓每一步演完自动往下；结算页 60 秒后自动下一轮
    this.file.deadline = now + (st!.phase === "REVEAL" ? holdMs(st!.entries, st!.revealIndex) : TW_NEXT_MS);
  }
  tick(now = this.options.clock?.() ?? Date.now()) {
    return this.botTick(now) || this.timerTick(now);
  }
  /** 人机：按图片类别找“像”的两张配对（带一点随机），过一会儿再提交；结算页自动点下一轮 */
  private botTick(now: number) {
    const st = this.file.state;
    if (!st || st.phase === "FINISHED") return false;
    const bots = this.file.players.map((p, i) => (p.bot ? i : -1)).filter((i) => i >= 0);
    if (!bots.length) return false;
    const humans = this.file.players.map((_, i) => i).filter((i) => !bots.includes(i));
    if (st.phase === "PAIRING" && !this.file.deadline) return false;
    const phaseStart = st.phase === "PAIRING" && this.file.deadline ? this.file.deadline - TW_PAIR_MS - TW_GRACE_MS : this.file.updatedAt;
    const since = now - phaseStart, st0 = st;
    const h = (b: number) => ((st0.seed ^ Math.imul(st0.round + 7, 2654435761) ^ Math.imul(b + 3, 40503)) >>> 0) % 1000;
    const humansDone = humans.every((i) => st.submitted[i]);
    // 到时候的人机一起动，别一秒一个让真人干等
    const due = st.phase === "PAIRING" ? bots.filter((b) => !st.submitted[b] && (since >= 12_000 + h(b) * 40 || (humansDone && since > 2_500)))
      : st.phase === "ROUND_END" ? bots.filter((b) => !st.nextReady.includes(b) && now - (this.file.deadline ? this.file.deadline - TW_NEXT_MS : this.file.updatedAt) > 1_500 + (h(b) % 5) * 300) : [];
    if (!due.length) return false;
    return this.transaction(now, () => {
      let s2 = this.file.state!;
      for (const b of due) {
        if (st0.phase === "ROUND_END") { s2 = reduceTW(s2, { type: "NEXT_ROUND", seat: b, seq: s2.seq[b] + 1 }); continue; }
        for (const slot of s2.drafts[b].map((x) => x[0])) s2 = reduceTW(s2, { type: "UNPAIR", seat: b, seq: s2.seq[b] + 1, slot });
        for (const [a, c] of botPairs(s2.slots, st0.seed + st0.round * 97 + b * 131)) s2 = reduceTW(s2, { type: "PAIR", seat: b, seq: s2.seq[b] + 1, a, b: c });
        s2 = reduceTW(s2, { type: "SUBMIT", seat: b, seq: s2.seq[b] + 1 });
      }
      this.file.state = s2;
      this.remember();
      this.resetDeadline(now);
      this.file.version++;
      return true;
    });
  }
  private timerTick(now: number) {
    if (this.file.state?.phase === "PAIRING" && !this.file.deadline && this.file.imageWaitUntil && now >= this.file.imageWaitUntil) {
      return this.transaction(now, () => {
        this.file.imageWaitUntil = null;
        this.file.deadline = now + TW_PAIR_MS + TW_GRACE_MS;
        this.file.version++;
        return true;
      });
    }
    if (!this.file.deadline || now < this.file.deadline || !this.file.state) return false;
    return this.transaction(now, () => {
      this.file.state = timeoutTW(this.file.state!);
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
    const used = new Set([...(this.file.usedCards ?? []), ...s.used]);
    this.file.usedCards = used.size > 150 ? [...s.used] : [...used];
  }
  snapshot(token?: string, now = this.options.clock?.() ?? Date.now()): TWSnapshot {
    const me = this.me(token), seat = me ? this.file.players.findIndex((p) => p.id === me.id) : null;
    return structuredClone({
      code: this.file.code,
      version: this.file.version,
      mySeat: seat,
      hostId: this.file.hostId ?? this.file.players[0]?.id ?? null,
      settings: this.file.settings,
      players: this.file.players.map((p, i) => ({ id: p.id, name: p.name, seat: i, ready: p.ready, bot: !!p.bot, connected: (this.connections.get(p.id) ?? 0) > 0 })),
      view: seat !== null && this.file.state ? viewForTW(this.file.state, seat) : null,
      ...(me ? { nextSeq: this.file.seq[me.id] + 1 } : {}),
      serverNow: now,
      deadline: this.file.deadline ?? null,
      ...(this.file.state?.phase === "PAIRING" && !this.file.deadline && this.file.imageWaitUntil ? { waitingImages: true } : {}),
    });
  }
}

export function attachTwins(
  io: Server,
  directory: string,
  opts: TWRoomOptions & { maxRooms: number; idleMs: number; tickMs?: number },
) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, TWRoom>();
  const clock = opts.clock ?? Date.now;
  for (const name of readdirSync(directory)) {
    if (!/^[A-HJ-NP-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const file = JSON.parse(
        readFileSync(join(directory, name), "utf8"),
      ) as TWFile;
      ensure(file.code + ".json" === name, "文件名不匹配");
      rooms.set(file.code, new TWRoom(file, directory, opts));
    } catch {
      console.warn("无法恢复双胞胎房间", name);
    }
  }
  const channel = (code: string) => "tw:" + code;
  const lifecycle = tokenRoomLifecycle(io, "tw", rooms, directory, channel);
  const broadcast = (r: TWRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const socket = io.sockets.sockets.get(id);
      if (socket)
        socket.emit(TW_EVENTS.update, r.snapshot(socket.data.twToken, clock()));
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
        console.warn("双胞胎房间计时或清理失败", code);
      }
    }
  };
  const timer = setInterval(tick, opts.tickMs ?? 1000);
  timer.unref();
  const close = () => clearInterval(timer);
  onEngineClose(io, close);
  io.on("connection", (socket: Socket) => {
    const leave = () => {
      const old = socket.data.twRoom as TWRoom | undefined,
        id = socket.data.twPlayerId as string | undefined;
      socket.data.twRoom = undefined;
      socket.data.twToken = undefined;
      socket.data.twPlayerId = undefined;
      if (old) {
        socket.leave(channel(old.file.code));
        if (id) {
          const count = Math.max(0, (old.connections.get(id) ?? 1) - 1);
          if (count) old.connections.set(id, count);
          else old.connections.delete(id);
          old.maybeFinishImageWait(clock());
        }
        broadcast(old);
      }
    };
    const attach = (r: TWRoom, token?: string) => {
      leave();
      const me = r.me(token);
      socket.data.twRoom = r;
      socket.data.twToken = me ? token : undefined;
      socket.data.twPlayerId = me?.id;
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
          (ack as (r: TWAck) => void)({ ok: true, ...fn(req) });
        } catch (e) {
          const r = socket.data.twRoom as TWRoom | undefined;
          (ack as (r: TWAck) => void)({
            ok: false,
            error: e instanceof Error ? e.message : "操作失败",
            ...(r?.me(socket.data.twToken)
              ? { snapshot: r.snapshot(socket.data.twToken, clock()) }
              : {}),
          });
        }
      });
    handle(TW_EVENTS.create, [], () => {
      ensure(rooms.size < opts.maxRooms, "房间数量已满");
      let code: string;
      do {
        code = Array.from(
          { length: 4 },
          () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
        ).join("");
      } while (rooms.has(code));
      const r = TWRoom.create(code, directory, opts);
      r.save(clock());
      rooms.set(code, r);
      return { code };
    });
    lifecycle.attach(socket, broadcast);
    handle(TW_EVENTS.join, ["code", "token"], (req) => {
      const r = find(req.code);
      if (req.token !== undefined && !r.me(req.token)) {
        attach(r);
        return { ok: false, replaced: true, error: "座位已在其他设备登录", snapshot: r.snapshot(undefined, clock()) };
      }
      attach(r, req.token);
      broadcast(r);
      return { snapshot: r.snapshot(req.token, clock()) };
    });
    handle(TW_EVENTS.claim, ["code", "name"], (req) => {
      const r = find(req.code);
      ensure(!r.me(socket.data.twToken), "已经入座");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(r).request(name, socket)) return { pending: true };
      const claim = r.claim(req.name);
      attach(r, claim.token);
      broadcast(r);
      return { ...claim, snapshot: r.snapshot(claim.token, clock()) };
    });
    handle(
      TW_EVENTS.action,
      ["code", "token", "version", "seq", "action"],
      (req: any) => {
        const r = find(req.code);
        ensure(
          socket.data.twRoom === r &&
            socket.data.twToken === req.token &&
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
  return { rooms, tick, close };
}

const TW_BOT_NAMES = ["人机小双", "人机配配", "人机胖胖", "人机阿对", "人机豆豆", "人机糖糖", "人机圆圆"];
const CAT = new Map(IMAGES.map((im) => [im.id, im.cat]));
/** 同类别的图优先配成一对，每个人机有自己的随机偏好，剩下的一张就是烂苹果 */
export function botPairs(slots: string[], seed: number): [number, number][] {
  let r = seed >>> 0;
  const rnd = () => ((r = (Math.imul(r ^ (r >>> 15), 2246822507) + 0x9e3779b9) >>> 0) % 10000) / 10000;
  const cand: { a: number; b: number; w: number }[] = [];
  for (let a = 0; a < slots.length; a++)
    for (let b = a + 1; b < slots.length; b++) cand.push({ a, b, w: (CAT.get(slots[a]) === CAT.get(slots[b]) ? 3 : 0) + rnd() * 2.2 });
  cand.sort((x, y) => y.w - x.w);
  const used = new Set<number>(), out: [number, number][] = [];
  for (const c of cand) {
    if (out.length === 5) break;
    if (used.has(c.a) || used.has(c.b)) continue;
    used.add(c.a), used.add(c.b), out.push([c.a, c.b]);
  }
  return out;
}
