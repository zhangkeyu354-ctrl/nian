import { cutName } from "./name.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import {
  DEFAULT_RULES, type CBRules, normalizeRules, snapGate, rng,
  MAX_PLAYERS, MIN_PLAYERS, createCB, reduceCB, viewForCB,
  type Command, type CBState,
} from "../../../packages/cabo/src/index.ts";
import { botMove } from "../../../packages/cabo/src/bot.ts";
import { CB_EMOTES, CB_EVENTS, type CBClientCommand, type CBLobbyAction, type CBRoomSnapshot, type CBVoteState } from "../../../packages/shared/src/cb-protocol.ts";
import type { Ack } from "../../../packages/shared/src/protocol.ts";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CB_MAX_PLAYERS = MAX_PLAYERS;
/** 断线多久后由人机代打 */
const AWAY_MS = 25_000;
const PLAYER_COMMANDS = ["LOOK", "READY", "DRAW", "TAKE", "CALL", "REPLACE", "DISCARD", "PEEK", "SPY", "SWAP", "SKIP", "DONE", "SNAP"];

interface CBPlayerFile { playerId: string; token?: string; name: string; bot?: boolean }
/** 存档：创建参数 + 命令列表，重启后确定性重放恢复 */
export interface CBRoomFile {
  game: "cabo";
  code: string;
  createdAt: string;
  stage: "lobby" | "game";
  hostId: string | null;
  players: CBPlayerFile[];
  match: number;
  seed: number;
  lineup: string[];
  start: number;
  /** 本房间赢过几场（playerId → 次数） */
  wins: Record<string, number>;
  rules: CBRules;
  /** 本场开局时定下的设置（重放用） */
  gameRules?: CBRules;
  scored: boolean;
  commands: Command[];
  vote?: CBVoteState | null;
  kicked?: string[];
  formerKicked?: string[];
}

const VOTE_MS = 60_000;

const fail = (code: string): never => { throw new Error(code); };

export class CBRoom {
  state: CBState | null = null;
  connections = new Map<string, number>();
  awaySince = new Map<string, number>();
  timer: NodeJS.Timeout | null = null;
  private botRand = rng(randomInt(2 ** 31));
  constructor(public file: CBRoomFile) {
    if (file.stage === "game") {
      let s = this.create();
      for (const c of file.commands) s = reduceCB(s, c);
      this.state = s;
    }
  }
  get code() { return this.file.code; }
  private create() {
    const names = this.file.lineup.map((id) => this.file.players.find((p) => p.playerId === id)?.name ?? "离开的玩家");
    return createCB(names, { seed: this.file.seed, start: this.file.start, rules: this.file.gameRules ?? this.file.rules });
  }
  me(token: string) {
    return (token ? this.file.players.find((x) => x.token === token) : undefined) ?? fail("NOT_SEATED");
  }
  idByToken(token: string | null | undefined) {
    return token ? (this.file.players.find((p) => p.token === token)?.playerId ?? null) : null;
  }
  hostId(): string | null {
    if (this.file.stage === "game" && this.file.lineup.length) {
      for (const id of this.file.lineup) {
        const p = this.file.players.find((x) => x.playerId === id);
        if (p && !p.bot) return p.playerId;
      }
    }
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
    p.bot = true;
    p.token = "bot:" + randomBytes(16).toString("hex");
    this.connections.delete(p.playerId);
    this.awaySince.delete(p.playerId);
    this.file.vote = null;
    this.file.hostId = this.hostId();
  }
  hasTakenOverToken(token: string): boolean {
    return !!(this.file.kicked?.includes(token) || this.file.formerKicked?.includes(token));
  }
  claim(name: string) {
    const clean = [...name.trim()].slice(0, 12).join("");
    if (!clean) fail("NAME_REQUIRED");
    if (this.file.stage === "game" && this.state?.phase !== "FINISHED") fail("ALREADY_STARTED");
    if (this.file.players.length >= CB_MAX_PLAYERS) fail("ROOM_FULL");
    const playerId = "p" + (this.file.players.length + 1) + randomBytes(2).toString("hex");
    const token = randomBytes(18).toString("base64url");
    this.file.players.push({ playerId, token, name: clean });
    this.file.hostId = this.hostId();
    return token;
  }
  lobby(token: string, action: CBLobbyAction, now = Date.now()) {
    const me = this.me(token);
    const t = action?.type;
    const over = this.state?.phase === "FINISHED";
    if (t === "TAKEOVER" || t === "VOTE_KICK" || t === "VOTE_NO") {
      if (this.file.stage !== "game" || !this.state || over) fail("NOT_STARTED");
      this.pruneVote(now);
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
          this.file.vote = { target, by: mySeat, yes: [mySeat], need, expiresAt: now + VOTE_MS };
          return;
        }
        if (!cur.yes.includes(mySeat)) cur.yes.push(mySeat);
        if (cur.yes.length >= cur.need) this.takeover(target);
        return;
      }
      // VOTE_NO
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
    if (me.playerId !== this.hostId()) fail("HOST_ONLY");
    if (this.file.stage === "game" && !over) fail("ALREADY_STARTED");
    if (t === "ADD_BOT") {
      if (this.file.players.length >= CB_MAX_PLAYERS) fail("ROOM_FULL");
      let n = 1;
      while (this.file.players.some((p) => p.name === "人机" + n)) n++;
      this.file.players.push({ playerId: "bot:" + randomBytes(8).toString("hex"), name: "人机" + n, bot: true });
    } else if (t === "KICK" || t === "REMOVE_BOT") {
      if (t === "REMOVE_BOT" && !this.file.players.some((p) => p.playerId === action.playerId && p.bot)) fail("BAD_ACTION");
      if (action.playerId === me.playerId) fail("BAD_ACTION");
      this.file.players = this.file.players.filter((p) => p.playerId !== action.playerId);
      if (t === "REMOVE_BOT" && over) {
        // Reopen the same room without trying to rebuild a finished lineup with a missing seat.
        this.file.stage = "lobby";
        this.file.lineup = [];
        this.file.commands = [];
        this.file.vote = null;
        this.state = null;
        this.file.hostId = this.hostId();
      }
    } else if (t === "SET_RULES") {
      const r = action.rules ?? {};
      for (const k of ["expert", "snap", "swapAny", "six"] as const) if (r[k] !== undefined && typeof r[k] !== "boolean") fail("BAD_ACTION");
      if (r.target !== undefined && r.target !== 100 && r.target !== 50) fail("BAD_ACTION");
      for (const k of ["tieLoses", "lockCaller", "snapOthers", "snapTwo"] as const) if (r[k] !== undefined && typeof r[k] !== "boolean") fail("BAD_ACTION");
      if (r.rounds !== undefined && r.rounds !== 0 && r.rounds !== 4) fail("BAD_ACTION");
      if (r.penalty !== undefined && ![5, 10, 20, 25].includes(r.penalty)) fail("BAD_ACTION");
      this.file.rules = normalizeRules({ ...this.file.rules, ...r });
    } else if (t === "REOPEN") {
      // Only a completed match can go back to its original room for the next match.
      if (!over || action.match !== this.file.match) fail("REOPEN_STALE");
      this.file.stage = "lobby";
      this.file.lineup = [];
      this.file.commands = [];
      this.file.vote = null;
      this.file.formerKicked = [...new Set([...(this.file.formerKicked ?? []), ...(this.file.kicked ?? [])])].slice(-40);
      this.file.kicked = [];
      this.state = null;
      this.file.hostId = this.hostId();
    } else if (t === "START") {
      const n = this.file.players.length;
      if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail("CB_COUNT");
      this.file.lineup = this.file.players.map((p) => p.playerId);
      this.file.start = randomInt(n);
      this.file.seed = randomInt(2 ** 31);
      this.file.gameRules = { ...this.file.rules };
      this.file.commands = [];
      this.file.scored = false;
      this.file.vote = null;
      this.file.formerKicked = [...new Set([...(this.file.formerKicked ?? []), ...(this.file.kicked ?? [])])].slice(-40);
      this.file.kicked = [];
      this.file.match += 1;
      this.file.stage = "game";
      this.state = this.create();
    } else fail("BAD_ACTION");
  }
  apply(token: string, cmd: CBClientCommand, at = Date.now()) {
    const me = this.me(token).playerId;
    if (!this.state) fail("NOT_STARTED");
    if (!cmd || typeof cmd.type !== "string") fail("BAD_ACTION");
    // 抢拍是大家同时抢的，不看版本号；其他操作防重复点击
    if (cmd.type !== "SNAP" && cmd.version !== this.file.commands.length) fail("CB_STALE");
    const seat = this.file.lineup.indexOf(me);
    if (seat < 0) fail("NOT_SEATED");
    const { version: _v, ...body } = cmd;
    void _v;
    if (!PLAYER_COMMANDS.includes(body.type)) fail("BAD_ACTION");
    this.commit({ ...(body as object), actor: seat, now: at } as Command);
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
    // 抢拍时间内，轮到的人还不能行动
    if (s.phase === "TURN" && at < snapGate(s)) return null;
    for (let i = 0; i < s.players.length; i++) {
      if (!auto(i)) continue;
      const c = botMove(s, i, this.botRand);
      if (c) return { ...c, now: at } as Command;
    }
    return null;
  }
  botDelay(at = Date.now()) {
    const s = this.state;
    if (!s || s.phase === "FINISHED") return null;
    if (!this.connections.size && this.hostSeat() >= 0) return null;
    const gate = s.phase === "TURN" ? snapGate(s) - at : 0;
    if (gate > 0) return gate + 30;
    // 等桌上的动画演完再走下一步：喊 Cabo 的大浪、交换、亮错牌都要留时间看清
    if (this.autoMove(at)) {
      const e = s.log.at(-1);
      const show = s.phase === "LOOK" || s.phase === "ROUND_END" ? 0 : e?.t === "call" ? 2100 : e?.t === "swap" || ((e?.t === "replace" || e?.t === "snap") && !e.ok) ? 1000 : e?.t === "discard" && e.power ? 500 : 0;
      return 1000 + show + randomInt(500);
    }
    let soonest: number | null = null;
    for (const [id, since] of this.awaySince) {
      if (!this.file.lineup.includes(id) || (this.connections.get(id) ?? 0) > 0) continue;
      const wait = since + AWAY_MS - at;
      if (wait > 0 && (soonest === null || wait < soonest)) soonest = wait + 50;
    }
    if (this.file.vote) {
      const vw = Math.max(50, this.file.vote.expiresAt - at + 50);
      if (soonest === null || vw < soonest) soonest = vw;
    }
    return soonest;
  }
  botTick(at = Date.now()) {
    const expired = this.pruneVote(at);
    const c = this.autoMove(at);
    if (!c) return expired;
    this.commit(c);
    return true;
  }
  private commit(cmd: Command) {
    this.state = reduceCB(this.state!, cmd);
    this.file.commands.push(cmd);
    const s = this.state;
    if (s.phase === "FINISHED" && !this.file.scored && s.ranking) {
      this.file.scored = true;
      const best = s.players[s.ranking[0]].total;
      for (const i of s.ranking) if (s.players[i].total === best) {
        const id = this.file.lineup[i];
        this.file.wins[id] = (this.file.wins[id] ?? 0) + 1;
      }
    }
  }
  snapshot(who: string | null, now = Date.now(), rawToken?: string | null): CBRoomSnapshot {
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
        ...(p.bot ? { bot: true } : {}),
        ...(this.isAway(p.playerId, now) && this.file.stage === "game" ? { auto: true } : {}),
        host: p.playerId === hostId,
        wins: this.file.wins[p.playerId] ?? 0,
      })),
      mySeat: isKicked ? null : me,
      seats: this.file.lineup,
      version: this.file.commands.length,
      serverNow: now,
      match: this.file.match,
      rules: this.file.rules,
      view: isKicked ? null : (this.state ? viewForCB(this.state, this.file.stage === "game" ? seat : -1) : null),
      vote: isKicked ? null : (this.file.vote ?? null),
      ...(isKicked ? { kicked: true } : {}),
    };
  }
}

export class CBRoomStore {
  rooms = new Map<string, CBRoom>();
  touched = new Map<string, number>();
  constructor(private dir: string) {
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      try {
        const room = new CBRoom(JSON.parse(readFileSync(join(dir, f), "utf8")));
        this.rooms.set(room.code, room);
        this.touched.set(room.code, statSync(join(dir, f)).mtimeMs);
      } catch (e) {
        console.warn("跳过无法恢复的卡波房间", f, e instanceof Error ? e.message : e);
      }
    }
  }
  create(): CBRoom {
    let code: string;
    do code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
    while (this.rooms.has(code));
    const room = new CBRoom({
      game: "cabo", code, createdAt: new Date().toISOString(), stage: "lobby", hostId: null, players: [],
      match: 0, seed: 0, lineup: [], start: 0, wins: {}, rules: { ...DEFAULT_RULES }, scored: false, commands: [],
    });
    this.rooms.set(code, room);
    this.save(room);
    return room;
  }
  save(room: CBRoom) {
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

export function cbErrorText(e: unknown): { error: string; code: string } {
  const code = e instanceof Error ? e.message : "ERROR";
  const map: Record<string, string> = {
    REOPEN_STALE: "只能在整场结束后回房间调整设置。",
    PARTY_REOPEN: "请使用派对房的「同一批人再来」。",
    NO_ROOM: "房间不存在，请检查房间号。",
    NOT_SEATED: "请先加入房间。",
    ROOM_FULL: `房间已满（最多 ${CB_MAX_PLAYERS} 人）。`,
    ALREADY_STARTED: "游戏已经开始了。",
    HOST_ONLY: "只有房主可以这样做。",
    NOT_STARTED: "游戏还没开始。",
    NAME_REQUIRED: "请填写昵称。",
    CB_STALE: "画面已更新，请再点一次。",
    CB_COUNT: `卡波需要 ${MIN_PLAYERS}–${MAX_PLAYERS} 人。`,
    TOO_MANY_ROOMS: "服务器上的房间太多了，请稍后再试。",
    BAD_ACTION: "操作无效。",
    BAD_EMOTE: "表情无效。",
    EMOTE_FAST: "发太快了。",
    VOTE_BUSY: "现在已经有投票在进行中。",
  };
  // 引擎的报错本身就是中文原因，直接给用户
  return { code, error: map[code] ?? code };
}

const sockRoom = (code: string) => "cb:" + code;

export function attachCabo(io: Server, dataDir: string, opts: { maxRooms: number; idleMs: number }) {
  const store = new CBRoomStore(dataDir);
  const busy = (code: string) => (io.sockets.adapter.rooms.get(sockRoom(code))?.size ?? 0) > 0;
  setInterval(() => {
    const n = store.prune(opts.idleMs, busy);
    if (n) console.log(`清理闲置卡波房间 ${n} 个`);
  }, 30 * 60_000).unref();

  const lifecycle = tokenRoomLifecycle(io, "cb", store.rooms, dataDir, sockRoom, {
    seatSession: true,
    hostId: (room) => room.hostId(),
    save: (room) => store.save(room),
    remove: (room) => {
      rmSync(join(dataDir, room.code + ".json"), { force: true });
      store.touched.delete(room.code);
      if (room.timer) clearTimeout(room.timer);
    },
  });
  const broadcast = (room: CBRoom) => {
    lifecycle.refresh(room);
    const now = Date.now();
    for (const id of io.sockets.adapter.rooms.get(sockRoom(room.code)) ?? []) {
      const sock = io.sockets.sockets.get(id);
      if (sock) {
        const tok: string | null = sock.data.cbToken ?? null;
        const seat = tok ? room.idByToken(tok) : (sock.data.cbSeat ?? null);
        sock.emit(CB_EVENTS.update, room.snapshot(seat, now, tok));
      }
    }
  };
  const schedule = (room: CBRoom) => {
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
        console.warn("卡波人机出错", room.code, e instanceof Error ? e.message : e);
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
      const room: CBRoom | undefined = socket.data.cbRoom;
      const seat: string | null = socket.data.cbSeat ?? null;
      if (room && seat) {
        room.connections.set(seat, Math.max(0, (room.connections.get(seat) ?? 1) - 1));
        if (!room.connections.get(seat)) room.awaySince.set(seat, Date.now());
        schedule(room);
        broadcast(room);
      }
    };
    const attach = (room: CBRoom, seat: string | null) => {
      if (socket.data.cbRoom && socket.data.cbRoom !== room) {
        leave();
        socket.leave(sockRoom(socket.data.cbRoom.code));
        socket.data.cbSeat = null;
      }
      if (seat && socket.data.cbSeat !== seat) room.connections.set(seat, (room.connections.get(seat) ?? 0) + 1);
      if (seat) room.awaySince.delete(seat);
      socket.data.cbRoom = room;
      socket.data.cbSeat = seat;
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
          ack({ ok: false, ...cbErrorText(e) });
        }
      };
    socket.on(CB_EVENTS.create, guarded(() => {
      if (store.rooms.size >= opts.maxRooms) {
        store.prune(opts.idleMs, busy);
        if (store.rooms.size >= opts.maxRooms) fail("TOO_MANY_ROOMS");
      }
      return { code: store.create().code };
    }));
    lifecycle.attach(socket, broadcast);
    socket.on(CB_EVENTS.join, guarded((req: { code: string; token?: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const me = room.idByToken(req.token);
      socket.data.cbToken = req.token ?? null;
      attach(room, me);
      const snap = room.snapshot(me, Date.now(), req.token);
      broadcast(room);
      const invalidSeat = !!req.token && !me && !snap.kicked;
      const releasedTakeover = invalidSeat && room.hasTakenOverToken(req.token!);
      return { snapshot: snap, replaced: invalidSeat && !releasedTakeover, ...(releasedTakeover ? { releasedTakeover: true } : {}) };
    }));
    socket.on(CB_EVENTS.claim, guarded((req: { code: string; name: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(room).request(name, socket)) return { pending: true };
      const token = room.claim(name);
      if (room.file.stage === "game") { room.file.stage = "lobby"; room.state = null; }
      store.save(room);
      socket.data.cbToken = token;
      attach(room, room.idByToken(token));
      broadcast(room);
      return { token };
    }));
    socket.on(CB_EVENTS.lobby, guarded((req: { code: string; token: string; action: CBLobbyAction }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      if (req.action?.type === "REOPEN" && partyOwnsRoom(io, "cb", room.code)) fail("PARTY_REOPEN");
      room.lobby(req.token, req.action);
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    socket.on(CB_EVENTS.command, guarded((req: { code: string; token: string; command: CBClientCommand }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      room.apply(req.token, req.command, Date.now());
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    let lastEmote = 0;
    socket.on(CB_EVENTS.emote, guarded((req: { emoji: string }) => {
      const room: CBRoom | undefined = socket.data.cbRoom;
      const seat: string | null = socket.data.cbSeat ?? null;
      if (!room || !seat) fail("NOT_SEATED");
      if (!(CB_EMOTES as readonly string[]).includes(String(req?.emoji))) fail("BAD_EMOTE");
      const now = Date.now();
      if (now - lastEmote < 1200) fail("EMOTE_FAST");
      lastEmote = now;
      const name = room!.file.players.find((p) => p.playerId === seat)?.name ?? "";
      io.to(sockRoom(room!.code)).emit(CB_EVENTS.emoted, { name, emoji: req.emoji, at: now });
      return {};
    }));
    socket.on("disconnect", leave);
  });
  return store;
}
