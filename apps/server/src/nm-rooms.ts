import { cutName } from "./name.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import {
  BUFFALO, VARIANTS, botDraft, botPass, botPick, botRow, createNM, reduceNM, validateOptions, viewForNM,
  type Command, type EndRule, type NMState, type Seconds, type Variant,
} from "../../../packages/six-nimmt/src/index.ts";
import { NM_EMOTES, NM_EVENTS, type NMClientCommand, type NMLobbyAction, type NMRoomSnapshot, type NMVoteState } from "../../../packages/shared/src/nm-protocol.ts";
import { nmShowTime } from "../../../packages/shared/src/nm-show.ts";
import type { Ack } from "../../../packages/shared/src/protocol.ts";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const NM_MAX_PLAYERS = 10;
/** 断线多久后由人机代打（秒数为 0 的房间也不会卡死） */
const AWAY_MS = 25_000;

interface NMPlayerFile { playerId: string; token?: string; name: string; bot?: boolean }
/** 存档：创建参数 + 命令列表，重启后确定性重放恢复 */
export interface NMRoomFile {
  game: "six-nimmt";
  code: string;
  createdAt: string;
  stage: "lobby" | "game";
  hostId: string | null;
  players: NMPlayerFile[];
  variant: Variant;
  end: EndRule;
  seconds: Seconds;
  match: number;
  seed: number;
  startedAt: number;
  lineup: string[];
  commands: Command[];
  vote?: NMVoteState | null;
  kicked?: string[];
}

const VOTE_MS = 60_000;

const fail = (code: string): never => { throw new Error(code); };

export class NMRoom {
  state: NMState | null = null;
  connections = new Map<string, number>();
  awaySince = new Map<string, number>();
  timer: NodeJS.Timeout | null = null;
  /** 客户端演到什么时候（只影响节奏，不存档） */
  showUntil = 0;
  constructor(public file: NMRoomFile) {
    if (file.stage === "game") {
      let s = this.create();
      for (const c of file.commands) s = reduceNM(s, c);
      this.state = s;
    }
  }
  get code() { return this.file.code; }
  private create() {
    const names = this.file.lineup.map((id) => this.file.players.find((p) => p.playerId === id)?.name ?? "离开的玩家");
    return createNM(names, { seed: this.file.seed, variant: this.file.variant, end: this.file.end, seconds: this.file.seconds, now: this.file.startedAt });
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
    if (this.file.players.length >= NM_MAX_PLAYERS) fail("ROOM_FULL");
    const playerId = "p" + (this.file.players.length + 1) + randomBytes(2).toString("hex");
    const token = randomBytes(18).toString("base64url");
    this.file.players.push({ playerId, token, name: clean });
    this.file.hostId = this.hostId();
    return token;
  }
  lobby(token: string, action: NMLobbyAction, at = Date.now()) {
    const me = this.me(token);
    const t = action?.type;
    const over = this.state?.phase === "FINISHED";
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
    if (me.playerId !== this.hostId()) fail("HOST_ONLY");
    if (this.file.stage === "game" && !over) fail("ALREADY_STARTED");
    if (t === "SET_VARIANT") {
      if (!(action.variant in VARIANTS)) fail("BAD_ACTION");
      this.file.variant = action.variant;
    } else if (t === "SET_END") {
      const e = action.end;
      if (e?.kind === "score") this.file.end = { kind: "score", target: Math.trunc(Number(e.target)) };
      else if (e?.kind === "rounds") this.file.end = { kind: "rounds", rounds: Math.trunc(Number(e.rounds)) };
      else if (e?.kind === "tournament") this.file.end = { kind: "tournament" };
      else fail("BAD_ACTION");
      if (this.file.end.kind === "score" && !(this.file.end.target >= 10 && this.file.end.target <= 200)) fail("NM_BAD_END");
      if (this.file.end.kind === "rounds" && !(this.file.end.rounds >= 1 && this.file.end.rounds <= 20)) fail("NM_BAD_END");
    } else if (t === "SET_SECONDS") {
      if (![0, 30, 60].includes(action.seconds)) fail("BAD_ACTION");
      this.file.seconds = action.seconds;
    } else if (t === "ADD_BOT") {
      if (this.file.players.length >= NM_MAX_PLAYERS) fail("ROOM_FULL");
      let n = 1;
      while (this.file.players.some((p) => p.name === "人机" + n)) n++;
      this.file.players.push({ playerId: "bot:" + randomBytes(8).toString("hex"), name: "人机" + n, bot: true });
    } else if (t === "KICK" || t === "REMOVE_BOT") {
      if (t === "REMOVE_BOT" && !this.file.players.some((p) => p.playerId === action.playerId && p.bot)) fail("BAD_ACTION");
      if (action.playerId === me.playerId) fail("BAD_ACTION");
      this.file.players = this.file.players.filter((p) => p.playerId !== action.playerId);
    } else if (t === "REOPEN") {
      // Only a completed match can go back to its original room for the next match.
      if (!over || action.match !== this.file.match) fail("REOPEN_STALE");
      this.file.stage = "lobby";
      this.file.lineup = [];
      this.file.commands = [];
      this.file.vote = null;
      this.file.kicked = [];
      this.state = null;
      this.showUntil = 0;
      this.file.hostId = this.hostId();
    } else if (t === "START") {
      validateOptions(this.file.players.length, this.file.variant, this.file.end);
      const ids = this.file.players.map((p) => p.playerId);
      for (let i = ids.length - 1; i > 0; i--) { const j = randomInt(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
      this.file.lineup = ids;
      this.file.seed = randomInt(2 ** 31);
      this.file.startedAt = at;
      this.file.commands = [];
      this.file.vote = null;
      this.file.kicked = [];
      this.file.match += 1;
      this.showUntil = 0;
      this.file.stage = "game";
      this.state = this.create();
    } else fail("BAD_ACTION");
  }
  private nextSeq(actor: number | "server") { return (this.state!.seq[String(actor)] ?? 0) + 1; }
  apply(token: string, cmd: NMClientCommand, at = Date.now()) {
    const me = this.me(token).playerId;
    if (!this.state) fail("NOT_STARTED");
    if (!cmd || typeof cmd.type !== "string") fail("BAD_ACTION");
    if (cmd.version !== this.file.commands.length) fail("NM_STALE");
    const seat = this.file.lineup.indexOf(me);
    if (seat < 0) fail("NOT_SEATED");
    const { version: _v, ...body } = cmd;
    void _v;
    const allowed = ["DRAFT", "PICK", "PASS", "ROW", "NEXT", "UNSTOP", "CONTINUE", "SPECIAL"];
    if (!allowed.includes(body.type)) fail("BAD_ACTION");
    this.commit({ ...(body as object), actor: seat, seq: this.nextSeq(seat), now: at } as Command);
  }
  private isAway(id: string, at: number) {
    const since = this.awaySince.get(id);
    return (this.connections.get(id) ?? 0) === 0 && since !== undefined && at >= since + AWAY_MS;
  }
  /** 该由人机（或断线代打）做的下一步；null 表示在等真人 */
  private autoMove(at: number): Command | null {
    const s = this.state;
    if (!s || s.phase === "FINISHED") return null;
    const auto = (seat: number) => {
      const p = this.file.players.find((x) => x.playerId === this.file.lineup[seat]);
      return !p || !!p.bot || this.isAway(p.playerId, at);
    };
    const cmd = (actor: number, body: Record<string, unknown>) => ({ ...body, actor, seq: this.nextSeq(actor), now: at }) as Command;
    for (const [i, p] of s.players.entries()) {
      if (!auto(i)) continue;
      if (s.phase === "PASS" && p.pass === null) return cmd(i, { type: "PASS", card: botPass(s, i) });
      if (s.phase === "SELECT" && p.pick === null) return cmd(i, { type: "PICK", card: botPick(s, i) });
      if (s.phase === "ROUND_END" && !p.ready) return cmd(i, { type: "CONTINUE" });
    }
    if (s.phase === "DRAFT" && s.draft && auto(s.draft.turn)) return cmd(s.draft.turn, { type: "DRAFT", card: botDraft(s) });
    if (s.phase === "CHOOSE_ROW" && s.pending && s.pending.who !== BUFFALO && auto(s.pending.who)) return cmd(s.pending.who, { type: "ROW", row: botRow(s) });
    // 合作：全队都是人机或都断线时，自动放下一张
    if (s.phase === "PLACE" && s.players.every((_, i) => auto(i))) return cmd(0, { type: "NEXT" });
    return null;
  }
  botDelay(at = Date.now()) {
    const s = this.state;
    if (!s || s.phase === "FINISHED") return null;
    if (!this.connections.size && this.hostSeat() >= 0) return null;
    if (this.autoMove(at)) return Math.max(0, this.showUntil - at) + (s.phase === "DRAFT" ? 450 + randomInt(350) : 700 + randomInt(700));
    // 有人断线：到 AWAY_MS 时再看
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
    this.commit({ type: "TIMEOUT", actor: "server", seq: this.nextSeq("server"), now: at });
    return true;
  }
  private commit(cmd: Command) {
    const before = this.state!, next = reduceNM(before, cmd);
    const show = nmShowTime(next.events, next.players.length);
    if (show) this.showUntil = Math.max(this.showUntil, cmd.now) + show;
    // 倒计时从大家看完演出才开始算（存档重放时不加，最多少几秒）
    if (next.deadline !== null && next.deadline !== before.deadline) next.deadline += Math.max(0, this.showUntil - cmd.now);
    this.state = next;
    this.file.commands.push(cmd);
  }
  snapshot(who: string | null, now = Date.now(), rawToken?: string | null): NMRoomSnapshot {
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
      })),
      mySeat: isKicked ? null : me,
      seats: this.file.lineup,
      variant: this.file.variant,
      end: this.file.end,
      seconds: this.file.seconds,
      version: this.file.commands.length,
      serverNow: now,
      match: this.file.match,
      view: isKicked ? null : (this.state ? viewForNM(this.state, this.file.stage === "game" ? seat : -1) : null),
      vote: isKicked ? null : (this.file.vote ?? null),
      ...(isKicked ? { kicked: true } : {}),
    };
  }
}

export class NMRoomStore {
  rooms = new Map<string, NMRoom>();
  touched = new Map<string, number>();
  constructor(private dir: string) {
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      try {
        const room = new NMRoom(JSON.parse(readFileSync(join(dir, f), "utf8")));
        this.rooms.set(room.code, room);
        this.touched.set(room.code, statSync(join(dir, f)).mtimeMs);
      } catch (e) {
        console.warn("跳过无法恢复的牛头王房间", f, e instanceof Error ? e.message : e);
      }
    }
  }
  create(): NMRoom {
    let code: string;
    do code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
    while (this.rooms.has(code));
    const room = new NMRoom({
      game: "six-nimmt", code, createdAt: new Date().toISOString(), stage: "lobby", hostId: null, players: [],
      variant: "classic", end: { kind: "score", target: 66 }, seconds: 30, match: 0, seed: 0, startedAt: 0, lineup: [], commands: [],
    });
    this.rooms.set(code, room);
    this.save(room);
    return room;
  }
  save(room: NMRoom) {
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

export function nmErrorText(e: unknown): { error: string; code: string } {
  const code = e instanceof Error ? e.message : "ERROR";
  const map: Record<string, string> = {
    REOPEN_STALE: "只能在整场结束后回房间调整设置。",
    PARTY_REOPEN: "请使用派对房的「同一批人再来」。",
    NO_ROOM: "房间不存在，请检查房间号。",
    NOT_SEATED: "请先加入房间。",
    ROOM_FULL: `房间已满（最多 ${NM_MAX_PLAYERS} 人）。`,
    ALREADY_STARTED: "游戏已经开始了。",
    HOST_ONLY: "只有房主可以这样做。",
    NOT_STARTED: "游戏还没开始。",
    NAME_REQUIRED: "请填写昵称。",
    NM_STALE: "画面已更新，请再点一次。",
    NM_BAD_END: "结束条件超出范围。",
    TOO_MANY_ROOMS: "服务器上的房间太多了，请稍后再试。",
    BAD_ACTION: "操作无效。",
    BAD_EMOTE: "表情无效。",
    EMOTE_FAST: "发太快了。",
    VOTE_BUSY: "现在已经有投票在进行中。",
  };
  // 引擎的报错本身就是中文原因，直接给用户
  return { code, error: map[code] ?? code };
}

const sockRoom = (code: string) => "nm:" + code;

export function attachSixNimmt(io: Server, dataDir: string, opts: { maxRooms: number; idleMs: number }) {
  const store = new NMRoomStore(dataDir);
  const busy = (code: string) => (io.sockets.adapter.rooms.get(sockRoom(code))?.size ?? 0) > 0;
  setInterval(() => {
    const n = store.prune(opts.idleMs, busy);
    if (n) console.log(`清理闲置牛头王房间 ${n} 个`);
  }, 30 * 60_000).unref();

  const lifecycle = tokenRoomLifecycle(io, "nm", store.rooms, dataDir, sockRoom, {
    seatSession: true,
    hostId: (room) => room.hostId(),
    save: (room) => store.save(room),
    remove: (room) => {
      rmSync(join(dataDir, room.code + ".json"), { force: true });
      store.touched.delete(room.code);
      if (room.timer) clearTimeout(room.timer);
    },
  });
  const broadcast = (room: NMRoom) => {
    lifecycle.refresh(room);
    const now = Date.now();
    for (const id of io.sockets.adapter.rooms.get(sockRoom(room.code)) ?? []) {
      const sock = io.sockets.sockets.get(id);
      if (sock) {
        const tok: string | null = sock.data.nmToken ?? null;
        const seat = tok ? room.idByToken(tok) : (sock.data.nmSeat ?? null);
        sock.emit(NM_EVENTS.update, room.snapshot(seat, now, tok));
      }
    }
  };
  const schedule = (room: NMRoom) => {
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
        console.warn("牛头王计时出错", room.code, e instanceof Error ? e.message : e);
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
      const room: NMRoom | undefined = socket.data.nmRoom;
      const seat: string | null = socket.data.nmSeat ?? null;
      if (room && seat) {
        room.connections.set(seat, Math.max(0, (room.connections.get(seat) ?? 1) - 1));
        if (!room.connections.get(seat)) room.awaySince.set(seat, Date.now());
        schedule(room);
        broadcast(room);
      }
    };
    const attach = (room: NMRoom, seat: string | null) => {
      if (socket.data.nmRoom && socket.data.nmRoom !== room) {
        leave();
        socket.leave(sockRoom(socket.data.nmRoom.code));
        socket.data.nmSeat = null;
      }
      if (seat && socket.data.nmSeat !== seat) room.connections.set(seat, (room.connections.get(seat) ?? 0) + 1);
      if (seat) room.awaySince.delete(seat);
      socket.data.nmRoom = room;
      socket.data.nmSeat = seat;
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
          ack({ ok: false, ...nmErrorText(e) });
        }
      };
    socket.on(NM_EVENTS.create, guarded(() => {
      if (store.rooms.size >= opts.maxRooms) {
        store.prune(opts.idleMs, busy);
        if (store.rooms.size >= opts.maxRooms) fail("TOO_MANY_ROOMS");
      }
      return { code: store.create().code };
    }));
    lifecycle.attach(socket, broadcast);
    socket.on(NM_EVENTS.join, guarded((req: { code: string; token?: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const me = room.idByToken(req.token);
      socket.data.nmToken = req.token ?? null;
      attach(room, me);
      const snap = room.snapshot(me, Date.now(), req.token);
      broadcast(room);
      return { snapshot: snap, replaced: !!req.token && !me && !snap.kicked };
    }));
    socket.on(NM_EVENTS.claim, guarded((req: { code: string; name: string }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const name = cutName(String(req.name ?? ""), 12);
      if (lifecycle.forRoom(room).request(name, socket)) return { pending: true };
      const token = room.claim(name);
      if (room.file.stage === "game") { room.file.stage = "lobby"; room.state = null; }
      store.save(room);
      socket.data.nmToken = token;
      attach(room, room.idByToken(token));
      broadcast(room);
      return { token };
    }));
    socket.on(NM_EVENTS.lobby, guarded((req: { code: string; token: string; action: NMLobbyAction }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      if (req.action?.type === "REOPEN" && partyOwnsRoom(io, "nm", room.code)) fail("PARTY_REOPEN");
      room.lobby(req.token, req.action);
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    socket.on(NM_EVENTS.command, guarded((req: { code: string; token: string; command: NMClientCommand }) => {
      const room = find(req?.code) ?? fail("NO_ROOM");
      const at = Date.now();
      if (room.tick(at)) {
        store.save(room);
        broadcast(room);
        fail("NM_STALE");
      }
      room.apply(req.token, req.command, at);
      store.save(room);
      schedule(room);
      broadcast(room);
      return {};
    }));
    let lastEmote = 0;
    socket.on(NM_EVENTS.emote, guarded((req: { emoji: string }) => {
      const room: NMRoom | undefined = socket.data.nmRoom;
      const seat: string | null = socket.data.nmSeat ?? null;
      if (!room || !seat) fail("NOT_SEATED");
      if (!(NM_EMOTES as readonly string[]).includes(String(req?.emoji))) fail("BAD_EMOTE");
      const now = Date.now();
      if (now - lastEmote < 1200) fail("EMOTE_FAST");
      lastEmote = now;
      const name = room!.file.players.find((p) => p.playerId === seat)?.name ?? "";
      io.to(sockRoom(room!.code)).emit(NM_EVENTS.emoted, { name, emoji: req.emoji, at: now });
      return {};
    }));
    socket.on("disconnect", leave);
  });
  return store;
}
