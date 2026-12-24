import { cutName } from "./name.ts";
import { tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import {
  type CharPoolId,
  DEFAULT_RULES, DECK_VERSION, MAX_PACKS, MODES, PACK_IDS, type WMRules, normalizeRules,
  MAX_PLAYERS, MIN_PLAYERS, botDiscard, createWM, isOut, nextDealer, nextSeat, reduceWM, viewForWM,
  type Command, type WMState,
} from "../../../packages/word-mahjong/src/index.ts";
import { WM_EMOTES, WM_EVENTS, type WMClientCommand, type WMLobbyAction, type WMRoomSnapshot, type WMVoteState } from "../../../packages/shared/src/wm-protocol.ts";
import type { Ack } from "../../../packages/shared/src/protocol.ts";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const WM_MAX_PLAYERS = MAX_PLAYERS;
/** 断线多久后由人机代打出牌 */
const AWAY_MS = 25_000;

interface WMPlayerFile { playerId: string; token?: string; name: string; bot?: boolean }
/** 存档：创建参数 + 命令列表，重启后确定性重放恢复 */
export interface WMRoomFile {
  game: "word-mahjong";
  code: string;
  createdAt: string;
  stage: "lobby" | "game";
  hostId: string | null;
  players: WMPlayerFile[];
  match: number;
  seed: number;
  lineup: string[];
  /** 本局庄家（playerId）；首局随机，之后为上一局首胡者，流局不变 */
  dealerId: string | null;
  /** 本局庄家在 lineup 里的座位 */
  dealer: number;
  /** 累计胡牌次数（playerId → 次数） */
  wins: Record<string, number>;
  /** 累计得分（playerId → 分）；旧房间没有 */
  scores?: Record<string, number>;
  exhausts: number;
  /** 字池版本（旧房间没有，按混合版） */
  pool?: CharPoolId;
  /** 房间设置（旧房间没有：只吃下家、有特殊牌、只有一句话/七小对） */
  rules?: Partial<WMRules>;
  /** 本局开局时定下的设置（重放用；局后改设置不影响已开的局） */
  gameRules?: WMRules;
  /** 本局结果已经记进累计 */
  scored: boolean;
  commands: Command[];
  vote?: WMVoteState | null;
  kicked?: string[];
}

const VOTE_MS = 60_000;

const fail = (code: string): never => { throw new Error(code); };

export class WMRoom {
  state: WMState | null = null;
  connections = new Map<string, number>();
  awaySince = new Map<string, number>();
  timer: NodeJS.Timeout | null = null;
  constructor(public file: WMRoomFile) {
    if (file.stage === "game") {
      let s = this.create();
      for (const c of file.commands) s = reduceWM(s, c);
      this.state = s;
    }
  }
  get code() { return this.file.code; }
  private create() {
    const names = this.file.lineup.map((id) => this.file.players.find((p) => p.playerId === id)?.name ?? "离开的玩家");
    return createWM(names, { seed: this.file.seed, dealer: this.file.dealer, rules: this.file.gameRules ?? this.rules() });
  }
  rules(): WMRules {
    return normalizeRules(this.file.rules ? { ...this.file.rules, pool: this.file.pool ?? "mixed" } : { pool: this.file.pool ?? "mixed", chi: "next", specials: true, modes: ["sentence", "pairs"] });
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
  claim(name: string) {
    const clean = [...name.trim()].slice(0, 12).join("");
    if (!clean) fail("NAME_REQUIRED");
    if (this.file.stage === "game" && this.state?.phase !== "FINISHED") fail("ALREADY_STARTED");
    if (this.file.players.length >= WM_MAX_PLAYERS) fail("ROOM_FULL");
    const playerId = "p" + (this.file.players.length + 1) + randomBytes(2).toString("hex");
    const token = randomBytes(18).toString("base64url");
    this.file.players.push({ playerId, token, name: clean });
    this.file.hostId = this.hostId();
    return token;
  }
  lobby(token: string, action: WMLobbyAction, now = Date.now()) {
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
      if (this.file.players.length >= WM_MAX_PLAYERS) fail("ROOM_FULL");
      let n = 1;
      while (this.file.players.some((p) => p.name === "人机" + n)) n++;
      this.file.players.push({ playerId: "bot:" + randomBytes(8).toString("hex"), name: "人机" + n, bot: true });
    } else if (t === "KICK" || t === "REMOVE_BOT") {
      if (t === "REMOVE_BOT" && !this.file.players.some((p) => p.playerId === action.playerId && p.bot)) fail("BAD_ACTION");
      if (action.playerId === me.playerId) fail("BAD_ACTION");
      this.file.players = this.file.players.filter((p) => p.playerId !== action.playerId);
    } else if (t === "SET_POOL") {
      if (!["spoken", "written", "mixed"].includes(action.pool)) fail("BAD_ACTION");
      this.file.pool = action.pool;
    } else if (t === "SET_RULES") {
      const r = action.rules ?? {};
      if (r.chi !== undefined && r.chi !== "next" && r.chi !== "all") fail("BAD_ACTION");
      if (r.specials !== undefined && typeof r.specials !== "boolean") fail("BAD_ACTION");
      if (r.multiHu !== undefined && typeof r.multiHu !== "boolean") fail("BAD_ACTION");
      if (r.modes !== undefined && (!Array.isArray(r.modes) || !r.modes.length || !r.modes.every((m) => (MODES as readonly string[]).includes(m)))) fail("BAD_ACTION");
      if (r.packs !== undefined && (!Array.isArray(r.packs) || r.packs.length > MAX_PACKS || !r.packs.every((p) => (PACK_IDS as readonly string[]).includes(p)))) fail("BAD_ACTION");
      const cur = this.rules();
      this.file.rules = {
        chi: r.chi ?? cur.chi, specials: r.specials ?? cur.specials, modes: r.modes ? MODES.filter((m) => r.modes!.includes(m)) : cur.modes,
        packs: r.packs ? PACK_IDS.filter((p) => r.packs!.includes(p)) : cur.packs,
        multiHu: r.multiHu ?? cur.multiHu,
      };
    } else if (t === "START") {
      const n = this.file.players.length;
      if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail("WM_COUNT");
      // 座位按进房顺序；庄家沿用上局结果，首局或庄家已离开则随机
      this.file.lineup = this.file.players.map((p) => p.playerId);
      const kept = this.file.dealerId ? this.file.lineup.indexOf(this.file.dealerId) : -1;
      this.file.dealer = kept >= 0 ? kept : randomInt(n);
      this.file.dealerId = this.file.lineup[this.file.dealer];
      this.file.seed = randomInt(2 ** 31);
      // 开局快照带上配牌版本：旧存档没有 deck，重放仍用第 1 版配牌
      this.file.gameRules = { ...this.rules(), deck: DECK_VERSION };
      this.file.commands = [];
      this.file.scored = false;
      this.file.vote = null;
      this.file.kicked = [];
      this.file.match += 1;
      this.file.stage = "game";
      this.state = this.create();
    } else fail("BAD_ACTION");
  }
  apply(token: string, cmd: WMClientCommand, at = Date.now()) {
    const me = this.me(token).playerId;
    if (!this.state) fail("NOT_STARTED");
    if (!cmd || typeof cmd.type !== "string") fail("BAD_ACTION");
    if (cmd.version !== this.file.commands.length) fail("WM_STALE");
    const seat = this.file.lineup.indexOf(me);
    if (seat < 0) fail("NOT_SEATED");
    const { version: _v, ...body } = cmd;
    void _v;
    if (!["DISCARD", "DECLARE", "CLAIM", "CANCEL", "VOTE"].includes(body.type)) fail("BAD_ACTION");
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
  /** 人机（或断线代打）的下一步；null 表示在等真人或计时 */
  private autoMove(at: number): Command | null {
    const s = this.state;
    if (!s || s.phase === "FINISHED") return null;
    const auto = (seat: number) => this.isBot(seat) || this.isAway(this.file.lineup[seat], at);
    const cmd = (actor: number, body: Record<string, unknown>) => ({ ...body, actor, now: at }) as Command;
    if (s.phase === "TURN" && auto(s.turn)) return cmd(s.turn, { type: "DISCARD", tile: botDiscard(s, s.turn, (n) => randomInt(n)) });
    if (s.phase === "CLAIM") {
      const next = nextSeat(s, s.last!.by);
      for (let i = 0; i < s.players.length; i++) {
        if (i === s.last!.by || isOut(s, i) || s.claims[i] || !auto(i)) continue;
        return cmd(i, { type: "CLAIM", response: i === next ? "DRAW" : "PASS" });
      }
    }
    if (s.phase === "ARRANGE" && this.isBot(s.arrange!.who)) return cmd(s.arrange!.who, { type: "CANCEL" });
    if (s.phase === "VOTE") {
      for (let i = 0; i < s.players.length; i++) {
        if (i !== s.vote!.who && s.vote!.votes[i] === undefined && this.isBot(i)) return cmd(i, { type: "VOTE", agree: true });
      }
    }
    return null;
  }
  botDelay(at = Date.now()) {
    const s = this.state;
    if (!s || s.phase === "FINISHED") return null;
    if (!this.connections.size && this.hostSeat() >= 0) return null;
    if (this.autoMove(at)) return 600 + randomInt(600);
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
    const s = this.state;
    if (!s || (s.deadline !== null && at >= s.deadline)) return expired;
    const c = this.autoMove(at);
    if (!c) return expired;
    this.commit(c);
    return true;
  }
  tick(at = Date.now()) {
    const s = this.state;
    if (!s || s.phase === "FINISHED" || s.deadline === null || at < s.deadline) return false;
    this.commit({ type: "TIMEOUT", actor: "server", now: at });
    return true;
  }
  private commit(cmd: Command) {
    this.state = reduceWM(this.state!, cmd);
    this.file.commands.push(cmd);
    const s = this.state;
    if (s.phase === "FINISHED" && !this.file.scored) {
      this.file.scored = true;
      const scores = (this.file.scores ??= {});
      for (const h of s.hus ?? []) {
        const id = this.file.lineup[h.who];
        this.file.wins[id] = (this.file.wins[id] ?? 0) + 1;
        h.pay.forEach((d, i) => { const pid = this.file.lineup[i]; if (d) scores[pid] = (scores[pid] ?? 0) + d; });
      }
      if (!s.hus?.length) this.file.exhausts += 1;
      this.file.dealerId = this.file.lineup[nextDealer(s)];
    }
  }
  snapshot(who: string | null, now = Date.now(), rawToken?: string | null): WMRoomSnapshot {
    this.pruneVote(now);
    // 被移出的人：连接还在，但已经没有座位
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
        score: this.file.scores?.[p.playerId] ?? 0,
      })),
      mySeat: isKicked ? null : me,
      seats: this.file.lineup,
      version: this.file.commands.length,
      serverNow: now,
      match: this.file.match,
      exhausts: this.file.exhausts,
      pool: this.file.pool ?? "mixed",
      rules: this.rules(),
      view: isKicked ? null : (this.state ? viewForWM(this.state, this.file.stage === "game" ? seat : -1) : null),
      vote: isKicked ? null : (this.file.vote ?? null),
      ...(isKicked ? { kicked: true } : {}),
    };
  }
}

export class WMRoomStore {
  rooms = new Map<string, WMRoom>();
  touched = new Map<string, number>();
  constructor(private dir: string) {
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      try {
        const room = new WMRoom(JSON.parse(readFileSync(join(dir, f), "utf8")));
        this.rooms.set(room.code, room);
        this.touched.set(room.code, statSync(join(dir, f)).mtimeMs);
      } catch (e) {
        console.warn("跳过无法恢复的文字麻将房间", f, e instanceof Error ? e.message : e);
      }
    }
  }
  create(): WMRoom {
    let code: string;
    do code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
    while (this.rooms.has(code));
    const room = new WMRoom({
      game: "word-mahjong", code, createdAt: new Date().toISOString(), stage: "lobby", hostId: null, players: [],
      match: 0, seed: 0, lineup: [], dealerId: null, dealer: 0, wins: {}, scores: {}, exhausts: 0, scored: false, commands: [],
      pool: DEFAULT_RULES.pool, rules: { chi: DEFAULT_RULES.chi, specials: DEFAULT_RULES.specials, modes: [...DEFAULT_RULES.modes], packs: [], multiHu: true },
    });
    this.rooms.set(code, room);
    this.save(room);
    return room;
  }
  save(room: WMRoom) {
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

export function wmErrorText(e: unknown): { error: string; code: string } {
  const code = e instanceof Error ? e.message : "ERROR";
  const map: Record<string, string> = {
    NO_ROOM: "房间不存在，请检查房间号。",
    NOT_SEATED: "请先加入房间。",
    ROOM_FULL: `房间已满（最多 ${WM_MAX_PLAYERS} 人）。`,
    ALREADY_STARTED: "游戏已经开始了。",
    HOST_ONLY: "只有房主可以这样做。",
    NOT_STARTED: "游戏还没开始。",
    NAME_REQUIRED: "请填写昵称。",
    WM_STALE: "画面已更新，请再点一次。",
    WM_COUNT: `文字麻将需要 ${MIN_PLAYERS}–${MAX_PLAYERS} 人。`,
    TOO_MANY_ROOMS: "服务器上的房间太多了，请稍后再试。",
    BAD_ACTION: "操作无效。",
    BAD_EMOTE: "表情无效。",
    EMOTE_FAST: "发太快了。",
    VOTE_BUSY: "现在已经有投票在进行中。",
  };
  // 引擎的报错本身就是中文原因，直接给用户
  return { code, error: map[code] ?? code };
}

const sockRoom = (code: string) => "wm:" + code;

export function attachWordMahjong(io: Server, dataDir: string, opts: { maxRooms: number; idleMs: number }) {
  const store = new WMRoomStore(dataDir);
  const busy = (code: string) => (io.sockets.adapter.rooms.get(sockRoom(code))?.size ?? 0) > 0;
  setInterval(() => {
    const n = store.prune(opts.idleMs, busy);
    if (n) console.log(`清理闲置文字麻将房间 ${n} 个`);
  }, 30 * 60_000).unref();

  const lifecycle = tokenRoomLifecycle(io, "wm", store.rooms, dataDir, sockRoom, {
    seatSession: true,
    hostId: (room) => room.hostId(),
    save: (room) => store.save(room),
    remove: (room) => {
      rmSync(join(dataDir, room.code + ".json"), { force: true });
      store.touched.delete(room.code);
      if (room.timer) clearTimeout(room.timer);
    },
  });
  const broadcast = (room: WMRoom) => {
    lifecycle.refresh(room);
    const now = Date.now();
    for (const id of io.sockets.adapter.rooms.get(sockRoom(room.code)) ?? []) {
      const sock = io.sockets.sockets.get(id);
      if (sock) {
        const tok: string | null = sock.data.wmToken ?? null;
        const seat = tok ? room.idByToken(tok) : (sock.data.wmSeat ?? null);
        sock.emit(WM_EVENTS.update, room.snapshot(seat, now, tok));
      }
    }
  };
  const schedule = (room: WMRoom) => {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    const s = room.state;
    if (!s || s.phase === "FINISHED") return;
    const now = Date.now();
    const timeout = s.deadline === null ? Infinity : Math.max(0, s.deadline - now) + 50;
    const delay = Math.min(timeout, room.botDelay(now) ?? Infinity);
    if (!Number.isFinite(delay)) return;
    const version = room.file.commands.length;
    const match = room.file.match;
    room.timer = setTimeout(() => {
      room.timer = null;
      try {
        if (room.file.match === match && room.file.commands.length === version && (room.tick() || room.botTick())) {
          store.save(room);
          broadcast(room);
        }
      } catch (e) {
        console.warn("文字麻将计时出错", room.code, e instanceof Error ? e.message : e);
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
      const room: WMRoom | undefined = socket.data.wmRoom;
      const seat: string | null = socket.data.wmSeat ?? null;
      if (room && seat) {
        room.connections.set(seat, Math.max(0, (room.connections.get(seat) ?? 1) - 1));
        if (!room.connections.get(seat)) room.awaySince.set(seat, Date.now());
        schedule(room);
        broadcast(room);
      }
    };
    const attach = (room: WMRoom, seat: string | null) => {
      if (socket.data.wmRoom && socket.data.wmRoom !== room) {
        leave();
        socket.leave(sockRoom(socket.data.wmRoom.code));
        socket.data.wmSeat = null;
      }
      if (seat && socket.data.wmSeat !== seat) room.connections.set(seat, (room.connections.get(seat) ?? 0) + 1);
      if (seat) room.awaySince.delete(seat);
      socket.data.wmRoom = room;
      socket.data.wmSeat = seat;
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
          ack({ ok: false, ...wmErrorText(e) });
        }
      };
    socket.on(WM_EVENTS.create, guarded(() => {
      if (store.rooms.size >= opts.maxRooms) {
        store.prune(opts.idleMs, busy);
        if (store.rooms.size >= opts.maxRooms) fail("TOO_MANY_ROOMS");
      }
      return { code: store.create().code };
    }));
    lifecycle.attach(socket, broadcast);
    socket.on(WM_EVENTS.join, guarded((req: { code: string; token?: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const me = room.idByToken(req.token);
      socket.data.wmToken = req.token ?? null;
      attach(room, me);
      const snap = room.snapshot(me, Date.now(), req.token);
      broadcast(room);
      return { snapshot: snap, replaced: !!req.token && !me && !snap.kicked };
    }));
    socket.on(WM_EVENTS.claim, guarded((req: { code: string; name: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(room).request(name, socket)) return { pending: true };
      const token = room.claim(name);
      store.save(room);
      socket.data.wmToken = token;
      attach(room, room.idByToken(token));
      broadcast(room);
      return { token };
    }));
    socket.on(WM_EVENTS.lobby, guarded((req: { code: string; token: string; action: WMLobbyAction }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      room.lobby(req.token, req.action);
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    socket.on(WM_EVENTS.command, guarded((req: { code: string; token: string; command: WMClientCommand }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const at = Date.now();
      if (room.tick(at)) {
        store.save(room);
        broadcast(room);
        fail("WM_STALE");
      }
      room.apply(req.token, req.command, at);
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    let lastEmote = 0;
    socket.on(WM_EVENTS.emote, guarded((req: { emoji: string }) => {
      const room: WMRoom | undefined = socket.data.wmRoom;
      const seat: string | null = socket.data.wmSeat ?? null;
      if (!room || !seat) fail("NOT_SEATED");
      if (!(WM_EMOTES as readonly string[]).includes(String(req?.emoji))) fail("BAD_EMOTE");
      const now = Date.now();
      if (now - lastEmote < 1200) fail("EMOTE_FAST");
      lastEmote = now;
      const name = room!.file.players.find((p) => p.playerId === seat)?.name ?? "";
      io.to(sockRoom(room!.code)).emit(WM_EVENTS.emoted, { name, emoji: req.emoji, at: now });
      return {};
    }));
    socket.on("disconnect", leave);
  });
  return store;
}
