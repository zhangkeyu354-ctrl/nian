import { cutName } from "./name.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { onEngineClose } from "./engine-close.ts";
import { randomBytes, randomInt } from "node:crypto";
import { storeSeen, seenBy, forgetSeen } from "./seen.ts";
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { createMD, reduceMD, timeoutMD, viewForMD, assertInvariantsMD, MIN_PLAYERS, MAX_PLAYERS, WORDS, type MDState, type MDCommand } from "../../../packages/miao-dian/src/index.ts";
import { MD_EVENTS, type MDAction, type MDSettings, type MDSnapshot, type MDAck } from "../../../packages/shared/src/md-protocol.ts";

interface MDSeat { id: string; token: string; name: string; ready: boolean }
export interface MDFile {
  seen?: Record<string, string[]>;
  schema: 1;
  game: "miao-dian";
  code: string;
  version: number;
  settings: MDSettings;
  players: MDSeat[];
  hostId?: string;
  usedWords?: string[];
  state: MDState | null;
  seq: Record<string, number>;
  /** 猜词、判断、发霉运卡、结算页的截止时间（有人掉线也不会卡住） */
  deadline?: number | null;
  deadlineKey?: string;
  voteDeadline?: number | null;
  voteKey?: string;
  createdAt: number;
  updatedAt: number;
}
export interface MDRoomOptions { allowFixedSeed?: boolean; clock?: () => number }
function ensure(value: unknown, message: string): asserts value {
  if (!value) throw Error(message);
}
export const MD_PHASE_MS: Record<string, number> = { PICK: 90_000, CLUE: 180_000, GUESS: 60_000, JUDGE: 45_000, BADLUCK: 30_000, REVEAL: 30_000 };
export const MD_VOTE_MS = 30_000;
const codePattern = /^[A-HJ-NP-Z2-9]{4}$/;
const gameFields: Record<string, string[]> = {
  PICK: ["index"],
  CLUE: ["text"],
  GUESS: ["text"],
  PASS: [],
  JUDGE: ["correct"],
  GIVE_BAD_LUCK: ["target"],
  CALL_VOTE: ["kind", "clue"],
  VOTE: ["ok"],
  NEXT: [],
  REDRAW: [],
};
const fields: Record<string, string[]> = {
  ...gameFields,
  READY: [], SEEN: ["ids"], SET_SETTINGS: ["count", "mode"], START: ["seed"], SWAP_SEAT: ["target"], LEAVE: [], KICK: ["target"], REMATCH: [],
};
function objectKeys(value: unknown, allowed: string[]) {
  ensure(value && typeof value === "object" && !Array.isArray(value), "请求格式不正确");
  ensure(Object.keys(value).every((k) => allowed.includes(k)), "请求含不允许的字段");
}

export class MDRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  constructor(public file: MDFile, public directory: string, public options: MDRoomOptions = {}) {
    ensure(file.schema === 1 && file.game === "miao-dian" && codePattern.test(file.code), "房间存档格式无效");
    if (file.state) assertInvariantsMD(file.state);
  }
  static create(code: string, directory: string, options: MDRoomOptions = {}) {
    const now = options.clock?.() ?? Date.now();
    return new MDRoom({ schema: 1, game: "miao-dian", code, version: 0, settings: { count: 4, mode: "text" }, players: [], state: null, seq: {}, createdAt: now, updatedAt: now }, directory, options);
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
  action(token: string, seq: number, c: MDAction, now = this.options.clock?.() ?? Date.now()) {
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
        this.file.state = reduceMD(this.file.state, { ...c, seat, seq: this.file.state.seq[seat] + 1 } as MDCommand);
        this.remember();
      } else
        switch (c.type) {
          case "SET_SETTINGS": {
            const n = c.count;
            ensure(Number.isInteger(n) && n >= MIN_PLAYERS && n <= MAX_PLAYERS && n >= this.file.players.length, `人数必须为 ${MIN_PLAYERS}–${MAX_PLAYERS} 且不少于已入座人数`);
            ensure(c.mode === "text" || c.mode === "voice", "模式无效");
            this.file.settings = { count: n, mode: c.mode };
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
            this.file.state = createMD(this.file.players.map((p) => p.name), { seed: c.seed ?? randomInt(0x100000000), mode: this.file.settings.mode, avoid: [...(this.file.usedWords ?? []), ...seenBy(this.file, this.file.players.map((p) => p.id))] });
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
    const key = st && MD_PHASE_MS[st.phase] ? `${st.turnsDone}:${st.log.length}:${st.clues.length}:${st.phase}:${st.options.map((o) => o.word).join(",")}` : "";
    if (key !== (this.file.deadlineKey ?? "")) {
      this.file.deadlineKey = key;
      this.file.deadline = key ? now + MD_PHASE_MS[st!.phase] : null;
    }
    const vk = st?.vote ? `${st.turnsDone}:${st.log.length}:${st.clues.length}:${st.vote.kind}:${st.vote.by}` : "";
    if (vk !== (this.file.voteKey ?? "")) {
      this.file.voteKey = vk;
      this.file.voteDeadline = vk ? now + MD_VOTE_MS : null;
    }
    // 揭晓页上有质疑投票时，等投票结束再进下一题
    if (st?.phase === "REVEAL" && this.file.voteDeadline && this.file.deadline && this.file.deadline < this.file.voteDeadline + 3000)
      this.file.deadline = this.file.voteDeadline + 3000;
  }
  tick(now = this.options.clock?.() ?? Date.now()) {
    if (!this.file.state) return false;
    const vote = !!this.file.voteDeadline && now >= this.file.voteDeadline;
    const phase = !!this.file.deadline && now >= this.file.deadline;
    if (!vote && !phase) return false;
    return this.transaction(now, () => {
      if (vote) {
        this.file.state = timeoutMD(this.file.state!, "vote");
        this.file.voteKey = "";
        this.file.voteDeadline = null;
      }
      if (phase) {
        this.file.state = timeoutMD(this.file.state!, "phase");
        this.file.deadlineKey = "";
        this.file.deadline = null; // 清掉已用过的截止时间，否则下一阶段会被立刻判超时/每秒空转广播
        this.remember();
      }
      this.resetDeadline(now);
      this.file.version++;
      return true;
    });
  }
  /** 记下这个房间已经出过的词；整个词库用完一遍后重新开始记。 */
  private remember() {
    const s = this.file.state;
    if (!s) return;
    const used = new Set([...(this.file.usedWords ?? []), ...s.usedWords]);
    this.file.usedWords = used.size > WORDS.length - 20 ? [...s.usedWords] : [...used];
  }
  snapshot(token?: string, now = this.options.clock?.() ?? Date.now()): MDSnapshot {
    const me = this.me(token), seat = me ? this.file.players.findIndex((p) => p.id === me.id) : null;
    return structuredClone({
      code: this.file.code,
      version: this.file.version,
      mySeat: seat,
      hostId: this.file.hostId ?? this.file.players[0]?.id ?? null,
      settings: this.file.settings,
      players: this.file.players.map((p, i) => ({ id: p.id, name: p.name, seat: i, ready: p.ready, connected: (this.connections.get(p.id) ?? 0) > 0 })),
      view: seat !== null && this.file.state ? viewForMD(this.file.state, seat) : null,
      ...(me ? { nextSeq: this.file.seq[me.id] + 1 } : {}),
      serverNow: now,
      deadline: this.file.deadline ?? null,
      voteDeadline: this.file.voteDeadline ?? null,
    });
  }
}

export function attachMiaoDian(
  io: Server,
  directory: string,
  opts: MDRoomOptions & { maxRooms: number; idleMs: number; tickMs?: number },
) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, MDRoom>();
  const clock = opts.clock ?? Date.now;
  for (const name of readdirSync(directory)) {
    if (!/^[A-HJ-NP-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const file = JSON.parse(
        readFileSync(join(directory, name), "utf8"),
      ) as MDFile;
      ensure(file.code + ".json" === name, "文件名不匹配");
      rooms.set(file.code, new MDRoom(file, directory, opts));
    } catch {
      console.warn("无法恢复喵电感应房间", name);
    }
  }
  const channel = (code: string) => "md:" + code;
  const lifecycle = tokenRoomLifecycle(io, "md", rooms, directory, channel);
  const broadcast = (r: MDRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const socket = io.sockets.sockets.get(id);
      if (socket)
        socket.emit(MD_EVENTS.update, r.snapshot(socket.data.mdToken, clock()));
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
        console.warn("喵电感应房间计时或清理失败", code);
      }
    }
  };
  const timer = setInterval(tick, opts.tickMs ?? 1000);
  timer.unref();
  const close = () => clearInterval(timer);
  onEngineClose(io, close);
  io.on("connection", (socket: Socket) => {
    const leave = () => {
      const old = socket.data.mdRoom as MDRoom | undefined,
        id = socket.data.mdPlayerId as string | undefined;
      socket.data.mdRoom = undefined;
      socket.data.mdToken = undefined;
      socket.data.mdPlayerId = undefined;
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
    const attach = (r: MDRoom, token?: string) => {
      leave();
      const me = r.me(token);
      socket.data.mdRoom = r;
      socket.data.mdToken = me ? token : undefined;
      socket.data.mdPlayerId = me?.id;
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
          (ack as (r: MDAck) => void)({ ok: true, ...fn(req) });
        } catch (e) {
          const r = socket.data.mdRoom as MDRoom | undefined;
          (ack as (r: MDAck) => void)({
            ok: false,
            error: e instanceof Error ? e.message : "操作失败",
            ...(r?.me(socket.data.mdToken)
              ? { snapshot: r.snapshot(socket.data.mdToken, clock()) }
              : {}),
          });
        }
      });
    handle(MD_EVENTS.create, [], () => {
      ensure(rooms.size < opts.maxRooms, "房间数量已满");
      let code: string;
      do {
        code = Array.from(
          { length: 4 },
          () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
        ).join("");
      } while (rooms.has(code));
      const r = MDRoom.create(code, directory, opts);
      r.save(clock());
      rooms.set(code, r);
      return { code };
    });
    lifecycle.attach(socket, broadcast);
    handle(MD_EVENTS.join, ["code", "token"], (req) => {
      const r = find(req.code);
      if (req.token !== undefined && !r.me(req.token)) {
        attach(r);
        return { ok: false, replaced: true, error: "座位已在其他设备登录", snapshot: r.snapshot(undefined, clock()) };
      }
      attach(r, req.token);
      broadcast(r);
      return { snapshot: r.snapshot(req.token, clock()) };
    });
    handle(MD_EVENTS.claim, ["code", "name"], (req) => {
      const r = find(req.code);
      ensure(!r.me(socket.data.mdToken), "已经入座");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(r).request(name, socket)) return { pending: true };
      const claim = r.claim(req.name);
      attach(r, claim.token);
      broadcast(r);
      return { ...claim, snapshot: r.snapshot(claim.token, clock()) };
    });
    handle(
      MD_EVENTS.action,
      ["code", "token", "version", "seq", "action"],
      (req: any) => {
        const r = find(req.code);
        ensure(
          socket.data.mdRoom === r &&
            socket.data.mdToken === req.token &&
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
