import { cutName } from "./name.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { randomBytes, randomInt } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import type {
  ArthurAction,
  ArthurView,
  Mode,
} from "../../../packages/shared/src/arthur/types.ts";
import {
  events,
  ARTHUR_SETTINGS,
  type ArthurSettings,
  type ArthurSnapshot,
  type RoomAction,
  type RoomAck,
} from "../../../packages/shared/src/arthur/protocol.ts";
export interface ArthurRules<S extends { phase: string }> {
  mode: Mode;
  min: number;
  create: (names: string[], options: ArthurSettings, random: () => number) => S;
  apply: (state: S, seat: number, action: ArthurAction) => S;
  view: (state: S, seat: number) => ArthurView;
}
type Seat = { id: string; name: string; ready: boolean; token: string };
interface RoomFile<S> {
  schema: 1;
  party?: boolean;
  mode: Mode;
  code: string;
  players: Seat[];
  hostId: string | null;
  state: S | null;
  settings: ArthurSettings;
  seq: Record<string, number>;
  version: number;
  epoch: number;
  createdAt: number;
  updatedAt: number;
  deadline: number | null;
}
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codePattern = /^[A-HJ-NP-Z2-9]{4}$/;
const gameFields: Record<string, string[]> = {
  PROPOSE: ["team", "magic"],
  VOTE: ["approve"],
  MISSION: ["fail"],
  NEXT: [],
  ASSASSINATE: ["target"],
  INSPECT: ["target"],
  HANDOFF: ["leader", "amulet"],
  ACCUSE: ["targets"],
  ADJUST: ["from", "hand", "to"],
  HUNT: ["guesses"],
};
const fields = {
  ...gameFields,
  READY: [],
  START: [],
  REMATCH: [],
  LEAVE: [],
  KICK: ["target"],
  SET_SETTINGS: ["count", ...ARTHUR_SETTINGS],
} as Record<string, string[]>;
function ensure(x: unknown, m: string): asserts x {
  if (!x) throw Error(m);
}
function objectKeys(x: unknown, keys: string[]) {
  ensure(
    x &&
      typeof x === "object" &&
      !Array.isArray(x) &&
      Object.keys(x).every((k) => keys.includes(k)),
    "请求字段不正确",
  );
}
const random = () => randomInt(0x100000000) / 0x100000000;
export class ArthurRoom<S extends { phase: string }> {
  connections = new Map<string, number>();
  private awayAt = new Map<string, number>();
  constructor(
    public file: RoomFile<S>,
    public directory: string,
    public rules: ArthurRules<S>,
  ) {
    ensure(
      file.mode === rules.mode &&
        codePattern.test(file.code) &&
        file.schema === 1 &&
        Array.isArray(file.players) &&
        file.players.length <= 10,
      "不兼容的房间存档",
    );
  }
  get code() {
    return this.file.code;
  }
  static create<S extends { phase: string }>(
    code: string,
    directory: string,
    rules: ArthurRules<S>,
  ) {
    const now = Date.now();
    return new ArthurRoom<S>(
      {
        schema: 1,
        code,
        mode: rules.mode,
        players: [],
        hostId: null,
        settings: { count: rules.min },
        state: null,
        seq: {},
        version: 0,
        epoch: 0,
        createdAt: now,
        updatedAt: now,
        deadline: null,
      },
      directory,
      rules,
    );
  }
  save(now = Date.now()) {
    this.file.updatedAt = now;
    mkdirSync(this.directory, { recursive: true });
    const path = join(this.directory, this.code + ".json");
    writeFileSync(path + ".tmp", JSON.stringify(this.file), { mode: 0o600 });
    renameSync(path + ".tmp", path);
  }
  private tx<T>(fn: () => T, now = Date.now()) {
    const previous = this.file;
    this.file = structuredClone(previous);
    try {
      const result = fn();
      this.file.version++;
      this.save(now);
      return result;
    } catch (e) {
      this.file = previous;
      throw e;
    }
  }
  me(token: unknown) {
    return typeof token === "string"
      ? this.file.players.find((p) => p.token === token)
      : undefined;
  }
  claim(name: unknown) {
    ensure(
      !this.file.state && this.file.players.length < this.file.settings.count,
      "房间已开局或已满",
    );
    ensure(typeof name === "string" && name.trim(), "请填写昵称");
    return this.tx(() => {
      const p = {
        id: randomBytes(12).toString("hex"),
        token: randomBytes(32).toString("hex"),
        name: cutName(name as string, 18),
        ready: false,
      };
      this.file.players.push(p);
      this.file.hostId ??= p.id;
      this.file.seq[p.id] = 0;
      return { playerId: p.id, token: p.token };
    });
  }
  action(
    token: string,
    seq: number,
    a: RoomAction,
    now = Date.now(),
    version = this.file.version,
  ) {
    const me = this.me(token);
    ensure(me, "座位凭证无效");
    ensure(
      a && typeof a === "object" && Object.hasOwn(fields, a.type),
      "未知操作",
    );
    objectKeys(a, ["type", ...fields[a.type]]);
    ensure(Number.isSafeInteger(seq) && seq > 0, "无效序号");
    if (seq <= this.file.seq[me.id]) return { changed: false };
    ensure(seq === this.file.seq[me.id] + 1, "请同步后重试");
    ensure(
      Number.isSafeInteger(version) &&
        version <= this.file.version &&
        version >= this.file.epoch,
      "阶段已变化，请重新选择",
    );
    const id = me.id;
    return this.tx(() => {
      const f = this.file,
        p = this.me(token)!,
        seat = f.players.indexOf(p);
      const before = f.state?.phase;
      if (["START", "SET_SETTINGS", "REMATCH", "KICK"].includes(a.type))
        ensure(f.hostId === id, "只有房主可以操作");
      if (a.type === "REMATCH") {
        ensure(f.state?.phase === "finished", "本局尚未结束");
        f.state = null;
        f.players.forEach((q) => (q.ready = false));
      } else if (f.state) {
        ensure(Object.hasOwn(gameFields, a.type), "对局中不能执行此操作");
        f.state = this.rules.apply(f.state, seat, a as ArthurAction);
      } else
        switch (a.type) {
          case "SET_SETTINGS": {
            const count = a.count ?? f.settings.count;
            ensure(
              Number.isInteger(count) &&
                count >= this.rules.min &&
                count <= 10 &&
                count >= f.players.length,
              "人数不符",
            );
            const allowed =
              this.rules.mode === "avalon"
                ? ["lady", "percival", "morgana", "oberon", "mordred"]
                : ["hunter", "alternateFour"];
            for (const key of ARTHUR_SETTINGS)
              if (a[key] !== undefined) {
                ensure(
                  allowed.includes(key) && typeof a[key] === "boolean",
                  "此规则不适用",
                );
                f.settings[key] = a[key];
              }
            if (this.rules.mode === "avalon") {
              const evilCount = count <= 6 ? 2 : count === 10 ? 4 : 3;
              ensure(
                1 +
                  ["oberon", "mordred", "morgana"].filter(
                    (k) => f.settings[k as keyof ArthurSettings],
                  ).length <=
                  evilCount,
                "邪恶角色多于可用席位",
              );
            }
            if (this.rules.mode === "quest") {
              ensure(
                !f.settings.hunter || count >= 6,
                "推荐猎杀配置至少需要六位玩家",
              );
              if (count !== 4) {
                ensure(a.alternateFour !== true, "备用版图仅适用于四人");
                f.settings.alternateFour = false;
              }
            }
            f.settings.count = count;
            f.players.forEach((q) => (q.ready = false));
            break;
          }
          case "READY":
            p.ready = !p.ready;
            break;
          case "START":
            ensure(
              f.players.length === f.settings.count &&
                f.players.every((q) => q.ready),
              "请等所有座位坐满并准备",
            );
            f.state = this.rules.create(
              f.players.map((q) => q.name),
              f.settings,
              random,
            );
            break;
          case "LEAVE":
          case "KICK": {
            const target = a.type === "KICK" ? a.target : seat;
            ensure(
              Number.isInteger(target) &&
                !!f.players[target] &&
                (a.type !== "KICK" || target !== seat),
              "座位无效",
            );
            const [gone] = f.players.splice(target, 1);
            delete f.seq[gone.id];
            if (f.hostId === gone.id) f.hostId = f.players[0]?.id ?? null;
            break;
          }
          default:
            throw Error("尚未开局");
        }
      if (before !== f.state?.phase) {
        f.epoch = f.version + 1;
        f.deadline =
          f.state?.phase === "final-discussion"
            ? now + 300000
            : f.state && ["voteResult", "missionResult"].includes(f.state.phase)
              ? now + 30000
              : null;
      }
      if (Object.hasOwn(f.seq, id)) f.seq[id] = seq;
      return { changed: true };
    }, now);
  }
  tick(now: number, partyOwned = false) {
    const f = this.file,
      host = f.hostId,
      onlineId = f.players.find(
        (p) => (this.connections.get(p.id) ?? 0) > 0,
      )?.id;
    if (!partyOwned && host && onlineId && !(this.connections.get(host) ?? 0)) {
      const since = this.awayAt.get(host) ?? now;
      this.awayAt.set(host, since);
      if (now - since >= 90000) {
        this.tx(() => {
          this.file.hostId = onlineId;
        }, now);
        this.awayAt.delete(host);
        return true;
      }
    } else this.awayAt.clear();
    if (
      f.deadline &&
      f.deadline <= now &&
      f.state &&
      ["voteResult", "missionResult", "final-discussion"].includes(
        f.state.phase,
      )
    ) {
      return this.tx(() => {
        let s = this.file.state!;
        const phase = s.phase;
        for (let i = 0; i < f.players.length && s.phase === phase; i++) {
          const v = this.rules.view(s, i);
          if (!v.submitted.includes(i))
            s = this.rules.apply(s, i, { type: "NEXT" });
        }
        this.file.state = s;
        this.file.deadline =
          s.phase === "final-discussion" ? now + 300000 : null;
        this.file.epoch = this.file.version + 1;
        return true;
      }, now);
    }
    return false;
  }
  snapshot(token?: string, now = Date.now()): ArthurSnapshot {
    const p = this.me(token),
      seat = p ? this.file.players.indexOf(p) : null,
      f = this.file;
    return structuredClone({
      code: this.code,
      version: f.version,
      mySeat: seat,
      hostId: f.hostId,
      settings: f.settings,
      players: f.players.map((p, seat) => ({
        id: p.id,
        name: p.name,
        seat,
        ready: p.ready,
        connected: (this.connections.get(p.id) ?? 0) > 0,
      })),
      view: seat !== null && f.state ? this.rules.view(f.state, seat) : null,
      ...(p ? { nextSeq: f.seq[p.id] + 1 } : {}),
      serverNow: now,
      deadline: f.deadline,
    });
  }
}

export function attachArthur<S extends { phase: string }>(
  rules: ArthurRules<S>,
  io: Server,
  directory: string,
  opts: {
    clock?: () => number;
    maxRooms: number;
    idleMs: number;
    tickMs?: number;
  },
) {
  const mode = rules.mode,
    E = events(mode);
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, ArthurRoom<S>>();
  const clock = opts.clock ?? Date.now;
  for (const name of readdirSync(directory)) {
    if (!/^[A-HJ-NP-Z2-9]{4}\.json$/.test(name)) continue;
    try {
      const file = JSON.parse(
        readFileSync(join(directory, name), "utf8"),
      ) as RoomFile<S>;
      ensure(file.code + ".json" === name, "文件名不匹配");
      rooms.set(file.code, new ArthurRoom(file, directory, rules));
    } catch {
      console.warn("无法恢复圆桌房间", name);
    }
  }
  const allocate = () => {
    if (rooms.size >= opts.maxRooms) {
      const idle = [...rooms.values()]
        .filter(
          (r) =>
            clock() - r.file.updatedAt > Math.min(opts.idleMs, 600000) &&
            !io.sockets.adapter.rooms.get(channel(r.code))?.size &&
            !partyOwnsRoom(io, mode, r.code),
        )
        .sort((a, b) => a.file.updatedAt - b.file.updatedAt)[0];
      if (idle) {
        rmSync(join(directory, idle.code + ".json"), { force: true });
        rooms.delete(idle.code);
      }
    }
    ensure(rooms.size < opts.maxRooms, "房间数量已满");
    let code: string;
    do {
      code = Array.from(
        { length: 4 },
        () => ALPHABET[randomInt(ALPHABET.length)],
      ).join("");
    } while (rooms.has(code));
    const r = ArthurRoom.create(code, directory, rules);
    r.save(clock());
    rooms.set(code, r);
    return r;
  };
  const channel = (code: string) => mode + ":" + code;
  const lifecycle = tokenRoomLifecycle(io, mode, rooms, directory, channel);
  const broadcast = (r: ArthurRoom<S>) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r.file.code)) ?? []) {
      const socket = io.sockets.sockets.get(id);
      if (socket)
        socket.emit(E.update, r.snapshot(socket.data[mode + "Token"], clock()));
    }
  };
  const tick = () => {
    const now = clock();
    for (const [code, r] of rooms) {
      try {
        if (r.tick(now, partyOwnsRoom(io, mode, code))) broadcast(r);
        if (
          now - r.file.updatedAt > opts.idleMs &&
          !io.sockets.adapter.rooms.get(channel(code))?.size &&
          !partyOwnsRoom(io, mode, code)
        ) {
          rmSync(join(directory, code + ".json"), { force: true });
          rooms.delete(code);
        }
      } catch {
        console.warn("圆桌房间计时或清理失败", code);
      }
    }
  };
  const timer = setInterval(tick, opts.tickMs ?? 1000);
  timer.unref();
  const close = () => clearInterval(timer);
  onEngineClose(io, close);
  io.on("connection", (socket: Socket) => {
    const leave = () => {
      const old = socket.data[mode + "Room"] as ArthurRoom<S> | undefined,
        id = socket.data[mode + "PlayerId"] as string | undefined;
      socket.data[mode + "Room"] = undefined;
      socket.data[mode + "Token"] = undefined;
      socket.data[mode + "PlayerId"] = undefined;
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
    const attach = (r: ArthurRoom<S>, token?: string) => {
      leave();
      const me = r.me(token);
      socket.data[mode + "Room"] = r;
      socket.data[mode + "Token"] = me ? token : undefined;
      socket.data[mode + "PlayerId"] = me?.id;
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
          (ack as (r: RoomAck) => void)({ ok: true, ...fn(req) });
        } catch (e) {
          const r = socket.data[mode + "Room"] as ArthurRoom<S> | undefined;
          (ack as (r: RoomAck) => void)({
            ok: false,
            error: e instanceof Error ? e.message : "操作失败",
            ...(r?.me(socket.data[mode + "Token"])
              ? { snapshot: r.snapshot(socket.data[mode + "Token"], clock()) }
              : {}),
          });
        }
      });
    handle(E.create, [], () => {
      const { code } = allocate();
      return { code };
    });
    lifecycle.attach(socket, broadcast);
    handle(E.join, ["code", "token"], (req) => {
      const r = find(req.code);
      if (req.token !== undefined && !r.me(req.token)) {
        attach(r);
        return {
          ok: false,
          replaced: true,
          error: "座位已在其他设备登录",
          snapshot: r.snapshot(undefined, clock()),
        };
      }
      attach(r, req.token);
      broadcast(r);
      return { snapshot: r.snapshot(req.token, clock()) };
    });
    handle(E.claim, ["code", "name"], (req) => {
      const r = find(req.code);
      ensure(!r.file.party, "请从原房间入座");
      ensure(!r.me(socket.data[mode + "Token"]), "已经入座");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(r).request(name, socket)) return { pending: true };
      const claim = r.claim(req.name);
      attach(r, claim.token);
      broadcast(r);
      return { ...claim, snapshot: r.snapshot(claim.token, clock()) };
    });
    handle(
      E.action,
      ["code", "token", "version", "seq", "action"],
      (req: any) => {
        const r = find(req.code);
        ensure(
          socket.data[mode + "Room"] === r &&
            socket.data[mode + "Token"] === req.token &&
            r.me(req.token),
          "请用原座位凭证重新连接房间",
        );

        ensure(
          !r.file.party ||
            !["KICK", "LEAVE", "REMATCH"].includes(req.action?.type),
          "请使用房间顶栏操作",
        );
        const result = r.action(
          req.token,
          req.seq,
          req.action,
          clock(),
          req.version,
        );
        if (!r.me(req.token)) leave();
        if (result.changed) broadcast(r);
        return { ...result, snapshot: r.snapshot(req.token, clock()) };
      },
    );
    socket.on("disconnect", leave);
  });
  return { rooms, tick, close, broadcast, createPartyRoom: allocate };
}
