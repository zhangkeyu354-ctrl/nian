import { cutName } from "./name.ts";
import { onEngineClose } from "./engine-close.ts";
import { randomBytes, randomInt } from "node:crypto";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  readdirSync,
  statSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import {
  createDM,
  defaultPool,
  randomRoles,
  reduceDM,
  validatePool,
  viewDM,
  actorsDM,
  type DMState,
} from "../../../packages/dying-message/src/index.ts";
import evidence from "../../../packages/dying-message/src/evidence.json" with { type: "json" };
import {
  DM_EVENTS,
  type DMAction,
  type DMSnapshot,
} from "../../../packages/shared/src/dm-protocol.ts";
interface Seat {
  id: string;
  name: string;
  token: string;
  ready: boolean;
  /** 圆桌座位号（1 起）。大厅里可自由换到空座位。 */
  seat?: number;
}
interface File {
  game: "dying-message";
  code: string;
  version: number;
  count: number;
  pool: string[];
  players: Seat[];
  state: DMState | null;
  /** 房主（建房后第一个入座的人）；与座位号无关 */
  hostId?: string;
  createdAt: number;
  updatedAt: number;
}
export class DMRoom {
  get code() { return this.file.code; }
  connections = new Map<string, number>();
  constructor(
    public file: File,
    public directory: string,
  ) {}
  static create(code: string, directory: string) {
    return new DMRoom(
      {
        game: "dying-message",
        code,
        version: 0,
        count: 4,
        pool: defaultPool(4),
        players: [],
        state: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      directory,
    );
  }
  /** 旧存档没有座位号时按入座顺序补上 */
  normalizeSeats() {
    const used = new Set<number>();
    for (const p of this.file.players)
      if (p.seat && p.seat <= this.file.count && !used.has(p.seat)) used.add(p.seat);
      else p.seat = undefined;
    for (const p of this.file.players)
      if (!p.seat) {
        let n = 1;
        while (used.has(n)) n++;
        p.seat = n;
        used.add(n);
      }
    this.file.players.sort((a, b) => a.seat! - b.seat!);
    this.file.hostId ??= this.file.players[0]?.id;
  }
  me(token: string | undefined) {
    return token ? this.file.players.find((p) => p.token === token) : undefined;
  }
  claim(name: string) {
    if (this.file.state) throw Error("对局已开始");
    const clean = cutName(String(name ?? ""), 12);
    if (!clean) throw Error("请填写昵称");
    if (this.file.players.length >= this.file.count) throw Error("房间已满");
    const p = {
      id: randomBytes(12).toString("hex"),
      name: clean,
      token: randomBytes(32).toString("hex"),
      ready: false,
    };
    this.file.players.push(p);
    this.normalizeSeats();
    this.file.version++;
    this.save();
    return { token: p.token, playerId: p.id };
  }
  action(token: string, version: number, c: DMAction, now = Date.now()) {
    if (!c || typeof c !== "object" || typeof c.type !== "string")
      throw Error("无效操作");
    const p = this.me(token);
    if (!p) throw Error("入座凭证无效");
    // 对话不依赖版本，避免同伴刚发言就让自己的提交失效
    if (c.type !== "CHAT" && version !== this.file.version)
      throw Error("状态已更新，请重试");
    this.normalizeSeats();
    const host = this.file.hostId === p.id;
    if (["SET_COUNT", "SET_POOL", "START", "RESTART"].includes(c.type) && !host)
      throw Error("只有房主可以操作");
    if (c.type === "RESTART") {
      if (this.file.state?.phase !== "GAME_OVER") throw Error("对局尚未结束");
      this.file.state = null;
      this.file.players.forEach((p) => (p.ready = false));
    } else if (this.file.state) {
      if (c.type === "SPEAK_TIMEOUT") throw Error("仅服务器处理到时");
      this.file.state = reduceDM(this.file.state, p.id, c, now);
    } else
      switch (c.type) {
        case "SET_COUNT": {
          const n = (c as { count: number }).count;
          if (this.file.players.length > n) throw Error("人数少于已入座玩家");
          this.file.count = defaultPool(n).length;
          this.file.pool = defaultPool(n);
          this.normalizeSeats(); // 座位号超出新人数的人挪到空位
          break;
        }
        case "SET_POOL": {
          const pool = (c as { pool: string[] }).pool;
          validatePool(pool, this.file.count);
          this.file.pool = [...pool];
          break;
        }
        case "SIT": {
          const seat = Number((c as { seat?: number }).seat);
          if (!Number.isInteger(seat) || seat < 1 || seat > this.file.count)
            throw Error("座位无效");
          if (this.file.players.some((x) => x.id !== p.id && x.seat === seat))
            throw Error("这个座位已经有人");
          p.seat = seat;
          this.normalizeSeats();
          break;
        }
        case "SHUFFLE_SEATS": {
          if (!host) throw Error("只有房主可以操作");
          const seats = Array.from({ length: this.file.count }, (_, i) => i + 1);
          for (let i = seats.length - 1; i > 0; i--) {
            const j = randomInt(i + 1);
            [seats[i], seats[j]] = [seats[j], seats[i]];
          }
          this.file.players.forEach((x, i) => {
            x.seat = seats[i];
          });
          this.normalizeSeats();
          break;
        }
        case "READY":
          p.ready = !p.ready;
          break;
        case "START": {
          if (
            this.file.players.length !== this.file.count ||
            !this.file.players.every((p) => p.ready)
          )
            throw Error("人数未满或有人尚未准备");
          const seed = randomInt(0x100000000);
          this.file.state = createDM(
            this.file.players,
            evidence.filter((a) => a.enabled).map((a) => a.id),
            seed,
            randomRoles(this.file.pool, seed ^ 0x7e3a29),
          );
          if (this.file.state.phase === "INVESTIGATION")
            this.file.state.deadline = now + 300000;
          break;
        }
        case "KICK": {
          if (!host) throw Error("只有房主可以操作");
          const target = (c as { playerId: string }).playerId;
          if (target === p.id) throw Error("不能移出自己");
          this.file.players = this.file.players.filter((x) => x.id !== target);
          break;
        }
        case "LEAVE":
          this.file.players = this.file.players.filter((x) => x.id !== p.id);
          if (this.file.hostId === p.id)
            this.file.hostId = this.file.players[0]?.id;
          break;
        default:
          throw Error("请先开始对局");
      }
    this.file.version++;
    this.save();
  }
  tick(now = Date.now()) {
    const s = this.file.state;
    if (
      s?.phase === "SPECIAL_INFORMATION" &&
      s.deadline !== null &&
      now >= s.deadline
    ) {
      this.file.state = reduceDM(s, actorsDM(s)[0], { type: "INFO_ACK" }, now);
      this.file.version++;
      this.save();
      return true;
    }
    if (
      s?.phase !== "INVESTIGATION" ||
      !s.speaker ||
      s.deadline === null ||
      now < s.deadline
    )
      return false;
    this.file.state = reduceDM(s, s.speaker, { type: "SPEAK_TIMEOUT" }, now);
    this.file.version++;
    this.save();
    return true;
  }
  snapshot(token?: string): DMSnapshot {
    const me = this.me(token);
    return {
      code: this.file.code,
      version: this.file.version,
      mySeat: me?.id ?? null,
      hostId: this.file.hostId ?? this.file.players[0]?.id ?? null,
      count: this.file.count,
      pool: this.file.pool,
      players: this.file.players.map((p, i) => ({
        id: p.id,
        name: p.name,
        seat: p.seat ?? i + 1,
        ready: p.ready,
        connected: (this.connections.get(p.id) ?? 0) > 0,
      })),
      view: me && this.file.state ? viewDM(this.file.state, me.id) : null,
      serverNow: Date.now(),
    };
  }
  save() {
    this.file.updatedAt = Date.now();
    mkdirSync(this.directory, { recursive: true });
    const file = join(this.directory, this.file.code + ".json");
    writeFileSync(file + ".tmp", JSON.stringify(this.file));
    renameSync(file + ".tmp", file);
  }
}
export function attachDyingMessage(
  io: Server,
  directory: string,
  opts: { maxRooms: number; idleMs: number },
) {
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, DMRoom>();
  for (const name of readdirSync(directory)) {
    if (!/^[A-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const file = JSON.parse(
        readFileSync(join(directory, name), "utf8"),
      ) as File;
      if (file.game === "dying-message")
        rooms.set(file.code, new DMRoom(file, directory));
    } catch {
      console.warn("无法恢复遗言房间", name);
    }
  }
  const channel = (code: string) => "dm:" + code;
  const lifecycle = tokenRoomLifecycle(io, "dm", rooms, directory, channel);
  const broadcast = (r: DMRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const socket = io.sockets.sockets.get(id);
      if (socket)
        socket.emit(DM_EVENTS.update, r.snapshot(socket.data.dmToken));
    }
  };
  const timer = setInterval(() => {
    for (const [code, r] of rooms) {
      if (r.tick()) broadcast(r);
      if (
        Date.now() - r.file.updatedAt > opts.idleMs &&
        !io.sockets.adapter.rooms.get(channel(code))?.size
      ) {
        rooms.delete(code);
        rmSync(join(directory, code + ".json"), { force: true });
      }
    }
  }, 1000);
  timer.unref();
  onEngineClose(io, () => clearInterval(timer));
  io.on("connection", (socket: Socket) => {
    const leave = () => {
      const r = socket.data.dmRoom as DMRoom | undefined;
      if (r) {
        const me = r.me(socket.data.dmToken);
        if (me)
          r.connections.set(
            me.id,
            Math.max(0, (r.connections.get(me.id) ?? 1) - 1),
          );
        socket.leave(channel(r.file.code));
        broadcast(r);
      }
      socket.data.dmRoom = null;
      socket.data.dmToken = undefined;
    };
    const attach = (r: DMRoom, token?: string) => {
      leave();
      socket.data.dmRoom = r;
      socket.data.dmToken = r.me(token) ? token : undefined;
      const me = r.me(token);
      if (me) r.connections.set(me.id, (r.connections.get(me.id) ?? 0) + 1);
      socket.join(channel(r.file.code));
    };
    const handle = (event: string, fn: (req: any) => unknown) =>
      socket.on(event, (req: any, ack: any) => {
        if (typeof ack !== "function") return;
        try {
          ack({ ok: true, ...(fn(req ?? {}) as object) });
        } catch (e) {
          ack({
            ok: false,
            error: e instanceof Error ? e.message : "操作失败",
          });
        }
      });
    const find = (code: unknown) => {
      const r = rooms.get(String(code ?? "").toUpperCase());
      if (!r) throw Error("房间不存在");
      return r;
    };
    handle(DM_EVENTS.create, () => {
      if (rooms.size >= opts.maxRooms) throw Error("房间数量已满");
      let code: string;
      do {
        code = Array.from(
          { length: 4 },
          () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
        ).join("");
      } while (rooms.has(code));
      const r = DMRoom.create(code, directory);
      r.save();
      rooms.set(code, r);
      return { code };
    });
    lifecycle.attach(socket, broadcast);
    handle(DM_EVENTS.join, (req) => {
      const r = find(req.code);
      r.tick();
      attach(r, req.token);
      broadcast(r);
      return { snapshot: r.snapshot(req.token), replaced: !!req.token && !r.me(req.token) };
    });
    handle(DM_EVENTS.claim, (req) => {
      const r = find(req.code);
      if (r.me(socket.data.dmToken)) throw Error("已经入座");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(r).request(name, socket)) return { pending: true };
      const claim = r.claim(req.name);
      attach(r, claim.token);
      broadcast(r);
      return claim;
    });
    handle(DM_EVENTS.action, (req) => {
      const r = find(req.code);
      if (socket.data.dmRoom !== r || socket.data.dmToken !== req.token)
        throw Error("请重新连接房间");
      if (r.tick()) {
        broadcast(r);
        throw Error("发言已到时，状态已更新");
      }
      r.action(req.token, req.version, req.action);
      broadcast(r);
      return { snapshot: r.snapshot(req.token) };
    });
    socket.on("disconnect", leave);
  });
  return { rooms };
}
