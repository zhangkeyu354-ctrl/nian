/**
 * 牛头王 6 nimmt! 规则引擎（纯函数：不读时钟、不用 Math.random，随机数来自 seed）。
 * 依据：docs/6-nimmt/资源清单_可做版本核验.md 与 docs/6-nimmt/RULES.md。
 * 只实现资料完整的玩法；专家、行李箱的缺口按用户 2026-12-10 同意的本站规则（HR-NM-09/10）；25 周年、万能牌、Plus 不在这里。
 */

export type Variant = "classic" | "pass" | "varlen" | "oddeven" | "mountain" | "cow" | "flip" | "expert" | "luggage" | "coop";
export type EndRule = { kind: "score"; target: number } | { kind: "rounds"; rounds: number } | { kind: "tournament" };
export type Phase = "DRAFT" | "PASS" | "SELECT" | "PLACE" | "CHOOSE_ROW" | "ROUND_END" | "FINISHED";
export type Seconds = 0 | 30 | 60;

export const VARIANTS: Record<Variant, { name: string; min: number; max: number; blurb: string }> = {
  classic: { name: "经典", min: 2, max: 10, blurb: "原汁原味：放第 6 张的人收走前 5 张。" },
  pass: { name: "传牌", min: 2, max: 10, blurb: "每轮出牌前，先把一张手牌暗传给下家。" },
  varlen: { name: "可变排长", min: 2, max: 10, blurb: "每排第一张多牛头牌决定这排还能接几张。" },
  oddeven: { name: "奇偶", min: 2, max: 10, blurb: "有奇偶牌的那排，只能接对应奇偶的牌。" },
  mountain: { name: "登山", min: 2, max: 10, blurb: "有登山牌的那排改成从大到小接。" },
  cow: { name: "跳跃奶牛", min: 2, max: 10, blurb: "奶牛占一个位置，有人接上就跳去别的排。" },
  flip: { name: "数字反转", min: 2, max: 10, blurb: "每人一次机会，把出的牌两位数字倒过来。" },
  expert: { name: "专家", min: 2, max: 6, blurb: "只用 1 到「人数×10+4」的牌，全部亮出来轮流挑走自己的 10 张。" },
  luggage: { name: "行李箱", min: 2, max: 10, blurb: "拿着行李箱的人收排时要传给左边；每轮结束时拿着它的人多吃 10 牛头。" },
  coop: { name: "合作：击败水牛", min: 1, max: 6, blurb: "全队一起出牌，用特殊牌把牛头塞给水牛。" },
};

/** 30 周年合作模式的 8 种特殊牌（各 2 张） */
export type Special = "TAKE7" | "STOP" | "REPLACE" | "INSERT" | "SHIFT" | "FIRST" | "LAST" | "SORT";
export const SPECIALS: Record<Special, { name: string; text: string }> = {
  TAKE7: { name: "7 nimmt!", text: "放在一排旁边：这排第 7 张才收，收 6 张。" },
  STOP: { name: "停！", text: "封锁一排：不能加、拿、插、移，也不能收。你们决定何时撤掉。" },
  REPLACE: { name: "替换", text: "一名队员把出的牌收回，换一张手牌立刻放下。不能用在水牛的牌上。" },
  INSERT: { name: "插入", text: "把一张队员的牌插到任意一排的中间或排首。满排变 6 张要收。不能用在水牛的牌上。" },
  SHIFT: { name: "移动", text: "放牌前把桌上一张牌移到另一排。满排变 6 张要收；移空的排，下一张牌必须放进去。" },
  FIRST: { name: "首张", text: "指定一张队员的牌最先放。不能用在水牛的牌上。" },
  LAST: { name: "末张", text: "指定一张队员的牌最后放。不能用在水牛的牌上。" },
  SORT: { name: "排序", text: "这一轮剩下的牌（含水牛的）按你们定的顺序放。" },
};
/** 合作模式按人数可用的特殊牌数（规则书第 18 页表格） */
export const COOP_SPECIALS = [0, 0, 2, 4, 6, 11, 16] as const;

export const BUFFALO = -1;
/** 行李箱：每轮结束时拿着它的人多算的牛头 */
export const LUGGAGE_PENALTY = 10;
export const HAND = 10;

export function bullheads(n: number): number {
  if (n === 55) return 7;
  if (n % 11 === 0) return 5;
  if (n % 10 === 0) return 3;
  if (n % 5 === 0) return 2;
  return 1;
}
export const sumHeads = (cards: number[]) => cards.reduce((a, c) => a + bullheads(c), 0);

/** 数字反转：两位数倒过来（10→01=1）。100–104 不能反转；1–9 规则书没写，按 CHECK_REQUIRED 处理。 */
export function flipValue(n: number): number {
  if (n >= 100) throw new Error("100–104 不能反转。");
  if (n < 10) throw new Error("CHECK_REQUIRED：一位数能否反转规则书没写，暂不开放。");
  return (n % 10) * 10 + Math.floor(n / 10);
}

export interface Row { cards: number[]; take7?: boolean; stop?: boolean }
export interface Play { who: number; card: number; key: number; flipped: boolean }
export interface Player {
  name: string;
  hand: number[];
  pile: number[];
  total: number;
  rounds: number[];
  flip: boolean;
  pick: number | null;
  pickFlip: boolean;
  pass: number | null;
  ready: boolean;
}
export type NMEvent =
  | { t: "REVEAL"; plays: Play[] }
  | { t: "PLACE"; who: number; card: number; row: number; index: number }
  | { t: "TAKE"; who: number; row: number; cards: number[]; why: "full" | "low" | "cow" | "special" }
  | { t: "MARK"; kind: "oddeven" | "mountain" | "cow"; row: number }
  | { t: "SPECIAL"; by: number; special: Special | "UNSTOP"; row?: number; who?: number }
  | { t: "PASSED" }
  | { t: "TIMEOUT" }
  | { t: "ROUND"; round: number; scores: number[]; luggage?: number }
  | { t: "DRAFT"; who: number; card: number }
  | { t: "LUGGAGE"; from: number; to: number }
  | { t: "END" };

export interface Coop {
  deck: number[];
  pile: number[];
  team: number[];
  stack: Special[];
  faceUp: Special[];
  front: number;
  back: number;
  empty: number | null;
  result: { team: number; buffalo: number; doubled: boolean; win: boolean } | null;
}

export interface NMState {
  options: { variant: Variant; end: EndRule; seconds: Seconds };
  phase: Phase;
  round: number;
  trick: number;
  players: Player[];
  rows: Row[];
  marks: { oddeven?: { row: number; even: boolean }; mountain?: { row: number; dir: 1 | -1 }; cow?: { row: number } };
  queue: Play[];
  pending: Play | null;
  coop: Coop | null;
  rng: number;
  deadline: number | null;
  seq: Record<string, number>;
  events: NMEvent[];
  eventNo: number;
  winners: number[];
  /** 专家：明牌挑牌（pool 是还没被挑走的牌，turn 是该谁挑，first 是这一轮第一个挑的人） */
  draft?: { pool: number[]; turn: number; first: number } | null;
  /** 行李箱：现在在谁面前（null = 这一轮没发到） */
  luggage?: number | null;
}

export type SpecialArgs =
  | { special: "TAKE7" | "STOP"; row: number }
  | { special: "REPLACE"; card: number }
  | { special: "INSERT"; who: number; row: number }
  | { special: "SHIFT"; from: number; card: number; to: number }
  | { special: "FIRST" | "LAST"; who: number }
  | { special: "SORT"; order: number[] };

export type Command =
  | { type: "PICK"; actor: number; seq: number; now: number; card: number; flip?: boolean }
  | { type: "PASS"; actor: number; seq: number; now: number; card: number }
  | { type: "DRAFT"; actor: number; seq: number; now: number; card: number }
  | { type: "ROW"; actor: number; seq: number; now: number; row: number }
  | { type: "NEXT"; actor: number; seq: number; now: number }
  | ({ type: "SPECIAL"; actor: number; seq: number; now: number } & SpecialArgs)
  | { type: "UNSTOP"; actor: number; seq: number; now: number; row: number }
  | { type: "CONTINUE"; actor: number; seq: number; now: number }
  | { type: "TIMEOUT"; actor: "server"; seq: number; now: number };

export interface CreateOptions { seed: number; variant?: Variant; end?: EndRule; seconds?: Seconds; now?: number }

const fail = (msg: string): never => { throw new Error(msg); };
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const ROUND_END_MS = 20_000;

function rand(s: NMState): number {
  // mulberry32
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(s: NMState, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function validateOptions(n: number, variant: Variant, end: EndRule) {
  const v = VARIANTS[variant] ?? fail("没有这个玩法。");
  if (n < v.min || n > v.max) fail(`${v.name}需要 ${v.min}–${v.max} 人。`);
  if (variant === "coop") return;
  if (end.kind === "tournament" && n < 4) fail("锦标赛规则最少 4 人。");
  if (end.kind === "score" && !(Number.isInteger(end.target) && end.target >= 10 && end.target <= 200)) fail("结束分数要在 10–200 之间。");
  if (end.kind === "rounds" && !(Number.isInteger(end.rounds) && end.rounds >= 1 && end.rounds <= 20)) fail("局数要在 1–20 之间。");
}

export function createNM(names: string[], opts: CreateOptions): NMState {
  const variant = opts.variant ?? "classic";
  const end = opts.end ?? { kind: "score", target: 66 };
  validateOptions(names.length, variant, end);
  const s: NMState = {
    options: { variant, end, seconds: opts.seconds ?? 0 },
    phase: "SELECT", round: 0, trick: 0,
    players: names.map((name) => ({ name, hand: [], pile: [], total: 0, rounds: [], flip: false, pick: null, pickFlip: false, pass: null, ready: false })),
    rows: [], marks: {}, queue: [], pending: null, coop: null,
    rng: opts.seed | 0, deadline: null, seq: {}, events: [], eventNo: 0, winners: [],
  };
  startRound(s, opts.now ?? 0);
  return s;
}

function startRound(s: NMState, now: number) {
  s.round += 1;
  s.trick = 0;
  if (s.options.variant === "expert") { startDraft(s, now); return; }
  const deck = shuffle(s, Array.from({ length: 104 }, (_, i) => i + 1));
  for (const p of s.players) {
    p.hand = deck.splice(0, HAND).sort((a, b) => a - b);
    p.pile = [];
    p.pick = null; p.pickFlip = false; p.pass = null; p.ready = false;
    p.flip = s.options.variant === "flip";
  }
  s.rows = deck.splice(0, 4).map((c) => ({ cards: [c] }));
  s.marks = {};
  const v = s.options.variant;
  if (v === "luggage") {
    // 行李箱洗进最上面 20 张；一张一张轮流发，发到的人把它亮在面前，再补一张（手牌仍是 10 张）
    const n = s.players.length;
    const at = Math.floor(rand(s) * Math.min(20, n * HAND));
    s.luggage = at % n;
  }
  const lowest = () => s.rows.reduce((b, r, i) => (r.cards[0] < s.rows[b].cards[0] ? i : b), 0);
  if (v === "oddeven") { const r = lowest(); s.marks.oddeven = { row: r, even: s.rows[r].cards[0] % 2 === 0 }; }
  if (v === "mountain") s.marks.mountain = { row: 3, dir: -1 };
  if (v === "cow") s.marks.cow = { row: lowest() };
  if (v === "coop") {
    const stack = shuffle(s, (Object.keys(SPECIALS) as Special[]).flatMap((k) => [k, k])).slice(0, COOP_SPECIALS[s.players.length]);
    s.coop = { deck: deck.splice(0, HAND), pile: [], team: [], stack, faceUp: [], front: 0, back: 0, empty: null, result: null };
    refill(s.coop);
  }
  s.queue = [];
  s.pending = null;
  beginTrick(s, now);
}

/** 专家：只用 1 到 人数×10+4，全部亮出，从 first 起顺时针轮流各挑一张 */
function startDraft(s: NMState, now: number) {
  const n = s.players.length;
  for (const p of s.players) { p.hand = []; p.pile = []; p.pick = null; p.pickFlip = false; p.pass = null; p.ready = false; p.flip = false; }
  // 第一轮随机一人先挑，之后每轮换下一位
  const first = s.round === 1 ? Math.floor(rand(s) * n) : ((s.draft?.first ?? 0) + 1) % n;
  s.draft = { pool: Array.from({ length: n * HAND + 4 }, (_, i) => i + 1), turn: first, first };
  s.rows = [];
  s.marks = {};
  s.queue = [];
  s.pending = null;
  s.phase = "DRAFT";
  s.deadline = s.options.seconds ? now + s.options.seconds * 1000 : null;
}

function draftPick(s: NMState, who: number, card: number, now: number) {
  const d = s.draft!;
  const p = s.players[who];
  p.hand = [...p.hand, card].sort((a, b) => a - b);
  d.pool = d.pool.filter((c) => c !== card);
  s.events.push({ t: "DRAFT", who, card });
  d.turn = (d.turn + 1) % s.players.length;
  if (s.players.every((x) => x.hand.length === HAND)) {
    // 剩下 4 张起 4 排（从小到大摆）
    s.rows = [...d.pool].sort((a, b) => a - b).map((c) => ({ cards: [c] }));
    d.pool = [];
    beginTrick(s, now);
  } else s.deadline = s.options.seconds ? now + s.options.seconds * 1000 : null;
}

function refill(c: Coop) {
  while (c.faceUp.length < 2 && c.stack.length) c.faceUp.push(c.stack.shift()!);
}

function beginTrick(s: NMState, now: number) {
  s.trick += 1;
  for (const p of s.players) { p.pick = null; p.pickFlip = false; p.pass = null; }
  if (s.coop) { s.coop.front = 0; s.coop.back = 0; }
  s.phase = s.options.variant === "pass" && s.players[0].hand.length > 1 ? "PASS" : "SELECT";
  s.deadline = s.options.seconds ? now + s.options.seconds * 1000 : null;
}

// ---------- 摆牌规则 ----------

const lastOf = (r: Row) => r.cards[r.cards.length - 1];

/** 这排最多放几张数字牌（放下一张时若已达到就要收） */
export function capacity(s: NMState, i: number): number {
  return capacityOf(s.options.variant, s.rows[i], s.marks.cow?.row === i);
}
/** 同上，只看这一排本身（界面演出时用眼前的桌面算） */
export function capacityOf(variant: Variant, r: Row, cow: boolean): number {
  if (variant === "varlen") {
    const e = r.cards.findIndex((c) => bullheads(c) > 1);
    if (e >= 0) return e + 1 + ({ 2: 1, 3: 2, 5: 4, 7: 6 } as Record<number, number>)[bullheads(r.cards[e])];
    return 5;
  }
  if (cow) return 4;
  if (r.take7) return 6;
  return 5;
}

/** 按规则 1、2（及变体）算出这张牌该进哪排；null = 低牌 */
export function targetRow(s: NMState, key: number, card: number): number | null {
  if (s.coop?.empty != null) return s.coop.empty;
  let best: number | null = null;
  let bestDiff = Infinity;
  s.rows.forEach((r, i) => {
    if (r.stop || !r.cards.length) return;
    const last = lastOf(r);
    let diff: number;
    if (s.marks.mountain?.row === i) {
      if (!(key < last)) return;
      diff = last - key;
    } else {
      if (!(key > last)) return;
      diff = key - last;
      if (s.marks.oddeven?.row === i && (card % 2 === 0) !== s.marks.oddeven.even) return;
    }
    if (diff < bestDiff || (diff === bestDiff && s.marks.mountain?.row === i)) { best = i; bestDiff = diff; }
  });
  return best;
}

function pileOf(s: NMState, who: number): number[] {
  if (s.coop) return who === BUFFALO ? s.coop.pile : s.coop.team;
  return s.players[who].pile;
}

/** 收一排：rest 是收完后这排剩下的牌（新排首） */
function takeRow(s: NMState, who: number, i: number, rest: number[], why: "full" | "low" | "cow" | "special") {
  const r = s.rows[i];
  const taken = r.cards.filter((c) => !rest.includes(c));
  pileOf(s, who).push(...taken);
  r.cards = rest;
  delete r.take7;
  s.events.push({ t: "TAKE", who, row: i, cards: taken, why });
  if (s.luggage != null && s.luggage === who) {
    const to = (who + 1) % s.players.length;
    s.luggage = to;
    s.events.push({ t: "LUGGAGE", from: who, to });
  }
  afterTake(s, i);
}

/** 任何人收了任何一排之后：奇偶牌、登山牌移动 */
function afterTake(s: NMState, i: number) {
  const oe = s.marks.oddeven;
  if (oe) {
    let to = -1;
    s.rows.forEach((r, k) => { if (k !== oe.row && (to < 0 || lastOf(r) < lastOf(s.rows[to]))) to = k; });
    oe.row = to;
    oe.even = lastOf(s.rows[to]) % 2 === 0;
    s.events.push({ t: "MARK", kind: "oddeven", row: to });
  }
  const m = s.marks.mountain;
  if (m) {
    m.row += m.dir;
    if (m.row === 0 || m.row === 3) m.dir = (m.row === 0 ? 1 : -1);
    s.events.push({ t: "MARK", kind: "mountain", row: m.row });
  }
  void i;
}

/** 跳跃奶牛：跳到另外三排里排尾最小的那排；那排因此变成 6 个位置，放牌的人也要收（保留最大那张） */
function cowJump(s: NMState, who: number) {
  const cow = s.marks.cow!;
  for (let guard = 0; guard < 8; guard++) {
    let to = -1;
    s.rows.forEach((r, k) => { if (k !== cow.row && (to < 0 || lastOf(r) < lastOf(s.rows[to]))) to = k; });
    cow.row = to;
    s.events.push({ t: "MARK", kind: "cow", row: to });
    const r = s.rows[to];
    if (r.cards.length + 1 < 6) return;
    takeRow(s, who, to, [lastOf(r)], "cow");
  }
}

function append(s: NMState, play: Play, i: number) {
  const r = s.rows[i];
  const cowRow = s.marks.cow?.row === i;
  if (s.coop?.empty === i) s.coop.empty = null;
  if (r.cards.length >= capacity(s, i)) {
    takeRow(s, play.who, i, [play.card], "full");
  } else r.cards.push(play.card);
  s.events.push({ t: "PLACE", who: play.who, card: play.card, row: i, index: r.cards.length - 1 });
  if (cowRow) cowJump(s, play.who);
}

/** 低牌：选一排全收，这张成为新排首 */
function lowTake(s: NMState, play: Play, i: number) {
  const r = s.rows[i] ?? fail("没有这一排。");
  if (r.stop) fail("这排被「停！」封锁了。");
  const cowRow = s.marks.cow?.row === i;
  takeRow(s, play.who, i, [play.card], "low");
  s.events.push({ t: "PLACE", who: play.who, card: play.card, row: i, index: 0 });
  if (cowRow) cowJump(s, play.who);
}

/** 水牛（或超时）收低牌：牛头最少的排；并列取排尾最大的 */
export function cheapestRow(s: NMState): number {
  let best = -1;
  s.rows.forEach((r, i) => {
    if (r.stop) return;
    if (best < 0) { best = i; return; }
    const a = sumHeads(r.cards), b = sumHeads(s.rows[best].cards);
    if (a < b || (a === b && lastOf(r) > lastOf(s.rows[best]))) best = i;
  });
  return best;
}

/** 放一张；需要玩家选排时停在 CHOOSE_ROW，返回 false */
function placeOne(s: NMState, play: Play): boolean {
  const i = targetRow(s, play.key, play.card);
  if (i !== null) { append(s, play, i); return true; }
  if (play.who === BUFFALO) { lowTake(s, play, cheapestRow(s)); return true; }
  s.pending = play;
  s.phase = "CHOOSE_ROW";
  return false;
}

/** 竞技模式：连续放牌直到需要有人选排或本轮放完 */
function resolve(s: NMState, now: number) {
  while (s.queue.length) {
    if (s.coop) { s.phase = "PLACE"; s.deadline = s.options.seconds ? now + s.options.seconds * 1000 : null; return; }
    const play = s.queue.shift()!;
    if (!placeOne(s, play)) { s.deadline = s.options.seconds ? now + s.options.seconds * 1000 : null; return; }
  }
  endTrick(s, now);
}

function endTrick(s: NMState, now: number) {
  s.pending = null;
  if (s.players[0].hand.length > 0) { beginTrick(s, now); return; }
  if (s.coop) {
    const n = s.players.length;
    const team = sumHeads(s.coop.team) * (n <= 2 ? 2 : 1);
    const buffalo = sumHeads(s.coop.pile);
    s.coop.result = { team, buffalo, doubled: n <= 2, win: team < buffalo };
    s.phase = "FINISHED";
    s.deadline = null;
    s.events.push({ t: "END" });
    return;
  }
  const scores = s.players.map((p, i) => sumHeads(p.pile) + (s.luggage === i ? LUGGAGE_PENALTY : 0));
  s.players.forEach((p, i) => { p.total += scores[i]; p.rounds.push(scores[i]); p.ready = false; });
  s.events.push({ t: "ROUND", round: s.round, scores, ...(s.luggage != null ? { luggage: s.luggage } : {}) });
  const end = s.options.end;
  const done = end.kind === "score" ? s.players.some((p) => p.total >= end.target)
    : end.kind === "rounds" ? s.round >= end.rounds : s.round >= 3;
  if (done) {
    const min = Math.min(...s.players.map((p) => p.total));
    s.winners = s.players.flatMap((p, i) => (p.total === min ? [i] : []));
    s.phase = "FINISHED";
    s.deadline = null;
    s.events.push({ t: "END" });
  } else {
    s.phase = "ROUND_END";
    s.deadline = now + ROUND_END_MS;
  }
}

function reveal(s: NMState, now: number) {
  const plays: Play[] = s.players.map((p, who) => {
    const card = p.pick!;
    p.hand = p.hand.filter((c) => c !== card);
    const flipped = p.pickFlip;
    if (flipped) p.flip = false;
    return { who, card, key: flipped ? flipValue(card) : card, flipped };
  });
  if (s.coop) {
    const card = s.coop.deck.shift()!;
    plays.push({ who: BUFFALO, card, key: card, flipped: false });
  }
  // 小的先放；数字反转后「同数」时，用反转的人先放
  plays.sort((a, b) => a.key - b.key || Number(b.flipped) - Number(a.flipped));
  s.queue = plays;
  s.events.push({ t: "REVEAL", plays: clone(plays) });
  resolve(s, now);
}

// ---------- 合作特殊牌 ----------

function useSpecial(s: NMState, actor: number, a: SpecialArgs, now: number) {
  const c = s.coop ?? fail("只有合作模式有特殊牌。");
  if (s.phase !== "PLACE" && s.phase !== "CHOOSE_ROW") fail("翻牌后、放牌前才能用特殊牌。");
  const slot = c.faceUp.indexOf(a.special);
  if (slot < 0) fail("这张特殊牌现在没有翻开。");
  // 选排途中用特殊牌：那张牌先退回待放队首
  if (s.phase === "CHOOSE_ROW" && s.pending) { s.queue.unshift(s.pending); s.pending = null; s.phase = "PLACE"; }
  const teamPlay = (who: number) => {
    if (who === BUFFALO) fail("这张特殊牌不能用在水牛的牌上。");
    const k = s.queue.findIndex((p) => p.who === who);
    if (k < 0) fail("这张牌已经放下了。");
    return k;
  };
  const row = (i: number) => s.rows[i] ?? fail("没有这一排。");
  let after: (() => void) | null = null;
  switch (a.special) {
    case "TAKE7": {
      const r = row(a.row);
      if (r.take7) fail("这排已经有 7 nimmt! 了。");
      r.take7 = true;
      break;
    }
    case "STOP": {
      const r = row(a.row);
      if (r.stop) fail("这排已经封锁了。");
      r.stop = true;
      if (s.rows.every((x) => x.stop)) fail("不能把四排都封锁。");
      break;
    }
    case "FIRST": {
      const k = teamPlay(a.who);
      const [p] = s.queue.splice(k, 1);
      s.queue.splice(Math.min(c.front, s.queue.length), 0, p);
      c.front += 1;
      break;
    }
    case "LAST": {
      const k = teamPlay(a.who);
      const [p] = s.queue.splice(k, 1);
      s.queue.splice(Math.max(0, s.queue.length - c.back), 0, p);
      c.back += 1;
      break;
    }
    case "SORT": {
      const order = a.order.map(Number);
      const whos = s.queue.map((p) => p.who);
      if (order.length !== whos.length || [...order].sort().join() !== [...whos].sort().join()) fail("排序要包含这一轮所有还没放的牌。");
      s.queue = order.map((w) => s.queue.find((p) => p.who === w)!);
      c.front = 0; c.back = 0;
      break;
    }
    case "REPLACE": {
      const k = teamPlay(actor);
      const me = s.players[actor];
      if (!me.hand.includes(a.card)) fail("你手里没有这张牌。");
      const [old] = s.queue.splice(k, 1);
      me.hand = [...me.hand.filter((x) => x !== a.card), old.card].sort((x, y) => x - y);
      const play: Play = { who: actor, card: a.card, key: a.card, flipped: false };
      after = () => { if (!placeOne(s, play)) s.deadline = s.options.seconds ? now + s.options.seconds * 1000 : null; };
      break;
    }
    case "INSERT": {
      const k = teamPlay(a.who);
      const r = row(a.row);
      if (r.stop) fail("这排被「停！」封锁了。");
      const card = s.queue[k].card;
      const at = r.cards.filter((x) => x < card).length;
      if (r.cards.length && at === r.cards.length) fail("插入只能放在排中间或排首；放排尾请正常放牌。");
      s.queue.splice(k, 1);
      const full = r.cards.length >= capacity(s, a.row);
      r.cards.splice(at, 0, card);
      if (c.empty === a.row) c.empty = null;
      s.events.push({ t: "PLACE", who: a.who, card, row: a.row, index: at });
      if (full) takeRow(s, a.who, a.row, [lastOf(r)], "special");
      break;
    }
    case "SHIFT": {
      if (!s.queue.length) fail("放牌前才能移动。");
      const from = row(a.from), to = row(a.to);
      if (a.from === a.to) fail("要移到另一排。");
      if (from.stop || to.stop) fail("被「停！」封锁的排不能移出或移入。");
      if (!from.cards.includes(a.card)) fail("那排没有这张牌。");
      if (from.cards.length === 1 && c.empty !== null) fail("已经有一排是空的了。");
      from.cards = from.cards.filter((x) => x !== a.card);
      const full = to.cards.length >= capacity(s, a.to);
      const at = to.cards.filter((x) => x < a.card).length;
      to.cards.splice(at, 0, a.card);
      if (!from.cards.length) { c.empty = a.from; delete from.take7; }
      if (c.empty === a.to) c.empty = null;
      s.events.push({ t: "PLACE", who: actor, card: a.card, row: a.to, index: at });
      // 规则书只写「这排要被收」，没写谁收；合作模式里按全队收（见 RULES.md HR-NM-01）
      if (full) takeRow(s, actor, a.to, [lastOf(to)], "special");
      break;
    }
  }
  c.faceUp.splice(slot, 1);
  refill(c);
  s.events.push({ t: "SPECIAL", by: actor, special: a.special, ...("row" in a ? { row: a.row } : {}) });
  after?.();
  if (s.phase === "PLACE" && !s.queue.length) endTrick(s, now);
}

// ---------- 命令 ----------

export function reduceNM(prev: NMState, cmd: Command): NMState {
  const s = clone(prev);
  s.events = [];
  s.eventNo += 1;
  const key = String(cmd.actor);
  if (cmd.seq !== (s.seq[key] ?? 0) + 1) fail("操作顺序不对，请刷新。");
  s.seq[key] = cmd.seq;
  if (s.phase === "FINISHED") fail("这一场已经结束了。");
  const now = cmd.now;
  if (cmd.type === "TIMEOUT") { timeout(s, now); return s; }
  const me = s.players[cmd.actor] ?? fail("你不在座位上。");
  switch (cmd.type) {
    case "DRAFT": {
      const d = s.phase === "DRAFT" && s.draft ? s.draft : fail("现在不是挑牌阶段。");
      if (d.turn !== cmd.actor) fail("还没轮到你挑牌。");
      if (!d.pool.includes(cmd.card)) fail("这张牌已经被挑走了。");
      draftPick(s, cmd.actor, cmd.card, now);
      break;
    }
    case "PASS": {
      if (s.phase !== "PASS") fail("现在不是传牌阶段。");
      if (!me.hand.includes(cmd.card)) fail("你手里没有这张牌。");
      me.pass = cmd.card;
      if (s.players.every((p) => p.pass !== null)) doPass(s);
      break;
    }
    case "PICK": {
      if (s.phase !== "SELECT") fail("现在不能出牌。");
      if (!me.hand.includes(cmd.card)) fail("你手里没有这张牌。");
      if (cmd.flip) {
        if (!me.flip) fail("你的数字反转已经用掉了。");
        flipValue(cmd.card);
      }
      me.pick = cmd.card;
      me.pickFlip = !!cmd.flip;
      if (s.players.every((p) => p.pick !== null)) reveal(s, now);
      break;
    }
    case "ROW": {
      const play = s.phase === "CHOOSE_ROW" && s.pending ? s.pending : fail("现在不用选排。");
      if (play.who !== cmd.actor) fail("要由出这张牌的人选排。");
      lowTake(s, play, cmd.row);
      s.pending = null;
      if (s.coop) { if (s.queue.length) s.phase = "PLACE"; else endTrick(s, now); }
      else resolve(s, now);
      break;
    }
    case "NEXT": {
      if (!s.coop || s.phase !== "PLACE") fail("现在不用放牌。");
      const play = s.queue.shift() ?? fail("没有要放的牌。");
      if (placeOne(s, play)) { if (!s.queue.length) endTrick(s, now); }
      s.deadline = s.phase === "FINISHED" || s.phase === "ROUND_END" || s.phase === "SELECT" || s.phase === "PASS" ? s.deadline : s.options.seconds ? now + s.options.seconds * 1000 : null;
      break;
    }
    case "SPECIAL": {
      useSpecial(s, cmd.actor, cmd as unknown as SpecialArgs, now);
      break;
    }
    case "UNSTOP": {
      if (!s.coop) fail("只有合作模式有「停！」。");
      const r = s.rows[cmd.row] ?? fail("没有这一排。");
      if (!r.stop) fail("这排没有封锁。");
      delete r.stop;
      s.events.push({ t: "SPECIAL", by: cmd.actor, special: "UNSTOP", row: cmd.row });
      break;
    }
    case "CONTINUE": {
      if (s.phase !== "ROUND_END") fail("现在不用继续。");
      me.ready = true;
      if (s.players.every((p) => p.ready)) startRound(s, now);
      break;
    }
    default: fail("操作无效。");
  }
  return s;
}

function doPass(s: NMState) {
  const n = s.players.length;
  const given = s.players.map((p) => p.pass!);
  s.players.forEach((p, i) => { p.hand = p.hand.filter((c) => c !== given[i]); });
  s.players.forEach((p, i) => { p.hand = [...p.hand, given[(i - 1 + n) % n]].sort((a, b) => a - b); p.pass = null; });
  s.events.push({ t: "PASSED" });
  s.phase = "SELECT";
}

/** 超时：替没操作的人按人机做；整轮结束页到时自动下一局 */
function timeout(s: NMState, now: number) {
  if (s.deadline === null || now < s.deadline) fail("还没到时间。");
  s.events.push({ t: "TIMEOUT" });
  if (s.phase === "ROUND_END") { startRound(s, now); return; }
  if (s.phase === "DRAFT" && s.draft) { draftPick(s, s.draft.turn, botDraft(s), now); return; }
  if (s.phase === "PASS") {
    for (const [i, p] of s.players.entries()) if (p.pass === null) p.pass = botPass(s, i);
    doPass(s);
    s.deadline = s.options.seconds ? now + s.options.seconds * 1000 : null;
    return;
  }
  if (s.phase === "SELECT") {
    for (const [i, p] of s.players.entries()) if (p.pick === null) { p.pick = botPick(s, i); p.pickFlip = false; }
    reveal(s, now);
    return;
  }
  if (s.phase === "CHOOSE_ROW" && s.pending) {
    const play = s.pending;
    lowTake(s, play, cheapestRow(s));
    s.pending = null;
    if (s.coop) { if (s.queue.length) { s.phase = "PLACE"; s.deadline = s.options.seconds ? now + s.options.seconds * 1000 : null; } else endTrick(s, now); }
    else resolve(s, now);
    return;
  }
  if (s.phase === "PLACE") {
    const play = s.queue.shift()!;
    if (placeOne(s, play)) { if (!s.queue.length) endTrick(s, now); else s.deadline = s.options.seconds ? now + s.options.seconds * 1000 : null; }
    else s.deadline = s.options.seconds ? now + s.options.seconds * 1000 : null;
  }
}

// ---------- 人机（只用公开信息 + 自己的手牌） ----------

/** 估一张牌单独放下的代价（不考虑别人这轮出什么） */
export function risk(s: NMState, card: number): number {
  const i = targetRow(s, card, card);
  if (i === null) {
    const r = cheapestRow(s);
    return r < 0 ? 99 : sumHeads(s.rows[r].cards) + 0.5;
  }
  const r = s.rows[i];
  const room = capacity(s, i) - r.cards.length;
  if (room <= 0) return sumHeads(r.cards) + 1;
  const diff = Math.abs(card - lastOf(r));
  return (room === 1 ? sumHeads(r.cards) * 0.6 : 0) + diff / 40;
}
export function botPick(s: NMState, seat: number): number {
  const hand = s.players[seat].hand;
  return hand.reduce((b, c) => (risk(s, c) < risk(s, b) ? c : b), hand[0]);
}
export function botPass(s: NMState, seat: number): number {
  const hand = s.players[seat].hand;
  return hand.reduce((b, c) => (risk(s, c) > risk(s, b) ? c : b), hand[0]);
}
export function botRow(s: NMState): number { return cheapestRow(s); }
/** 专家挑牌：优先挑牛头少的牌，同样少时挑离已有手牌远一点的（分散风险） */
export function botDraft(s: NMState): number {
  const d = s.draft!;
  const hand = s.players[d.turn].hand;
  const score = (c: number) => bullheads(c) * 10 - (hand.length ? Math.min(...hand.map((h) => Math.abs(h - c))) : 0) / 10 + (c % 7) / 100;
  return d.pool.reduce((b, c) => (score(c) < score(b) ? c : b), d.pool[0]);
}

// ---------- 视图 ----------

export interface NMView {
  me: number;
  options: NMState["options"];
  phase: Phase;
  round: number;
  trick: number;
  rows: Row[];
  capacities: number[];
  marks: NMState["marks"];
  players: { name: string; handCount: number; picked: boolean; passed: boolean; heads: number; taken: number; total: number; rounds: number[]; flip: boolean; ready: boolean }[];
  hand: number[];
  myPick: number | null;
  myPickFlip: boolean;
  myPass: number | null;
  queue: Play[];
  pending: Play | null;
  deadline: number | null;
  events: NMEvent[];
  eventNo: number;
  winners: number[];
  coop: null | { deckCount: number; pileCount: number; team: number[]; teamHeads: number; stackCount: number; faceUp: Special[]; empty: number | null; result: Coop["result"] };
  preview: number | null;
  draft: { pool: number[]; turn: number; first: number } | null;
  luggage: number | null;
}

export function viewForNM(s: NMState, seat: number): NMView {
  const me = s.players[seat];
  const revealed = s.phase === "PLACE" || s.phase === "CHOOSE_ROW";
  return {
    me: seat,
    options: s.options,
    phase: s.phase,
    round: s.round,
    trick: s.trick,
    rows: clone(s.rows),
    capacities: s.rows.map((_, i) => capacity(s, i)),
    marks: clone(s.marks),
    players: s.players.map((p) => ({
      name: p.name, handCount: p.hand.length, picked: p.pick !== null, passed: p.pass !== null,
      heads: s.coop ? 0 : sumHeads(p.pile), taken: p.pile.length, total: p.total, rounds: p.rounds, flip: p.flip, ready: p.ready,
    })),
    hand: me ? [...me.hand] : [],
    myPick: me?.pick ?? null,
    myPickFlip: me?.pickFlip ?? false,
    myPass: me?.pass ?? null,
    queue: revealed ? clone(s.queue) : [],
    pending: s.pending ? { ...s.pending } : null,
    deadline: s.deadline,
    events: clone(s.events),
    eventNo: s.eventNo,
    winners: [...s.winners],
    coop: s.coop ? {
      deckCount: s.coop.deck.length,
      pileCount: s.coop.pile.length,
      team: [...s.coop.team],
      teamHeads: sumHeads(s.coop.team),
      stackCount: s.coop.stack.length,
      faceUp: [...s.coop.faceUp],
      empty: s.coop.empty,
      result: s.coop.result,
    } : null,
    preview: s.phase === "PLACE" && s.queue.length ? targetRow(s, s.queue[0].key, s.queue[0].card) : null,
    draft: s.draft ? { pool: [...s.draft.pool], turn: s.draft.turn, first: s.draft.first } : null,
    luggage: s.luggage ?? null,
  };
}

/** 结算排名用：低分在前（合作模式另算） */
export function totalsNM(s: NMState): number[] { return s.players.map((p) => p.total); }
