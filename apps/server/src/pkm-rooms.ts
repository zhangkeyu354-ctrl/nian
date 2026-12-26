import { afterEmpty } from "./empty-table.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { FAN_OFF,fanRevision,isFanMode,requireFanMode,type FanMode } from "../../../packages/splendor-pokemon/src/index.ts";
import { getPkmCard, PKM_BALLS, type PkmAction, type PkmGameState, type PkmGameView, type PkmTokens } from "../../../packages/splendor-pokemon/src/index.ts";
import { PKM_EVENTS as E, PKM_EMOTES, PKM_TRAINERS, type PkmTrainer, type PkmEmote, type PkmFinalAction, type PkmNote, type PkmRoomAction, type PkmRoomSnapshot, type PkmTakeoverVote } from "../../../packages/shared/src/pkm-protocol.ts";
import { onEngineClose } from "./engine-close.ts";
import { seatName, type PartyGameSeat } from "./reclaim.ts";
import { reserveRoomSlot, type RoomCapacity } from "./room-capacity.ts";
import { partyOwnsRoom, partyOwnsSeat, tokenRoomLifecycle } from "./token-room-lifecycle.ts";

export const PKM_LIMITS = { min: 2, max: 4 } as const;
/** 仅本站的联机等待机制，不是实体版规则。 */
export const PKM_TIMERS = { action: 90_000, discard: 30_000, evolution: 30_000, hostHandover: 45_000, takeoverVote: 60_000, bot: 700 } as const;
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codePattern = /^[A-HJ-NP-Z2-9]{4}$/;

export interface PkmRoomEngine {
  createPkmGame(ids: string[], options: { firstPlayerId: string;fan?:FanMode }): PkmGameState;
  applyPkmAction(state: PkmGameState, actor: string, move: PkmAction): PkmGameState;
  viewPkmGame(state: PkmGameState, viewer: string): PkmGameView;
  choosePkmAutoAction(state: PkmGameState, actor: string): PkmAction | null;
  assertPkmInvariants?(state: PkmGameState): void;
}
type Player = { id: string; name: string; token: string; ready: boolean; bot?: true; takenOver?: true; trainer?: PkmTrainer };
type SavedFinalAction = Omit<PkmFinalAction, "reveal"> & {
  reveal?: { cardId: string; fromId?: string; paid?: PkmTokens };
};
interface PkmRoomFile {
  schema: 1;
  fanMode?:FanMode;
  game: "splendor-pokemon";
  code: string;
  party: boolean;
  players: Player[];
  hostId: string | null;
  count: number;
  seq: Record<string, number>;
  version: number;
  match: number;
  state: PkmGameState | null;
  deadline: number | null;
  createdAt: number;
  updatedAt: number;
  lastAutomatic?: { playerId: string; source: "timeout" | "bot" };
  notes?: PkmNote[];
  finalAction?: SavedFinalAction;
  vote?: PkmTakeoverVote;
  revokedTokens?: string[];
}
type RoomOpts = { maxRooms: number; idleMs: number; clock?: () => number };
type Transaction = { commit(): void; rollback(): void };

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message);
}
function integer(v: unknown, min: number, max = Number.MAX_SAFE_INTEGER): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
}
const roomCode = (raw: unknown) => typeof raw === "string" ? raw.trim().toUpperCase() : "";
function nickname(raw: unknown) {
  check(typeof raw === "string", "请填写昵称");
  const clean = Array.from(raw.trim()).slice(0, 16).join("");
  check(clean, "请填写昵称");
  return clean;
}
const player = (name: string, ready: boolean, bot = false): Player =>
  ({ id: randomBytes(12).toString("hex"), token: randomBytes(32).toString("base64url"), name, ready, ...(bot ? { bot: true } : {}) });
function botSeat(seats: readonly Player[]) {
  let i = 1;
  while (seats.some(p => seatName(p.name) === seatName("练习搭档 " + i))) i++;
  return player("练习搭档 " + i, true, true);
}
const credentials = (p: Player) => ({ playerId: p.id, token: p.token });
const deadlineFor = (file: PkmRoomFile, state: PkmGameState, now: number) =>
  state.phase === "finished" ? null : now + (file.players.some(p => p.bot && p.id === state.turnPlayerId) ? PKM_TIMERS.bot : PKM_TIMERS[state.phase]);
function noteMove(file: PkmRoomFile, p: Player, move: PkmAction, at: number) {
  const text = move.type==="takeMega"?"取得了超级进化代币":move.type==="megaEvolve"?"超级进化为"+getPkmCard(move.toId).name:move.type==="shopReserve"?"预订了一张道具":move.type==="shopBuy"?"购入了"+getPkmCard(move.pick.id).name:move.type==="dexCapture"?"使用图鉴捕捉了"+getPkmCard(move.cardId).name:move.type === "capture" ? "捕捉了" + getPkmCard(move.cardId).name
    : move.type === "evolve" ? "进化为" + getPkmCard(move.toId).name
    : move.type === "reserve" ? "预订了一张牌" : move.type === "take" ? "取了球"
    : move.type === "discard" ? "归还了多余的球" : move.type === "skipEvolution" ? "结束本回合，没有进化" : "没有可执行的主动作";
  file.notes = [...(file.notes ?? []).slice(-47), { version: file.version + 1, who: p.name, text, at }];
}

function assertSave(file: PkmRoomFile, code: string) {
  check(file && file.schema === 1 && file.game === "splendor-pokemon" && codePattern.test(code) &&
    file.code === code && typeof file.party === "boolean" && integer(file.version, 0) &&
    integer(file.match, 0) && integer(file.count, PKM_LIMITS.min, PKM_LIMITS.max) &&
    Number.isFinite(file.createdAt) && Number.isFinite(file.updatedAt) &&
    file.seq && typeof file.seq === "object" && !Array.isArray(file.seq) &&
    Array.isArray(file.players) && file.players.length <= file.count, "房间存档格式无效");
  const ids = new Set<string>(), tokens = new Set<string>(), names = new Set<string>();
  for (const p of file.players) {
    check(p && typeof p.id === "string" && /^[0-9a-f]{24}$/.test(p.id) &&
      typeof p.token === "string" && p.token.length >= 24 &&
      typeof p.name === "string" && p.name.trim().length &&
      typeof p.ready === "boolean" && (p.bot === undefined || p.bot === true && p.ready) &&
      (p.takenOver === undefined || p.takenOver === true && p.bot) &&
      (p.trainer === undefined || (PKM_TRAINERS as readonly string[]).includes(p.trainer)) && !ids.has(p.id) && !tokens.has(p.token) &&
      !names.has(seatName(p.name)), "房间座位存档无效");
    ids.add(p.id); tokens.add(p.token); names.add(seatName(p.name));
  }
  check(Object.entries(file.seq).every(([id, n]) => ids.has(id) && integer(n, 1)), "房间操作序号无效");
  check(file.players.some(p => !p.bot) ? file.players.some(p => p.id === file.hostId && !p.bot) : file.hostId === null, "房主存档无效");
  if (file.revokedTokens !== undefined) {
    check(Array.isArray(file.revokedTokens) && file.revokedTokens.length <= 40 &&
      new Set(file.revokedTokens).size === file.revokedTokens.length &&
      file.revokedTokens.every(token => typeof token === "string" && token.length >= 24 && !tokens.has(token)),
    "托管凭证存档无效");
  }
  if (file.vote !== undefined) {
    const vote = file.vote, humans = file.players.filter(p => !p.bot).map(p => p.id);
    check(vote && file.state && file.state.phase !== "finished" && humans.includes(vote.targetId) &&
      vote.by !== vote.targetId && humans.includes(vote.by) && Array.isArray(vote.yes) &&
      new Set(vote.yes).size === vote.yes.length && vote.yes.includes(vote.by) &&
      vote.yes.every(id => id !== vote.targetId && humans.includes(id)) &&
      Number.isFinite(vote.expiresAt) && vote.need === Math.floor((humans.length - 1) / 2) + 1 &&
      vote.yes.length < vote.need, "托管投票存档无效");
  }
  if (file.lastAutomatic) check(ids.has(file.lastAutomatic.playerId) && (file.lastAutomatic.source === "timeout" || file.lastAutomatic.source === "bot"), "系统动作存档无效");
  if (file.notes !== undefined) check(Array.isArray(file.notes) && file.notes.length <= 48 && file.notes.every(n => n && integer(n.version, 1) && typeof n.who === "string" && typeof n.text === "string" && Number.isFinite(n.at)), "笔记存档无效");
  if(file.fanMode!==undefined)check(isFanMode(file.fanMode)&&!!fanRevision(),"同人资料版本缺失，不能恢复该桌");
  const state = file.state;
  const final = file.finalAction;
  if (final) {
    const actor = state?.players.find(p => p.id === final.playerId);
    check(state?.phase === "finished" && actor && integer(final.version, 1, file.version)
      && ["take", "capture", "reserve", "discard", "evolve", "skipEvolution", "pass","takeMega","megaEvolve","shopBuy","shopReserve","dexCapture"].includes(final.kind), "最后一步存档无效");
    if (final.kind === "capture" || final.kind === "evolve" || final.kind === "megaEvolve" || final.kind === "dexCapture") {
      const shown = final.reveal;
      check(shown && actor.captured.includes(shown.cardId), "最后一步未在桌面公开");
      if (final.kind === "evolve"||final.kind==="megaEvolve") check(shown.fromId && actor.tucked.includes(shown.fromId) && (final.kind==="evolve"?shown.paid===undefined:shown.paid&&PKM_BALLS.every(ball=>integer(shown.paid?.[ball],0,10))), "进化回执无效");
      else check(shown.fromId === undefined && shown.paid && PKM_BALLS.every(ball => integer(shown.paid?.[ball], 0, 10)), "捕捉回执无效");
    } else check(final.reveal === undefined, "最后一步不应公开其他牌");
  }
  if (state === null) {
    check(file.deadline === null, "候场存档不应有行动倒计时");
  } else {
    check(ids.size >= PKM_LIMITS.min && state &&
      Array.isArray(state.winners) && state.winners.every(id => ids.has(id)), "对局存档无效");
    if (state.phase === "finished") {
      check(state.turnPlayerId === null && file.deadline === null, "结算存档无效");
    } else {
      check((state.phase === "action" || state.phase === "discard" || state.phase === "evolution") &&
        ids.has(state.turnPlayerId ?? "") && Number.isFinite(file.deadline), "行动存档无效");
    }
  }
}

/** Chosen trainers first (in seat order, first come keeps it), then everyone else gets the next free one. */
function trainersOf(players: readonly { trainer?: PkmTrainer }[]): PkmTrainer[] {
  const used = new Set<PkmTrainer>();
  const out: (PkmTrainer | undefined)[] = players.map(p => {
    if (p.trainer && !used.has(p.trainer)) { used.add(p.trainer); return p.trainer; }
    return undefined;
  });
  return out.map(t => {
    if (t) return t;
    const free = PKM_TRAINERS.find(x => !used.has(x)) ?? PKM_TRAINERS[0];
    used.add(free); return free;
  });
}

export class PkmRoom {
  readonly connections = new Map<string, number>();
  private awayHost?: { id: string; since: number };
  private autoRetryAt = 0;

  constructor(public file: PkmRoomFile, private readonly persist: (file: PkmRoomFile) => void,
    private readonly engine: PkmRoomEngine, readonly clock: () => number) {
    assertSave(file, file.code);
    if (file.state) this.engine.assertPkmInvariants?.(file.state);
    this.observeHost();
  }

  get code() { return this.file.code; }
  get state() { return this.file.state; }
  get phase(): PkmRoomSnapshot["phase"] { return !this.state ? "waiting" : this.state.phase === "finished" ? "finished" : "playing"; }
  hasName(name: string) { return this.file.players.some(p => seatName(p.name) === seatName(name)); }
  me(token: unknown) { return typeof token === "string" && token ? this.file.players.find(p => !p.bot && p.token === token) : undefined; }
  wasTakenOver(token: unknown): token is string {
    return typeof token === "string" && !!this.file.revokedTokens?.includes(token);
  }
  isOnline(id: string) { return this.file.players.some(p => p.id === id && p.bot) || (this.connections.get(id) ?? 0) > 0; }

  save() { this.persist(this.file); } // 全站已批准的换设备凭证轮换。
  private stage(update: (file: PkmRoomFile) => void, at = this.clock()) {
    const draft = structuredClone(this.file);
    update(draft);
    draft.updatedAt = at;
    draft.version++;
    assertSave(draft, this.code);
    this.persist(draft);
    return draft;
  }
  private install(draft: PkmRoomFile) {
    this.file = draft;
    this.observeHost();
  }
  private transaction(update: (file: PkmRoomFile) => void, at = this.clock()) {
    this.install(this.stage(update, at));
  }
  presence(id: string, delta: -1 | 1) {
    if (delta > 0 && !this.connections.size) this.welcomeBack();
    const n = Math.max(0, (this.connections.get(id) ?? 0) + delta);
    if (n) this.connections.set(id, n);
    else this.connections.delete(id);
    this.observeHost();
  }
  /** 全桌都掉线后第一个人回来：轮到的人可能还没连上，这一步至少再留 25 秒，先别替他走。电脑的回合不等。 */
  private welcomeBack(now = this.clock()) {
    const { deadline, state, players } = this.file;
    if (deadline === null || players.some(p => p.bot && p.id === state?.turnPlayerId)) return;
    const until = afterEmpty(deadline, now);
    if (until !== deadline) this.transaction(d => { d.deadline = until; }, now);
  }
  private observeHost(now = this.clock()) {
    const id = this.file.hostId;
    if (!id || this.file.party || this.isOnline(id)) { this.awayHost = undefined; return; }
    if (this.awayHost?.id !== id) this.awayHost = { id, since: now };
  }
  sweepHost(now = this.clock()) {
    this.observeHost(now);
    if (!this.awayHost || now - this.awayHost.since < PKM_TIMERS.hostHandover) return false;
    const next = this.file.players.find(p => !p.bot && p.id !== this.file.hostId && this.isOnline(p.id));
    if (!next) return false;
    this.transaction(d => { d.hostId = next.id; }, now);
    return true;
  }
  syncWaitingHost(seat: PartyGameSeat) {
    if (!this.file.party || this.phase !== "waiting" || seat.game !== "pkm" || seat.code !== this.code ||
      this.me(seat.token)?.id !== seat.playerId || this.file.hostId === seat.playerId) return false;
    this.transaction(d => { d.hostId = seat.playerId; });
    return true;
  }
  claim(name: string, party = false) {
    check(this.file.party === party, "请从房间进入");
    check(this.phase === "waiting", "本局已开始，请等下一局");
    check(this.file.players.length < this.file.count, "房间已满");
    check(!this.hasName(name), "房间里已有这个昵称");
    const p = player(name, party);
    this.transaction(d => { d.players.push(p); d.hostId ??= p.id; });
    return credentials(p);
  }
  private cut(draft: PkmRoomFile, id: string) {
    draft.players = draft.players.filter(p => p.id !== id);
    delete draft.seq[id];
    if (draft.hostId === id) draft.hostId = draft.players.find(p => !p.bot && this.isOnline(p.id))?.id ?? draft.players.find(p => !p.bot)?.id ?? null;
  }
  prepareWaitingLeave(seat: PartyGameSeat, publish: () => void): Transaction | undefined {
    if (!this.file.party || this.phase !== "waiting" || seat.game !== "pkm" ||
      seat.code !== this.code || this.me(seat.token)?.id !== seat.playerId) return;
    const before = this.file;
    const next = this.stage(draft => this.cut(draft, seat.playerId));
    let pending = true;
    return {
      commit: () => {
        if (!pending) return;
        pending = false;
        this.connections.delete(seat.playerId);
        this.install(next);
        publish();
      },
      rollback: () => {
        if (!pending) return;
        pending = false;
        this.persist(before);
      },
    };
  }

  private play(draft: PkmRoomFile, id: string, move: PkmAction, now: number) {
    const state = draft.state;
    check(state && state.phase !== "finished" && state.turnPlayerId === id, "还没有轮到你行动");
    check(move && typeof move === "object" && !Array.isArray(move), "操作无效");
    const next = this.engine.applyPkmAction(state, id, move);
    draft.state = next;
    draft.deadline = deadlineFor(draft, next, now);
    if (next.phase === "finished") {
      const last: SavedFinalAction = { version: draft.version + 1, playerId: id, kind: move.type };
      if (move.type === "capture" || move.type==="dexCapture") {
        const before = state.players.find(p => p.id === id)!.balls;
        const after = next.players.find(p => p.id === id)!.balls;
        const paid = Object.fromEntries(PKM_BALLS.map(ball => [ball, before[ball] - after[ball]])) as PkmTokens;
        last.reveal = { cardId: move.cardId, paid };
      } else if (move.type === "evolve"||move.type==="megaEvolve") {
        last.reveal = { cardId: move.toId, fromId: move.fromId };
        if(move.type==="megaEvolve"){const old=state.players.find(p=>p.id===id)!.balls,now=next.players.find(p=>p.id===id)!.balls;last.reveal.paid=Object.fromEntries(PKM_BALLS.map(b=>[b,old[b]-now[b]])) as PkmTokens;}
      }
      delete draft.vote;
      // Blind reserve and all other terminal moves deliberately persist no card identities.
      draft.finalAction = last;
    }
    noteMove(draft, draft.players.find(p => p.id === id)!, move, now);
  }
  // Align with the site's Cabo/DU moderation: host takeover or a majority of
  // the other real seats; never remove a live engine seat or change its cards.
  private takeOver(draft: PkmRoomFile, target: Player, who: Player, now: number) {
    draft.revokedTokens = [...(draft.revokedTokens ?? []), target.token].slice(-40);
    target.token = randomBytes(32).toString("base64url");
    target.bot = true;
    target.takenOver = true;
    target.ready = true;
    delete draft.seq[target.id];
    delete draft.vote;
    if (draft.hostId === target.id) {
      const humans = draft.players.filter(p => !p.bot);
      draft.hostId = (humans.find(p => this.isOnline(p.id)) ?? humans[0]).id;
    }
    if (draft.state?.turnPlayerId === target.id && draft.deadline !== null) {
      draft.deadline = Math.min(draft.deadline, now + PKM_TIMERS.bot);
    }
    draft.notes = [...(draft.notes ?? []).slice(-47), {
      version: draft.version + 1, who: who.name, text: "让人机接手了" + target.name + "的座位", at: now,
    }];
    return target.id;
  }
  sweepVote(now = this.clock()) {
    if (!this.file.vote || now < this.file.vote.expiresAt) return false;
    this.transaction(d => { delete d.vote; }, now);
    return true;
  }
  act(token: string, version: unknown, seq: unknown, action: PkmRoomAction, now = this.clock()) {
    const me = this.me(token);
    check(me && this.isOnline(me.id), "请重新连接原座位");
    check(action && typeof action === "object" && !Array.isArray(action), "操作无效");
    const previous = this.file.seq[me.id] ?? 0;
    check(integer(seq, 1), "操作序号无效");
    if (seq <= previous) return false;
    check(seq === previous + 1, "操作序号不连续，请重新同步");
    check(integer(version, 0) && version === this.file.version, "牌桌已更新，请重新同步");
    const host = this.file.hostId === me.id;
    const waiting = this.phase === "waiting";
    let removed: string | undefined;
    let takenOver: string | undefined;
    this.transaction(d => {
      switch (action.type) {
        case "SET_FAN_MODE":
          check(host && waiting, "只有房主能在候场调整玩法版本");
          check(fanRevision(), "本桌暂不能开启同人扩展");
          requireFanMode(action.mode); d.fanMode={...action.mode};
          for(const p of d.players)if(!p.bot&&p.id!==me.id)p.ready=false; break;
        case "SET_COUNT":
          check(host && waiting, "只有房主可在候场调整人数");
          check(integer(action.count, PKM_LIMITS.min, PKM_LIMITS.max) && action.count >= d.players.length, "人数应为 2–4，且不少于已入座人数");
          d.count = action.count;
          break;
        case "ADD_BOT":
          check(host && waiting && d.players.length < d.count, "候场有空位时，房主才能添加人机");
          d.players.push(botSeat(d.players));
          break;
        case "REMOVE_BOT":
          check(host && waiting && d.players.some(p => p.id === action.playerId && p.bot), "只有候场房主可以移走人机");
          this.cut(d, action.playerId);
          break;
        case "SET_TRAINER": {
          check(waiting, "只能在候场选择训练家");
          check((PKM_TRAINERS as readonly string[]).includes(action.trainer), "没有这位训练家");
          const mine = d.players.find(p => p.id === me.id)!;
          check(d.players.every(p => p.id === me.id || p.trainer !== action.trainer), "这位训练家已经被选走了");
          mine.trainer = action.trainer;
          // Anyone whose automatic pick collided is re-seated on the next free trainer by trainersOf().
          break;
        }
        case "READY":
          check(waiting, "只在候场准备");
          d.players.find(p => p.id === me.id)!.ready = !me.ready;
          break;
        case "START": {
          check(host && waiting, "只有候场房主可以开局");
          check(d.players.length >= PKM_LIMITS.min, "至少需要两位玩家");
          check(d.players.every(p => p.ready && this.isOnline(p.id)), "请等所有玩家在线并准备");
          const ids = d.players.map(p => p.id);
          check(d.players.some(p => p.id === action.firstPlayerId && !p.bot), "请选在座的最年轻真人作为先手");
          d.state = this.engine.createPkmGame(ids, { firstPlayerId: action.firstPlayerId,...(d.fanMode?{fan:d.fanMode}:{}) });
          d.match++;
          d.deadline = deadlineFor(d, d.state, now);
          delete d.lastAutomatic;
          d.notes = [];
          delete d.finalAction;
          break;
        }
        case "PLAY":
          check((action.move as PkmAction | undefined)?.type !== "pass", "只能在无合法操作时由系统处理");
          this.play(d, me.id, action.move, now);
          delete d.lastAutomatic;
          break;
        case "REMATCH":
          check(host && this.phase === "finished", "只有房主在结算后可以重开");
          check(!d.party, "请从房间的「同一批人再来」开启新桌");
          d.state = null;
          d.deadline = null;
          delete d.lastAutomatic;
          for (const p of d.players) p.ready = !!p.bot;
          d.notes = [];
          delete d.finalAction;
          break;
        case "TAKEOVER":
        case "VOTE_KICK":
        case "VOTE_NO": {
          check(this.phase === "playing", "只有对局中可以处理挂机托管");
          if (d.vote && now >= d.vote.expiresAt) delete d.vote;
          if (action.type === "VOTE_NO") {
            if (!d.vote) break;
            if (d.vote.targetId === me.id || d.vote.by === me.id) delete d.vote;
            else d.vote.yes = d.vote.yes.filter(id => id !== me.id);
            break;
          }
          const target = d.players.find(p => p.id === action.playerId);
          check(target && !target.bot && target.id !== me.id, "只能选择另一位真人玩家");
          if (action.type === "TAKEOVER") {
            check(host, "只有房主可以直接交给人机");
            takenOver = this.takeOver(d, target, me, now);
            break;
          }
          check(!d.vote || d.vote.targetId === target.id, "已有一项投票，请等它结束");
          const need = Math.floor(d.players.filter(p => !p.bot && p.id !== target.id).length / 2) + 1;
          d.vote ??= { targetId: target.id, by: me.id, yes: [], need, expiresAt: now + PKM_TIMERS.takeoverVote };
          if (!d.vote.yes.includes(me.id)) d.vote.yes.push(me.id);
          if (d.vote.yes.length >= need) takenOver = this.takeOver(d, target, me, now);
          break;
        }
        case "LEAVE":
        case "KICK_OFFLINE": {
          check(!d.party && waiting, "只可从普通房候场退出或移出；多人房请用房间菜单");
          const id = action.type === "LEAVE" ? me.id : action.playerId;
          check(typeof id === "string" && d.players.some(p => p.id === id), "该座位已变化");
          check(action.type === "LEAVE" || (host && id !== me.id && !this.isOnline(id)), "只有房主可以移出其他离线席位");
          this.cut(d, id);
          removed = id;
          break;
        }
        case "TRANSFER_HOST":
          check(!d.party && host && d.players.some(p => !p.bot && p.id !== me.id && p.id === action.playerId && this.isOnline(p.id)), "请把房主交给另一位在线玩家");
          d.hostId = action.playerId;
          break;
        default:
          throw Error("操作无效");
      }
      if (removed !== me.id) d.seq[me.id] = seq;
    }, now);
    if (removed) this.connections.delete(removed);
    if (takenOver) this.connections.delete(takenOver);
    if (takenOver || action.type === "PLAY" || action.type === "START") this.autoRetryAt = 0;
    return true;
  }
  tick(now = this.clock()) {
    const { state, deadline } = this.file;
    if (!state || deadline === null || !state.turnPlayerId || !this.connections.size ||
      now < deadline || now < this.autoRetryAt) return false;
    const actor = state.turnPlayerId;
    // 若尚未核实安全的默认动作，不替玩家编造一步。抛错也不写坏存档。
    this.autoRetryAt = now + 3_000;
    const move = this.engine.choosePkmAutoAction(state, actor);
    if (!move) return false;
    this.transaction(d => {
      this.play(d, actor, move, now);
      d.lastAutomatic = { playerId: actor, source: d.players.some(p => p.id === actor && p.bot) ? "bot" : "timeout" };
    }, now);
    this.autoRetryAt = 0;
    return true;
  }
  snapshot(token?: string): PkmRoomSnapshot {
    const me = this.me(token), file = this.file;
    const vote = me && file.vote && this.clock() < file.vote.expiresAt ? file.vote : undefined;
    let finalAction: PkmFinalAction | undefined;
    if (me && file.finalAction) {
      const { reveal, version, playerId, kind } = file.finalAction;
      finalAction = { version, playerId, kind, ...(reveal ? {
        reveal: { card: getPkmCard(reveal.cardId),
          ...(reveal.fromId ? { from: getPkmCard(reveal.fromId) } : {}),
          ...(reveal.paid ? { paid: { ...reveal.paid } } : {}) },
      } : {}) };
    }
    return {
      code: this.code, version: file.version, mySeat: me?.id ?? null, hostId: file.hostId,
      players: file.players.map((p, seat) => ({ id: p.id, name: p.name, seat, connected: this.isOnline(p.id), ready: p.ready, bot: !!p.bot, trainer: trainersOf(file.players)[seat]! })),
      count: file.count,...(fanRevision()&&me?{fanSettings:{mode:{...(file.fanMode??FAN_OFF)}}}:{}), match: file.match, party: file.party, phase: this.phase,
      view: me && file.state ? this.engine.viewPkmGame(file.state, me.id) : null,
      deadline: file.deadline, serverNow: this.clock(),
      notes: (file.notes ?? []).map(n => ({ ...n })),
      ...(finalAction ? { finalAction } : {}),
      ...(vote ? { vote: { ...vote, yes: [...vote.yes] } } : {}),
      ...(!me && this.wasTakenOver(token) ? { kicked: true } as const : {}),
      ...(me ? { nextSeq: (file.seq[me.id] ?? 0) + 1 } : {}),
      ...(file.lastAutomatic ? { lastAutomatic: { ...file.lastAutomatic } } : {}),
    };
  }
  partyResult() {
    if (!this.file.party || this.phase !== "finished" || !this.state) return null;
    const table = this.file.players;
    // Only seats originally held by party members count, even if one was
    // replaced mid-game. Never compress the indices and award the next member.
    const humans = table.filter(p => !p.bot || p.takenOver);
    if (!humans.length) return null;
    const order = this.engine.viewPkmGame(this.state, humans[0].id).ranking;
    const ranking = order.map(p => humans.findIndex(s => s.id === p.id)).filter(i => i >= 0);
    check(ranking.length === humans.length && new Set(ranking).size === humans.length &&
      order.every(p => integer(p.rank, 1, table.length)), "结算座位无效");
    // 排名包含人机，不过累计派对积分只发给真实入桌的派对成员。
    const points = humans.map(p => table.length - order.find(r => r.id === p.id)!.rank + 1);
    return { finished: true as const, ranking, points };
  }
}

export function attachPkm(io: Server, directory: string, opts: RoomOpts, engine: PkmRoomEngine) {
  const clock = opts.clock ?? Date.now;
  mkdirSync(directory, { recursive: true });
  const rooms = new Map<string, PkmRoom>();
  const channel = (code: string) => "pkm:" + code;
  const persist = (file: PkmRoomFile) => {
    const dest = join(directory, file.code + ".json");
    const temp = dest + ".tmp";
    writeFileSync(temp, JSON.stringify(file), { mode: 0o600 });
    renameSync(temp, dest);
  };
  for (const f of readdirSync(directory).filter(n => /^[A-HJ-NP-Z2-9]{4}\.json$/.test(n))) {
    try {
      const file: PkmRoomFile = JSON.parse(readFileSync(join(directory, f), "utf8"));
      check(file.code === f.slice(0, 4), "房间代码与文件不匹配");
      rooms.set(file.code, new PkmRoom(file, persist, engine, clock));
    } catch {
      // 不将读出的坏存档或引擎数据写到公开日志。
      console.warn("跳过无法恢复的宝可梦房间", f);
    }
  }
  function drop(room: PkmRoom) {
    rmSync(join(directory, room.code + ".json"), { force: true });
    rooms.delete(room.code);
  }
  const lifecycle = tokenRoomLifecycle(io, "pkm", rooms, directory, channel, { remove: drop });
  function owned(room: PkmRoom, p: Player) {
    return !room.file.party || partyOwnsSeat(io, "pkm", room.code, p.id, p.token);
  }
  function snapshot(room: PkmRoom, token?: string) {
    const p = room.me(token);
    return room.snapshot(p && owned(room, p) ? p.token : room.wasTakenOver(token) ? token : undefined);
  }
  function broadcast(room: PkmRoom) {
    lifecycle.refresh(room);
    for (const id of io.sockets.adapter.rooms.get(channel(room.code)) ?? []) {
      const s = io.sockets.sockets.get(id);
      if (s?.data.pkmRoom === room) s.emit(E.update, snapshot(room, s.data.pkmToken));
    }
  }
  const protectedRoom = (code: string) =>
    !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "pkm", code);
  const capacity: RoomCapacity = { maxRooms: opts.maxRooms, idleMs: opts.idleMs, isProtected: protectedRoom };
  const prune = (age: number, protectedAt: (code: string) => boolean, now: number, limit = Infinity) => {
    let freed = 0;
    const candidates = [...rooms.values()].sort((a, b) => a.file.updatedAt - b.file.updatedAt);
    for (const r of candidates) {
      if (freed >= limit) break;
      // 满额提前腾位只回收闲置候场或结算；进行中的无连接桌按自然 TTL，不提前终止。
      if (now - r.file.updatedAt < age || protectedAt(r.code) ||
          (age < opts.idleMs && r.phase === "playing")) continue;
      drop(r);
      lifecycle.cancel(r);
      freed++;
    }
    return freed;
  };
  function create(party: boolean, names: string[] = [], hostIndex = 0, addBots = 0, replayFan?:FanMode) {
    const clean = names.map(nickname);
    check(integer(addBots, 0, PKM_LIMITS.max - clean.length) && clean.length <= PKM_LIMITS.max && (!party || clean.length > 0), "房间人数不符");
    check(new Set(clean.map(seatName)).size === clean.length, "房间里有重复昵称");
    reserveRoomSlot({ rooms, prune: (age, busy, _systemNow, limit) => prune(age, busy, clock(), limit) }, capacity);
    const now = clock();
    let code: string;
    do code = Array.from({ length: 4 }, () => CHARS[randomInt(CHARS.length)]).join("");
    while (rooms.has(code));
    const players = clean.map(s => player(s, party));
    for (let i = 0; i < addBots; i++) players.push(botSeat(players));
    const file: PkmRoomFile = {
      schema: 1, game: "splendor-pokemon", code, party, ...(party&&replayFan&&fanRevision()&&isFanMode(replayFan)?{fanMode:{...replayFan}}:{}),
      players, hostId: (players[hostIndex] && !players[hostIndex].bot ? players[hostIndex] : players.find(p => !p.bot))?.id ?? null, count: PKM_LIMITS.max,
      version: 0, seq: {}, match: 0, state: null, deadline: null, createdAt: now, updatedAt: now,
    };
    const room = new PkmRoom(file, persist, engine, clock);
    room.save();
    rooms.set(code, room);
    return { room, seats: players.filter(p => !p.bot).map(credentials) };
  }
  function find(value: unknown) {
    const r = rooms.get(roomCode(value));
    check(r, "没找到这个宝可梦房间");
    return r;
  }
  const tick = (at = clock()) => {
    for (const r of rooms.values()) {
      try {
        const reassigned = r.sweepHost(at);
        const voteExpired = r.sweepVote(at);
        const mayResume = !r.file.party || r.file.players.some(p => !p.bot && r.isOnline(p.id) && owned(r, p));
        const moved = mayResume && r.tick(at);
        if (reassigned || voteExpired || moved) broadcast(r);
      } catch {
        console.warn("宝可梦房间自动处理未成功，已保留当前状态", r.code);
      }
    }
  };
  const cadence = setInterval(tick, 350);
  const cleanup = setInterval(() => prune(opts.idleMs, protectedRoom, clock()), 60_000);
  cadence.unref();
  cleanup.unref();
  const close = () => { clearInterval(cadence); clearInterval(cleanup); for (const r of rooms.values()) lifecycle.cancel(r); };
  onEngineClose(io, close);

  type Input = { code?: unknown; token?: unknown; name?: unknown; version?: unknown; seq?: unknown; action?: PkmRoomAction; reclaim?: unknown; emote?: unknown };
  io.on("connection", (socket: Socket) => {
    const leave = () => {
      const old: PkmRoom | undefined = socket.data.pkmRoom;
      const p = old?.me(socket.data.pkmToken);
      if (old) {
        if (p) old.presence(p.id, -1);
        socket.leave(channel(old.code));
      }
      delete socket.data.pkmRoom;
      delete socket.data.pkmToken;
      delete socket.data.pkmPlayerId;
      if (old && rooms.get(old.code) === old) broadcast(old);
    };
    const bind = (room: PkmRoom, token?: string) => {
      const p = room.me(token);
      if (socket.data.pkmRoom === room && socket.data.pkmToken === p?.token) return;
      leave();
      socket.data.pkmRoom = room;
      if (p) {
        socket.data.pkmToken = p.token;
        socket.data.pkmPlayerId = p.id;
        room.presence(p.id, 1);
      }
      socket.join(channel(room.code));
    };
    const handle = (event: string, action: (request: Input) => object) =>
      socket.on(event, (req, ack) => {
        if (typeof ack !== "function") return;
        try { ack({ ok: true, ...action(req && typeof req === "object" ? req : {}) }); }
        catch (e) { ack({ ok: false, error: e instanceof Error ? e.message : "房间操作失败" }); }
      });
    handle(E.create, req => {
      const { room, seats } = create(false, req.name === undefined ? [] : [nickname(req.name)]);
      bind(room, seats[0]?.token);
      broadcast(room);
      return { code: room.code, ...seats[0], snapshot: snapshot(room, seats[0]?.token) };
    });
    handle(E.join, req => {
      const room = find(req.code), p = room.me(req.token);
      if (!p && room.wasTakenOver(req.token)) {
        leave();
        return { code: room.code, snapshot: snapshot(room, req.token) };
      }
      if (room.file.party) check(p && owned(room, p), "请从原房间进入子桌");
      else if (req.token !== undefined && req.token !== null && req.token !== "") check(p, "入座凭证已失效，请重新入座");
      bind(room, p?.token);
      broadcast(room);
      return { code: room.code, snapshot: snapshot(room, p?.token) };
    });
    handle(E.claim, req => {
      const room = find(req.code), name = nickname(req.name);
      check(!room.file.party, "请先加入房间，等待分配座位");
      check(socket.data.pkmRoom !== room || !room.me(socket.data.pkmToken), "你已经在这个房间入座");
      if (room.hasName(name)) {
        if (req.reclaim !== true) return { nameTaken: name, snapshot: room.snapshot() };
        if (lifecycle.forRoom(room).request(name, socket)) return { pending: true, snapshot: room.snapshot() };
      }
      const seat = room.claim(name);
      bind(room, seat.token);
      broadcast(room);
      return { code: room.code, ...seat, snapshot: snapshot(room, seat.token) };
    });
    lifecycle.attach(socket, broadcast);
    handle(E.act, req => {
      const room = find(req.code), p = room.me(req.token);
      check(!room.wasTakenOver(req.token), "本局座位已交给人机，不能再次入座");
      check(p && owned(room, p) && socket.data.pkmRoom === room && socket.data.pkmToken === p.token, "请先连回你的座位");
      try {
        check(req.action, "请选择操作");
        const consumed = room.act(p.token, req.version, req.seq, req.action);
        if (!room.me(p.token)) bind(room);
        if (consumed) broadcast(room);
        return { consumed, snapshot: snapshot(room, socket.data.pkmToken) };
      } catch (e) {
        return { ok: false, consumed: false, error: e instanceof Error ? e.message : "操作失败", snapshot: snapshot(room, p.token) };
      }
    });
    handle("pkm:emote", req => {
      const room = find(req.code), p = room.me(req.token);
      check(p && owned(room, p) && socket.data.pkmRoom === room && socket.data.pkmToken === p.token, "请先连回你的座位");
      check(typeof req.emote === "string" && Object.hasOwn(PKM_EMOTES, req.emote), "请选择已有表情");
      const now = clock();
      check(now - (socket.data.pkmLastEmoteAt ?? -Infinity) >= 1500, "表情发得太快，请稍候");
      socket.data.pkmLastEmoteAt = now;
      for (const id of io.sockets.adapter.rooms.get(channel(room.code)) ?? []) {
        const recipient = io.sockets.sockets.get(id);
        const player = room.me(recipient?.data.pkmToken);
        if (recipient?.data.pkmRoom === room && player && owned(room, player)) {
          recipient.emit("pkm:emote-show", { code: room.code, name: p.name, emote: req.emote as PkmEmote });
        }
      }
      return {};
    });
    socket.on("disconnect", leave);
  });

  function locate(code: string, token?: string | null) {
    const r = rooms.get(roomCode(code));
    return !!r && !r.file.party && (token ? !!r.me(token) : r.phase !== "finished");
  }
  const findOrdinary = (code: string) => {
    const r = rooms.get(roomCode(code));
    return !!r && !r.file.party;
  };
  return { rooms, create, broadcast, locate, findOrdinary, prune, tick, close };
}
export type PkmStore = ReturnType<typeof attachPkm>;
