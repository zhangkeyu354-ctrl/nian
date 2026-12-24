import { cutName } from "./name.ts";
import { TOPICS } from "../../../packages/xiabaiwang/src/topics.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { storeSeen, seenBy, forgetSeen } from "./seen.ts";
import {
  freshAids,
  beginRead,
  trackSpeaker,
  applyAid,
  aidSnapshot,
  type XBAids,
} from "./xb-aids.ts";
import { TOPIC_THEMES } from "../../../packages/xiabaiwang/src/topic-themes.ts";
import {
  XB_RULES,
  type Cycles,
} from "../../../packages/xiabaiwang/src/rules.ts";
import { randomBytes, randomInt } from "node:crypto";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  statSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import {
  createGame,
  act,
  viewFor,
  type State,
} from "../../../packages/xiabaiwang/src/engine.ts";
import {
  XB_EVENTS as E,
  type XBCommand,
  type XBSnapshot,
  type XBEffect,
} from "../../../packages/shared/src/xb-protocol.ts";
interface File {
  code: string;
  players: { id: string; name: string; token: string }[];
  state: State | null;
  version: number;
  discussionAt?: number;
  topicThemes?: string[];
  usedTopics?: string[];
  seen?: Record<string, string[]>;
  cycles?: Cycles;
  aids?: XBAids;
  /** 房主 id；换座后房主不一定坐 1 号位。旧存档没有时视为 1 号位。 */
  hostId?: string;
}
export class XBRoom {
  get code() { return this.file.code; }
  /** 开局时抽第一个想想的座位下标；测试可以固定成 () => 0。 */
  pickFirstGuesser = (n: number) => randomInt(n);
  funHits: Record<string, number> = {};
  file: File;
  connections = new Map<string, number>();
  cooldown = new Map<string, number>();
  pending = new Map<string, XBEffect>();
  constructor(code: string, file?: File) {
    this.file = file ?? { code, players: [], state: null, version: 0 };
  }
  hostId() {
    return this.file.hostId ?? this.file.players[0]?.id ?? null;
  }
  player(token: string) {
    return this.file.players.find((p) => token && p.token === token);
  }
  join(name: string, token?: string) {
    if (token) {
      if (!this.player(token)) throw Error("身份凭证失效，请检查原设备");
      return token;
    }
    if (this.file.state) throw Error("游戏已开始，只能使用原设备身份重连");
    if (this.file.players.length >= XB_RULES.maxPlayers)
      throw Error("房间已满");
    name = cutName(String(name ?? ""), 16);
    if (!name) throw Error("请填写昵称");
    token = randomBytes(24).toString("base64url");
    this.file.players.push({ id: randomBytes(8).toString("hex"), name, token });
    this.file.version++;
    return token;
  }
  command(token: string, c: XBCommand) {
    const p = this.player(token);
    if (!p) throw Error("请先加入房间");
    if (c && applyAid(this.file, p.id, c)) {
      // Auxiliary metadata is deliberately separate from engine state.
    } else if (c?.type === "SEEN") {
      storeSeen(this.file, p.id, c.ids);
    } else if (c?.type === "SWAP_SEAT") {
      if (this.file.state) throw Error("开局后不能换座位");
      const seat = this.file.players.findIndex((x) => x.id === p.id);
      const t = c.target;
      if (!Number.isInteger(t) || t < 0 || t >= this.file.players.length)
        throw Error("这个座位没人，不能交换");
      if (t === seat) throw Error("你已经坐在这里了");
      this.file.hostId ??= this.file.players[0].id;
      const a = this.file.players[seat];
      this.file.players[seat] = this.file.players[t];
      this.file.players[t] = a;
    } else if (c?.type === "KICK") {
      if (p.id !== this.hostId()) throw Error("仅房主可以移出玩家");
      if (this.file.state) throw Error("对局进行中不能移出玩家");
      if (c.playerId === p.id) throw Error("不能移出自己");
      this.file.hostId ??= this.file.players[0].id;
      this.file.players = this.file.players.filter((x) => x.id !== c.playerId);
      forgetSeen(this.file, c.playerId);
    } else if (c?.type === "SET_CYCLES") {
      if (p.id !== this.hostId()) throw Error("仅房主可以设置圈数");
      if (this.file.state) throw Error("开局后不能更换圈数");
      if (!(XB_RULES.cycleOptions as readonly number[]).includes(c.cycles))
        throw Error("圈数无效");
      this.file.cycles = c.cycles;
    } else if (c?.type === "SET_TOPICS") {
      if (p.id !== this.hostId()) throw Error("仅房主可以设置主题");
      if (this.file.state) throw Error("开局后不能更换主题");
      if (
        !Array.isArray(c.themes) ||
        c.themes.some((t) => !TOPIC_THEMES.includes(t as any))
      )
        throw Error("主题无效");
      this.file.topicThemes = [...new Set(c.themes)];
    } else if (c?.type === "REMATCH") {
      if (p.id !== this.hostId() || this.file.state?.phase !== "over")
        throw Error("只有房主可在本局结束后再来一局");
      this.file.usedTopics = [
        ...new Set([
          ...(this.file.usedTopics ?? []),
          ...TOPICS.filter((t) =>
            this.file.state!.history.some((h) => h.question === t.question),
          ).map((t) => t.id),
          this.file.state!.topic.id,
        ]),
      ];
      this.file.state = null;
      this.file.aids = freshAids(this.file.aids?.speechSeconds);
      this.file.discussionAt = 0;
    } else if (c?.type === "START") {
      if (p.id !== this.hostId()) throw Error("仅房主可以开局");
      if (this.file.state) throw Error("已开局");
      this.file.state = createGame(
        this.file.players.map(({ id, name }) => ({ id, name })),
        randomInt(2 ** 31),
        this.availableTopics(),
        this.file.cycles ?? XB_RULES.defaultCycles,
        this.hostId() ?? undefined,
        this.pickFirstGuesser(this.file.players.length),
      );
      this.file.usedTopics = [
        ...(this.file.usedTopics ?? []),
        this.file.state.topic.id,
      ];
      this.funHits = {};
      this.file.aids = freshAids(this.file.aids?.speechSeconds);
      beginRead(this.file.aids);
      this.file.discussionAt = Date.now();
    } else {
      if (!this.file.state) throw Error("尚未开始");
      if (c.type === "SWAP_TOPIC" && !this.file.aids?.wordRequests?.length)
        throw Error("还没有玩家申请换词");
      const previousSpeaker = this.file.state.speaker;
      this.file.state = act(
        this.file.state,
        p.id,
        c as Parameters<typeof act>[2],
      );
      this.file.aids ??= { ...freshAids(), gameId: `legacy-${this.file.code}` };
      trackSpeaker(this.file.aids, previousSpeaker, this.file.state.speaker);
      if (c.type === "GUESS") this.file.aids.revealAt = Date.now();
      if (c.type === "SWAP_TOPIC") {
        beginRead(this.file.aids);
        this.file.discussionAt = Date.now();
        this.file.usedTopics = [
          ...(this.file.usedTopics ?? []),
          this.file.state.topic.id,
        ];
      }
      if (c.type === "NEXT" && this.file.state.phase === "discussion") {
        this.file.discussionAt = Date.now();
        beginRead(this.file.aids);
        this.file.usedTopics = [
          ...(this.file.usedTopics ?? []),
          this.file.state.topic.id,
        ];
      }
    }
    this.file.version++;
  }
  availableTopics() {
    const used = new Set([
      ...(this.file.usedTopics ?? []),
      ...(this.file.state?.history.map((h) => h.question) ?? []),
    ]);
    // 先避开在场所有人在别的房间玩过的词；避开后不够用时只按本房间记录。
    const seen = new Set(seenBy(this.file, this.file.players.map((p) => p.id)));
    const fresh = this.topicsExcept(used).filter((t) => !seen.has(t.id) && !seen.has(t.question));
    return fresh.length >= 10 ? fresh : this.topicsExcept(used);
  }
  topicsExcept(used: Set<string>) {
    return TOPICS.filter(
      (t) =>
        !used.has(t.id) &&
        !used.has(t.question) &&
        (!this.file.topicThemes?.length ||
          this.file.topicThemes.includes(t.theme ?? "")),
    );
  }
  poop(token: string, target: string, now = Date.now()) {
    const p = this.player(token);
    if (!p) throw Error("请先加入房间");
    if (target === p.id) throw Error("不能扔自己，留点面子给自己吧");
    if (!this.file.players.some((x) => x.id === target))
      throw Error("目标无效");
    if (now - (this.cooldown.get(p.id) ?? -Infinity) < 2000)
      throw Error("歇两秒再扔");
    this.cooldown.set(p.id, now);
    this.funHits[target] = (this.funHits[target] ?? 0) + 1;
    const key = p.id + ":" + target;
    const event = this.pending.get(key);
    this.pending.set(key, {
      from: p.id,
      target,
      count: (event?.count ?? 0) + 1,
    });
  }
  snapshot(token?: string): XBSnapshot {
    const me = token ? (this.player(token)?.id ?? null) : null;
    return {
      code: this.file.code,
      me,
      host: this.hostId(),
      version: this.file.version,
      players: this.file.players.map(({ id, name }) => ({
        id,
        name,
        connected: (this.connections.get(id) ?? 0) > 0,
      })),
      view: this.file.state ? viewFor(this.file.state, me) : null,
      discussionAt: this.file.discussionAt ?? 0,
      funHits: { ...this.funHits },
      topicThemes: this.file.topicThemes ?? [],
      topicRemaining: this.availableTopics().length,
      cycles: this.file.cycles ?? XB_RULES.defaultCycles,
      ...aidSnapshot(this.file, me),
    };
  }
}
/** 同一HTTP/Socket.IO服务；遵循现有游戏的独立前缀、token及原子JSON存档模式。 */
export function attachXiabaiwang(
  io: Server,
  dir: string,
  opts: { maxRooms: number; idleMs: number },
) {
  mkdirSync(dir, { recursive: true });
  const rooms = new Map<string, XBRoom>();
  const touched = new Map<string, number>();
  for (const f of readdirSync(dir).filter((f) =>
    /^[A-Z0-9]{6}\.json$/.test(f),
  )) {
    try {
      const data = JSON.parse(readFileSync(join(dir, f), "utf8")) as File;
      if (data.code + ".json" !== f || !Array.isArray(data.players))
        throw Error("无效存档");
      rooms.set(data.code, new XBRoom(data.code, data));
      try {
        rooms.get(data.code)!.funHits = JSON.parse(
          readFileSync(join(dir, data.code + ".fun.json"), "utf8"),
        );
      } catch {}
      touched.set(data.code, statSync(join(dir, f)).mtimeMs);
    } catch (e) {
      console.warn("瞎掰王存档无法恢复", f, e);
    }
  }
  const channel = (r: XBRoom) => "xb:" + r.file.code;
  const save = (r: XBRoom) => {
    const path = join(dir, r.file.code + ".json");
    writeFileSync(path + ".tmp", JSON.stringify(r.file));
    renameSync(path + ".tmp", path);
    touched.set(r.file.code, Date.now());
  };
  const lifecycle = tokenRoomLifecycle(io, "xb", rooms, dir, code => "xb:" + code, { save, remove: room => {
    rmSync(join(dir, room.code + ".fun.json"), { force: true });
    rmSync(join(dir, room.code + ".json"), { force: true });
    touched.delete(room.code);
  } });
  const broadcast = (r: XBRoom) => {
    lifecycle.refresh(r);
    for (const id of io.sockets.adapter.rooms.get(channel(r)) ?? []) {
      const sock = io.sockets.sockets.get(id);
      if (sock) sock.emit(E.update, r.snapshot(sock.data.xbToken));
    }
  };
  const saveFun = (r: XBRoom) => {
    const path = join(dir, r.file.code + ".fun.json");
    writeFileSync(path + ".tmp", JSON.stringify(r.funHits));
    renameSync(path + ".tmp", path);
  };
  const sweep = setInterval(() => {
    for (const [code, r] of rooms) {
      if (
        !io.sockets.adapter.rooms.get(channel(r))?.size &&
        Date.now() - (touched.get(code) ?? 0) > opts.idleMs
      ) {
        rooms.delete(code);
        touched.delete(code);
        rmSync(join(dir, code + ".json"), { force: true });
        rmSync(join(dir, code + ".fun.json"), { force: true });
      }
    }
  }, 60_000);
  sweep.unref();
  // 一批最多10名玩家的事件，客户端按目标聚合并限制同时动画数。
  const effects = setInterval(() => {
    for (const r of rooms.values()) {
      if (r.pending.size) {
        io.to(channel(r)).emit(E.effects, [...r.pending.values()]);
        io.to(channel(r)).emit(E.fun, r.funHits);
        try {
          saveFun(r);
        } catch (e) {
          console.warn("娱乐统计保存失败", e);
        }
        r.pending.clear();
      }
    }
  }, 120);
  effects.unref();
  io.on("connection", (socket: Socket) => {
    let joined: XBRoom | undefined;
    let lastCreate = 0;
    const leave = () => {
      if (joined) {
        const p = joined.player(socket.data.xbToken);
        if (p)
          joined.connections.set(
            p.id,
            Math.max(0, (joined.connections.get(p.id) ?? 1) - 1),
          );
        socket.leave(channel(joined));
        broadcast(joined);
        joined = undefined;
      }
      socket.data.xbToken = undefined;
      socket.data.xbRoom = undefined;
    };
    const guard = (fn: (req: any) => object, throttle: (req: any) => boolean = () => true) => {
      // 每类事件独立限流：娱乐事件不能阻挡紧接着的猜测或质疑。
      let lastRequest = 0;
      return (req: any, ack: any) => {
        if (typeof ack !== "function") return;
        try {
          if (throttle(req) && Date.now() - lastRequest < 40) throw Error("操作太快，请稍候");
          lastRequest = Date.now();
          if (!req || typeof req !== "object") throw Error("请求无效");
          ack({ ok: true, ...fn(req) });
        } catch (e) {
          ack({
            ok: false,
            error: e instanceof Error ? e.message : "请求失败",
          });
        }
      };
    };
    socket.on(
      E.create,
      guard(() => {
        if (Date.now() - lastCreate < 2000) throw Error("请稍后再建房");
        if (rooms.size >= opts.maxRooms) throw Error("房间数已达上限");
        let code: string;
        do {
          code = Array.from(
            { length: 6 },
            () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
          ).join("");
        } while (rooms.has(code));
        const r = new XBRoom(code);
        rooms.set(code, r);
        save(r);
        lastCreate = Date.now();
        return { code };
      }),
    );
    lifecycle.attach(socket, broadcast);
    socket.on(
      E.join,
      guard((req) => {
        const r = rooms.get(String(req.code ?? "").toUpperCase());
        if (!r) throw Error("房间不存在");
        // 同一连接重复加入只恢复原身份，不能借此占满座位。
        const supplied =
          req.token ?? (joined === r ? socket.data.xbToken : undefined);
        if (supplied && !r.player(supplied)) {
          leave();
          return { replaced: true };
        }
        const name = cutName(String(req.name ?? ""), 16);
        if (!supplied && lifecycle.forRoom(r).request(name, socket)) return { pending: true };
        const token = r.join(req.name, supplied);
        leave();
        joined = r;
        socket.data.xbRoom = r;
        socket.data.xbToken = token;
        const p = r.player(token)!;
        r.connections.set(p.id, (r.connections.get(p.id) ?? 0) + 1);
        socket.join(channel(r));
        save(r);
        broadcast(r);
        return { token, snapshot: r.snapshot(token) };
      }, (req) => !req?.token), // 带身份的重复加入（派对房进入时会连发）只是恢复身份，不限流，避免误报「操作太快」
    );
    socket.on(
      E.command,
      guard((req) => {
        if (!joined) throw Error("请先加入房间");
        joined.command(socket.data.xbToken, req.command);
        save(joined);
        if (req.command?.type === "START" || req.command?.type === "REMATCH")
          saveFun(joined);
        broadcast(joined);
        return { snapshot: joined.snapshot(socket.data.xbToken) };
      }),
    );
    socket.on(
      E.poop,
      guard((req) => {
        if (!joined) throw Error("请先加入房间");
        joined.poop(socket.data.xbToken, String(req.target ?? ""));
        return {};
      }),
    );
    socket.on("disconnect", leave);
  });
  return {
    rooms,
    close: () => {
      clearInterval(sweep);
      clearInterval(effects);
    },
  };
}
