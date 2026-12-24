import { cutName } from "./name.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { onEngineClose } from "./engine-close.ts";
import { randomBytes, randomInt } from "node:crypto";
import { storeSeen, seenBy, forgetSeen } from "./seen.ts";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { createDC, reduceDC, timeoutDC, viewForDC, assertInvariantsDC, type DCState, type DCCommand, type Team } from "../../../packages/decrypto/src/index.ts";
import { FINAL_MS } from "../../../packages/decrypto/src/show.ts";
import { DC_EVENTS, type DCAction, type DCSettings, type DCSnapshot, type DCAck } from "../../../packages/shared/src/dc-protocol.ts";

interface DCSeat { id: string; token: string; name: string; ready: boolean; team: Team }
export interface DCFile {
  seen?: Record<string, string[]>;
  schema: 1;
  game: "decrypto";
  code: string;
  version: number;
  settings: DCSettings;
  players: DCSeat[];
  hostId?: string;
  usedCards?: string[];
  state: DCState | null;
  seq: Record<string, number>;
  /** 对一对、投票阶段的截止时间（有人掉线也不会卡住） */
  deadline?: number | null;
  deadlineKey?: string;
  createdAt: number;
  updatedAt: number;
}
export interface DCRoomOptions { allowFixedSeed?: boolean; clock?: () => number }
function ensure(value: unknown, message: string): asserts value {
  if (!value) throw Error(message);
}
export const DC_NEXT_MS = 180_000, DC_SAND_MS = 180_000, DC_TIE_MS = 180_000;
const codePattern = /^[A-HJ-NP-Z2-9]{4}$/;
const gameFields: Record<string, string[]> = {
  CLUE: ["clues"],
  DRAFT: ["kind", "guess"],
  GUESS: ["kind", "guess"],
  TIEBREAK: ["words"],
  NEXT_ROUND: [],
};
export const DC_ACTION_FIELDS: Record<string, string[]> = {
  ...gameFields,
  READY: [], SEEN: ["ids"], SET_SETTINGS: ["count", "hard", "mix"], START: ["seed"], TEAM: ["team"], SHUFFLE_TEAMS: [], LEAVE: [], KICK: ["target"], REMATCH: [],
};
function objectKeys(value: unknown, allowed: string[]) {
  ensure(value && typeof value === "object" && !Array.isArray(value), "请求格式不正确");
  ensure(Object.keys(value).every((k) => allowed.includes(k)), "请求含不允许的字段");
}

export class DCRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  /** 终局演出到什么时候；派对房等演完再弹总结算 */
  showUntil = 0;
  constructor(public file: DCFile, public directory: string, public options: DCRoomOptions = {}) {
    ensure(file.schema === 1 && file.game === "decrypto" && codePattern.test(file.code), "房间存档格式无效");
    if (file.state) assertInvariantsDC(file.state);
  }
  static create(code: string, directory: string, options: DCRoomOptions = {}) {
    const now = options.clock?.() ?? Date.now();
    return new DCRoom({ schema: 1, game: "decrypto", code, version: 0, settings: { count: 6 }, players: [], state: null, seq: {}, createdAt: now, updatedAt: now }, directory, options);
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
      const p = { id: randomBytes(12).toString("hex"), token: randomBytes(32).toString("hex"), name: cutName(name, 12), ready: false, team: (this.file.players.filter((x) => x.team === 0).length <= this.file.players.filter((x) => x.team === 1).length ? 0 : 1) as Team };
      this.file.players.push(p);
      this.file.seq[p.id] = 0;
      this.file.hostId ??= p.id;
      this.file.version++;
      return { token: p.token, playerId: p.id };
    });
  }
  action(token: string, seq: number, c: DCAction, now = this.options.clock?.() ?? Date.now()) {
    const me = this.me(token);
    ensure(me, "入座凭证无效");
    ensure(c && typeof c === "object" && typeof c.type === "string" && Object.hasOwn(DC_ACTION_FIELDS, c.type), "无法识别的游戏操作");
    objectKeys(c, ["type", ...DC_ACTION_FIELDS[c.type]]);
    ensure(Number.isSafeInteger(seq) && seq > 0, "命令序号必须为正整数");
    if (seq <= this.file.seq[me.id]) return { changed: false };
    ensure(seq === this.file.seq[me.id] + 1, "命令序号不连续，请同步状态");
    const seat = this.file.players.findIndex((p) => p.id === me.id);
    const hostId = this.file.hostId ?? this.file.players[0]?.id;
    if (["SET_SETTINGS", "START", "REMATCH", "KICK", "SHUFFLE_TEAMS"].includes(c.type)) ensure(me.id === hostId, "只有房主可以操作");
    return this.transaction(now, () => {
      if (c.type === "SEEN") {
        storeSeen(this.file, me.id, (c as { ids: unknown }).ids);
      } else if (c.type === "REMATCH") {
        ensure(this.file.state?.phase === "FINISHED", "本局尚未结束");
        this.file.state = null;
        this.file.players.forEach((p) => (p.ready = false));
      } else if (c.type === "NEXT_ROUND") {
        ensure(this.file.state, "请先开始对局");
        this.file.state = reduceDC(this.file.state, { type: "NEXT_ROUND", seat, seq: this.file.state.seq[seat] + 1 });
        this.remember();
      } else if (this.file.state) {
        ensure(Object.hasOwn(gameFields, c.type), "对局中不能修改大厅设置或退出座位");
        this.file.state = reduceDC(this.file.state, { ...c, seat, seq: this.file.state.seq[seat] + 1 } as DCCommand);
        this.remember();
      } else
        switch (c.type) {
          case "SET_SETTINGS": {
            const n = c.count ?? this.file.settings.count;
            ensure(Number.isInteger(n) && n >= 4 && n <= 8 && n >= this.file.players.length, "人数必须为 4–8 且不少于已入座人数");
            const hard = c.hard === undefined ? !!this.file.settings.hard : c.hard === true;
            const mix = c.mix === undefined ? (c.hard === undefined ? !!this.file.settings.mix : false) : c.mix === true;
            this.file.settings = { count: n, hard: mix ? false : hard, mix };
            break;
          }
          case "READY":
            me.ready = !me.ready;
            break;
          case "TEAM": {
            ensure(c.team === 0 || c.team === 1, "队伍无效");
            me.team = c.team;
            break;
          }
          case "SHUFFLE_TEAMS": {
            const order = this.file.players.map((p) => ({ p, k: randomInt(1 << 30) })).sort((a, b) => a.k - b.k);
            order.forEach(({ p }, i) => (p.team = (i % 2) as Team));
            break;
          }
          case "START": {
            ensure(this.file.players.length === this.file.settings.count && this.file.players.every((p) => p.ready), "人数未满或有人尚未准备");
            ensure([0, 1].every((t) => this.file.players.filter((p) => p.team === t).length >= 2), "每队至少要 2 人");
            ensure(c.seed === undefined || this.options.allowFixedSeed, "生产房间不能指定种子");
            this.file.state = createDC(this.file.players.map((p) => ({ name: p.name, team: p.team })), { seed: c.seed ?? randomInt(0x100000000), hard: !!this.file.settings.hard, mix: !!this.file.settings.mix, avoid: [...(this.file.usedCards ?? []), ...seenBy(this.file, this.file.players.map((p) => p.id))] });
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
    else this.showUntil ||= now + FINAL_MS;
    // 结算页 3 分钟后自动进入下一轮；猜词决胜 180 秒；
    // 写线索与猜密码阶段：任一队先交完后，另一队有 3 分钟沙漏，超时强制推进（未交按空线索/空答案）。
    const halfClue = st && st.phase === "CLUE" && (!!st.clues[0] !== !!st.clues[1]);
    const halfGuess = st && st.phase === "GUESS" && ((st.done[0].decode && st.done[0].intercept) !== (st.done[1].decode && st.done[1].intercept));
    const key =
      st && st.phase === "RESULT" ? `${st.round}:RESULT`
        : st && st.phase === "TIEBREAK" ? "TIEBREAK"
        : halfClue ? `${st!.round}:CLUE`
        : halfGuess ? `${st!.round}:GUESS`
        : "";
    if (!key) { this.file.deadlineKey = ""; this.file.deadline = null; return; }
    if (key === (this.file.deadlineKey ?? "")) return;
    this.file.deadlineKey = key;
    this.file.deadline = key ? now + (key === "TIEBREAK" ? DC_TIE_MS : (halfClue || halfGuess) ? DC_SAND_MS : DC_NEXT_MS) : null;
  }
  tick(now = this.options.clock?.() ?? Date.now()) {
    if (!this.file.state) return false;
    this.resetDeadline(now); // 清掉不该存在的旧截止时间（之前会把新一轮直接跳过）
    if (!this.file.deadline || now < this.file.deadline) return false;
    return this.transaction(now, () => {
      this.file.state = timeoutDC(this.file.state!);
      this.file.deadlineKey = "";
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
    this.file.usedCards = used.size > 1000 ? [...s.used] : [...used];
  }
  snapshot(token?: string, now = this.options.clock?.() ?? Date.now()): DCSnapshot {
    const me = this.me(token), seat = me ? this.file.players.findIndex((p) => p.id === me.id) : null;
    return structuredClone({
      code: this.file.code,
      version: this.file.version,
      mySeat: seat,
      hostId: this.file.hostId ?? this.file.players[0]?.id ?? null,
      settings: this.file.settings,
      players: this.file.players.map((p, i) => ({ id: p.id, name: p.name, seat: i, ready: p.ready, team: p.team, connected: (this.connections.get(p.id) ?? 0) > 0 })),
      view: seat !== null && this.file.state ? viewForDC(this.file.state, seat) : null,
      ...(me ? { nextSeq: this.file.seq[me.id] + 1 } : {}),
      serverNow: now,
      deadline: this.file.deadline ?? null,
    });
  }
}

export function attachDecrypto(
  io: Server,
  directory: string,
  opts: DCRoomOptions & { maxRooms: number; idleMs: number; tickMs?: number },
) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, DCRoom>();
  const clock = opts.clock ?? Date.now;
  for (const name of readdirSync(directory)) {
    if (!/^[A-HJ-NP-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const file = JSON.parse(
        readFileSync(join(directory, name), "utf8"),
      ) as DCFile;
      ensure(file.code + ".json" === name, "文件名不匹配");
      rooms.set(file.code, new DCRoom(file, directory, opts));
    } catch {
      console.warn("无法恢复截码战房间", name);
    }
  }
  const channel = (code: string) => "dc:" + code;
  const lifecycle = tokenRoomLifecycle(io, "dc", rooms, directory, channel);
  const broadcast = (r: DCRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const socket = io.sockets.sockets.get(id);
      if (socket)
        socket.emit(DC_EVENTS.update, r.snapshot(socket.data.dcToken, clock()));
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
        console.warn("截码战房间计时或清理失败", code);
      }
    }
  };
  const timer = setInterval(tick, opts.tickMs ?? 1000);
  timer.unref();
  const close = () => clearInterval(timer);
  onEngineClose(io, close);
  io.on("connection", (socket: Socket) => {
    const leave = () => {
      const old = socket.data.dcRoom as DCRoom | undefined,
        id = socket.data.dcPlayerId as string | undefined;
      socket.data.dcRoom = undefined;
      socket.data.dcToken = undefined;
      socket.data.dcPlayerId = undefined;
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
    const attach = (r: DCRoom, token?: string) => {
      leave();
      const me = r.me(token);
      socket.data.dcRoom = r;
      socket.data.dcToken = me ? token : undefined;
      socket.data.dcPlayerId = me?.id;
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
          (ack as (r: DCAck) => void)({ ok: true, ...fn(req) });
        } catch (e) {
          const r = socket.data.dcRoom as DCRoom | undefined;
          (ack as (r: DCAck) => void)({
            ok: false,
            error: e instanceof Error ? e.message : "操作失败",
            ...(r?.me(socket.data.dcToken)
              ? { snapshot: r.snapshot(socket.data.dcToken, clock()) }
              : {}),
          });
        }
      });
    handle(DC_EVENTS.create, [], () => {
      ensure(rooms.size < opts.maxRooms, "房间数量已满");
      let code: string;
      do {
        code = Array.from(
          { length: 4 },
          () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
        ).join("");
      } while (rooms.has(code));
      const r = DCRoom.create(code, directory, opts);
      r.save(clock());
      rooms.set(code, r);
      return { code };
    });
    lifecycle.attach(socket, broadcast);
    handle(DC_EVENTS.join, ["code", "token"], (req) => {
      const r = find(req.code);
      if (req.token !== undefined && !r.me(req.token)) {
        attach(r);
        return { ok: false, replaced: true, error: "座位已在其他设备登录", snapshot: r.snapshot(undefined, clock()) };
      }
      attach(r, req.token);
      broadcast(r);
      return { snapshot: r.snapshot(req.token, clock()) };
    });
    handle(DC_EVENTS.claim, ["code", "name"], (req) => {
      const r = find(req.code);
      ensure(!r.me(socket.data.dcToken), "已经入座");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(r).request(name, socket)) return { pending: true };
      const claim = r.claim(req.name);
      attach(r, claim.token);
      broadcast(r);
      return { ...claim, snapshot: r.snapshot(claim.token, clock()) };
    });
    handle(
      DC_EVENTS.action,
      ["code", "token", "version", "seq", "action"],
      (req: any) => {
        const r = find(req.code);
        ensure(
          socket.data.dcRoom === r &&
            socket.data.dcToken === req.token &&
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
