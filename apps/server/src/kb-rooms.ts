import { cutName } from "./name.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import {
  createKB,
  reduceKB,
  viewForKB,
  type Command,
  type KBState,
  type Mode,
} from "../../../packages/kariba/src/index.ts";
import {
  KB_EVENTS,
  type KBClientCommand,
  type KBLobbyAction,
  type KBRoomSnapshot,
  type KBVoteState,
} from "../../../packages/shared/src/kb-protocol.ts";
import { chooseKaribaPlay, karibaBotView, type BotLevel } from "../../../packages/kariba/src/bot.ts";
import type { Ack } from "../../../packages/shared/src/protocol.ts";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_PLAYERS = 8;

interface KBPlayerFile { playerId: string; token?: string; name: string; bot?: BotLevel }
/** 存档：创建参数 + 命令列表，重启后确定性重放恢复（不写日志） */
export interface KBRoomFile {
  game: "kariba";
  code: string;
  createdAt: string;
  stage: "lobby" | "game";
  hostId: string | null;
  players: KBPlayerFile[];
  mode: Mode;
  seconds: 0 | 30 | 60;
  round: number;
  seed: number;
  startedAt: number;
  /** 座位顺序（playerId），组队时已交叉排好 */
  lineup: string[];
  /** 大厅选座：playerId → 座位号（0 起）；没选的人开局时随机补位 */
  chosen?: Record<string, number>;
  commands: Command[];
  vote?: KBVoteState | null;
  kicked?: string[];
}

const VOTE_MS = 60_000;

const fail = (code: string): never => {
  throw new Error(code);
};

/** 组队：随机分队后按 A1 B1 C1 … A2 B2 C2 … 交叉入座 */
function teamLineup(ids: string[]): string[] {
  const shuffled = ids.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled; // 引擎默认 teams = i % (n/2)，所以随机顺序即随机分队 + 交叉座位
}

/** 按大厅选座排座位；没选或座位失效的人随机补到空位。组队时引擎按 座位号 % 队数 分队，所以座位即队伍。 */
export function seatLineup(ids: string[], chosen: Record<string, number>): string[] {
  const n = ids.length;
  const out: (string | null)[] = Array(n).fill(null);
  for (const id of ids) {
    const s = chosen[id];
    if (Number.isInteger(s) && s >= 0 && s < n && out[s] === null) out[s] = id;
  }
  const rest = teamLineup(ids.filter((id) => !out.includes(id)));
  for (let i = 0; i < n; i++) if (out[i] === null) out[i] = rest.shift()!;
  return out as string[];
}

export class KBRoom {
  state: KBState | null = null;
  connections = new Map<string, number>();
  awaySince = new Map<string, number>();
  timer: NodeJS.Timeout | null = null;
  constructor(public file: KBRoomFile) {
    if (file.stage === "game") {
      let s = this.create();
      for (const c of file.commands) s = reduceKB(s, c);
      this.state = s;
    }
  }
  get code() {
    return this.file.code;
  }
  private create() {
    const names = this.file.lineup.map((id) => this.file.players.find((p) => p.playerId === id)?.name ?? "离开的玩家");
    return createKB(names, {
      seed: this.file.seed,
      mode: this.file.mode,
      seconds: this.file.seconds,
      now: this.file.startedAt,
    });
  }
  private me(token: string) {
    return (token ? this.file.players.find((x) => x.token === token) : undefined) ?? fail("NOT_SEATED");
  }
  idByToken(token: string | null | undefined) {
    return token ? (this.file.players.find((p) => p.token === token)?.playerId ?? null) : null;
  }
  hostId(): string | null {
    // 房主固定是最早入座、仍是真人的玩家（通常就是建房的人）；开局洗座只改出牌顺序，不改房主。
    const first = this.file.players.find((p) => !p.bot);
    return first ? first.playerId : null;
  }
  hostSeat(): number {
    if (!this.file.lineup.length) return -1;
    return this.file.lineup.findIndex((id) => {
      const p = this.file.players.find((x) => x.playerId === id);
      return !!p && !p.bot;
    });
  }
  voteNeed(targetSeat: number): number {
    let humans = 0;
    for (let i = 0; i < this.file.lineup.length; i++) {
      if (i === targetSeat) continue;
      const p = this.file.players.find((x) => x.playerId === this.file.lineup[i]);
      if (p && !p.bot) humans++;
    }
    return Math.max(1, Math.floor(humans / 2) + 1);
  }
  pruneVote(now = Date.now()): boolean {
    const v = this.file.vote;
    if (!v) return false;
    if (now >= v.expiresAt || this.file.stage !== "game" || this.state?.phase === "FINISHED") {
      this.file.vote = null;
      return true;
    }
    return false;
  }
  takeover(targetSeat: number) {
    const id = this.file.lineup[targetSeat];
    const p = id ? this.file.players.find((x) => x.playerId === id) : undefined;
    if (!p || p.bot) throw new Error("BAD_ACTION");
    if (p.token) {
      this.file.kicked = [...(this.file.kicked ?? []).filter((t) => t !== p.token), p.token].slice(-40);
    }
    p.bot = "normal";
    p.token = "bot:" + randomBytes(16).toString("hex");
    this.connections.delete(p.playerId);
    this.awaySince.delete(p.playerId);
    this.file.vote = null;
    this.file.hostId = this.hostId();
  }
  claim(name: string) {
    const clean = cutName(name, 12);
    if (!clean) fail("NAME_REQUIRED");
    if (this.file.stage === "game" && this.state?.phase !== "FINISHED") fail("ALREADY_STARTED");
    if (this.file.players.length >= MAX_PLAYERS ||
      (this.file.players.some(p => p.bot) && this.file.players.length >= 5)) fail("ROOM_FULL");
    const playerId = "p" + (this.file.players.length + 1) + randomBytes(2).toString("hex");
    const token = randomBytes(18).toString("base64url");
    this.file.players.push({ playerId, token, name: clean });
    this.file.hostId = this.hostId();
    return token;
  }
  lobby(token: string, action: KBLobbyAction, at = Date.now()) {
    const me = this.me(token);
    const over = this.state?.phase === "FINISHED";
    const t = action?.type;
    if (t === "TAKEOVER" || t === "VOTE_KICK" || t === "VOTE_NO") {
      if (this.file.stage !== "game" || !this.state || over) fail("NOT_STARTED");
      this.pruneVote(at);
      const mySeat = this.file.lineup.indexOf(me.playerId);
      if (mySeat < 0) fail("NOT_SEATED");
      if (t === "TAKEOVER") {
        if (me.playerId !== this.hostId()) fail("HOST_ONLY");
        const target = action.seat;
        if (!Number.isInteger(target) || target < 0 || target >= this.file.lineup.length || target === mySeat) fail("BAD_ACTION");
        this.takeover(target);
        return;
      }
      if (t === "VOTE_KICK") {
        const target = action.seat;
        if (!Number.isInteger(target) || target < 0 || target >= this.file.lineup.length || target === mySeat) fail("BAD_ACTION");
        const tp = this.file.players.find((x) => x.playerId === this.file.lineup[target]);
        if (!tp || tp.bot) fail("BAD_ACTION");
        const cur = this.file.vote;
        if (cur && cur.target !== target) fail("VOTE_BUSY");
        if (!cur) {
          const need = this.voteNeed(target);
          if (need <= 1) { this.takeover(target); return; }
          this.file.vote = { target, by: mySeat, yes: [mySeat], need, expiresAt: at + VOTE_MS };
          return;
        }
        if (!cur.yes.includes(mySeat)) cur.yes.push(mySeat);
        if (cur.yes.length >= cur.need) this.takeover(target);
        return;
      }
      const cur = this.file.vote;
      if (!cur) return;
      if (cur.target === mySeat || cur.by === mySeat) {
        this.file.vote = null;
        return;
      }
      cur.yes = cur.yes.filter((s) => s !== mySeat);
      if (!cur.yes.length) this.file.vote = null;
      return;
    }
    const chosen = (this.file.chosen ??= {});
    if (t === "SIT" || t === "STAND") {
      if (this.file.stage === "game" && !over) fail("ALREADY_STARTED");
      if (t === "STAND") {
        delete chosen[me.playerId];
        return;
      }
      const seat = Math.trunc(Number(action.seat));
      if (!(seat >= 0 && seat < this.file.players.length)) fail("KB_BAD_SEAT");
      const taken = Object.entries(chosen).find(([id, x]) => x === seat && id !== me.playerId);
      if (taken) fail("KB_SEAT_TAKEN");
      chosen[me.playerId] = seat;
      return;
    }
    if (me.playerId !== this.hostId()) fail("HOST_ONLY");
    if (t !== "START" && this.file.stage === "game" && !over) fail("ALREADY_STARTED");
    if (t === "SET_MODE") {
      if (action.mode !== "solo" && action.mode !== "team") fail("BAD_ACTION");
      if (action.mode === "team" && this.file.players.some(p => p.bot)) fail("KB_BOTS_SOLO");
      this.file.mode = action.mode;
    } else if (t === "SET_SECONDS") {
      if (![0, 30, 60].includes(action.seconds)) fail("BAD_ACTION");
      this.file.seconds = action.seconds;
    } else if (t === "SHUFFLE") {
      if (this.file.stage === "game" && !over) fail("ALREADY_STARTED");
      const ids = this.file.players.map((p) => p.playerId);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      this.file.chosen = Object.fromEntries(ids.map((id, i) => [id, i]));
    } else if (t === "ADD_BOT") {
      if (this.file.mode !== "solo") fail("KB_BOTS_SOLO");
      if (this.file.players.length >= 5) fail("KB_SOLO_COUNT");
      if (action.level !== "easy" && action.level !== "normal") fail("BAD_ACTION");
      let n = 1;
      while (this.file.players.some(p => p.name === "人机" + n)) n++;
      this.file.players.push({ playerId: "bot:" + randomBytes(8).toString("hex"), name: "人机" + n, bot: action.level });
    } else if (t === "KICK" || t === "REMOVE_BOT") {
      if (t === "REMOVE_BOT" && !this.file.players.some(p => p.playerId === action.playerId && p.bot)) fail("BAD_ACTION");
      if (action.playerId === me.playerId) fail("BAD_ACTION");
      this.file.players = this.file.players.filter((p) => p.playerId !== action.playerId);
      delete chosen[action.playerId];
      for (const [id, x] of Object.entries(chosen)) if (x >= this.file.players.length) delete chosen[id];
    } else if (t === "REOPEN") {
      // Only a completed match can go back to its original room for the next match.
      if (!over || action.round !== this.file.round) fail("REOPEN_STALE");
      this.file.stage = "lobby";
      this.file.lineup = [];
      this.file.commands = [];
      this.file.vote = null;
      this.file.kicked = [];
      this.state = null;
      this.file.hostId = this.hostId();
    } else if (t === "START") {
      if (this.file.stage === "game" && !over) fail("ALREADY_STARTED");
      const n = this.file.players.length;
      if (this.file.mode === "solo" && (n < 2 || n > 5)) fail("KB_SOLO_COUNT");
      if (this.file.mode === "team" && ![4, 6, 8].includes(n)) fail("KB_TEAM_COUNT");
      const ids = this.file.players.map((p) => p.playerId);
      this.file.lineup = seatLineup(ids, chosen);
      this.file.seed = randomInt(2 ** 31);
      this.file.startedAt = at;
      this.file.commands = [];
      this.file.vote = null;
      this.file.kicked = [];
      this.file.round += 1;
      this.file.stage = "game";
      this.state = this.create();
    } else fail("BAD_ACTION");
  }
  private nextSeq(actor: number | "server") {
    return (this.state!.seq[String(actor)] ?? 0) + 1;
  }
  apply(token: string, cmd: KBClientCommand, at = Date.now()) {
    const me = this.me(token).playerId;
    const s = this.state ?? fail("NOT_STARTED");
    if (cmd?.type !== "PLAY" || !Array.isArray(cmd.cardIds)) fail("BAD_ACTION");
    if (cmd.version !== this.file.commands.length) fail("KB_STALE");
    const seat = this.file.lineup.indexOf(me);
    if (seat < 0) fail("NOT_SEATED");
    this.commit({ type: "PLAY", actor: seat, seq: this.nextSeq(seat), now: at, cardIds: cmd.cardIds.map(String) });
    void s;
  }
  botDelay(at = Date.now()) {
    const s = this.state;
    if (!s || s.phase !== "PLAY") return null;
    if (!this.connections.size && this.hostSeat() >= 0) return null;
    let delay: number | null = null;
    const id = this.file.lineup[s.turn];
    const player = this.file.players.find(p => p.playerId === id);
    if (player?.bot) delay = 800 + randomInt(801);
    else if (player && this.file.players.some(p => p.bot) && this.awaySince.has(id) && [...this.connections.values()].some(n => n > 0)) {
      delay = Math.max(0, this.awaySince.get(id)! + 25_000 - at) + 800 + randomInt(801);
    }
    if (this.file.vote) {
      const vw = Math.max(50, this.file.vote.expiresAt - at + 50);
      if (delay === null || vw < delay) delay = vw;
    }
    return delay;
  }
  botTick(at = Date.now()) {
    const expired = this.pruneVote(at);
    const s = this.state;
    if (!s || s.phase !== "PLAY" || (s.deadline !== null && at >= s.deadline)) return expired;
    const id = this.file.lineup[s.turn];
    const player = this.file.players.find(p => p.playerId === id);
    if (!player) return expired;
    const away = this.awaySince.get(id);
    const auto = this.file.players.some(p => p.bot) && away !== undefined &&
      (this.connections.get(id) ?? 0) === 0 && at >= away + 25_000;
    if (!player.bot && !auto) return expired;
    const cardIds = chooseKaribaPlay(karibaBotView(s, s.turn), player.bot ?? "normal", Math.random);
    this.commit({ type: "PLAY", actor: s.turn, seq: this.nextSeq(s.turn), now: at, cardIds });
    return true;
  }
  tick(at = Date.now()) {
    const s = this.state;
    if (!s || s.phase === "FINISHED" || s.deadline === null || at < s.deadline) return false;
    this.commit({ type: "TIMEOUT", actor: "server", seq: this.nextSeq("server"), now: at });
    return true;
  }
  private commit(cmd: Command) {
    this.state = reduceKB(this.state!, cmd);
    this.file.commands.push(cmd);
  }
  snapshot(who: string | null, now = Date.now(), rawToken?: string | null): KBRoomSnapshot {
    this.pruneVote(now);
    const me = who && this.file.players.some((p) => p.playerId === who) ? who : null;
    const isKicked = !me && !!rawToken && this.file.stage === "game" && this.state?.phase !== "FINISHED" && !!this.file.kicked?.includes(rawToken);
    const seat = me ? this.file.lineup.indexOf(me) : -1;
    const hostId = this.hostId();
    return {
      code: this.code,
      stage: this.file.stage,
      players: this.file.players.map((p) => ({
        playerId: p.playerId,
        name: p.name,
        connected: !!p.bot || (this.connections.get(p.playerId) ?? 0) > 0,
        ...(p.bot ? { bot: p.bot } : {}),
        ...(this.file.players.some(q => q.bot) &&
          now >= (this.awaySince.get(p.playerId) ?? Infinity) + 25_000 ? { auto: true } : {}),
        host: p.playerId === hostId,
      })),
      mySeat: isKicked ? null : me,
      seats: this.file.lineup,
      chosen: Object.fromEntries(
        Object.entries(this.file.chosen ?? {}).filter(([id, x]) => x < this.file.players.length && this.file.players.some((p) => p.playerId === id)),
      ),
      mode: this.file.mode,
      seconds: this.file.seconds,
      version: this.file.commands.length,
      serverNow: now,
      round: this.file.round,
      view: isKicked ? null : (this.state ? viewForKB(this.state, this.file.stage === "game" ? seat : -1) : null),
      vote: isKicked ? null : (this.file.vote ?? null),
      ...(isKicked ? { kicked: true } : {}),
    };
  }
}

export class KBRoomStore {
  rooms = new Map<string, KBRoom>();
  touched = new Map<string, number>();
  constructor(private dir: string) {
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      try {
        const room = new KBRoom(JSON.parse(readFileSync(join(dir, f), "utf8")));
        this.rooms.set(room.code, room);
        this.touched.set(room.code, statSync(join(dir, f)).mtimeMs);
      } catch (e) {
        console.warn("跳过无法恢复的卡里巴湖房间", f, e instanceof Error ? e.message : e);
      }
    }
  }
  create(): KBRoom {
    let code: string;
    do code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
    while (this.rooms.has(code));
    const room = new KBRoom({
      game: "kariba", code, createdAt: new Date().toISOString(), stage: "lobby", hostId: null,
      players: [], mode: "solo", seconds: 30, round: 0, seed: 0, startedAt: 0, lineup: [], commands: [],
    });
    this.rooms.set(code, room);
    this.save(room);
    return room;
  }
  save(room: KBRoom) {
    this.touched.set(room.code, Date.now());
    const target = join(this.dir, room.code + ".json");
    writeFileSync(target + ".tmp", JSON.stringify(room.file));
    renameSync(target + ".tmp", target);
  }
  prune(maxIdleMs: number, busy: (code: string) => boolean, now = Date.now()) {
    let n = 0;
    for (const code of [...this.rooms.keys()]) {
      if (busy(code) || now - (this.touched.get(code) ?? now) < maxIdleMs) continue;
      const room = this.rooms.get(code)!;
      if (room.timer) clearTimeout(room.timer);
      this.rooms.delete(code);
      this.touched.delete(code);
      rmSync(join(this.dir, code + ".json"), { force: true });
      n++;
    }
    return n;
  }
}

export function kbErrorText(e: unknown): { error: string; code: string } {
  const code = e instanceof Error ? e.message : "ERROR";
  const map: Record<string, string> = {
    REOPEN_STALE: "只能在整场结束后回房间调整设置。",
    PARTY_REOPEN: "请使用派对房的「同一批人再来」。",
    NO_ROOM: "房间不存在，请检查房间号。",
    NOT_SEATED: "请先加入房间。",
    ROOM_FULL: `房间已满（最多 ${MAX_PLAYERS} 人）。`,
    ALREADY_STARTED: "游戏已经开始了。",
    HOST_ONLY: "只有房主可以这样做。",
    NOT_STARTED: "游戏还没开始。",
    NAME_REQUIRED: "请填写昵称。",
    KB_BOTS_SOLO: "人机目前仅支持个人战，请先移除人机。",
    KB_SOLO_COUNT: "个人战需要 2–5 人。",
    KB_TEAM_COUNT: "组队需要 4、6 或 8 人（两人一队）。",
    KB_STALE: "画面已更新，请再选一次。",
    KB_SEAT_TAKEN: "这个座位已经有人了。",
    KB_BAD_SEAT: "座位无效。",
    TOO_MANY_ROOMS: "服务器上的房间太多了，请稍后再试。",
    BAD_ACTION: "操作无效。",
    VOTE_BUSY: "现在已经有投票在进行中。",
  };
  // 引擎的报错本身就是中文原因，直接给用户
  return { code, error: map[code] ?? code };
}

const sockRoom = (code: string) => "kb:" + code;

export function attachKariba(io: Server, dataDir: string, opts: { maxRooms: number; idleMs: number }) {
  const store = new KBRoomStore(dataDir);
  const busy = (code: string) => (io.sockets.adapter.rooms.get(sockRoom(code))?.size ?? 0) > 0;
  setInterval(() => {
    const n = store.prune(opts.idleMs, busy);
    if (n) console.log(`清理闲置卡里巴湖房间 ${n} 个`);
  }, 30 * 60_000).unref();

  const lifecycle = tokenRoomLifecycle(io, "kb", store.rooms, dataDir, sockRoom, {
    seatSession: true,
    hostId: (room) => room.hostId(),
    save: room => store.save(room),
    remove: room => {
      rmSync(join(dataDir, room.code + ".json"), { force: true });
      store.touched.delete(room.code);
      if (room.timer) clearTimeout(room.timer);
    },
  });
  const broadcast = (room: KBRoom) => {
    lifecycle.refresh(room);
    const now = Date.now();
    for (const id of io.sockets.adapter.rooms.get(sockRoom(room.code)) ?? []) {
      const sock = io.sockets.sockets.get(id);
      if (sock) {
        const tok: string | null = sock.data.kbToken ?? null;
        const seat = tok ? room.idByToken(tok) : (sock.data.kbSeat ?? null);
        sock.emit(KB_EVENTS.update, room.snapshot(seat, now, tok));
      }
    }
  };
  const schedule = (room: KBRoom) => {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    const s = room.state;
    if (!s || s.phase === "FINISHED") return;
    const now = Date.now();
    const timeout = s.deadline === null ? Infinity : Math.max(0, s.deadline - now) + 50;
    const delay = Math.min(timeout, room.botDelay(now) ?? Infinity);
    if (!Number.isFinite(delay)) return;
    const version = room.file.commands.length;
    const round = room.file.round;
    room.timer = setTimeout(() => {
      room.timer = null;
      try {
        if (room.file.round === round && room.file.commands.length === version && (room.tick() || room.botTick())) {
          store.save(room);
          broadcast(room);
        }
      } catch (e) {
        console.warn("卡里巴湖计时出错", room.code, e instanceof Error ? e.message : e);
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
      const room: KBRoom | undefined = socket.data.kbRoom;
      const seat: string | null = socket.data.kbSeat ?? null;
      if (room && seat) {
        room.connections.set(seat, Math.max(0, (room.connections.get(seat) ?? 1) - 1));
        if (!room.connections.get(seat)) room.awaySince.set(seat, Date.now());
        schedule(room);
        broadcast(room);
      }
    };
    const attach = (room: KBRoom, seat: string | null) => {
      if (socket.data.kbRoom && socket.data.kbRoom !== room) {
        leave();
        socket.leave(sockRoom(socket.data.kbRoom.code));
        socket.data.kbSeat = null;
      }
      if (seat && socket.data.kbSeat !== seat) room.connections.set(seat, (room.connections.get(seat) ?? 0) + 1);
      if (seat) room.awaySince.delete(seat);
      schedule(room);
      socket.data.kbRoom = room;
      socket.data.kbSeat = seat;
      socket.join(sockRoom(room.code));
    };
    const guarded =
      <T>(fn: (req: any) => T) =>
      (req: unknown, ack: (a: Ack<any>) => void) => {
        if (typeof ack !== "function") return;
        try {
          ack({ ok: true, ...(fn(req) as object) });
        } catch (e) {
          ack({ ok: false, ...kbErrorText(e) });
        }
      };
    socket.on(KB_EVENTS.create, guarded(() => {
      if (store.rooms.size >= opts.maxRooms) {
        store.prune(opts.idleMs, busy);
        if (store.rooms.size >= opts.maxRooms) fail("TOO_MANY_ROOMS");
      }
      return { code: store.create().code };
    }));
    lifecycle.attach(socket, broadcast);
    socket.on(KB_EVENTS.join, guarded((req: { code: string; token?: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const me = room.idByToken(req.token);
      socket.data.kbToken = req.token ?? null;
      attach(room, me);
      const snap = room.snapshot(me, Date.now(), req.token);
      broadcast(room);
      return { snapshot: snap, replaced: !!req.token && !me && !snap.kicked };
    }));
    socket.on(KB_EVENTS.claim, guarded((req: { code: string; name: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(room).request(name, socket)) return { pending: true };
      const token = room.claim(name);
      store.save(room);
      socket.data.kbToken = token;
      attach(room, room.idByToken(token));
      broadcast(room);
      return { token };
    }));
    socket.on(KB_EVENTS.lobby, guarded((req: { code: string; token: string; action: KBLobbyAction }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      if (req.action?.type === "REOPEN" && partyOwnsRoom(io, "kb", room.code)) fail("PARTY_REOPEN");
      room.lobby(req.token, req.action);
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    socket.on(KB_EVENTS.command, guarded((req: { code: string; token: string; command: KBClientCommand }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const at = Date.now();
      if (room.tick(at)) {
        store.save(room);
        broadcast(room);
        fail("KB_STALE");
      }
      room.apply(req.token, req.command, at);
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    socket.on("disconnect", leave);
  });
  return store;
}
