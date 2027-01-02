import { cutName } from "./name.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { reserveRoomSlot, RoomCapacityError, type RoomCapacity } from "./room-capacity.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import {
  DEFAULT_RULES, type UNRules, normalizeRules, rng,
  MAX_PLAYERS, MIN_PLAYERS, createUN, reduceUN, viewForUN,
  type Command, type UNState,
} from "../../../packages/uno/src/index.ts";
import { botMove } from "../../../packages/uno/src/bot.ts";
import { UN_EMOTES, UN_EVENTS, type UNClientCommand, type UNLobbyAction, type UNRoomSnapshot } from "../../../packages/shared/src/un-protocol.ts";
import type { Ack } from "../../../packages/shared/src/protocol.ts";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const UN_MAX_PLAYERS = MAX_PLAYERS;
/** 断线多久后由人机代打 */
const AWAY_MS = 25_000;
const PLAYER_COMMANDS = ["PLAY", "DRAW", "PASS", "CHALLENGE", "PICK", "UNO", "CATCH", "READY"];
/** 不看版本号的操作：喊 UNO、抓人、抢出、挂机投票都是大家同时抢的 */
const RACE_COMMANDS = ["UNO", "CATCH", "TAKEOVER", "VOTE_KICK", "VOTE_NO"];
const VOTE_MS = 60_000;

interface UNPlayerFile { playerId: string; token?: string; name: string; bot?: boolean }
/** 存档：创建参数 + 命令列表，重启后确定性重放恢复 */
export interface UNRoomFile {
  game: "uno";
  code: string;
  createdAt: string;
  stage: "lobby" | "game";
  hostId: string | null;
  /** Present only for UNO child rooms with an assigned Party host. */
  partyHostId?: string;
  players: UNPlayerFile[];
  match: number;
  seed: number;
  lineup: string[];
  start: number;
  /** 本房间赢过几场（playerId → 次数） */
  wins: Record<string, number>;
  rules: UNRules;
  /** 本场开局时定下的设置（重放用） */
  gameRules?: UNRules;
  scored: boolean;
  commands: Command[];
  /** 挂机投票：target 座位号、by 发起人座位号、yes 已同意的玩家 playerId、endsAt 截止时间 */
  vote?: { target: number; by: number; yes: string[]; endsAt: number } | null;
  /** 已被移出本局的入座凭证，用来告诉他「你已被移出」 */
  kicked?: string[];
}

const fail = (code: string): never => { throw new Error(code); };

/** 上一步动作的演出要多占多少毫秒（对应前端 un/director.ts） */
function showTime(s: UNState) {
  let ms = 0;
  for (const e of [...s.log].reverse()) {
    if (e.t === "finish") ms += 1200;
    else if (e.t === "out") ms += 900;
    else if (e.t === "flip") ms += 800;
    else if (e.t === "challenge") ms += 900;
    else if (e.t === "swap" || e.t === "rotate") ms += 600;
    else if (e.t === "skip" || e.t === "reverse" || e.t === "catch") ms += 350;
    else if (e.t === "roulette" || e.t === "discardAll") ms += 500;
    else if (e.t === "draw" && e.n > 1) ms += Math.min(700, e.n * 80);
    else if (e.t === "play" && e.card.k !== "n") ms += 250;
    if (e.t === "play" || e.t === "pass" || e.t === "challenge" || e.t === "catch" || e.t === "round" || (e.t === "draw" && e.why === "turn")) break;
  }
  return Math.min(ms, 2600);
}

export class UNRoom {
  state: UNState | null = null;
  connections = new Map<string, number>();
  awaySince = new Map<string, number>();
  timer: NodeJS.Timeout | null = null;
  private botRand = rng(randomInt(2 ** 31));
  constructor(public file: UNRoomFile) {
    if (file.stage === "game") {
      let s = this.create();
      for (const c of file.commands) s = reduceUN(s, c);
      this.state = s;
    }
  }
  get code() { return this.file.code; }
  /** 派对子房优先用有真人席位的派对房主；普通房或该席失效时保持原有首位真人算法。 */
  hostId(): string | null {
    const assigned = this.file.partyHostId;
    if (assigned && this.file.players.some(p => p.playerId === assigned && !p.bot)) return assigned;
    const firstHuman = this.file.players.find((p) => !p.bot);
    return firstHuman?.playerId ?? this.file.hostId;
  }
  private takeover(targetSeat: number) {
    const targetId = this.file.lineup[targetSeat];
    const p = this.file.players.find((x) => x.playerId === targetId);
    if (!p || p.bot) throw new Error("BAD_ACTION");
    if (p.token) {
      (this.file.kicked ??= []).push(p.token);
      if (this.file.kicked.length > 40) this.file.kicked.splice(0, this.file.kicked.length - 40);
    }
    p.token = "bot:" + randomBytes(16).toString("hex");
    p.bot = true;
    this.connections.delete(p.playerId);
    this.awaySince.delete(p.playerId);
    this.file.vote = null;
    this.file.hostId = this.hostId();
  }
  private voteNeed(targetSeat: number) {
    const targetId = this.file.lineup[targetSeat];
    const humans = this.file.lineup.filter((id) => {
      if (id === targetId) return false;
      const p = this.file.players.find((x) => x.playerId === id);
      return !!p && !p.bot;
    }).length;
    return Math.max(1, Math.floor(humans / 2) + 1);
  }
  private create() {
    const names = this.file.lineup.map((id) => this.file.players.find((p) => p.playerId === id)?.name ?? "离开的玩家");
    return createUN(names, { seed: this.file.seed, start: this.file.start, rules: this.file.gameRules ?? this.file.rules });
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
    if (this.file.players.length >= UN_MAX_PLAYERS) fail("ROOM_FULL");
    const playerId = "p" + (this.file.players.length + 1) + randomBytes(2).toString("hex");
    const token = randomBytes(18).toString("base64url");
    this.file.players.push({ playerId, token, name: clean });
    this.file.hostId ??= playerId;
    return token;
  }
  lobby(token: string, action: UNLobbyAction) {
    const me = this.me(token);
    if (me.playerId !== this.hostId()) fail("HOST_ONLY");
    const over = this.state?.phase === "FINISHED";
    if (this.file.stage === "game" && !over) fail("ALREADY_STARTED");
    const t = action?.type;
    if (t === "ADD_BOT") {
      if (this.file.players.length >= UN_MAX_PLAYERS) fail("ROOM_FULL");
      let n = 1;
      while (this.file.players.some((p) => p.name === "人机" + n)) n++;
      this.file.players.push({ playerId: "bot:" + randomBytes(8).toString("hex"), name: "人机" + n, bot: true });
    } else if (t === "KICK" || t === "REMOVE_BOT") {
      if (t === "REMOVE_BOT" && !this.file.players.some((p) => p.playerId === action.playerId && p.bot)) fail("BAD_ACTION");
      if (action.playerId === me.playerId) fail("BAD_ACTION");
      this.file.players = this.file.players.filter((p) => p.playerId !== action.playerId);
    } else if (t === "SET_RULES") {
      const r = action.rules ?? {};
      if (r.mode !== undefined && r.mode !== "classic" && r.mode !== "mercy" && r.mode !== "flip") fail("BAD_ACTION");
      for (const k of ["stack", "stackMix", "challenge", "sevenZero", "jumpIn", "drawUntil", "playOut"] as const) if (r[k] !== undefined && typeof r[k] !== "boolean") fail("BAD_ACTION");
      if (r.target !== undefined && ![0, 500, 1000].includes(r.target)) fail("BAD_ACTION");
      this.file.rules = normalizeRules({ ...this.file.rules, ...r });
    } else if (t === "REOPEN") {
      // Only a completed match can go back to its original room for the next match.
      if (!over || action.match !== this.file.match) fail("REOPEN_STALE");
      this.file.stage = "lobby";
      this.file.lineup = [];
      this.file.commands = [];
      this.file.vote = null;
      this.file.kicked = [];
      this.state = null;
      this.file.hostId = this.hostId();
    } else if (t === "START") {
      const n = this.file.players.length;
      if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail("UN_COUNT");
      this.file.lineup = this.file.players.map((p) => p.playerId);
      this.file.start = randomInt(n);
      this.file.seed = randomInt(2 ** 31);
      this.file.gameRules = { ...this.file.rules };
      this.file.commands = [];
      this.file.scored = false;
      this.file.vote = null;
      this.file.kicked = [];
      this.file.match += 1;
      this.file.stage = "game";
      this.state = this.create();
    } else fail("BAD_ACTION");
  }
  apply(token: string, cmd: UNClientCommand, at = Date.now()) {
    const me = this.me(token).playerId;
    if (!this.state) fail("NOT_STARTED");
    if (!cmd || typeof cmd.type !== "string") fail("BAD_ACTION");
    // 抢拍是大家同时抢的，不看版本号；其他操作防重复点击
    const seat = this.file.lineup.indexOf(me);
    if (seat < 0) fail("NOT_SEATED");
    if (cmd.type === "TAKEOVER" || cmd.type === "VOTE_KICK" || cmd.type === "VOTE_NO") {
      if (!this.state || this.state.phase === "FINISHED") fail("只能在对局进行中使用");
      if (this.file.vote && at > this.file.vote.endsAt) this.file.vote = null;
      if (cmd.type === "VOTE_NO") {
        const cur = this.file.vote;
        if (!cur) throw new Error("没有进行中的投票");
        if (cur.by === seat || cur.target === seat) this.file.vote = null;
        else cur.yes = cur.yes.filter((id) => id !== me);
        return;
      }
      const target = cmd.seat;
      const targetId = this.file.lineup[target];
      const targetPlayer = targetId ? this.file.players.find((p) => p.playerId === targetId) : undefined;
      if (!Number.isInteger(target) || !targetPlayer || targetPlayer.bot) fail("这个座位不是真人玩家");
      if (target === seat) fail("不能移出自己");
      if (cmd.type === "TAKEOVER") {
        if (me !== this.hostId()) fail("HOST_ONLY");
        this.takeover(target);
      } else {
        const v = this.file.vote;
        if (!v || v.target !== target) {
          if (v) fail("已经有一个投票在进行");
          this.file.vote = { target, by: seat, yes: [me], endsAt: at + VOTE_MS };
        } else if (!v.yes.includes(me)) {
          v.yes.push(me);
        }
        const cur = this.file.vote!;
        const valid = cur.yes.filter((id) => {
          const idx = this.file.lineup.indexOf(id);
          const p = this.file.players.find((x) => x.playerId === id);
          return idx >= 0 && idx !== cur.target && !!p && !p.bot;
        });
        if (valid.length >= this.voteNeed(cur.target)) this.takeover(cur.target);
      }
      return;
    }
    const race = RACE_COMMANDS.includes(cmd.type) || (cmd.type === "PLAY" && seat !== this.state!.turn);
    if (!race && cmd.version !== this.file.commands.length) fail("UN_STALE");
    const { version: _v, ...body } = cmd;
    void _v;
    if (!PLAYER_COMMANDS.includes(body.type)) fail("BAD_ACTION");
    void at;
    this.commit({ ...(body as object), actor: seat } as Command);
  }
  private isAway(id: string, at: number) {
    const since = this.awaySince.get(id);
    return (this.connections.get(id) ?? 0) === 0 && since !== undefined && at >= since + AWAY_MS;
  }
  private isBot(seat: number) {
    const p = this.file.players.find((x) => x.playerId === this.file.lineup[seat]);
    return !p || !!p.bot;
  }
  /** 人机（或断线代打）的下一步；null 表示在等真人 */
  private autoMove(at: number): Command | null {
    const s = this.state;
    if (!s || s.phase === "FINISHED") return null;
    const auto = (seat: number) => this.isBot(seat) || this.isAway(this.file.lineup[seat], at);
    for (let i = 0; i < s.players.length; i++) {
      if (!auto(i)) continue;
      const c = botMove(s, i, this.botRand);
      if (c) return c;
    }
    return null;
  }
  botDelay(at = Date.now()) {
    const s = this.state;
    if (!s || s.phase === "FINISHED" || !this.connections.size) return null;
    // 有人剩一张没喊 UNO：人机多等一会儿，给真人留出抡锤子的时间
    if (this.autoMove(at)) {
      if (s.phase === "ROUND_END") return 1500;
      if (s.unoWindow !== null) return 2400 + randomInt(800);
      // 等上一步的演出播完再动；真人都打完了只剩人机收尾时走快些
      const human = s.players.some((p, i) => !p.out && p.place === null && !this.file.players.find((x) => x.playerId === this.file.lineup[i])?.bot);
      return Math.round((950 + showTime(s) + randomInt(600)) * (human ? 1 : 0.45));
    }
    let soonest: number | null = null;
    for (const [id, since] of this.awaySince) {
      if (!this.file.lineup.includes(id) || (this.connections.get(id) ?? 0) > 0) continue;
      const wait = since + AWAY_MS - at;
      if (wait > 0 && (soonest === null || wait < soonest)) soonest = wait + 50;
    }
    return soonest;
  }
  botTick(at = Date.now()) {
    const c = this.autoMove(at);
    if (!c) return false;
    this.commit(c);
    return true;
  }
  private commit(cmd: Command) {
    this.state = reduceUN(this.state!, cmd);
    this.file.commands.push(cmd);
    const s = this.state;
    if (s.phase === "FINISHED" && !this.file.scored && s.ranking) {
      this.file.scored = true;
      const id = this.file.lineup[s.ranking[0]];
      this.file.wins[id] = (this.file.wins[id] ?? 0) + 1;
    }
  }
  snapshot(who: string | null, now = Date.now(), rawToken?: string | null): UNRoomSnapshot {
    const me = who && this.file.players.some((p) => p.playerId === who && !p.bot) ? who : null;
    const seat = me ? this.file.lineup.indexOf(me) : -1;
    const curHost = this.hostId();
    return {
      code: this.code,
      stage: this.file.stage,
      players: this.file.players.map((p) => ({
        playerId: p.playerId,
        name: p.name,
        connected: !!p.bot || (this.connections.get(p.playerId) ?? 0) > 0,
        ...(p.bot ? { bot: true } : {}),
        ...(this.isAway(p.playerId, now) && this.file.stage === "game" ? { auto: true } : {}),
        host: p.playerId === curHost,
        wins: this.file.wins[p.playerId] ?? 0,
      })),
      mySeat: me,
      seats: this.file.lineup,
      version: this.file.commands.length,
      serverNow: now,
      match: this.file.match,
      rules: this.file.rules,
      view: me && this.state ? viewForUN(this.state, this.file.stage === "game" ? seat : -1) : null,
      vote: (() => {
        const v = this.file.vote;
        if (!v || now > v.endsAt || !this.state || this.state.phase === "FINISHED") return null;
        const votes = v.yes.filter((id) => {
          const idx = this.file.lineup.indexOf(id);
          const p = this.file.players.find((x) => x.playerId === id);
          return idx >= 0 && idx !== v.target && !!p && !p.bot;
        }).length;
        return { target: v.target, by: v.by, votes, need: this.voteNeed(v.target), mine: !!me && v.yes.includes(me), endsAt: v.endsAt };
      })(),
      ...(!me && this.file.stage === "game" && this.state && typeof rawToken === "string" && this.file.kicked?.includes(rawToken) ? { kicked: true } : {}),
    };
  }
}

export class UNRoomStore {
  onWaitingHostChanged?: (room: UNRoom) => void;
  rooms = new Map<string, UNRoom>();
  touched = new Map<string, number>();
  constructor(private dir: string, private capacity?: RoomCapacity) {
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      try {
        const room = new UNRoom(JSON.parse(readFileSync(join(dir, f), "utf8")));
        this.rooms.set(room.code, room);
        this.touched.set(room.code, statSync(join(dir, f)).mtimeMs);
      } catch (e) {
        console.warn("跳过无法恢复的UNO房间", f, e instanceof Error ? e.message : e);
      }
    }
  }
  create(): UNRoom {
    reserveRoomSlot(this, this.capacity);
    let code: string;
    do code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
    while (this.rooms.has(code));
    const room = new UNRoom({
      game: "uno", code, createdAt: new Date().toISOString(), stage: "lobby", hostId: null, players: [],
      match: 0, seed: 0, lineup: [], start: 0, wins: {}, rules: { ...DEFAULT_RULES }, scored: false, commands: [],
    });
    this.rooms.set(code, room);
    this.save(room);
    return room;
  }
  save(room: UNRoom) {
    this.touched.set(room.code, Date.now());
    const target = join(this.dir, room.code + ".json");
    writeFileSync(target + ".tmp", JSON.stringify(room.file));
    renameSync(target + ".tmp", target);
  }
  syncWaitingHost(code: string, seat: {playerId: string; token: string}) {
    const room = this.rooms.get(code);
    if (!room || room.file.stage !== "lobby" || room.state ||
        !room.file.players.some(p => !p.bot && p.token === seat.token && p.playerId === seat.playerId) ||
        room.file.partyHostId === seat.playerId) return;
    const previous = room.file.partyHostId;
    room.file.partyHostId = seat.playerId;
    try { this.save(room); }
    catch (error) { room.file.partyHostId = previous; throw error; }
    this.onWaitingHostChanged?.(room);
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

export function unErrorText(e: unknown): { error: string; code: string } {
  const code = e instanceof RoomCapacityError ? "TOO_MANY_ROOMS" : e instanceof Error ? e.message : "ERROR";
  const map: Record<string, string> = {
    REOPEN_STALE: "只能在整场结束后回房间调整设置。",
    PARTY_REOPEN: "请使用派对房的「同一批人再来」。",
    NO_ROOM: "房间不存在，请检查房间号。",
    NOT_SEATED: "请先加入房间。",
    ROOM_FULL: `房间已满（最多 ${UN_MAX_PLAYERS} 人）。`,
    ALREADY_STARTED: "游戏已经开始了。",
    HOST_ONLY: "只有房主可以这样做。",
    NOT_STARTED: "游戏还没开始。",
    NAME_REQUIRED: "请填写昵称。",
    UN_STALE: "画面已更新，请再点一次。",
    UN_COUNT: `UNO需要 ${MIN_PLAYERS}–${MAX_PLAYERS} 人。`,
    TOO_MANY_ROOMS: "服务器上的房间太多了，请稍后再试。",
    BAD_ACTION: "操作无效。",
    BAD_EMOTE: "表情无效。",
    EMOTE_FAST: "发太快了。",
  };
  // 引擎的报错本身就是中文原因，直接给用户
  return { code, error: map[code] ?? code };
}

const sockRoom = (code: string) => "un:" + code;

export function attachUno(io: Server, dataDir: string, opts: { maxRooms: number; idleMs: number }) {
  const busy = (code: string) => (io.sockets.adapter.rooms.get(sockRoom(code))?.size ?? 0) > 0 || partyOwnsRoom(io, "un", code);
  const store = new UNRoomStore(dataDir, { ...opts, isProtected: busy });
  setInterval(() => {
    const n = store.prune(opts.idleMs, busy);
    if (n) console.log(`清理闲置UNO房间 ${n} 个`);
  }, 30 * 60_000).unref();

  const lifecycle = tokenRoomLifecycle(io, "un", store.rooms, dataDir, sockRoom, {
    seatSession: true,
    hostId: (room) => room.hostId(),
    save: (room) => store.save(room),
    remove: (room) => {
      rmSync(join(dataDir, room.code + ".json"), { force: true });
      store.touched.delete(room.code);
      if (room.timer) clearTimeout(room.timer);
    },
  });
  const broadcast = (room: UNRoom) => {
    lifecycle.refresh(room);
    const now = Date.now();
    for (const id of io.sockets.adapter.rooms.get(sockRoom(room.code)) ?? []) {
      const sock = io.sockets.sockets.get(id);
      if (!sock) continue;
      const curSeat: string | null = sock.data.unSeat ?? null;
      const validSeat = curSeat && room.file.players.some((p) => p.playerId === curSeat && !p.bot) ? curSeat : null;
      if (curSeat && !validSeat) sock.data.unSeat = null;
      sock.emit(UN_EVENTS.update, room.snapshot(validSeat, now, sock.data.unToken ?? null));
    }
  };
  store.onWaitingHostChanged = broadcast;
  const schedule = (room: UNRoom) => {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    const s = room.state;
    if (!s || s.phase === "FINISHED") return;
    const delay = room.botDelay(Date.now());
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
        console.warn("UNO人机出错", room.code, e instanceof Error ? e.message : e);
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
      const room: UNRoom | undefined = socket.data.unRoom;
      const seat: string | null = socket.data.unSeat ?? null;
      if (room && seat) {
        room.connections.set(seat, Math.max(0, (room.connections.get(seat) ?? 1) - 1));
        if (!room.connections.get(seat)) room.awaySince.set(seat, Date.now());
        schedule(room);
        broadcast(room);
      }
    };
    const attach = (room: UNRoom, seat: string | null) => {
      if (socket.data.unRoom && socket.data.unRoom !== room) {
        leave();
        socket.leave(sockRoom(socket.data.unRoom.code));
        socket.data.unSeat = null;
      }
      if (seat && socket.data.unSeat !== seat) room.connections.set(seat, (room.connections.get(seat) ?? 0) + 1);
      if (seat) room.awaySince.delete(seat);
      socket.data.unRoom = room;
      socket.data.unSeat = seat;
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
          ack({ ok: false, ...unErrorText(e) });
        }
      };
    socket.on(UN_EVENTS.create, guarded(() => ({ code: store.create().code })));
    lifecycle.attach(socket, broadcast);
    socket.on(UN_EVENTS.join, guarded((req: { code: string; token?: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      socket.data.unToken = typeof req.token === "string" ? req.token : null;
      const me = room.idByToken(req.token);
      const validMe = me && room.file.players.some((p) => p.playerId === me && !p.bot) ? me : null;
      if (!validMe && typeof req.token === "string" && room.file.stage === "game" && room.state && room.file.kicked?.includes(req.token)) {
        attach(room, null);
        return { snapshot: room.snapshot(null, Date.now(), req.token), replaced: false };
      }
      attach(room, validMe);
      broadcast(room);
      return { snapshot: room.snapshot(validMe, Date.now(), req.token), replaced: !!req.token && !validMe };
    }));
    socket.on(UN_EVENTS.claim, guarded((req: { code: string; name: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(room).request(name, socket)) return { pending: true };
      const token = room.claim(name);
      if (room.file.stage === "game") { room.file.stage = "lobby"; room.state = null; room.file.vote = null; room.file.kicked = []; }
      store.save(room);
      socket.data.unToken = token;
      attach(room, room.idByToken(token));
      broadcast(room);
      return { token };
    }));
    socket.on(UN_EVENTS.lobby, guarded((req: { code: string; token: string; action: UNLobbyAction }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      if (req.action?.type === "REOPEN" && partyOwnsRoom(io, "un", room.code)) fail("PARTY_REOPEN");
      room.lobby(req.token, req.action);
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    socket.on(UN_EVENTS.command, guarded((req: { code: string; token: string; command: UNClientCommand }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      room.apply(req.token, req.command, Date.now());
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    let lastEmote = 0;
    socket.on(UN_EVENTS.emote, guarded((req: { emoji: string }) => {
      const room: UNRoom | undefined = socket.data.unRoom;
      const seat: string | null = socket.data.unSeat ?? null;
      if (!room || !seat) fail("NOT_SEATED");
      if (!(UN_EMOTES as readonly string[]).includes(String(req?.emoji))) fail("BAD_EMOTE");
      const now = Date.now();
      if (now - lastEmote < 1200) fail("EMOTE_FAST");
      lastEmote = now;
      const name = room!.file.players.find((p) => p.playerId === seat)?.name ?? "";
      io.to(sockRoom(room!.code)).emit(UN_EVENTS.emoted, { name, emoji: req.emoji, at: now });
      return {};
    }));
    socket.on("disconnect", leave);
  });
  return store;
}
