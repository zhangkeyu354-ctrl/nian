import { cutName } from "./name.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { reserveRoomSlot, RoomCapacityError, type RoomCapacity } from "./room-capacity.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { MAX_PLAYERS, MIN_PLAYERS, createDuel, reduceDuel, rng, viewForDuel, type Command, type DuelState } from "../../../packages/splendor-duel/src/index.ts";
import { botMove } from "../../../packages/splendor-duel/src/bot.ts";
import { SD_EMOTES, SD_EVENTS, type SDRules, type SDClientCommand, type SDLobbyAction, type SDRoomSnapshot } from "../../../packages/shared/src/sd-protocol.ts";
import type { Ack } from "../../../packages/shared/src/protocol.ts";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** 断线多久后由人机代打 */
const AWAY_MS = 25_000;
/** 每一步的时限：自己的回合 90 秒，退宝石/选贵族 30 秒；超时由人机替他走一步 */
export const SD_LIMITS = { turn: 90_000, quick: 30_000 };
const PLAYER_COMMANDS = ["PRIVILEGE", "REFILL", "TAKE", "RESERVE", "BUY", "BUY_CF", "JOKER", "MATCH", "TAKE_BOARD", "STEAL", "ROYAL", "TAKE_CF", "ENDPOWER", "END_PASS", "PEEK_DECK", "PEEK_CARD", "DISCARD", "PASS"];

interface SDPlayerFile { playerId: string; token?: string; name: string; bot?: boolean }
/** 存档：创建参数 + 命令列表，重启后确定性重放恢复 */
export interface SDRoomFile {
  game: "splendor-duel";
  code: string;
  createdAt: string;
  stage: "lobby" | "game";
  hostId: string | null;
  players: SDPlayerFile[];
  match: number;
  seed: number;
  lineup: string[];
  start: number;
  wins: Record<string, number>;
  scored: boolean;
  commands: Command[];
  /** 房主在等待区选的规则（下一局生效） */
  rules?: SDRules;
  /** 这一局开局时的规则（重放存档用） */
  matchRules?: SDRules;
}

const fail = (code: string): never => { throw new Error(code); };

export class SDRoom {
  state: DuelState | null = null;
  connections = new Map<string, number>();
  awaySince = new Map<string, number>();
  timer: NodeJS.Timeout | null = null;
  /** 这一步从什么时候开始等（用来算超时） */
  stepAt = Date.now();
  private botRand = rng(randomInt(2 ** 31));
  constructor(public file: SDRoomFile) {
    if (file.stage === "game") {
      let s = this.create();
      for (const c of file.commands) s = reduceDuel(s, c);
      this.state = s;
    }
  }
  get code() { return this.file.code; }
  private create() {
    const names = this.file.lineup.map((id) => this.file.players.find((p) => p.playerId === id)?.name ?? "离开的玩家");
    return createDuel(names, { seed: this.file.seed, start: this.file.start, counterfeiters: !!this.file.matchRules?.counterfeiters });
  }
  me(token: string) {
    return (token ? this.file.players.find((x) => x.token === token) : undefined) ?? fail("NOT_SEATED");
  }
  idByToken(token: string | null | undefined) {
    return token ? (this.file.players.find((p) => p.token === token)?.playerId ?? null) : null;
  }
  claim(name: string) {
    const clean = [...name.trim()].slice(0, 12).join("");
    if (!clean) fail("NAME_REQUIRED");
    if (this.file.stage === "game" && this.state?.phase !== "FINISHED") fail("ALREADY_STARTED");
    if (this.file.players.length >= MAX_PLAYERS) fail("ROOM_FULL");
    const playerId = "p" + (this.file.players.length + 1) + randomBytes(2).toString("hex");
    const token = randomBytes(18).toString("base64url");
    this.file.players.push({ playerId, token, name: clean });
    this.file.hostId ??= playerId;
    return token;
  }
  lobby(token: string, action: SDLobbyAction) {
    const me = this.me(token);
    if (me.playerId !== this.file.hostId) fail("HOST_ONLY");
    const over = this.state?.phase === "FINISHED";
    if (this.file.stage === "game" && !over) fail("ALREADY_STARTED");
    const t = action?.type;
    if (t === "ADD_BOT") {
      if (this.file.players.length >= MAX_PLAYERS) fail("ROOM_FULL");
      const used = new Set(this.file.players.map((p) => p.name));
      const name = ["🤖翡翠", "🤖蓝晶", "🤖红玉", "🤖黑曜", "🤖白钻", "🤖金砂"].find((n) => !used.has(n)) ?? "人机";
      this.file.players.push({ playerId: "bot:" + randomBytes(8).toString("hex"), name, bot: true });
    } else if (t === "KICK" || t === "REMOVE_BOT") {
      if (t === "REMOVE_BOT" && !this.file.players.some((p) => p.playerId === action.playerId && p.bot)) fail("BAD_ACTION");
      if (action.playerId === me.playerId) fail("BAD_ACTION");
      this.file.players = this.file.players.filter((p) => p.playerId !== action.playerId);
    } else if (t === "SET_RULES") {
      this.file.rules = { counterfeiters: !!action.rules?.counterfeiters };
    } else if (t === "START") {
      const n = this.file.players.length;
      if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail("SD_COUNT");
      this.file.lineup = this.file.players.map((p) => p.playerId);
      this.file.start = randomInt(n);
      this.file.seed = randomInt(2 ** 31);
      this.file.commands = [];
      this.file.matchRules = { counterfeiters: !!this.file.rules?.counterfeiters };
      this.file.scored = false;
      this.file.match += 1;
      this.file.stage = "game";
      this.state = this.create();
      this.stepAt = Date.now();
    } else fail("BAD_ACTION");
  }
  apply(token: string, cmd: SDClientCommand, at = Date.now()) {
    const me = this.me(token).playerId;
    if (!this.state) fail("NOT_STARTED");
    if (!cmd || typeof cmd.type !== "string") fail("BAD_ACTION");
    if (cmd.version !== this.file.commands.length) fail("SD_STALE");
    const seat = this.file.lineup.indexOf(me);
    if (seat < 0) fail("NOT_SEATED");
    const { version: _v, ...body } = cmd;
    void _v;
    if (!PLAYER_COMMANDS.includes(body.type)) fail("BAD_ACTION");
    this.commit({ ...(body as object), actor: seat } as Command, at);
  }
  private isAway(id: string, at: number) {
    const since = this.awaySince.get(id);
    return (this.connections.get(id) ?? 0) === 0 && since !== undefined && at >= since + AWAY_MS;
  }
  private isBot(seat: number) {
    const p = this.file.players.find((x) => x.playerId === this.file.lineup[seat]);
    return !p || !!p.bot;
  }
  limit() {
    return this.state?.phase === "TURN" ? SD_LIMITS.turn : SD_LIMITS.quick;
  }
  deadline() {
    const s = this.state;
    if (!s || s.phase === "FINISHED" || this.isBot(s.turn)) return null;
    return this.stepAt + this.limit();
  }
  /** 人机（或断线、超时代打）的下一步；null 表示在等真人 */
  private autoMove(at: number): Command | null {
    const s = this.state;
    if (!s || s.phase === "FINISHED") return null;
    const seat = s.turn;
    const id = this.file.lineup[seat];
    const auto = this.isBot(seat) || this.isAway(id, at) || at >= this.stepAt + this.limit();
    return auto ? botMove(s, seat, this.botRand) : null;
  }
  botDelay(at = Date.now()) {
    const s = this.state;
    if (!s || s.phase === "FINISHED" || !this.connections.size) return null;
    if (this.autoMove(at)) return this.isBot(s.turn) ? 900 + randomInt(700) : 50;
    const waits = [this.stepAt + this.limit() - at];
    const since = this.awaySince.get(this.file.lineup[s.turn]);
    if (since !== undefined && (this.connections.get(this.file.lineup[s.turn]) ?? 0) === 0) waits.push(since + AWAY_MS - at);
    return Math.max(50, Math.min(...waits) + 50);
  }
  botTick(at = Date.now()) {
    const c = this.autoMove(at);
    if (!c) return false;
    this.commit(c, at);
    return true;
  }
  private commit(cmd: Command, at: number) {
    this.state = reduceDuel(this.state!, cmd);
    this.file.commands.push(cmd);
    this.stepAt = at;
    const s = this.state;
    if (s.phase === "FINISHED" && !this.file.scored) {
      this.file.scored = true;
      for (const i of s.winner === null ? [] : [s.winner]) {
        const id = this.file.lineup[i];
        this.file.wins[id] = (this.file.wins[id] ?? 0) + 1;
      }
    }
  }
  snapshot(who: string | null, now = Date.now()): SDRoomSnapshot {
    const me = who && this.file.players.some((p) => p.playerId === who) ? who : null;
    const seat = me ? this.file.lineup.indexOf(me) : -1;
    const turnId = this.state && this.state.phase !== "FINISHED" ? this.file.lineup[this.state.turn] : null;
    return {
      code: this.code,
      stage: this.file.stage,
      players: this.file.players.map((p) => ({
        playerId: p.playerId,
        name: p.name,
        connected: !!p.bot || (this.connections.get(p.playerId) ?? 0) > 0,
        ...(p.bot ? { bot: true } : {}),
        ...(this.file.stage === "game" && !p.bot && (this.isAway(p.playerId, now) || (turnId === p.playerId && now >= this.stepAt + this.limit())) ? { auto: true } : {}),
        host: p.playerId === this.file.hostId,
        wins: this.file.wins[p.playerId] ?? 0,
      })),
      mySeat: me,
      seats: this.file.lineup,
      version: this.file.commands.length,
      serverNow: now,
      deadline: this.deadline(),
      match: this.file.match,
      rules: { counterfeiters: !!this.file.rules?.counterfeiters },
      view: this.state ? viewForDuel(this.state, this.file.stage === "game" ? seat : -1) : null,
    };
  }
}

export class SDRoomStore {
  rooms = new Map<string, SDRoom>();
  touched = new Map<string, number>();
  constructor(private dir: string, private capacity?: RoomCapacity) {
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      try {
        const room = new SDRoom(JSON.parse(readFileSync(join(dir, f), "utf8")));
        this.rooms.set(room.code, room);
        this.touched.set(room.code, statSync(join(dir, f)).mtimeMs);
      } catch (e) {
        console.warn("跳过无法恢复的璀璨宝石对决房间", f, e instanceof Error ? e.message : e);
      }
    }
  }
  create(): SDRoom {
    reserveRoomSlot(this, this.capacity);
    let code: string;
    do code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
    while (this.rooms.has(code));
    const room = new SDRoom({
      game: "splendor-duel", code, createdAt: new Date().toISOString(), stage: "lobby", hostId: null, players: [],
      match: 0, seed: 0, lineup: [], start: 0, wins: {}, scored: false, commands: [],
    });
    this.rooms.set(code, room);
    this.save(room);
    return room;
  }
  save(room: SDRoom) {
    this.touched.set(room.code, Date.now());
    const target = join(this.dir, room.code + ".json");
    writeFileSync(target + ".tmp", JSON.stringify(room.file));
    renameSync(target + ".tmp", target);
  }
  prune(maxIdleMs: number, busy: (code: string) => boolean, now = Date.now(), limit = Infinity) {
    const codes = [...this.rooms.keys()];
    const lastTouched = (code: string) => this.touched.get(code) ?? now;
    if (Number.isFinite(limit)) codes.sort((a, b) => lastTouched(a) - lastTouched(b));
    let n = 0;
    for (const code of codes) {
      if (n >= limit) break;
      if (now - lastTouched(code) < maxIdleMs || busy(code)) continue;
      const room = this.rooms.get(code)!;
      rmSync(join(this.dir, code + ".json"), { force: true });
      if (room.timer) clearTimeout(room.timer);
      this.rooms.delete(code);
      this.touched.delete(code);
      n++;
    }
    return n;
  }
}

export function sdErrorText(e: unknown): { error: string; code: string } {
  const code = e instanceof RoomCapacityError ? "TOO_MANY_ROOMS" : e instanceof Error ? e.message : "ERROR";
  const map: Record<string, string> = {
    NO_ROOM: "房间不存在，请检查房间号。",
    NOT_SEATED: "请先加入房间。",
    ROOM_FULL: `房间已满（最多 ${MAX_PLAYERS} 人）。`,
    ALREADY_STARTED: "游戏已经开始了。",
    HOST_ONLY: "只有房主可以这样做。",
    NOT_STARTED: "游戏还没开始。",
    NAME_REQUIRED: "请填写昵称。",
    SD_STALE: "画面已更新，请再点一次。",
    SD_COUNT: `璀璨宝石对决需要 ${MIN_PLAYERS}–${MAX_PLAYERS} 人。`,
    TOO_MANY_ROOMS: "服务器上的房间太多了，请稍后再试。",
    BAD_ACTION: "操作无效。",
    BAD_EMOTE: "表情无效。",
    EMOTE_FAST: "发太快了。",
  };
  // 引擎的报错本身就是中文原因，直接给用户
  return { code, error: map[code] ?? code };
}

const sockRoom = (code: string) => "sd:" + code;

export function attachSplendorDuel(io: Server, dataDir: string, opts: { maxRooms: number; idleMs: number }) {
  const busy = (code: string) => (io.sockets.adapter.rooms.get(sockRoom(code))?.size ?? 0) > 0 || partyOwnsRoom(io, "sd", code);
  const store = new SDRoomStore(dataDir, { ...opts, isProtected: busy });
  setInterval(() => {
    const n = store.prune(opts.idleMs, busy);
    if (n) console.log(`清理闲置璀璨宝石对决房间 ${n} 个`);
  }, 30 * 60_000).unref();

  const lifecycle = tokenRoomLifecycle(io, "sd", store.rooms, dataDir, sockRoom, {
    seatSession: true,
    save: (room) => store.save(room),
    remove: (room) => {
      rmSync(join(dataDir, room.code + ".json"), { force: true });
      store.touched.delete(room.code);
      if (room.timer) clearTimeout(room.timer);
    },
  });
  const broadcast = (room: SDRoom) => {
    lifecycle.refresh(room);
    const now = Date.now();
    for (const id of io.sockets.adapter.rooms.get(sockRoom(room.code)) ?? []) {
      const sock = io.sockets.sockets.get(id);
      if (sock) sock.emit(SD_EVENTS.update, room.snapshot(sock.data.sdSeat ?? null, now));
    }
  };
  const schedule = (room: SDRoom) => {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    const s = room.state;
    if (!s || s.phase === "FINISHED") return;
    let delay: number | null;
    try {
      delay = room.botDelay(Date.now());
    } catch (e) {
      // 人机算不出下一步也不能把整个服务器带崩：记下来，这一桌等真人操作
      console.warn("人机出错", room.code, e instanceof Error ? e.stack ?? e.message : e);
      return;
    }
    if (delay === null) return;
    const version = room.file.commands.length;
    const match = room.file.match;
    room.timer = setTimeout(() => {
      room.timer = null;
      try {
        if (room.file.match === match && room.file.commands.length === version && room.botTick()) {
          store.save(room);
          broadcast(room);
        }
      } catch (e) {
        console.warn("璀璨宝石对决人机出错", room.code, e instanceof Error ? e.message : e);
        return;
      }
      schedule(room);
    }, delay);
    room.timer.unref?.();
  };
  for (const room of store.rooms.values()) schedule(room);
  const find = (code: unknown) => store.rooms.get(String(code ?? "").toUpperCase());

  io.on("connection", (socket: Socket) => {
    const leave = () => {
      const room: SDRoom | undefined = socket.data.sdRoom;
      const seat: string | null = socket.data.sdSeat ?? null;
      if (room && seat) {
        room.connections.set(seat, Math.max(0, (room.connections.get(seat) ?? 1) - 1));
        if (!room.connections.get(seat)) room.awaySince.set(seat, Date.now());
        schedule(room);
        broadcast(room);
      }
    };
    const attach = (room: SDRoom, seat: string | null) => {
      if (socket.data.sdRoom && socket.data.sdRoom !== room) {
        leave();
        socket.leave(sockRoom(socket.data.sdRoom.code));
        socket.data.sdSeat = null;
      }
      if (seat && socket.data.sdSeat !== seat) room.connections.set(seat, (room.connections.get(seat) ?? 0) + 1);
      if (seat) room.awaySince.delete(seat);
      socket.data.sdRoom = room;
      socket.data.sdSeat = seat;
      socket.join(sockRoom(room.code));
      schedule(room);
    };
    const guarded =
      <T>(fn: (req: any) => T) =>
      (req: unknown, ack: (a: Ack<any>) => void) => {
        if (typeof ack !== "function") return;
        try {
          ack({ ok: true, ...(fn(req) as object) });
        } catch (e) {
          ack({ ok: false, ...sdErrorText(e) });
        }
      };
    socket.on(SD_EVENTS.create, guarded(() => ({ code: store.create().code })));
    lifecycle.attach(socket, broadcast);
    socket.on(SD_EVENTS.join, guarded((req: { code: string; token?: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const me = room.idByToken(req.token);
      attach(room, me);
      broadcast(room);
      return { snapshot: room.snapshot(me), replaced: !!req.token && !me };
    }));
    socket.on(SD_EVENTS.claim, guarded((req: { code: string; name: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(room).request(name, socket)) return { pending: true };
      const token = room.claim(name);
      if (room.file.stage === "game") { room.file.stage = "lobby"; room.state = null; }
      store.save(room);
      attach(room, room.idByToken(token));
      broadcast(room);
      return { token };
    }));
    socket.on(SD_EVENTS.lobby, guarded((req: { code: string; token: string; action: SDLobbyAction }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      room.lobby(req.token, req.action);
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    socket.on(SD_EVENTS.command, guarded((req: { code: string; token: string; command: SDClientCommand }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      room.apply(req.token, req.command, Date.now());
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    let lastEmote = 0;
    socket.on(SD_EVENTS.emote, guarded((req: { emoji: string }) => {
      const room: SDRoom | undefined = socket.data.sdRoom;
      const seat: string | null = socket.data.sdSeat ?? null;
      if (!room || !seat) fail("NOT_SEATED");
      if (!(SD_EMOTES as readonly string[]).includes(String(req?.emoji))) fail("BAD_EMOTE");
      const now = Date.now();
      if (now - lastEmote < 1200) fail("EMOTE_FAST");
      lastEmote = now;
      const name = room!.file.players.find((p) => p.playerId === seat)?.name ?? "";
      io.to(sockRoom(room!.code)).emit(SD_EVENTS.emoted, { name, emoji: req.emoji, at: now });
      return {};
    }));
    socket.on("disconnect", leave);
  });
  return store;
}
