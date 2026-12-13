/**
 * 骗子酒馆（代号 lt）规则引擎：纯函数 reduceLT(state, command)。
 *
 * 机制参考 Liar's Deck 公开规则整理（debigare.com，D 级），本站版本：
 * - 按人数组牌，正好发完（4 人：A、K、Q各 6 张，小丑 2 张；见 COMPOSITION）。小丑永远算真话。
 * - 每轮翻一张「今晚目标牌」（A/K/Q之一），每个还在桌上的人发 5 张。
 * - 轮到你：暗出 1–3 张，声称都是目标牌；或者揭穿上家（每轮第一手不能揭穿）。
 * - 揭穿：翻开上家刚出的牌，有一张不是目标牌也不是小丑 → 上家喝罚酒；全是真的 → 揭穿的人喝。
 * - 每人面前 6 杯酒，其中 1 杯有毒，顺序谁都不知道，整场不重洗；喝到毒酒就出局。
 * - 剩最后一人获胜。
 * 恶魔牌模式（devil）：还剩 3 人以上时，每轮目标牌里有 1 张是恶魔牌，只能单独出；
 * 被揭穿翻开时，除了出牌的人，揭穿者和其他手里还有牌的人都要喝一杯。
 * 本站裁定见 docs/liars-tavern/RULES.md（HR-LT-01…）。
 */

export type Kind = "bread" | "cheese" | "apple" | "rat";
export type Order = Exclude<Kind, "rat">;
export const ORDERS: Order[] = ["bread", "cheese", "apple"];
export const KIND_NAME: Record<Kind, string> = { bread: "A", cheese: "K", apple: "Q", rat: "小丑" };
export const HAND = 5;
export const CUPS = 6;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
/** 按桌上人数组牌（HR-LT-09，2026-12-14 改）：牌正好发完，A/K/Q 张数相同，真牌约四成，方便算牌 */
export const COMPOSITION: Record<number, { each: number; rats: number }> = {
  2: { each: 3, rats: 1 }, 3: { each: 4, rats: 3 }, 4: { each: 6, rats: 2 }, 5: { each: 7, rats: 4 },
  6: { each: 9, rats: 3 }, 7: { each: 10, rats: 5 }, 8: { each: 12, rats: 4 },
};
export interface Comp { each: number; rats: number }
export const compFor = (aliveCount: number): Comp => COMPOSITION[Math.max(2, Math.min(8, aliveCount))];
export type Seconds = 0 | 30 | 60;
/** 揭穿后亮牌、喝酒的演出时间 */
export const REVEAL_MS = 7_000;

export interface Card { id: number; kind: Kind; devil?: boolean }
export type Mode = "classic" | "devil" | "dice";
export const MODES: Record<Mode, { name: string; blurb: string }> = {
  classic: { name: "经典", blurb: "目标牌和小丑算真话，揭穿错了的一方喝一杯。" },
  devil: { name: "恶魔牌", blurb: "3 人以上时，每轮有一张目标牌是恶魔牌，只能单独出。它被揭穿时，除了出它的人，揭穿者和手里还有牌的人全都要喝一杯。" },
  dice: { name: "叫骰", blurb: "每人暗摇 5 颗骰子。轮流喊全桌至少有几个某点，数量必须增加，或同数量提高点数。1 只算 1。揭穿后数够了揭穿者喝，否则上家喝。" },
};
/** 恶魔牌最少要几个人还在桌上才生效 */
export const DEVIL_MIN = 3;
export interface Bid { who: number; count: number; face: number }
export interface Play { who: number; cards: Card[] }

export interface Player {
  name: string;
  hand: Card[];
  /** 6 杯酒，true 是毒酒；只在服务器 */
  cups: boolean[];
  drunk: number;
  out: boolean;
}

export interface Drink { who: number; /** 第几杯（0 起） */ cup: number; poison: boolean }
export interface Reveal {
  rolls?: number[][]; hits?: number;
  caller: number;
  accused: number;
  cards: Card[];
  lie: boolean;
  /** 翻出的是恶魔牌 */
  devil: boolean;
  /** 这次要喝的人（经典只有一人；恶魔牌可能多人，按座位顺序） */
  drinks: Drink[];
  /** 被逼揭穿（只剩自己有牌） */
  forced: boolean;
}

export type LTEvent =
  | { t: "ROUND"; round: number; order: Order; starter: number }
  | ({ t: "BID" } & Bid)
  | { t: "PLAY"; who: number; n: number; auto?: boolean }
  | { t: "CALL"; caller: number; accused: number; cards: Card[]; lie: boolean; devil: boolean; forced: boolean; auto?: boolean }
  | { t: "DRINK"; who: number; cup: number; poison: boolean }
  | { t: "SKIP"; who: number }
  | { t: "END"; winner: number };

export type Phase = "PLAY" | "REVEAL" | "FINISHED";

export interface LTState {
  dice?: number[][]; bid?: Bid;
  players: Player[];
  phase: Phase;
  round: number;
  order: Order;
  turn: number;
  /** 本轮出过的牌，最后一项是上家刚出的 */
  pile: Play[];
  reveal: Reveal | null;
  /** 出局顺序（先出局的在前） */
  outOrder: number[];
  outRound?: Record<number, number>;
  winner: number | null;
  seconds: Seconds;
  mode: Mode;
  /** 本轮牌组构成 */
  comp?: Comp;
  /** 本轮的恶魔牌 id（没有就是 null） */
  devilId: number | null;
  rng: number;
  deadline: number | null;
  seq: Record<string, number>;
  events: LTEvent[];
  eventNo: number;
}

export type Command =
  | { type: "BID"; actor: number; seq: number; now: number; count: number; face: number }
  | { type: "PLAY"; actor: number; seq: number; now: number; cards: number[] }
  | { type: "CALL"; actor: number; seq: number; now: number }
  | { type: "TIMEOUT"; actor: "server"; seq: number; now: number };

export interface CreateOptions { seed: number; seconds?: Seconds; mode?: Mode; now?: number }

const fail = (msg: string): never => { throw new Error(msg); };
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function rand(s: { rng: number }): number {
  // mulberry32
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(s: { rng: number }, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function fullDeck(comp: Comp = COMPOSITION[4]): Card[] {
  const kinds: Kind[] = [...ORDERS.flatMap((k) => Array<Kind>(comp.each).fill(k)), ...Array<Kind>(comp.rats).fill("rat")];
  return kinds.map((kind, id) => ({ id, kind }));
}

export const isTruth = (c: Card, order: Order) => c.kind === order || c.kind === "rat";

export function validatePlayers(n: number) {
  if (n < MIN_PLAYERS) fail(`至少 ${MIN_PLAYERS} 人才能开始。`);
  if (n > MAX_PLAYERS) fail(`最多 ${MAX_PLAYERS} 人。`);
}

const alive = (s: LTState) => s.players.map((p, i) => (p.out ? -1 : i)).filter((i) => i >= 0);
const holding = (s: LTState) => alive(s).filter((i) => s.players[i].hand.length > 0);

/** 从 from 往后数（不含 from），下一位满足条件的座位 */
function nextSeat(s: LTState, from: number, ok: (i: number) => boolean): number {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (ok(i)) return i;
  }
  return -1;
}

function armTurn(s: LTState, now: number) {
  s.deadline = s.seconds ? now + s.seconds * 1000 : null;
}

function startRound(s: LTState, starter: number, now: number) {
  s.round += 1;
  s.order = ORDERS[Math.floor(rand(s) * ORDERS.length)];
  s.pile = [];
  s.reveal = null;
  s.comp = compFor(alive(s).length);
  const deck = shuffle(s, fullDeck(s.comp));
  for (const p of s.players) p.hand = [];
  if (s.mode === "dice") {
    delete s.bid;
    s.dice = s.players.map(p => p.out ? [] : Array.from({length: HAND}, () => 1 + Math.floor(rand(s)*6)));
  } else for (const i of alive(s)) s.players[i].hand = deck.splice(0, HAND);
  // 每种货里 id 最小的那张带恶魔记号；目标牌是哪种，那张就是本轮恶魔牌（不一定被发出去）
  s.devilId = s.mode === "devil" && alive(s).length >= DEVIL_MIN ? fullDeck(s.comp).find((c) => c.kind === s.order)!.id : null;
  if (s.devilId !== null) for (const p of s.players) for (const c of p.hand) if (c.id === s.devilId) c.devil = true;
  s.phase = "PLAY";
  s.turn = starter;
  s.events.push({ t: "ROUND", round: s.round, order: s.order, starter });
  armTurn(s, now);
}

export function createLT(names: string[], opts: CreateOptions): LTState {
  validatePlayers(names.length);
  const s: LTState = {
    players: names.map((name) => ({ name, hand: [], cups: [], drunk: 0, out: false })),
    phase: "PLAY", round: 0, order: "bread", turn: 0, pile: [], reveal: null, outOrder: [], winner: null,
    seconds: opts.seconds ?? 30, mode: opts.mode ?? "classic", devilId: null, rng: opts.seed | 0, deadline: null, seq: {}, events: [], eventNo: 0,
  };
  for (const p of s.players) {
    const cups = Array<boolean>(CUPS).fill(false);
    cups[Math.floor(rand(s) * CUPS)] = true;
    p.cups = cups;
  }
  startRound(s, Math.floor(rand(s) * names.length), opts.now ?? 0);
  return s;
}

/** 轮到 seat 时是否只能揭穿（别人都没牌了） */
export function mustCall(s: LTState, seat = s.turn): boolean {
  if (s.mode === "dice") return s.phase === "PLAY" && s.bid?.count === alive(s).length*HAND && s.bid.face === 6;
  return s.phase === "PLAY" && s.pile.length > 0 && holding(s).every((i) => i === seat);
}
export function canCall(s: LTState, seat = s.turn): boolean {
  if (s.mode === "dice") return s.phase === "PLAY" && s.turn === seat && !!s.bid;
  return s.phase === "PLAY" && s.turn === seat && s.pile.length > 0 && s.pile[s.pile.length - 1].who !== seat;
}

function doPlay(s: LTState, who: number, ids: number[], now: number, auto = false) {
  const me = s.players[who];
  if (ids.length < 1 || ids.length > 3) fail("一次出 1 到 3 张。");
  if (new Set(ids).size !== ids.length) fail("同一张牌不能出两次。");
  const cards = ids.map((id) => me.hand.find((c) => c.id === id) ?? fail("你手里没有这张牌。"));
  if (cards.length > 1 && cards.some((c) => c.devil)) fail("恶魔牌只能单独出。");
  me.hand = me.hand.filter((c) => !ids.includes(c.id));
  s.pile.push({ who, cards });
  s.events.push({ t: "PLAY", who, n: cards.length, ...(auto ? { auto } : {}) });
  advance(s, who, now);
}

/** 出完牌后找下一位：手里有牌的人；只剩一人有牌时他必须揭穿 */
function advance(s: LTState, from: number, now: number) {
  const next = nextSeat(s, from, (i) => !s.players[i].out && s.players[i].hand.length > 0);
  if (next < 0) {
    // 没人有牌了（理论上到不了：最后一个有牌的人轮到时必须揭穿）。按揭穿上家处理。
    s.turn = nextSeat(s, from, (i) => !s.players[i].out);
    doCall(s, s.turn, now, true);
    return;
  }
  s.turn = next;
  armTurn(s, now);
}

function bid(s: LTState, count: number, face: number, now: number) {
  if (s.mode !== "dice" || !Number.isInteger(count) || !Number.isInteger(face) ||
      count < 1 || count > alive(s).length*HAND || face < 1 || face > 6 ||
      (s.bid && (count < s.bid.count || (count === s.bid.count && face <= s.bid.face)))) fail("叫骰必须加码，且不能超过全桌骰数。");
  s.bid = { who:s.turn, count, face };
  s.events.push({ t:"BID", ...s.bid });
  s.turn = nextSeat(s, s.turn, i => !s.players[i].out);
  armTurn(s, now);
}

function doCall(s: LTState, caller: number, now: number, auto = false) {
  const last = s.bid ? {who:s.bid.who,cards:[]} : s.pile[s.pile.length - 1] ?? fail("这一轮还没人出牌，不能揭穿。");
  if (last.who === caller) fail("不能揭穿自己。");
  const forced = mustCall(s,caller);
  const devil = last.cards.some((c) => c.devil);
  const hits = s.dice?.flat().filter(n => n === s.bid?.face).length ?? 0;
  const lie = s.bid ? hits < s.bid.count : !devil && last.cards.some((c) => !isTruth(c, s.order));
  // 恶魔牌：除了出牌的人，揭穿者和手里还有牌的人都喝（HR-LT-07）
  const drinkers = devil
    ? alive(s).filter((i) => i !== last.who && (i === caller || s.players[i].hand.length > 0))
    : [lie ? last.who : caller];
  s.events.push({ t: "CALL", caller, accused: last.who, cards: last.cards, lie, devil, forced, ...(auto ? { auto } : {}) });
  const drinks: Drink[] = drinkers.map((who) => {
    const p = s.players[who];
    const cup = p.drunk;
    const poison = p.cups[cup];
    p.drunk += 1;
    s.events.push({ t: "DRINK", who, cup, poison });
    return { who, cup, poison };
  });
  for (const d of drinks) if (d.poison) { s.players[d.who].out = true; s.outOrder.push(d.who); (s.outRound ??= {})[d.who] = s.round; }
  s.reveal = { ...(s.dice ? {rolls:s.dice,hits} : {}), caller, accused: last.who, cards: last.cards, lie, devil, drinks, forced };
  s.phase = "REVEAL";
  s.deadline = now + REVEAL_MS;
}

/** 亮牌演出结束：判胜负或开下一轮 */
function afterReveal(s: LTState, now: number) {
  const r = s.reveal!;
  const left = alive(s);
  if (left.length <= 1) {
    s.phase = "FINISHED";
    s.deadline = null;
    s.winner = left[0] ?? null;
    if (s.winner !== null) s.events.push({ t: "END", winner: s.winner });
    return;
  }
  // HR-LT-03：抓到说谎 → 说谎的人先手；没抓到 → 揭穿的人下家先手。先手出局了就顺延。
  const base = r.lie ? r.accused : nextSeat(s, r.caller, () => true);
  const starter = s.players[base].out ? nextSeat(s, base, (i) => !s.players[i].out) : base;
  startRound(s, starter, now);
}

/** 人机/超时代打的选择（确定性：只用状态里的随机数） */
export function botMove(s: LTState, seat = s.turn): {type:"BID";count:number;face:number} | { type: "PLAY"; cards: number[] } | { type: "CALL" } {
  if (mustCall(s, seat)) return { type: "CALL" };
  const me = s.players[seat];
  const r = { rng: s.rng ^ (s.eventNo * 7919 + seat * 104729) };
  if (s.dice) {
    const own = s.dice[seat];
    const known = own.filter(x => x === s.bid?.face).length;
    if (s.bid && s.bid.count > known + (alive(s).length-1)*HAND/6 + rand(r)) return {type:"CALL"};
    const face = own[Math.floor(rand(r)*own.length)];
    const count = s.bid ? s.bid.count + Number(face <= s.bid.face) : own.filter(x=>x===face).length;
    return count > alive(s).length*HAND ? {type:"CALL"} : {type:"BID", count, face};
  }
  if (canCall(s, seat)) {
    const last = s.pile[s.pile.length - 1];
    // 只用自己知道的：手里的真牌 + 自己这轮出过的真牌
    const mine = me.hand.filter((c) => isTruth(c, s.order)).length
      + s.pile.filter((p) => p.who === seat).reduce((a, p) => a + p.cards.filter((c) => isTruth(c, s.order)).length, 0);
    const comp = s.comp ?? COMPOSITION[4];
    const truthsLeft = comp.each + comp.rats - mine;
    // 上家声称的真牌比外面可能剩下的还多：一定在说谎
    const claimed = s.pile.filter((p) => p.who !== seat).reduce((a, p) => a + p.cards.length, 0);
    if (last.cards.length > truthsLeft) return { type: "CALL" };
    const chance = [0, 0.18, 0.32, 0.5][last.cards.length] + Math.max(0, claimed - 4) * 0.08;
    if (rand(r) < chance) return { type: "CALL" };
  }
  const devilCard = me.hand.find((c) => c.devil);
  if (devilCard && (me.hand.length === 1 || rand(r) < 0.45)) return { type: "PLAY", cards: [devilCard.id] };
  const truths = me.hand.filter((c) => isTruth(c, s.order) && !c.devil);
  const lies = me.hand.filter((c) => !isTruth(c, s.order));
  if (truths.length) {
    const n = Math.min(truths.length, 1 + Math.floor(rand(r) * Math.min(3, truths.length)));
    // 偶尔夹一张假的
    const pick = truths.slice(0, n).map((c) => c.id);
    if (lies.length && pick.length < 3 && rand(r) < 0.2) pick.push(lies[0].id);
    return { type: "PLAY", cards: pick };
  }
  if (!lies.length) return { type: "PLAY", cards: [devilCard!.id] };
  return { type: "PLAY", cards: lies.slice(0, 1 + Math.floor(rand(r) * Math.min(2, lies.length))).map((c) => c.id) };
}

export function reduceLT(prev: LTState, cmd: Command): LTState {
  const s = clone(prev);
  s.events = [];
  s.eventNo += 1;
  const key = String(cmd.actor);
  if (cmd.seq !== (s.seq[key] ?? 0) + 1) fail("操作顺序不对，请刷新。");
  s.seq[key] = cmd.seq;
  if (s.phase === "FINISHED") fail("这一场已经结束了。");
  const now = cmd.now;
  if (cmd.type === "TIMEOUT") {
    if (s.deadline === null || now < s.deadline) fail("还没到时间。");
    if (s.phase === "REVEAL") afterReveal(s, now);
    else {
      const m = botMove(s);
      if (m.type === "CALL") doCall(s, s.turn, now, true);
      else if (m.type === "BID") bid(s,m.count,m.face,now);
      else doPlay(s, s.turn, m.cards, now, true);
    }
    return s;
  }
  const me = s.players[cmd.actor] ?? fail("你不在座位上。");
  if (me.out) fail("你已经出局了。");
  if (s.phase !== "PLAY") fail("正在亮牌，请稍等。");
  if (s.turn !== cmd.actor) fail("还没轮到你。");
  if (cmd.type === "BID") bid(s,cmd.count,cmd.face,now);
  else if (cmd.type === "PLAY") {
    if (s.dice) fail("叫骰局不能出牌。");
    if (mustCall(s, cmd.actor)) fail("别人都没牌了，你只能揭穿上家。");
    doPlay(s, cmd.actor, Array.isArray(cmd.cards) ? cmd.cards.map(Number) : [], now);
  } else if (cmd.type === "CALL") {
    if (!s.bid && !s.pile.length) fail("每轮第一手不能揭穿。");
    doCall(s, cmd.actor, now);
  } else fail("操作无效。");
  return s;
}

// ---------- 给每个座位看的画面 ----------

export interface LTPlayerView {
  name: string;
  handCount: number;
  drunk: number;
  out: boolean;
  /** 已经喝过的杯子里，毒酒在第几杯（只有喝到毒才公开） */
  poisonAt: number | null;
}
export interface LTView {
  dice?: number[]; bid?: Bid;
  me: number;
  phase: Phase;
  round: number;
  order: Order;
  turn: number;
  hand: Card[];
  players: LTPlayerView[];
  /** 桌上的牌只公开谁出了几张 */
  pile: { who: number; n: number }[];
  reveal: Reveal | null;
  canCall: boolean;
  mustCall: boolean;
  outOrder: number[];
  outRound?: Record<number, number>;
  winner: number | null;
  seconds: Seconds;
  mode: Mode;
  /** 本轮有没有恶魔牌（不说在谁手里） */
  devilActive: boolean;
  /** 本轮牌组：A/K/Q 各几张、小丑几张 */
  comp: Comp;
  deadline: number | null;
  events: LTEvent[];
  eventNo: number;
}

export function viewForLT(s: LTState, seat: number): LTView {
  return {
    ...(s.dice ? {dice:[...(s.dice[seat] ?? [])],bid:s.bid && {...s.bid}} : {}),
    me: seat,
    phase: s.phase,
    round: s.round,
    order: s.order,
    turn: s.turn,
    hand: seat >= 0 ? clone(s.players[seat].hand) : [],
    players: s.players.map((p) => ({
      name: p.name, handCount: p.hand.length, drunk: p.drunk, out: p.out,
      poisonAt: p.out ? p.drunk - 1 : null,
    })),
    pile: s.pile.map((p) => ({ who: p.who, n: p.cards.length })),
    reveal: clone(s.reveal),
    canCall: seat >= 0 && canCall(s, seat),
    mustCall: seat >= 0 && s.turn === seat && mustCall(s, seat),
    outOrder: [...s.outOrder],
    outRound: { ...s.outRound },
    winner: s.winner,
    seconds: s.seconds,
    mode: s.mode,
    devilActive: s.devilId !== null,
    comp: clone(s.comp ?? COMPOSITION[4]),
    deadline: s.deadline,
    events: clone(s.events),
    eventNo: s.eventNo,
  };
}

export function ltRanking(state: Pick<LTView, "winner" | "outOrder" | "outRound">) {
  if (state.winner === null) return [];
  const seats = [state.winner, ...[...state.outOrder].reverse()];
  return seats.map((seat, index) => {
    const round = state.outRound?.[seat];
    const first = round === undefined ? index : seats.findIndex(other => state.outRound?.[other] === round);
    return { seat, rank: first + 1 };
  });
}
