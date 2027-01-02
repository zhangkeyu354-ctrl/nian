import { cutName } from "./name.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { reserveRoomSlot, RoomCapacityError, type RoomCapacity } from "./room-capacity.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import {
  DEFAULT_RULES, MAX_PLAYERS, MIN_PLAYERS, botGrab, botMove, callState, createLC, normalizeRules, reduceLC, tipsPending, viewForLC,
  type Command, type LCRules, type LCState,
} from "../../../packages/la-cuenta/src/index.ts";
import { LC_EMOTES, LC_EVENTS, type LCClientCommand, type LCLobbyAction, type LCRoomSnapshot } from "../../../packages/shared/src/lc-protocol.ts";
import type { Ack } from "../../../packages/shared/src/protocol.ts";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const LC_MAX_PLAYERS = MAX_PLAYERS;
/** 断线多久后由人机代打 */
const AWAY_MS = 25_000;
const PLAYER_COMMANDS = ["PLAY", "PASS", "CALL", "TIP", "TIP_DONE", "PAY", "CLEANUP"];
/** 不看版本号的操作：抢买单（用看到的总价核对）、加小费、挂机投票都是大家同时点的 */
const RACE_COMMANDS = ["CALL", "TIP", "TIP_DONE"];
/** 小费时间：小票打印完再留 3.5–10 秒。最短时间固定，别人猜不出谁手里有小费牌 */
export const TIP_MIN_MS = 3_500;
export const TIP_MAX_MS = 10_000;
/** 亮出分账牌以后再开的那一次小费，最少留这么久 */
export const TIP_AGAIN_MS = 2_500;
/** 小票逐行打印要多久（牌桌按同一个数播动画） */
export const printMs = (lines: number) => Math.min(2_200, 500 + lines * 90);
/** 在线但一直不动：到时间由人机替他走这一步，免得整桌干等 */
export const STEP_MS = { TURN: 90_000, SPLIT: 45_000, CLEANUP: 60_000 } as const;
/** 轮到你却一张都出不了：只剩买单一条路，给几秒看清就自动买 */
export const FORCED_MS = 12_000;
/** 寿星出不出都行，不让大家等太久，到时间算跳过 */
export const BIRTHDAY_MS = 15_000;
/** 被迫买单没有东西可选，停一会儿自动去下一家 */
export const AUTO_NEXT_MS = 6_000;
/** 只给自动测试用：人机和倒计时打几折 */
const PACE = Number(process.env.LC_TEST_PACE ?? 1) || 1;
const VOTE_MS = 60_000;

interface LCPlayerFile { playerId: string; token?: string; name: string; bot?: boolean }
/** 存档：创建参数 + 命令列表，重启后确定性重放恢复 */
export interface LCRoomFile {
  game: "la-cuenta";
  code: string;
  createdAt: string;
  stage: "lobby" | "game";
  hostId: string | null;
  /** Present only for 买单 child rooms with an assigned Party host. */
  partyHostId?: string;
  players: LCPlayerFile[];
  match: number;
  seed: number;
  lineup: string[];
  start: number;
  /** 本房间赢过几场（playerId → 次数） */
  wins: Record<string, number>;
  rules: LCRules;
  /** 本场开局时定下的设置（重放用） */
  gameRules?: LCRules;
  scored: boolean;
  commands: Command[];
  /** 挂机投票：target 座位号、by 发起人座位号、yes 已同意的玩家 playerId、endsAt 截止时间 */
  vote?: { target: number; by: number; yes: string[]; endsAt: number } | null;
  /** 已被移出本局的入座凭证，用来告诉他「你已被移出」 */
  kicked?: string[];
}

const fail = (code: string): never => { throw new Error(code); };

export class LCRoom {
  state: LCState | null = null;
  connections = new Map<string, number>();
  awaySince = new Map<string, number>();
  timer: NodeJS.Timeout | null = null;
  /** 上一步是什么时候走的（重启、全员离开后回来都从那一刻重新算，不会一回来就超时） */
  private stepAt = Date.now();
  /** 喊买单的时刻，小费时间从这里算 */
  private calledAt = Date.now();
  private planAt = Date.now();
  constructor(public file: LCRoomFile) {
    if (file.stage === "game") {
      let s = this.create();
      for (const c of file.commands) s = reduceLC(s, c);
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
    return createLC(names, { seed: this.file.seed, start: this.file.start, rules: this.file.gameRules ?? this.file.rules });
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
    if (this.file.players.length >= LC_MAX_PLAYERS) fail("ROOM_FULL");
    const playerId = "p" + (this.file.players.length + 1) + randomBytes(2).toString("hex");
    const token = randomBytes(18).toString("base64url");
    this.file.players.push({ playerId, token, name: clean });
    this.file.hostId ??= playerId;
    return token;
  }
  lobby(token: string, action: LCLobbyAction) {
    const me = this.me(token);
    if (me.playerId !== this.hostId()) fail("HOST_ONLY");
    const over = this.state?.phase === "FINISHED";
    if (this.file.stage === "game" && !over) fail("ALREADY_STARTED");
    const t = action?.type;
    if (t === "ADD_BOT") {
      if (this.file.players.length >= LC_MAX_PLAYERS) fail("ROOM_FULL");
      let n = 1;
      while (this.file.players.some((p) => p.name === "人机" + n)) n++;
      this.file.players.push({ playerId: "bot:" + randomBytes(8).toString("hex"), name: "人机" + n, bot: true });
    } else if (t === "KICK" || t === "REMOVE_BOT") {
      if (t === "REMOVE_BOT" && !this.file.players.some((p) => p.playerId === action.playerId && p.bot)) fail("BAD_ACTION");
      if (action.playerId === me.playerId) fail("BAD_ACTION");
      this.file.players = this.file.players.filter((p) => p.playerId !== action.playerId);
    } else if (t === "SET_RULES") {
      const r = action.rules ?? {};
      for (const k of ["short", "blind", "ownTurn"] as const) if (r[k] !== undefined && typeof r[k] !== "boolean") fail("BAD_ACTION");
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
      if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail("LC_COUNT");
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
      this.stepAt = Date.now();
    } else fail("BAD_ACTION");
  }
  apply(token: string, cmd: LCClientCommand, at = Date.now()) {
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
    if (!RACE_COMMANDS.includes(cmd.type) && cmd.version !== this.file.commands.length) fail("LC_STALE");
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
  /** 同一个局面每次算出同样的随机数，免得定时器重排时反复重抽 */
  private roll(seat: number, salt = 0) {
    let h = (this.file.seed ^ Math.imul(this.file.commands.length + 1, 0x9e3779b1) ^ Math.imul(seat + 7 + salt * 31, 0x85ebca6b)) | 0;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  }
  /** 小费阶段的开始（小票打印完）、最早结束和最晚结束时刻 */
  private tipWindow() {
    const again = !!this.state!.bill?.plan;
    const open = again ? this.planAt : this.calledAt + printMs(this.state!.table.placed.length) * PACE;
    return { open, min: open + (again ? TIP_AGAIN_MS : TIP_MIN_MS) * PACE, max: open + TIP_MAX_MS * PACE };
  }
  /** 这个座位最早什么时候能由人机代走：人机立刻，断线的人过 25 秒，在线真人返回 null */
  private autoFrom(seat: number): number | null {
    if (this.isBot(seat)) return 0;
    const id = this.file.lineup[seat];
    if ((this.connections.get(id) ?? 0) > 0) return null;
    return (this.awaySince.get(id) ?? this.stepAt) + AWAY_MS;
  }
  /** 在线真人这一步最多想多久 */
  private stepLimit(seat: number): number {
    const s = this.state!;
    if (s.phase === "TURN" && callState(s, seat, s.players[seat].hand) === "forced") return FORCED_MS;
    if (s.phase === "TURN" && s.players[seat].birthday) return BIRTHDAY_MS;
    return STEP_MS[s.phase as keyof typeof STEP_MS];
  }
  /** 下一件不用真人动手的事：什么时候做、做什么 */
  private nextAuto(): { at: number; cmd: () => Command | null } | null {
    const s = this.state;
    if (!s || s.phase === "FINISHED") return null;
    const list: { at: number; cmd: () => Command | null }[] = [];
    const rand = (seat: number) => { let k = 1; return () => this.roll(seat, k++); };
    if (s.phase === "TIPS") {
      const w = this.tipWindow();
      s.players.forEach((_, i) => {
        const from = this.autoFrom(i);
        if (from === null || !botMove(s, i, rand(i))) return;
        const mine = s.bill!.tips.filter((t) => t.by === i).length;
        list.push({ at: Math.max(from, w.open + (500 + i * 260 + mine * 800 + this.roll(i, 90) * 500) * PACE), cmd: () => botMove(s, i, rand(i)) });
      });
      list.push({ at: tipsPending(s) ? w.max : Math.min(w.max, Math.max(w.min, this.stepAt + 900 * PACE)), cmd: () => ({ type: "CLOSE_TIPS", actor: -1 }) });
    } else {
      const seat = s.phase === "TURN" ? s.turn : s.bill!.payer;
      const last = s.log[s.log.length - 1];
      // 刚打出特殊牌、刚换一家店时多停一下，让大家看清
      const shown = last?.t === "round" || last?.t === "redeal" ? 1_900 : last?.t === "play" && (last.ups > 0 || !["dish", "wine"].includes(last.card.k)) ? 1_700 : 850;
      const pause = s.phase === "TURN" ? shown + this.roll(seat) * 650 : s.phase === "SPLIT" ? 2_200 : 4_200;
      const from = this.autoFrom(seat);
      // 没有小费环节时喊完就付款：等小票打印完再往下走
      const printed = s.phase === "TURN" ? 0 : this.calledAt + printMs(s.table.placed.length) * PACE;
      const base = Math.max(this.stepAt, printed) + pause * PACE;
      const quiet = s.phase === "CLEANUP" && !s.bill!.reward;
      list.push({
        at: quiet ? Math.max(this.stepAt, printed) + AUTO_NEXT_MS * PACE : from === null ? this.stepAt + this.stepLimit(seat) * PACE : Math.max(from, base),
        // 真人发呆超时：分账按自己全付，换牌按全留着，都不替他花掉特殊牌
        cmd: () => from === null && s.phase === "TURN" && s.players[seat].birthday ? { type: "PASS", actor: seat } : from !== null || s.phase === "TURN" ? botMove(s, seat, rand(seat))
          : s.phase === "SPLIT" ? { type: "PAY", actor: seat, mode: "all" } : { type: "CLEANUP", actor: seat, drop: [] },
      });
      if (s.phase === "TURN") s.players.forEach((_, i) => {
        if (!this.isBot(i) || !botGrab(s, i, this.roll(i, 50))) return;
        list.push({ at: this.stepAt + (shown + 300 + this.roll(i, 51) * 900) * PACE, cmd: () => botGrab(s, i, this.roll(i, 50)) });
      });
    }
    return list.reduce((a, b) => (b.at < a.at ? b : a));
  }
  botDelay(at = Date.now()) {
    if (!this.connections.size || ![...this.connections.values()].some((n) => n > 0)) return null;
    const next = this.nextAuto();
    return next ? Math.max(30, next.at - at) : null;
  }
  botTick(at = Date.now()) {
    const next = this.nextAuto();
    if (!next || at < next.at) return false;
    const c = next.cmd();
    if (!c) return false;
    this.commit(c, at);
    return true;
  }
  /** 桌上一个人都没有时停表；有人回来就从现在重新计时 */
  resume(at = Date.now()) {
    if (this.connections.size && [...this.connections.values()].some((n) => n > 0)) return;
    this.stepAt = at;
    this.calledAt = at;
    this.planAt = at;
    for (const id of this.awaySince.keys()) this.awaySince.set(id, at);
  }
  private commit(cmd: Command, at: number) {
    this.state = reduceLC(this.state!, cmd);
    this.file.commands.push(cmd);
    this.stepAt = at;
    if (cmd.type === "CALL") this.calledAt = at;
    if (cmd.type === "PAY") this.planAt = at;
    const s = this.state;
    if (s.phase === "FINISHED" && !this.file.scored) {
      this.file.scored = true;
      for (const seat of s.winners) {
        const id = this.file.lineup[seat];
        this.file.wins[id] = (this.file.wins[id] ?? 0) + 1;
      }
    }
  }
  /** 牌桌上显示的倒计时 */
  private deadline(): LCRoomSnapshot["deadline"] {
    const s = this.state;
    if (!s || s.phase === "FINISHED") return null;
    if (s.phase === "TIPS") return { kind: "TIPS", at: this.tipWindow().max };
    const seat = s.phase === "TURN" ? s.turn : s.bill!.payer;
    if (s.phase === "CLEANUP" && !s.bill!.reward) return { kind: "NEXT", at: Math.max(this.stepAt, this.calledAt + printMs(s.table.placed.length) * PACE) + AUTO_NEXT_MS * PACE };
    return this.autoFrom(seat) === null ? { kind: s.phase, at: this.stepAt + this.stepLimit(seat) * PACE } : null;
  }
  snapshot(who: string | null, now = Date.now(), rawToken?: string | null): LCRoomSnapshot {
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
      deadline: this.file.stage === "game" ? this.deadline() : null,
      view: me && this.state ? viewForLC(this.state, this.file.stage === "game" ? seat : -1) : null,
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

export class LCRoomStore {
  onWaitingHostChanged?: (room: LCRoom) => void;
  rooms = new Map<string, LCRoom>();
  touched = new Map<string, number>();
  constructor(private dir: string, private capacity?: RoomCapacity) {
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      try {
        const room = new LCRoom(JSON.parse(readFileSync(join(dir, f), "utf8")));
        this.rooms.set(room.code, room);
        this.touched.set(room.code, statSync(join(dir, f)).mtimeMs);
      } catch (e) {
        console.warn("跳过无法恢复的买单房间", f, e instanceof Error ? e.message : e);
      }
    }
  }
  create(): LCRoom {
    reserveRoomSlot(this, this.capacity);
    let code: string;
    do code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
    while (this.rooms.has(code));
    const room = new LCRoom({
      game: "la-cuenta", code, createdAt: new Date().toISOString(), stage: "lobby", hostId: null, players: [],
      match: 0, seed: 0, lineup: [], start: 0, wins: {}, rules: { ...DEFAULT_RULES }, scored: false, commands: [],
    });
    this.rooms.set(code, room);
    this.save(room);
    return room;
  }
  save(room: LCRoom) {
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

export function lcErrorText(e: unknown): { error: string; code: string } {
  const code = e instanceof RoomCapacityError ? "TOO_MANY_ROOMS" : e instanceof Error ? e.message : "ERROR";
  const map: Record<string, string> = {
    REOPEN_STALE: "只能在整场结束后回房间调整设置。",
    PARTY_REOPEN: "请使用派对房的「同一批人再来」。",
    NO_ROOM: "房间不存在，请检查房间号。",
    NOT_SEATED: "请先加入房间。",
    ROOM_FULL: `房间已满（最多 ${LC_MAX_PLAYERS} 人）。`,
    ALREADY_STARTED: "游戏已经开始了。",
    HOST_ONLY: "只有房主可以这样做。",
    NOT_STARTED: "游戏还没开始。",
    NAME_REQUIRED: "请填写昵称。",
    LC_STALE: "画面已更新，请再点一次。",
    LC_COUNT: `买单需要 ${MIN_PLAYERS}–${MAX_PLAYERS} 人。`,
    TOO_MANY_ROOMS: "服务器上的房间太多了，请稍后再试。",
    BAD_ACTION: "操作无效。",
    BAD_EMOTE: "表情无效。",
    EMOTE_FAST: "发太快了。",
  };
  // 引擎的报错本身就是中文原因，直接给用户
  return { code, error: map[code] ?? code };
}

const sockRoom = (code: string) => "lc:" + code;

export function attachLaCuenta(io: Server, dataDir: string, opts: { maxRooms: number; idleMs: number }) {
  const busy = (code: string) => (io.sockets.adapter.rooms.get(sockRoom(code))?.size ?? 0) > 0 || partyOwnsRoom(io, "lc", code);
  const store = new LCRoomStore(dataDir, { ...opts, isProtected: busy });
  setInterval(() => {
    const n = store.prune(opts.idleMs, busy);
    if (n) console.log(`清理闲置买单房间 ${n} 个`);
  }, 30 * 60_000).unref();

  const lifecycle = tokenRoomLifecycle(io, "lc", store.rooms, dataDir, sockRoom, {
    seatSession: true,
    hostId: (room) => room.hostId(),
    save: (room) => store.save(room),
    remove: (room) => {
      rmSync(join(dataDir, room.code + ".json"), { force: true });
      store.touched.delete(room.code);
      if (room.timer) clearTimeout(room.timer);
    },
  });
  const broadcast = (room: LCRoom) => {
    lifecycle.refresh(room);
    const now = Date.now();
    for (const id of io.sockets.adapter.rooms.get(sockRoom(room.code)) ?? []) {
      const sock = io.sockets.sockets.get(id);
      if (!sock) continue;
      const curSeat: string | null = sock.data.lcSeat ?? null;
      const validSeat = curSeat && room.file.players.some((p) => p.playerId === curSeat && !p.bot) ? curSeat : null;
      if (curSeat && !validSeat) sock.data.lcSeat = null;
      sock.emit(LC_EVENTS.update, room.snapshot(validSeat, now, sock.data.lcToken ?? null));
    }
  };
  store.onWaitingHostChanged = broadcast;
  const schedule = (room: LCRoom) => {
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
        console.warn("买单人机出错", room.code, e instanceof Error ? e.message : e);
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
      const room: LCRoom | undefined = socket.data.lcRoom;
      const seat: string | null = socket.data.lcSeat ?? null;
      if (room && seat) {
        room.connections.set(seat, Math.max(0, (room.connections.get(seat) ?? 1) - 1));
        if (!room.connections.get(seat)) room.awaySince.set(seat, Date.now());
        schedule(room);
        broadcast(room);
      }
    };
    const attach = (room: LCRoom, seat: string | null) => {
      if (socket.data.lcRoom && socket.data.lcRoom !== room) {
        leave();
        socket.leave(sockRoom(socket.data.lcRoom.code));
        socket.data.lcSeat = null;
      }
      if (seat) room.resume();
      if (seat && socket.data.lcSeat !== seat) room.connections.set(seat, (room.connections.get(seat) ?? 0) + 1);
      if (seat) room.awaySince.delete(seat);
      socket.data.lcRoom = room;
      socket.data.lcSeat = seat;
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
          ack({ ok: false, ...lcErrorText(e) });
        }
      };
    socket.on(LC_EVENTS.create, guarded(() => ({ code: store.create().code })));
    lifecycle.attach(socket, broadcast);
    socket.on(LC_EVENTS.join, guarded((req: { code: string; token?: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      socket.data.lcToken = typeof req.token === "string" ? req.token : null;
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
    socket.on(LC_EVENTS.claim, guarded((req: { code: string; name: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(room).request(name, socket)) return { pending: true };
      const token = room.claim(name);
      if (room.file.stage === "game") { room.file.stage = "lobby"; room.state = null; room.file.vote = null; room.file.kicked = []; }
      store.save(room);
      socket.data.lcToken = token;
      attach(room, room.idByToken(token));
      broadcast(room);
      return { token };
    }));
    socket.on(LC_EVENTS.lobby, guarded((req: { code: string; token: string; action: LCLobbyAction }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      if (req.action?.type === "REOPEN" && partyOwnsRoom(io, "lc", room.code)) fail("PARTY_REOPEN");
      room.lobby(req.token, req.action);
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    socket.on(LC_EVENTS.command, guarded((req: { code: string; token: string; command: LCClientCommand }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      room.apply(req.token, req.command, Date.now());
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    let lastEmote = 0;
    socket.on(LC_EVENTS.emote, guarded((req: { emoji: string }) => {
      const room: LCRoom | undefined = socket.data.lcRoom;
      const seat: string | null = socket.data.lcSeat ?? null;
      if (!room || !seat) fail("NOT_SEATED");
      if (!(LC_EMOTES as readonly string[]).includes(String(req?.emoji))) fail("BAD_EMOTE");
      const now = Date.now();
      if (now - lastEmote < 1200) fail("EMOTE_FAST");
      lastEmote = now;
      const name = room!.file.players.find((p) => p.playerId === seat)?.name ?? "";
      io.to(sockRoom(room!.code)).emit(LC_EVENTS.emoted, { name, emoji: req.emoji, at: now });
      return {};
    }));
    socket.on("disconnect", leave);
  });
  return store;
}
