// Cascadia's authoritative table. The full tile stack / animal bag stays here.
// Human clocks run only while the active player is offline and somebody is still at the table.
import { randomBytes, randomInt } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import {
  ANIMALS, HABITATS, BASE_LETTERS, LETTERS, isCaMode, applyAction, chooseCaAutoAction, chooseCaQuickAutoAction, createGame, publicView, quickPosition, validateCatalog, validateExpansionCatalog,
  type CaAction, type CaConfig, type CaState, type CaView, type Catalog,
} from "../../../packages/shared/src/ca/engine.ts";
import { caScenario, configureCaScenario } from "../../../packages/shared/src/ca/scenario-catalog.ts";
import { QUICK_MARKET_TURNS, QUICK_MIN_PLAYERS, QUICK_PAIRS, QUICK_SCENARIO_NOTICE, validateQuickStock } from "../../../packages/shared/src/ca/quick.ts";
import type { LandmarkExpansionCatalog } from "../../../packages/shared/src/ca/landmark-types.ts";
import {
  CA_EVENTS as E, CA_LIMITS, CA_EXPANSION_MAX, CA_OFFLINE_MS, CA_VOTE_MS, CA_ONLINE_REPLY_MS,
  type CaCommand, type CaLastPlacement, type CaRoomView, type CaSeatView, type CaTakeoverNotice, type CaTakeoverVote,
} from "../../../packages/shared/src/ca-protocol.ts";
import { onEngineClose } from "./engine-close.ts";
import { attachedRoomReclaim, seatName, type PartyGameSeat } from "./reclaim.ts";
import { reserveRoomSlot } from "./room-capacity.ts";
import { partyOwnsRoom, partyOwnsSeat } from "./token-room-lifecycle.ts";

const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE = /^[A-HJ-NP-Z2-9]{4}$/;
// First-game A cards are printed and visible in the client selector. Nothing unselected silently randomises.
const FIRST_CARDS = { bear: "A", elk: "A", salmon: "A", hawk: "A", fox: "A" } as const;
const DEFAULT: CaConfig = { mode: "standard", cards: FIRST_CARDS };
const STOCK_NOTICE = "基础版栖息地与起始板块尚未核对齐全，暂不能开局（CHECK_REQUIRED）。";
const EXPANSION_NOTICE = "官方扩展组件尚未核齐，暂不能开启地标或扩展地块（CHECK_REQUIRED）。";
const WILDLIFE_NOTICE = "扩展动物计分卡尚未开放（CHECK_REQUIRED）。";
const usesExpansionStock = (config: CaConfig) => config.landmarks === true || config.expansionTiles === true;
const configuredLimit = (config: CaConfig) => usesExpansionStock(config) ? CA_EXPANSION_MAX : CA_LIMITS.max;
const configuredMinimum = (config: CaConfig) => config.quick ? QUICK_MIN_PLAYERS : CA_LIMITS.min;
type ExpansionSupport = Readonly<{ catalog: LandmarkExpansionCatalog | null; wildlife: boolean }>;
const NO_EXPANSION: ExpansionSupport = { catalog: null, wildlife: false };
const inKeystoneSetup = (view: CaView | null) => view?.landmarks?.setupTiles != null;
export const CA_BOT_MS = 700, CA_HOST_MS = 45_000;
const rng = () => randomInt(0x100000000) / 0x100000000;
type Player = { id: string; name: string; token: string | null; bot?: true; managed?: true };
type File = {
  schema: 1; game: "cascadia"; code: string; party: boolean; hostId: string | null;
  players: Player[]; version: number; match: number; updatedAt: number; config: CaConfig;
  state: CaState | null; systemMove?: CaRoomView["systemMove"]; replayOnly?: true;
  vote?: CaTakeoverVote; takeoverNotice?: CaTakeoverNotice;
  lastPlacement?: CaLastPlacement;
};
type Options = {
  maxRooms: number; idleMs: number; clock?: () => number;
  parentFor?: (code: string) => string | undefined;
  /** Independent, trusted rollout switch for the 15 verified expansion wildlife scoring cards. */
  allowExpansionWildlife?: boolean;
};
const cleanCode = (v: unknown) => typeof v === "string" ? v.trim().toUpperCase() : "";
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const integer = (x: unknown, min: number, max = Number.MAX_SAFE_INTEGER): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= min && x <= max;
function need(x: unknown, why: string): asserts x { if (!x) throw Error(why); }
const nick = (x: unknown) => {
  need(typeof x === "string" && x.trim(), "请填写昵称");
  return Array.from(x.trim()).slice(0, 16).join("");
};
const makePlayer = (name: string, bot = false): Player => ({
  id: randomBytes(12).toString("hex"), name,
  token: bot ? null : randomBytes(32).toString("base64url"), ...(bot ? { bot: true } : {}),
});
function botSeat(players: Player[]) {
  let n = 1;
  while (players.some(p => seatName(p.name) === "人机" + n)) n++;
  return makePlayer("人机" + n, true);
}
const credentials = (p: Player) => {
  need(!p.bot && p.token, "人机不能领取玩家凭证");
  return { playerId: p.id, token: p.token };
};
function configFrom(raw: unknown): CaConfig {
  const flags = ["landmarks", "expansionTiles", "expansionWildlife", "quick"] as const;
  need(object(raw) && isCaMode(raw.mode) &&
    Object.keys(raw).every(k => ["mode", "cards", "familyMajority", "scenarioId", ...flags].includes(k)), "玩法设置无效");
  need(flags.every(k => raw[k] === undefined || typeof raw[k] === "boolean"), "扩展玩法设置无效");
  need(raw.familyMajority === undefined || typeof raw.familyMajority === "boolean", "多数奖励选项无效");
  if (raw.scenarioId !== undefined) {
    need(raw.quick !== true, QUICK_SCENARIO_NOTICE);
    const scenario = caScenario(raw.scenarioId);
    need(scenario, "未找到该官方剧本");
    return configureCaScenario(scenario);
  }
  need(raw.mode !== "intermediate" || raw.expansionWildlife !== true, "中级玩法只用同一张动物计分卡");
  const out: CaConfig = { mode: raw.mode, ...(raw.mode === "standard" ? { cards: { ...FIRST_CARDS } } : {}) };
  if (raw.familyMajority !== undefined) out.familyMajority = raw.familyMajority;
  for (const k of flags) if (typeof raw[k] === "boolean") out[k] = raw[k];
  if (out.landmarks) out.expansionTiles = true; // Official Landmarks stock includes the expansion tiles.
  if (raw.cards !== undefined) {
    const letters = out.expansionWildlife ? LETTERS : BASE_LETTERS;
    need(object(raw.cards) && Object.entries(raw.cards).every(([a, v]) =>
      ANIMALS.some(x => x === a) && letters.some(letter => letter === v)), "动物计分卡无效");
    if (out.mode !== "intermediate") out.cards = { ...out.cards, ...raw.cards } as CaConfig["cards"];
  }
  return out;
}
function checkExpansion(config: CaConfig, expansion: ExpansionSupport) {
  need(!usesExpansionStock(config) || expansion.catalog, EXPANSION_NOTICE);
  need(!config.expansionWildlife || expansion.wildlife, WILDLIFE_NOTICE);
}
function moveFrom(raw: unknown): CaAction {
  need(object(raw), "请选择当前可做的行动");
  if (raw.type === "clear-triple") return { type: "clear-triple" };
  if (raw.type === "refresh") {
    need(Array.isArray(raw.indices) && raw.indices.length > 0 && raw.indices.length <= 4 &&
      raw.indices.every(i => integer(i, 0, 3)) && new Set(raw.indices).size === raw.indices.length, "要替换的标记位置无效");
    return { type: "refresh", indices: [...raw.indices] };
  }
  const coord = (x: unknown): x is number => integer(x, -64, 64);
  if (raw.type === "setup-keystone") {
    need(integer(raw.tileIndex, 0, CA_EXPANSION_MAX - 1) && coord(raw.q) && coord(raw.r) &&
      integer(raw.rotation, 0, 5), "起始原生板块、落点或方向无效");
    return { type: "setup-keystone", tileIndex: raw.tileIndex, q: raw.q, r: raw.r, rotation: raw.rotation };
  }
  const pos = raw.wildlifeAt, landmarkCardId = raw.landmarkCardId;
  const validCard = landmarkCardId === undefined || (typeof landmarkCardId === "string" && landmarkCardId.length > 0 && landmarkCardId.length <= 96);
  const validPosition = pos === null || (object(pos) && coord(pos.q) && coord(pos.r));
  if (raw.type === "quick-place" || raw.type === "quick-swap") {
    const t = raw.ticket, pairIdOK = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 96;
    need(object(t) && integer(t.afterMarket, 1, QUICK_MARKET_TURNS - 1) && integer(t.revision, 0),
      "个人供应的时段凭证无效");
    const ticket = { afterMarket: t.afterMarket, revision: t.revision };
    if (raw.type === "quick-swap") {
      need(pairIdOK(raw.firstPairId) && pairIdOK(raw.secondPairId), "请选择个人供应的两组动物");
      return { type: "quick-swap", ticket, firstPairId: raw.firstPairId, secondPairId: raw.secondPairId };
    }
    need(pairIdOK(raw.pairId) && coord(raw.q) && coord(raw.r) && integer(raw.rotation, 0, 5) && validPosition && validCard,
      "个人配对、落点、方向或地标卡无效");
    return { type: "quick-place", ticket, pairId: raw.pairId, q: raw.q, r: raw.r, rotation: raw.rotation,
      wildlifeAt: pos === null ? null : { q: pos.q as number, r: pos.r as number },
      ...(landmarkCardId !== undefined ? { landmarkCardId } : {}) };
  }
  need(raw.type === "place" && integer(raw.tileIndex, 0, 3) && integer(raw.tokenIndex, 0, 3) &&
    coord(raw.q) && coord(raw.r) && integer(raw.rotation, 0, 5) &&
    validPosition && validCard,
    "板块、方向、动物位置或地标计分卡无效");
  return { type: "place", tileIndex: raw.tileIndex, tokenIndex: raw.tokenIndex, q: raw.q, r: raw.r,
    rotation: raw.rotation, wildlifeAt: pos === null ? null : { q: pos.q as number, r: pos.r as number },
    ...(landmarkCardId !== undefined ? { landmarkCardId } : {}) };
}

const otherHumans = (players: readonly Player[], target: string) => players.filter(p => !p.bot && p.id !== target);
const voteNeed = (players: readonly Player[], target: string) => Math.floor(otherHumans(players, target).length / 2) + 1;
function copyPlacement({ match, turn, seatId, tileId, tileIndex, tokenIndex, animal,
  position: { q, r }, rotation, wildlifeAt, earnedNature }: CaLastPlacement): CaLastPlacement {
  return { match, turn, seatId, tileId, tileIndex, tokenIndex, animal, position: { q, r }, rotation,
    wildlifeAt: wildlifeAt ? { q: wildlifeAt.q, r: wildlifeAt.r } : null, earnedNature };
}
function validate(file: File, code: string) {
  need(file?.game === "cascadia" && file.schema === 1 && CODE.test(code) && file.code === code &&
    typeof file.party === "boolean" && Number.isFinite(file.updatedAt) && integer(file.match, 0) &&
    integer(file.version, 0) && Array.isArray(file.players), "房间存档无效");
  need(file.players.length <= configuredLimit(configFrom(file.config)), "房间存档人数与玩法不符");
  const ps = file.players;
  let human = true;
  const tokens = new Set<string>();
  for (const p of ps) {
    need(p && /^[a-f0-9]{24}$/.test(p.id) && typeof p.name === "string" && p.name === nick(p.name), "座位无效");
    need(p.managed === undefined || (p.managed === true && !p.bot && file.state), "托管座位存档无效");
    if (p.bot === true) { human = false; need(p.token === null, "人机不能有登录凭证"); }
    else {
      need(human && p.bot === undefined && typeof p.token === "string" && p.token.length >= 24 && !tokens.has(p.token), "座位顺序或凭证无效");
      tokens.add(p.token);
    }
  }
  need(new Set(ps.map(p => p.id)).size === ps.length && new Set(ps.map(p => seatName(p.name))).size === ps.length &&
    (ps.length ? ps.some(p => !p.bot && p.id === file.hostId) : file.hostId === null), "昵称或房主无效");
  need(!file.replayOnly || file.party, "再开一局标记无效");
  if (file.state !== null) {
    const view = publicView(file.state);
    // The engine may randomise player order. Match IDs, never use engine array indices as room seats.
    need(view && view.scenarioId === file.config.scenarioId && ps.length >= 1 && view.players.length === ps.length &&
      new Set(view.players.map(p => p.seatId)).size === ps.length &&
      view.players.every(p => ps.some(s => s.id === p.seatId)) &&
      (view.phase === "ended" ? view.activeSeatId === null && view.results?.length === ps.length :
        view.phase === "playing" && ps.some(p => p.id === view.activeSeatId)), "对局与座位不一致");
  }
  if (file.lastPlacement !== undefined) {
    const receipt = file.lastPlacement, state = file.state;
    need(receipt && state && receipt.match === file.match &&
      receipt.turn === state.turn - (state.phase === "playing" ? 1 : 0) &&
      integer(receipt.turn, 1) && integer(receipt.tileIndex, 0, 3) && integer(receipt.tokenIndex, 0, 3) &&
      ANIMALS.includes(receipt.animal), "上一手回执无效");
    const board = state.players.find(p => p.seatId === receipt.seatId)?.board;
    // A bonus can later append to the same board without replacing its accepted market receipt.
    const last = state.quickStock ? board?.slice(3).find(c => c.tile.id === receipt.tileId) : board?.at(-1);
    const target = receipt.wildlifeAt && board?.find(c => c.q === receipt.wildlifeAt!.q && c.r === receipt.wildlifeAt!.r);
    need(board && board.length > 3 && last?.tile.id === receipt.tileId && last.rotation === receipt.rotation &&
      last.q === receipt.position?.q && last.r === receipt.position?.r &&
      (receipt.wildlifeAt === null || target && target.animal === receipt.animal) &&
      receipt.earnedNature === !!(target && target.tile.keystone), "上一手回执与公开棋盘不一致");
  }
  if (file.systemMove) {
    const m = file.systemMove;
    need(!!file.state && integer(m.seat, 0, ps.length - 1) &&
      (m.source === "bot" ? !!ps[m.seat].bot : (m.source === "timeout" || m.source === "managed") && !ps[m.seat].bot), "代打记录无效");
  }
  if (file.vote) {
    const v = file.vote, electorate = otherHumans(ps, v.targetId);
    need(file.state?.phase === "playing" && ps.some(p => p.id === v.targetId && !p.bot && !p.managed) &&
      electorate.some(p => p.id === v.by && !p.managed) && Array.isArray(v.yes) && Array.isArray(v.no) &&
      v.yes.includes(v.by) && integer(v.id, 1, file.version) && Number.isFinite(v.expiresAt) &&
      (v.targetMode === "offline" ? v.respondUntil === undefined && v.yes.length < v.need :
        v.targetMode === "idle" && file.state.activeSeatId === v.targetId &&
          v.respondUntil === v.expiresAt - CA_VOTE_MS + CA_ONLINE_REPLY_MS) &&
      v.need === voteNeed(ps, v.targetId) && new Set([...v.yes, ...v.no]).size === v.yes.length + v.no.length &&
      [...v.yes, ...v.no].every(id => electorate.some(p => p.id === id && !p.managed)), "托管投票存档无效");
  }
  if (file.takeoverNotice) {
    const n = file.takeoverNotice;
    need(file.state && Number.isFinite(n.at) && ps.some(p => p.id === n.targetId && !p.bot) &&
      (n.by === undefined || ps.some(p => p.id === n.by && !p.bot)) &&
      ["managed", "resumed", "vote-cancelled", "vote-expired", "target-returned", "kept-control"].includes(n.kind), "托管回执存档无效");
  }
}

export class CaRoom {
  readonly connections = new Map<string, Set<string>>();
  lastPresence: number;
  private readonly offlineSince = new Map<string, number>();
  private timer?: { seat: number; match: number; turn: number; setup: boolean; source: "bot" | "timeout" | "managed"; ends: number };
  private hostAway?: { id: string; since: number };
  private idleClock?: { match: number; turn: number; setup: boolean; seatId: string; since: number };
  private memo?: { state: CaState; info: CaView };

  constructor(public file: File, private persist: (f: File) => void,
    readonly catalog: Catalog | null, readonly clock: () => number,
    private readonly expansion: ExpansionSupport = NO_EXPANSION) {
    validate(file, file.code);
    this.lastPresence = file.updatedAt;
    this.observe();
  }
  get code() { return this.file.code; }
  get seatLimit() { return this.expansion.catalog ? configuredLimit(this.file.config) : CA_LIMITS.max; }
  get info(): CaView | null {
    const s = this.file.state;
    if (!s) return null;
    if (this.memo?.state !== s) this.memo = { state: s, info: publicView(s) };
    return this.memo.info;
  }
  get phase(): CaRoomView["phase"] { return !this.info ? "waiting" : this.info.phase === "ended" ? "finished" : "playing"; }
  get turn() {
    const id = this.info?.activeSeatId;
    if (!id) return null;
    const i = this.file.players.findIndex(p => p.id === id);
    return i < 0 ? null : i;
  }
  me(token: unknown) { return typeof token === "string" && token ? this.file.players.find(p => !p.bot && p.token === token) : undefined; }
  online(id: string) { return !!this.connections.get(id)?.size; }
  save() { this.persist(this.file); } // Used by the site's approved, atomic seat credential rotation.
  private stage(fn: (f: File) => void) {
    const next = structuredClone(this.file);
    fn(next); next.version++; next.updatedAt = this.clock();
    validate(next, this.code);
    this.persist(next); // A failed write cannot install any part of a turn.
    return next;
  }
  private change(fn: (f: File) => void) { this.file = this.stage(fn); this.observe(); }
  presence(id: string, sid: string, on: boolean) {
    const ids = this.connections.get(id) ?? new Set<string>(), wasOnline = ids.size > 0;
    if (on) ids.add(sid); else ids.delete(sid);
    if (ids.size) this.connections.set(id, ids); else this.connections.delete(id);
    this.lastPresence = this.clock();
    this.observe(this.lastPresence);
    if (on && !wasOnline && this.idleClock?.seatId === id) this.idleClock.since = this.lastPresence;
  }
  private observe(now = this.clock()) {
    const f = this.file, i = this.turn, active = i === null ? null : f.players[i];
    for (const id of this.offlineSince.keys()) if (!f.players.some(p => p.id === id)) this.offlineSince.delete(id);
    for (const p of f.players) {
      if (p.bot || this.online(p.id)) this.offlineSince.delete(p.id);
      else if (!this.offlineSince.has(p.id)) this.offlineSince.set(p.id, now);
    }
    if (!f.party && f.hostId && !this.online(f.hostId)) {
      if (this.hostAway?.id !== f.hostId) this.hostAway = { id: f.hostId, since: now };
    } else this.hostAway = undefined;
    const view = this.info, t = view?.turn, setup = inKeystoneSetup(view);
    if (!active || t === undefined) this.idleClock = undefined;
    else if (this.idleClock?.match !== f.match || this.idleClock.turn !== t || this.idleClock.setup !== setup || this.idleClock.seatId !== active.id)
      this.idleClock = { match: f.match, turn: t, setup, seatId: active.id, since: now };
    const staffed = f.players.some(p => !p.bot && this.online(p.id));
    if (i === null || !active || t === undefined || !staffed || (!active.bot && !active.managed && this.online(active.id))) { this.timer = undefined; return; }
    const source = active.bot ? "bot" : active.managed ? "managed" : "timeout";
    // The last reverse-order draft often has the same actor and turn number as the first regular turn.
    if (this.timer?.seat !== i || this.timer.match !== f.match || this.timer.turn !== t || this.timer.setup !== setup || this.timer.source !== source)
      this.timer = { seat: i, match: f.match, turn: t, setup, source, ends: now + (source === "timeout" ? CA_OFFLINE_MS : CA_BOT_MS) };
  }

  private endVote(f: File, kind: Exclude<CaTakeoverNotice["kind"], "managed" | "resumed">, now: number, by?: string) {
    if (!f.vote) return;
    f.takeoverNotice = { kind, targetId: f.vote.targetId, ...(by ? { by } : {}), at: now };
    delete f.vote;
  }
  private voteInterruption(v: CaTakeoverVote, now: number) {
    if (now >= v.expiresAt) return "vote-expired" as const;
    if (v.targetMode === "offline") return this.online(v.targetId) ? "target-returned" as const : null;
    // An online proposal never follows a person to another turn or changes into an offline proposal.
    if (!this.online(v.targetId)) return "vote-cancelled" as const;
    const eligibility = this.eligibility(this.file.players.find(p => p.id === v.targetId));
    return eligibility?.kind !== "idle" || eligibility.at > now ? "kept-control" as const : null;
  }
  /** Online idle alone doesn't move a piece. An explicit quorum and a response window are both required. */
  sweepVote(now = this.clock()) {
    const v = this.file.vote;
    if (!v) return false;
    const kind = this.voteInterruption(v, now);
    if (kind) { this.change(f => this.endVote(f, kind, now)); return true; }
    if (v.yes.length >= v.need && v.respondUntil !== undefined && now >= v.respondUntil &&
      this.file.players.some(p => !p.bot && !p.managed && p.id !== v.targetId && this.online(p.id))) {
      this.change(f => this.handToBot(f, f.players.find(p => p.id === v.targetId)!, v.yes.at(-1)!, now));
      return true;
    }
    return false;
  }
  private eligibility(p: Player | undefined): { kind: "offline" | "idle"; at: number } | undefined {
    if (!p || p.bot || p.managed) return;
    if (this.online(p.id)) {
      const idle = this.idleClock;
      if (idle?.seatId === p.id) return { kind: "idle", at: idle.since + CA_OFFLINE_MS };
      return;
    }
    const away = this.offlineSince.get(p.id);
    if (away !== undefined) return { kind: "offline", at: away + CA_OFFLINE_MS };
  }
  private handToBot(f: File, target: Player, by: string, now: number) {
    target.managed = true; // Keep identity, credential, turn order and score index unchanged.
    delete f.vote;
    f.takeoverNotice = { kind: "managed", targetId: target.id, by, at: now };
  }

  private applyGameMove(f: File, seatId: string, action: CaAction) {
    const before = f.state!, after = applyAction(before, seatId, action, rng);
    f.state = after;
    if (action.type !== "place") return;
    const { tileIndex, tokenIndex, q, r, rotation, wildlifeAt } = action;
    const target = wildlifeAt && after.players.find(p => p.seatId === seatId)?.board
      .find(c => c.q === wildlifeAt.q && c.r === wildlifeAt.r);
    // Use the market before the refill. Cross-pair spending can offset the earned nature in the total.
    f.lastPlacement = {
      match: f.match, turn: before.turn, seatId, tileId: before.market[tileIndex].tile.id,
      tileIndex, tokenIndex, animal: before.market[tokenIndex].animal, position: { q, r }, rotation,
      wildlifeAt, earnedNature: !!(target && target.tile.keystone),
    };
  }

  tick(now = this.clock()) {
    this.observe(now);
    let changed = this.sweepVote(now);
    if (this.hostAway && now - this.hostAway.since >= CA_HOST_MS) {
      const next = this.file.players.find(p => !p.bot && this.online(p.id));
      if (next) { this.change(f => { f.hostId = next.id; }); changed = true; }
    }
    const timer = this.timer, s = this.file.state;
    if (s && timer && now >= timer.ends) {
      const p = this.file.players[timer.seat];
      // Setup drafts and ordinary turns are both atomic, but must never share a timeout.
      const action = chooseCaAutoAction(this.info!);
      need(action.type === (timer.setup ? "setup-keystone" : "place"), "当前没有可代打的完整操作");
      this.change(f => {
        this.applyGameMove(f, p.id, action);
        if (action.type === "place" && f.state!.quickStock && timer.source !== "timeout") {
          const bonus = chooseCaQuickAutoAction(publicView(f.state!), p.id);
          if (bonus) this.applyGameMove(f, p.id, bonus);
        }
        if (f.state!.phase === "ended") delete f.vote;
        f.systemMove = { seat: timer.seat, source: timer.source };
      });
      changed = true;
    }
    return changed;
  }
  claim(name: string, party = false) {
    need(this.phase === "waiting" && this.file.party === party && !this.file.replayOnly, "本局已开始或仅限上一局玩家");
    const clean = nick(name), p = makePlayer(clean);
    need(!this.file.players.some(s => seatName(s.name) === seatName(clean)), "昵称已有人使用");
    this.change(f => {
      if (f.players.length >= this.seatLimit) {
        need(f.players.at(-1)?.bot, "座位已满");
        f.players.pop(); // A newcomer replaces a bot before the game starts.
      }
      const firstBot = f.players.findIndex(s => s.bot);
      f.players.splice(firstBot < 0 ? f.players.length : firstBot, 0, p);
      f.hostId ??= p.id;
    });
    return credentials(p);
  }
  private cut(f: File, id: string) {
    f.players = f.players.filter(p => p.id !== id);
    if (f.hostId === id) f.hostId = (f.players.find(p => !p.bot && this.online(p.id)) ?? f.players.find(p => !p.bot))?.id ?? null;
    if (!f.hostId) f.players = [];
  }
  leaveSeat(p: Player, version: unknown) {
    need(!this.file.party && this.phase === "waiting" && this.file.version === version, "桌面已变更，不能离座");
    this.change(f => this.cut(f, p.id));
    this.connections.delete(p.id);
  }
  syncPartyHost(seat: PartyGameSeat) {
    if (!this.file.party || this.phase !== "waiting" || seat.game !== "ca" || seat.code !== this.code ||
        this.me(seat.token)?.id !== seat.playerId || this.file.hostId === seat.playerId) return false;
    this.change(f => { f.hostId = seat.playerId; });
    return true;
  }
  prepareWaitingLeave(seat: PartyGameSeat, publish: () => void) {
    if (!this.file.party || this.phase !== "waiting" || seat.game !== "ca" || seat.code !== this.code || this.me(seat.token)?.id !== seat.playerId) return;
    const before = this.file, after = this.stage(f => this.cut(f, seat.playerId));
    let staged = true;
    return {
      commit: () => { if (staged) { staged = false; this.connections.delete(seat.playerId); this.file = after; this.observe(); publish(); } },
      rollback: () => { if (staged) { staged = false; this.persist(before); } },
    };
  }

  act(p: Player, version: unknown, command: unknown, match?: unknown) {
    const current = this.me(p.token);
    need(current?.id === p.id && this.online(p.id), "请先连回原座位");
    p = current;
    need(object(command), "请选择有效操作");
    const quick = command.type === "ACT" && object(command.input) &&
      (command.input.type === "quick-place" || command.input.type === "quick-swap");
    // An unrelated player's bonus must not invalidate my button. The match plus
    // per-seat window/revision guard a quick action even when its room version is stale.
    if (quick) need(match === this.file.match && integer(version, 0, this.file.version), "这份个人供应凭证不属于当前对局");
    else need(this.file.version === version, "桌面已更新，请按最新状态重试");
    need(!p.managed || command.type === "RESUME_CONTROL", "本座位正在托管，请先收回操作");
    const host = this.file.hostId === p.id, waiting = this.phase === "waiting", now = this.clock();
    this.change(f => {
      switch (command.type as CaCommand["type"]) {
        case "START":
          need(host && waiting && f.players.every(s => s.bot || this.online(s.id)), "只有在座房主可在全员在线时开局");
          need(this.catalog, STOCK_NOTICE);
          f.config = configFrom(command.options === undefined ? f.config : command.options);
          checkExpansion(f.config, this.expansion);
          need(f.players.length <= configuredLimit(f.config), "5–6 人开局必须开启扩展地块或地标玩法");
          need(f.players.length >= configuredMinimum(f.config), "快速局需要至少两席，单人请关闭快速局");
          f.state = createGame(f.players.map(s => s.id), f.config, this.catalog, rng, this.expansion.catalog ?? undefined);
          f.match++; delete f.systemMove; delete f.vote; delete f.takeoverNotice; delete f.lastPlacement; break;
        case "SET_CONFIG": {
          need(host && waiting, "只有房主能在候场调整玩法");
          const cfg = configFrom(command.options);
          checkExpansion(cfg, this.expansion);
          need(f.players.length <= configuredLimit(cfg), "请先将座位减至四席，再关闭扩展地块");
          f.config = cfg; break;
        }
        case "ACT":
          need(this.phase === "playing" && f.state && (quick || f.state.activeSeatId === p.id), "还没轮到你");
          this.applyGameMove(f, p.id, moveFrom(command.input));
          if (quick) break; // not the current market actor's turn, timer or vote
          if (f.vote?.targetMode === "idle" && f.vote.targetId === p.id) this.endVote(f, "kept-control", now, p.id);
          if (f.state.phase === "ended") delete f.vote;
          delete f.systemMove; break;
        case "RESUME_CONTROL": {
          need(this.phase === "playing", "本局不再接受操作");
          if (p.managed) {
            const seat = f.players.find(s => s.id === p.id)!;
            delete seat.managed;
            f.takeoverNotice = { kind: "resumed", targetId: p.id, by: p.id, at: now };
          } else {
            need(f.vote?.targetMode === "idle" && f.vote.targetId === p.id && now < f.vote.expiresAt, "当前没有关于你的有效托管提案");
            this.endVote(f, "kept-control", now, p.id);
          }
          break;
        }
        case "TAKEOVER":
        case "VOTE_KICK":
        case "VOTE_NO":
        case "CANCEL_VOTE": {
          need(this.phase === "playing", "只能在对局中设置挂机托管");
          if (f.vote) need(!this.voteInterruption(f.vote, now), "上一项投票已结束，请按最新状态操作");
          if (command.type === "CANCEL_VOTE") {
            need(f.vote?.targetId === command.playerId && f.vote?.id === command.voteId && f.vote?.by === p.id, "只有发起者可以撤销这次投票");
            this.endVote(f, "vote-cancelled", now, p.id); break;
          }
          const target = f.players.find(s => s.id === command.playerId);
          need(target && target.id !== p.id && !target.bot && !target.managed, "请选择另一位尚未托管的真人");
          const eligible = this.eligibility(target);
          need(eligible && now >= eligible.at, "仅可选择连续离线满 90 秒，或当前回合已 90 秒无有效操作的玩家");
          need(!f.vote || f.vote.targetId === target.id, "已有一项投票，请等它结束");
          if (command.type === "TAKEOVER") {
            need(host && !f.party, "仅普通房房主可以直接托管；派对子桌请投票");
            need(eligible.kind === "offline", "在线玩家只能发起投票，本人可以保留操作");
            this.handToBot(f, target, p.id, now); break;
          }
          // Distinguish a delayed "yes" from a new proposal, even across an expired vote/reconnect.
          need(f.vote ? f.vote.id === command.voteId : command.voteId === undefined, "这项托管投票已变化，请重新选择");
          if (command.type === "VOTE_NO") {
            need(f.vote, "当前没有可投票的提案");
            need(f.vote.by !== p.id, "发起者可撤销该投票");
            need(!f.vote.no.includes(p.id), "已记录你的不同意");
            f.vote.yes = f.vote.yes.filter(id => id !== p.id);
            f.vote.no.push(p.id);
          } else {
            f.vote ??= { id: f.version + 1, targetId: target.id, by: p.id, yes: [], no: [],
              need: voteNeed(f.players, target.id), expiresAt: now + CA_VOTE_MS, targetMode: eligible.kind,
              ...(eligible.kind === "idle" ? { respondUntil: now + CA_ONLINE_REPLY_MS } : {}) };
            need(!f.vote.yes.includes(p.id), "已记录你的同意");
            f.vote.no = f.vote.no.filter(id => id !== p.id);
            f.vote.yes.push(p.id);
            if (f.vote.yes.length >= f.vote.need && now >= (f.vote.respondUntil ?? 0)) this.handToBot(f, target, p.id, now);
          }
          break;
        }
        case "ADD_BOT":
          need(waiting && host && f.players.length < this.seatLimit, "房主只能在候场有空位时加入人机");
          f.players.push(botSeat(f.players)); break;
        case "REMOVE_BOT":
          need(waiting && host && f.players.some(s => s.bot && s.id === command.playerId), "没有可移除的人机座位");
          this.cut(f, command.playerId as string); break;
        case "KICK_OFFLINE":
          need(waiting && host && !f.party && f.players.some(s => !s.bot && s.id === command.playerId && s.id !== p.id && !this.online(s.id)), "只能在普通房候场移除其他离线座位");
          this.cut(f, command.playerId as string); break;
        case "TRANSFER":
          need(host && !f.party && f.players.some(s => !s.bot && s.id === command.playerId && s.id !== p.id && this.online(s.id)), "请选择另一位在线玩家接任房主");
          f.hostId = command.playerId as string; break;
        case "REMATCH":
          need(host && !f.party && this.phase === "finished", "请待结算后由房主再开一局");
          f.state = null;
          for (const seat of f.players) delete seat.managed;
          delete f.systemMove; delete f.vote; delete f.takeoverNotice; delete f.lastPlacement; break;
        default: throw Error("桌面不接受此操作");
      }
    });
    if ((command.type === "ACT" || command.type === "RESUME_CONTROL") && this.idleClock?.seatId === p.id)
      this.idleClock.since = now;
  }
  private standings() {
    const scores = this.info?.results;
    if (this.phase !== "finished" || !scores) return null;
    const index = new Map(this.file.players.map((p, i) => [p.id, i]));
    // Remaining nature is the printed tiebreak. Identical totals and nature remain shared ranks.
    return scores.map(s => ({ i: index.get(s.seatId)!, total: s.total, nature: s.nature }))
      .sort((a, b) => b.total - a.total || b.nature - a.nature || a.i - b.i);
  }
  partyResult() {
    const standings = this.standings();
    if (!this.file.party || !standings) return null;
    const humans = standings.filter(s => !this.file.players[s.i].bot);
    const points = this.file.players.map(() => 0);
    for (const s of humans) points[s.i] = humans.length - humans.filter(h => h.total > s.total || h.total === s.total && h.nature > s.nature).length;
    return { finished: true as const, ranking: humans.map(s => s.i), points };
  }
  view(token?: unknown): CaRoomView {
    this.observe();
    const f = this.file, p = this.me(token), me = p ? f.players.indexOf(p) : -1;
    const seats: CaSeatView[] = f.players.map(seat => {
      const { id, name, bot, managed } = seat, eligibility = p && this.phase === "playing" ? this.eligibility(seat) : undefined;
      return { id, name, online: !!bot || this.online(id), ...(bot ? { bot } : {}), ...(managed ? { managed } : {}),
        ...(eligibility ? { takeoverEligibleAt: eligibility.at, takeoverKind: eligibility.kind } : {}) };
    });
    const absent = seats.filter(s => !s.online).length, now = this.clock(), minimum = configuredMinimum(f.config);
    const vote = p && f.vote && !this.voteInterruption(f.vote, now) ? f.vote : undefined;
    return {
      code: f.code, version: f.version, match: f.match, party: f.party, phase: this.phase, seats, seatLimit: this.seatLimit, hostId: f.hostId, me,
      config: f.config, readyToDeal: !!this.catalog, ...(!this.catalog ? { catalogNotice: STOCK_NOTICE } : {}),
      expansionReady: !!this.catalog && !!this.expansion.catalog,
      ...(!this.expansion.catalog ? { expansionNotice: EXPANSION_NOTICE } : {}),
      expansionWildlifeReady: !!this.catalog && this.expansion.wildlife,
      ...(!this.expansion.wildlife ? { expansionWildlifeNotice: WILDLIFE_NOTICE } : {}),
      startGate: this.phase === "waiting" ? {
        minimum, online: seats.filter(s => !s.bot && s.online).length, absent,
        ready: !!this.catalog && p?.id === f.hostId && absent === 0 && seats.length >= minimum,
      } : null,
      info: this.info, ranking: this.standings()?.map(s => s.i) ?? null, turn: this.turn,
      waitingForReconnect: this.turn !== null && !seats[this.turn].online && !seats[this.turn].managed,
      deadline: this.timer?.ends ?? null, serverNow: now, ...(f.systemMove ? { systemMove: f.systemMove } : {}),
      ...(vote ? { vote: { ...vote, yes: [...vote.yes], no: [...vote.no] } } : {}),
      ...(p && f.takeoverNotice ? { takeoverNotice: { ...f.takeoverNotice } } : {}),
      ...(f.lastPlacement ? { lastPlacement: copyPlacement(f.lastPlacement) } : {}),
    };
  }
}

/** catalog=null is deliberate: an unresolved manifest cannot be replaced by a generated deck. */
export function attachCascadia(io: Server, directory: string, opts: Options, catalog: Catalog | null,
  expansionCatalog: LandmarkExpansionCatalog | null = null) {
  // A malformed future data update may disable a feature, never the other site rooms.
  if (catalog) try { validateCatalog(catalog); } catch { catalog = null; }
  if (expansionCatalog) try { validateExpansionCatalog(expansionCatalog); } catch { expansionCatalog = null; }
  const expansion: ExpansionSupport = { catalog: catalog ? expansionCatalog : null, wildlife: !!catalog && opts.allowExpansionWildlife === true };
  function settings(raw: unknown = DEFAULT) {
    const cfg = configFrom(raw);
    checkExpansion(cfg, expansion);
    return cfg;
  }
  const availableSeatLimit = expansion.catalog ? CA_EXPANSION_MAX : CA_LIMITS.max;
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const rooms = new Map<string, CaRoom>(), clock = opts.clock ?? Date.now;
  const channel = (code: string) => "ca:" + code;
  const created = new Map<string, { name: string; code: string; token: string; until: number }>();
  function persist(f: File) {
    const path = join(directory, f.code + ".json");
    try { writeFileSync(path + ".tmp", JSON.stringify(f), { mode: 0o600 }); renameSync(path + ".tmp", path); }
    catch { throw Error("房间未能保存，本次操作没有生效"); }
  }
  const reclaim = attachedRoomReclaim<CaRoom>(io, "ca", channel, r => r.save(), {
    host: r => r.file.hostId, tokenSession: true, roomKey: "caRoom", seatKey: "caToken", playerKey: "caPlayerId",
    find: code => rooms.get(code), isPartySeat: (code, id, token) => partyOwnsSeat(io, "ca", code, id, token),
  });
  const owned = (r: CaRoom, p?: Player) => !r.file.party ||
    (!!p?.token && partyOwnsSeat(io, "ca", r.code, p.id, p.token));
  function detach(s: Socket) {
    const old = s.data.caRoom as CaRoom | undefined;
    if (!old) return;
    if (s.data.caPlayerId) old.presence(s.data.caPlayerId, s.id, false);
    delete s.data.caRoom; delete s.data.caToken; delete s.data.caPlayerId;
    void s.leave(channel(old.code));
    return old;
  }
  function authorised(r: CaRoom, s: Socket) {
    const p = r.me(s.data.caToken);
    return owned(r, p) && (!s.data.caToken || !!p);
  }
  function evictStale(r: CaRoom) {
    let changed = false;
    for (const sid of [...(io.sockets.adapter.rooms.get(channel(r.code)) ?? [])]) {
      const s = io.sockets.sockets.get(sid);
      if (!s || s.data.caRoom !== r || authorised(r, s)) continue;
      detach(s); changed = true;
      s.emit(E.detached, { code: r.code, reason: "原座位已关闭，请从房间入口重新进入。" });
    }
    return changed;
  }
  function broadcast(r: CaRoom) {
    evictStale(r);
    reclaim.refresh(r);
    for (const sid of io.sockets.adapter.rooms.get(channel(r.code)) ?? []) {
      const s = io.sockets.sockets.get(sid);
      if (s?.data.caRoom === r) s.emit(E.update, r.view(s.data.caToken));
    }
  }
  function drop(r: CaRoom) {
    rmSync(join(directory, r.code + ".json"), { force: true });
    rooms.delete(r.code);
    reclaim.detachDissolvedRoom(r, E.closed);
    r.connections.clear();
  }
  const protectedRoom = (code: string) => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "ca", code);
  const touched = (r: CaRoom) => Math.max(r.file.updatedAt, r.lastPresence);
  function prune(age: number, isProtected: (c: string) => boolean, now = clock(), limit = Infinity) {
    let removed = 0;
    for (const r of [...rooms.values()].sort((a, b) => touched(a) - touched(b))) {
      if (removed >= limit) break;
      if (isProtected(r.code) || now - touched(r) < age || (age < opts.idleMs && r.phase === "playing")) continue;
      drop(r); removed++;
    }
    return removed;
  }
  function create(party: boolean, names: string[], addBots = 0, hostIndex = 0, settings: CaConfig = DEFAULT, replayOnly = false) {
    const clean = names.map(nick), cfg = configFrom(settings);
    checkExpansion(cfg, expansion);
    const seatLimit = configuredLimit(cfg);
    need(clean.length >= 1 && clean.length <= seatLimit && integer(addBots, 0, seatLimit - clean.length) &&
      integer(hostIndex, -1, clean.length - 1) && new Set(clean.map(seatName)).size === clean.length, "人数、昵称或房主不符");
    reserveRoomSlot({ rooms, prune: (age, isBusy, _now, limit) => prune(age, isBusy, clock(), limit) },
      { maxRooms: opts.maxRooms, idleMs: opts.idleMs, isProtected: protectedRoom });
    let code: string;
    do { code = Array.from({ length: 4 }, () => ABC[randomInt(ABC.length)]).join(""); }
    while (rooms.has(code) || opts.parentFor?.(code) || existsSync(join(directory, code + ".json")));
    const players = clean.map(n => makePlayer(n)), seats = players.map(credentials);
    for (let i = 0; i < addBots; i++) players.push(botSeat(players));
    const file: File = {
      schema: 1, game: "cascadia", code, party, version: 0, match: 0, updatedAt: clock(), players,
      hostId: players[Math.max(0, hostIndex)].id, config: cfg, state: null, ...(replayOnly ? { replayOnly: true } : {}),
    };
    const room = new CaRoom(file, persist, catalog, clock, expansion);
    room.save(); rooms.set(code, room); return { room, seats };
  }
  // Reject a truncated/foreign save rather than publish a board that cannot legally draw to completion.
  // Count stock, not shuffled order; private identities are never included in an acknowledgement.
  function validStock(s: CaState, cfg: CaConfig) {
    const expanded = usesExpansionStock(cfg), landmarks = cfg.landmarks === true, waiting = s.landmarks?.setupTiles;
    if (!catalog || (expanded && !expansion.catalog) || (cfg.expansionWildlife && !expansion.wildlife) ||
        !!s.landmarks !== landmarks || !!s.expansionTiles !== expanded || !!s.expansionWildlife !== !!cfg.expansionWildlife ||
        !!s.quickStock !== !!cfg.quick ||
        s.mode !== cfg.mode || s.scenarioId !== cfg.scenarioId || (landmarks && waiting === undefined) ||
        (waiting != null && !Array.isArray(waiting)) ||
        !Array.isArray(s.deck) || !Array.isArray(s.bag) || !Array.isArray(s.market) ||
        !Array.isArray(s.retiring?.animals) || !Array.isArray(s.retiring?.tiles) || !Array.isArray(s.players) ||
        s.market.length !== (s.phase === "ended" || waiting != null ? 0 : 4)) return false;
    const scenario=caScenario(cfg.scenarioId);
    if(scenario&&(ANIMALS.some(a=>s.cards[a]!==scenario.cards[a])||s.familyMajority!==true))return false;
    const fixed=scenario?.landmarkCards;
    if(fixed&&(!s.landmarks||s.landmarks.offers.length!==10||HABITATS.some(h=>
      s.landmarks!.offers.filter(c=>c.habitat===h).map(c=>c.letter).sort().join("")!==[...fixed[h]].sort().join("")
    )))return false;
    if (waiting != null && (s.phase !== "playing" || s.turn !== 1 || !waiting.length || !waiting.every(t => t.keystone))) return false;
    const allowed = new Set([
      ...catalog.tiles,
      ...(expanded ? expansion.catalog!.tiles : []),
    ].map(t => t.id));
    if (s.quickStock) validateQuickStock(s.quickStock, quickPosition(s));
    const reserve = s.quickStock?.seats.flatMap(q => [...q.pairs]) ?? [];
    const added = (id:string) => s.quickStock ? QUICK_PAIRS - s.quickStock.seats.find(p => p.seatId === id)!.pairs.length : 0;
    const maxTurns = s.quickStock ? QUICK_MARKET_TURNS : 20;
    if (!s.players.every(p => Array.isArray(p.board) && integer(p.turns, 0, maxTurns) && integer(p.nature, 0) &&
        (waiting != null ? p.turns === 0 && (p.board.length === 3 || p.board.length === 4) :
          p.board.length === p.turns + added(p.seatId) + (landmarks ? 4 : 3)))) return false;
    if (s.quickStock && s.phase === "ended" && s.players.some(p => p.turns !== maxTurns)) return false;
    if (waiting != null && (waiting.length !== s.players.filter(p => p.board.length === 3).length ||
        !s.players.some(p => p.seatId === s.activeSeatId && p.board.length === 3))) return false;
    if (s.landmarks && !s.players.some(p => p.seatId === s.landmarks!.firstSeatId)) return false;
    const placed = s.players.flatMap(p => p.board.slice(3).map(c => c.tile));
    const tiles = s.deck.concat(s.retiring.tiles, s.market.map(m => m.tile), reserve.map(m => m.tile), placed, waiting ?? []);
    const tileCount = 20 * Math.max(2, s.players.length) + 3 + (landmarks ? s.players.length : 0);
    if (tiles.length !== tileCount || !tiles.every(t => allowed.has(t.id)) ||
        new Set(tiles.map(t => t.id)).size !== tiles.length) return false;
    const animals = [...s.bag, ...s.retiring.animals, ...s.market.map(m => m.animal), ...reserve.map(m => m.animal),
      ...s.players.flatMap(p => p.board.flatMap(c => c.animal ? [c.animal] : []))];
    const perAnimal = expanded ? 27 : 20;
    return animals.length === ANIMALS.length * perAnimal && ANIMALS.every(a => animals.filter(x => x === a).length === perAnimal);
  }
  let restored = false;
  function restore() {
    if (restored) return;
    restored = true;
    for (const e of readdirSync(directory, { withFileTypes: true })) {
      if (!e.isFile() || !/^[A-HJ-NP-Z2-9]{4}\.json$/.test(e.name)) continue;
      try {
        const path = join(directory, e.name);
        if (statSync(path).size > 1_000_000) continue;
        const f = JSON.parse(readFileSync(path, "utf8")) as File;
        if (f.code !== e.name.slice(0, -5) || !f.players.length || clock() - f.updatedAt >= opts.idleMs ||
            f.players.length > availableSeatLimit || f.party && !partyOwnsRoom(io, "ca", f.code) ||
            f.state && !validStock(f.state, f.config) || rooms.has(f.code)) continue;
        rooms.set(f.code, new CaRoom(f, persist, catalog, clock, expansion));
      } catch { /* A damaged/private file cannot publish a partial game or credentials. */ }
    }
  }
  function tick(now = clock()) {
    for (const r of rooms.values()) {
      if (!io.sockets.adapter.rooms.get(channel(r.code))?.size) continue;
      const changed = evictStale(r);
      if (r.file.party && !partyOwnsRoom(io, "ca", r.code)) continue;
      try { if (r.tick(now) || changed) broadcast(r); }
      catch { /* A failed atomic save leaves the last legal move/restorable table intact. */ }
    }
  }
  const timer = setInterval(tick, 250), cleanup = setInterval(() => {
    prune(opts.idleMs, protectedRoom);
    for (const [key, x] of created) if (clock() >= x.until || !rooms.has(x.code)) created.delete(key);
  }, 60_000);
  timer.unref(); cleanup.unref();
  function close() { clearInterval(timer); clearInterval(cleanup); for (const r of rooms.values()) reclaim.cancel(r); }
  onEngineClose(io, close);

  const find = (raw: unknown): CaRoom => {
    const room = rooms.get(cleanCode(raw));
    need(room && (!room.file.party || partyOwnsRoom(io, "ca", room.code)), "这个房间不存在或已关闭");
    return room;
  };
  io.on("connection", s => {
    const handle = (event: string, handler: (req: Record<string, unknown>) => object) => s.on(event, (raw, ack) => {
      if (typeof ack !== "function") return;
      try { ack({ ok: true, ...handler(object(raw) ? raw : {}) }); }
      catch (e) { ack({ ok: false, error: e instanceof Error ? e.message : "操作未完成" }); }
    });
    function bind(r: CaRoom, p?: Player) {
      need(owned(r, p), "请从原派对房进入");
      if (s.data.caRoom !== r || s.data.caToken !== p?.token) {
        const old = detach(s);
        if (old && old !== r && rooms.has(old.code)) broadcast(old);
        s.data.caRoom = r;
        if (p?.token) {
          s.data.caToken = p.token; s.data.caPlayerId = p.id;
          r.presence(p.id, s.id, true);
          try { r.sweepVote(); } catch { /* Rejoin remains valid even if recording the cancellation has to retry. */ }
        }
        void s.join(channel(r.code));
      }
      broadcast(r);
      return { code: r.code, snapshot: r.view(p?.token) };
    }
    function attached(code: unknown) {
      const r = find(code);
      need(s.data.caRoom === r && authorised(r, s), "请重新连接原房间");
      return r;
    }
    handle(E.create, req => {
      const name = nick(req.name), key = req.requestId;
      need(typeof key === "string" && /^[a-f0-9]{48}$/.test(key), "请重新点击创建房间");
      const before = created.get(key);
      if (before) {
        const r = find(before.code), p = r.me(before.token);
        need(before.name === name && p, "原开房请求已失效");
        return { ...credentials(p), ...bind(r, p) };
      }
      const { room, seats } = create(false, [name]);
      created.set(key, { code: room.code, token: seats[0].token, name, until: clock() + 15 * 60_000 });
      return { ...seats[0], ...bind(room, room.me(seats[0].token)) };
    });
    handle(E.join, req => {
      const r = find(req.code), p = r.me(req.token);
      if (r.file.party && !p) {
        const parent = opts.parentFor?.(r.code);
        need(!req.token && parent, "请从原派对房进入");
        return { parent };
      }
      if (req.token) need(p, "原座位凭证已失效");
      return bind(r, p);
    });
    handle(E.claim, req => {
      const r = attached(req.code), name = nick(req.name), me = r.me(s.data.caToken);
      need(!r.file.party, "请从派对房入座");
      if (me) { need(seatName(me.name) === seatName(name), "你已在自己的座位"); return { ...credentials(me), ...bind(r, me) }; }
      if (r.file.players.some(p => seatName(p.name) === seatName(name))) {
        if (req.reclaim !== true) return { nameTaken: name, snapshot: r.view() };
        if (reclaim.forRoom(r).request(name, s)) return { pending: true, snapshot: r.view() };
      }
      const seat = r.claim(name);
      return { ...seat, ...bind(r, r.me(seat.token)) };
    });
    handle("seat:reclaim-decide:ca", req => {
      const r = attached(req.code);
      need(!r.file.party && typeof req.id === "string" && typeof req.allow === "boolean" &&
        reclaim.decide(r, req.id, s, req.allow), "认领请求已结束");
      broadcast(r); return {};
    });
    handle("room:version:ca", req => ({ version: attached(req.code).file.version }));
    handle(E.act, req => {
      const r = attached(req.code), p = r.me(s.data.caToken);
      need(p && req.token === p.token, "请重新连接自己的座位");
      try { r.act(p, req.version, req.command, req.match); broadcast(r); return { snapshot: r.view(p.token) }; }
      catch (e) { return { ok: false, error: e instanceof Error ? e.message : "操作未生效", snapshot: r.view(p.token) }; }
    });
    handle(E.leave, req => {
      const r = attached(req.code), p = r.me(s.data.caToken);
      need(!r.file.party, "请用派对栏返回");
      const preserved = !!p && r.phase !== "waiting";
      if (p && !preserved && r.file.players.filter(s => !s.bot).length === 1) {
        need(r.file.version === req.version, "桌面已更新");
        drop(r); return { preserved: false };
      }
      if (p && !preserved) r.leaveSeat(p, req.version);
      detach(s); broadcast(r);
      return { preserved };
    });
    handle("room:dissolve:ca", req => {
      const r = attached(req.code), p = r.me(s.data.caToken);
      need(!r.file.party && p && p.id === r.file.hostId && req.version === r.file.version, "仅当前普通房房主可解散，请核对桌面");
      drop(r); return {};
    });
    s.on("disconnect", () => { const r = detach(s); if (r && rooms.has(r.code)) broadcast(r); });
  });
  return { rooms, create, drop, broadcast, restore, prune, tick, close, availableSeatLimit,
    settings, seatLimitFor(cfg?: CaConfig) { return configuredLimit(settings(cfg)); },
    findOrdinary(code: string) { const r = rooms.get(cleanCode(code)); return !!r && !r.file.party; },
    locate(code: string, token?: string | null) {
      const r = rooms.get(cleanCode(code));
      return !!r && !r.file.party && r.phase !== "finished" && (!token || !!r.me(token));
    },
  };
}
export type CaStore = ReturnType<typeof attachCascadia>;
