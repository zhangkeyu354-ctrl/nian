import { cutName } from "./name.ts";
import { randomBytes, randomInt } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { onEngineClose } from "./engine-close.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import {
  createSC,
  reduceSC,
  viewForSC,
  type SCCommand,
  type SCState,
} from "../../../packages/so-clover/src/index.ts";
import {
  SC_EVENTS,
  type SCAction,
  type SCSnapshot,
  type SCAck,
} from "../../../packages/shared/src/sc-protocol.ts";

interface Seat {
  id: string;
  token: string;
  name: string;
  ready: boolean;
  disconnectedAt?: number | null;
}
interface File {
  schema: 1;
  game: "so-clover";
  code: string;
  version: number;
  settings: { count: number; distractors: 1 | 2 };
  players: Seat[];
  hostId?: string;
  state: SCState | null;
  seq: Record<string, number>;
  best: number;
  deadline: number | null;
  createdAt: number;
  updatedAt: number;
}
interface Options {
  allowFixedSeed?: boolean;
  clock?: () => number;
  maxRooms: number;
  idleMs: number;
  tickMs?: number;
}
function ensure(x: unknown, m: string): asserts x {
  if (!x) throw Error(m);
}
const pattern = /^[A-HJ-NP-Z2-9]{4}$/;
const gameFields: Record<string, string[]> = {
  ROTATE_OWN: ["slot"],
  CLUE: ["leaf", "text"],
  READY: ["done"],
  MOVE: ["token", "slot"],
  ROTATE: ["token"],
  SUBMIT: [],
  SKIP: ["target"],
};
const fields: Record<string, string[]> = {
  ...gameFields,
  READY_LOBBY: [],
  SET_SETTINGS: ["count", "distractors"],
  START: ["seed"],
  LEAVE: [],
  KICK: ["target"],
  REMATCH: [],
  SKIP: ["target"],
};
function keys(x: unknown, allowed: string[]) {
  ensure(x && typeof x === "object" && !Array.isArray(x), "请求格式无效");
  ensure(
    Object.keys(x).every((k) => allowed.includes(k)),
    "请求含不允许的字段",
  );
}

export class SCRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  constructor(
    public file: File,
    public directory: string,
    public options: Partial<Options> = {},
  ) {
    ensure(
      file.schema === 1 && file.game === "so-clover" && pattern.test(file.code),
      "房间存档格式无效",
    );
  }
  static create(
    code: string,
    directory: string,
    options: Partial<Options> = {},
  ) {
    const now = options.clock?.() ?? Date.now();
    return new SCRoom(
      {
        schema: 1,
        game: "so-clover",
        code,
        version: 0,
        settings: { count: 3, distractors: 1 },
        players: [],
        state: null,
        seq: {},
        best: 0,
        deadline: null,
        createdAt: now,
        updatedAt: now,
      },
      directory,
      options,
    );
  }
  me(token: unknown) {
    return typeof token === "string"
      ? this.file.players.find((p) => p.token === token)
      : undefined;
  }
  private transact<T>(now: number, fn: () => T): T {
    const before = structuredClone(this.file);
    try {
      const value = fn();
      this.save(now);
      return value;
    } catch (e) {
      this.file = before;
      throw e;
    }
  }
  save(now = this.options.clock?.() ?? Date.now()) {
    this.file.updatedAt = now;
    const path = join(this.directory, this.file.code + ".json");
    mkdirSync(this.directory, { recursive: true });
    try {
      writeFileSync(path + ".tmp", JSON.stringify(this.file), { mode: 0o600 });
      renameSync(path + ".tmp", path);
    } catch {
      rmSync(path + ".tmp", { force: true });
      throw Error("房间保存失败");
    }
  }
  claim(name: unknown) {
    ensure(!this.file.state, "对局已经开始");
    ensure(typeof name === "string" && name.trim(), "请填写昵称");
    ensure(this.file.players.length < this.file.settings.count, "房间已满");
    return this.transact(Date.now(), () => {
      const p = {
        id: randomBytes(12).toString("hex"),
        token: randomBytes(32).toString("hex"),
        name: cutName(name, 12),
        ready: false,
        disconnectedAt: null,
      };
      this.file.players.push(p);
      this.file.seq[p.id] = 0;
      this.file.hostId ??= p.id;
      this.file.version++;
      return { token: p.token, playerId: p.id };
    });
  }
  action(
    token: string,
    seq: number,
    action: SCAction,
    now = this.options.clock?.() ?? Date.now(),
  ) {
    const me = this.me(token);
    ensure(me, "入座凭证无效");
    ensure(
      action &&
        typeof action === "object" &&
        typeof action.type === "string" &&
        Object.hasOwn(fields, action.type),
      "无法识别的操作",
    );
    keys(action, ["type", ...fields[action.type]]);
    ensure(Number.isSafeInteger(seq) && seq > 0, "命令序号无效");
    if (seq <= this.file.seq[me.id]) return { changed: false };
    ensure(seq === this.file.seq[me.id] + 1, "命令序号不连续");
    const seat = this.file.players.findIndex((p) => p.id === me.id);
    if (["SET_SETTINGS", "START", "KICK", "REMATCH", "SKIP"].includes(action.type))
      ensure(me.id === this.file.hostId, "只有房主可以操作");
    if (action.type === "SKIP") {
      ensure(Number.isInteger(action.target), "座位无效");
      const target = this.file.players[action.target];
      ensure(target, "座位无效");
      ensure((this.connections.get(target.id) ?? 0) === 0, "该玩家已经重新连接");
      ensure(target.disconnectedAt != null && now - target.disconnectedAt >= 60_000, "断线未满 60 秒");
    }
    return this.transact(now, () => {
      if (this.file.state) {
        if (action.type === "REMATCH") {
          ensure(this.file.state.phase === "FINISHED", "对局尚未结束");
          this.file.state = null;
          this.file.players.forEach((p) => (p.ready = false));
          this.file.deadline = null;
        } else {
          ensure(Object.hasOwn(gameFields, action.type), "对局中不能修改房间");
          this.file.state = reduceSC(this.file.state, {
            ...action,
            seat,
            seq: this.file.state.seq[seat] + 1,
          } as SCCommand);
          this.afterAction(now);
        }
      } else {
        switch (action.type) {
          case "READY_LOBBY":
            me.ready = !me.ready;
            break;
          case "SET_SETTINGS": {
            const count = action.count ?? this.file.settings.count,
              distractors =
                action.distractors ?? this.file.settings.distractors;
            ensure(
              Number.isInteger(count) &&
                count >= 3 &&
                count <= 6 &&
                count >= this.file.players.length,
              "人数必须为 3–6 且不少于已入座人数",
            );
            ensure(distractors === 1 || distractors === 2, "干扰卡数量无效");
            this.file.settings = { count, distractors };
            break;
          }
          case "START":
            ensure(
              this.file.players.length === this.file.settings.count &&
                this.file.players.every((p) => p.ready),
              "人数未满或有人尚未准备",
            );
            ensure(
              action.seed === undefined || this.options.allowFixedSeed,
              "生产房间不能指定种子",
            );
            this.file.state = createSC(
              this.file.players.map((p) => p.name),
              action.seed ?? randomInt(0x100000000),
              this.file.settings.distractors,
            );
            break;
          case "KICK":
            ensure(
              Number.isInteger(action.target) &&
                this.file.players[action.target] &&
                this.file.players[action.target].id !== me.id,
              "不能移出这个座位",
            );
            {
              const gone = this.file.players.splice(action.target, 1)[0];
              delete this.file.seq[gone.id];
            }
            break;
          case "LEAVE":
            this.file.players.splice(seat, 1);
            delete this.file.seq[me.id];
            if (this.file.hostId === me.id)
              this.file.hostId = this.file.players[0]?.id;
            break;
          default:
            throw Error("请先开始对局");
        }
      }
      if (this.file.seq[me.id] !== undefined) this.file.seq[me.id] = seq;
      this.file.version++;
      return { changed: true };
    });
  }
  private afterAction(now: number) {
    const s = this.file.state!;
    if (s.phase === "REVEAL") {
      this.file.deadline ??= now + 3000;
    } else this.file.deadline = null;
    if (s.phase === "FINISHED")
      this.file.best = Math.max(this.file.best, s.total);
  }
  tick(now = this.options.clock?.() ?? Date.now()) {
    if (
      !this.file.deadline ||
      now < this.file.deadline ||
      this.file.state?.phase !== "REVEAL"
    )
      return false;
    return this.transact(now, () => {
      const s = this.file.state!;
      this.file.state = reduceSC(s, {
        type: "NEXT",
        seat: 0,
        seq: s.seq[0] + 1,
      });
      this.afterAction(now);
      this.file.version++;
      return true;
    });
  }
  snapshot(
    token?: string,
    now = this.options.clock?.() ?? Date.now(),
  ): SCSnapshot {
    const me = this.me(token),
      seat = me ? this.file.players.findIndex((p) => p.id === me.id) : null;
    return structuredClone({
      code: this.file.code,
      version: this.file.version,
      mySeat: seat,
      hostId: this.file.hostId ?? null,
      settings: this.file.settings,
      players: this.file.players.map((p, i) => ({
        id: p.id,
        name: p.name,
        seat: i,
        ready: p.ready,
        connected: (this.connections.get(p.id) ?? 0) > 0,
        disconnectedAt: (this.connections.get(p.id) ?? 0) > 0 ? null : (p.disconnectedAt ?? null),
      })),
      view:
        seat === null || !this.file.state
          ? null
          : viewForSC(this.file.state, seat),
      ...(me ? { nextSeq: this.file.seq[me.id] + 1 } : {}),
      serverNow: now,
      deadline: this.file.deadline,
      best: this.file.best,
    });
  }
}

export function attachSoClover(io: Server, directory: string, opts: Options) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, SCRoom>(),
    clock = opts.clock ?? Date.now;
  for (const name of readdirSync(directory))
    if (pattern.test(name.slice(0, -5)) && name.endsWith(".json"))
      try {
        const file = JSON.parse(
          readFileSync(join(directory, name), "utf8"),
        ) as File;
        ensure(file.code + ".json" === name, "文件名不匹配");
        if (file.state?.phase === "CLUE")
          for (const player of file.players) player.disconnectedAt ??= clock();
        rooms.set(file.code, new SCRoom(file, directory, opts));
      } catch {
        console.warn("无法恢复幸运四叶草房间", name);
      }
  const channel = (code: string) => "sc:" + code;
  const lifecycle = tokenRoomLifecycle(io, "sc", rooms, directory, channel);
  const broadcast = (r: SCRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const socket = io.sockets.sockets.get(id);
      if (socket)
        socket.emit(SC_EVENTS.update, r.snapshot(socket.data.scToken, clock()));
    }
  };
  const tick = () => {
    const now = clock();
    for (const [code, r] of rooms)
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
        console.warn("幸运四叶草房间计时失败", code);
      }
  };
  const timer = setInterval(tick, opts.tickMs ?? 1000);
  timer.unref();
  const close = () => clearInterval(timer);
  onEngineClose(io, close);
  io.on("connection", (socket: Socket) => {
    lifecycle.attach(socket, broadcast);
    const leave = () => {
      const old = socket.data.scRoom as SCRoom | undefined,
        id = socket.data.scPlayerId as string | undefined;
      socket.data.scRoom = undefined;
      socket.data.scToken = undefined;
      socket.data.scPlayerId = undefined;
      if (old) {
        socket.leave(channel(old.file.code));
        if (id) {
          const n = Math.max(0, (old.connections.get(id) ?? 1) - 1);
          if (n) old.connections.set(id, n);
          else {
            old.connections.delete(id);
            const player = old.file.players.find((p) => p.id === id);
            if (player) {
              player.disconnectedAt = clock();
              old.save(clock());
            }
          }
        }
        broadcast(old);
      }
    };
    const attach = (r: SCRoom, token?: string) => {
      leave();
      const me = r.me(token);
      socket.data.scRoom = r;
      socket.data.scToken = me ? token : undefined;
      socket.data.scPlayerId = me?.id;
      if (me) {
        r.connections.set(me.id, (r.connections.get(me.id) ?? 0) + 1);
        me.disconnectedAt = null;
        r.save(clock());
      }
      socket.join(channel(r.file.code));
    };
    const find = (code: unknown) => {
      ensure(
        typeof code === "string" && pattern.test(code.toUpperCase()),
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
          keys(req, allowed);
          (ack as (x: SCAck) => void)({ ok: true, ...fn(req) });
        } catch (e) {
          const r = socket.data.scRoom as SCRoom | undefined;
          (ack as (x: SCAck) => void)({
            ok: false,
            error: e instanceof Error ? e.message : "操作失败",
            ...(r?.me(socket.data.scToken)
              ? { snapshot: r.snapshot(socket.data.scToken, clock()) }
              : {}),
          });
        }
      });
    handle(SC_EVENTS.create, [], () => {
      ensure(rooms.size < opts.maxRooms, "房间数量已满");
      let code: string;
      do
        code = Array.from(
          { length: 4 },
          () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
        ).join("");
      while (rooms.has(code));
      const r = SCRoom.create(code, directory, opts);
      r.save(clock());
      rooms.set(code, r);
      return { code };
    });
    handle(SC_EVENTS.join, ["code", "token"], (req) => {
      const r = find(req.code);
      ensure(req.token === undefined || r.me(req.token), "入座凭证无效");
      attach(r, req.token);
      broadcast(r);
      return { snapshot: r.snapshot(req.token, clock()) };
    });
    handle(SC_EVENTS.claim, ["code", "name"], (req) => {
      const r = find(req.code);
      ensure(!r.me(socket.data.scToken), "已经入座");
      // 换设备用同一个昵称回来：先请原设备 / 房主确认，接回原座位（和其他游戏一致）
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(r).request(name, socket)) return { pending: true };
      const seat = r.claim(req.name);
      attach(r, seat.token);
      broadcast(r);
      return { ...seat, snapshot: r.snapshot(seat.token, clock()) };
    });
    handle(
      SC_EVENTS.action,
      ["code", "token", "version", "seq", "action"],
      (req) => {
        const r = find(req.code);
        ensure(
          socket.data.scRoom === r &&
            socket.data.scToken === req.token &&
            r.me(req.token),
          "请用原座位凭证重新连接",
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
