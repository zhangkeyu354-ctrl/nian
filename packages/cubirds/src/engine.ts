import { BASE_OPTS, HAND, keeps, kindOf, KINDS, ROWS, TOTAL, type Opts } from "./data.ts";

export type Rng = (n: number) => number;
export type Side = "l" | "r";
export type Step = "lay" | "draw" | "flock" | "robin" | "steal" | "round" | "over";
export type Move =
  | { type: "LAY"; kind: number; row: number; side: Side }
  | { type: "DRAW" | "PASS" }
  | { type: "FLOCK"; kind: number }
  | { type: "STEAL"; seat: number; card: number };
/** 桌上发生的事，画面照着它一件件演。hidden 里的牌只有本人看得到。 */
export type Beat =
  | { t: "deal"; round: number; first: number }
  | { t: "lay"; seat: number; kind: number; cards: number[]; row: number; side: Side; took: number[]; fill: number[]; /** 罗宾是从牌堆翻的 */ top?: true }
  | { t: "draw"; seat: number; hidden: number[] | null; n: number }
  | { t: "flock"; seat: number; kind: number; keep: number[]; toss: number[] }
  | { t: "empty"; seat: number; lost: number[] }
  | { t: "steal"; seat: number; from: number; card: number }
  | { t: "fill"; row: number; cards: number[] }
  | { t: "win"; seats: number[]; why: Why };
export type Why = "seven" | "pairs" | "short";
export interface State {
  opts: Opts; n: number; round: number; turn: number; active: number; step: Step;
  deck: number[]; discard: number[]; rows: number[][]; hands: number[][]; kept: number[][];
  /** 最近的事，seq 一直往上加 */
  log: { seq: number; b: Beat }[]; seq: number;
  /** 罗宾走到第几排 */ robin: number;
  winners: number[]; why: Why | null;
  stats: { took: number[]; flocks: number[]; best: number[] };
}
const fail = (m: string): never => { throw Error(m); };
export const shuffle = (a: number[], rng: Rng) => { for (let i = a.length - 1; i > 0; i--) { const j = rng(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const tally = (cards: readonly number[]) => { const c = Array<number>(KINDS).fill(0); for (const x of cards) c[kindOf(x)]++; return c; };
const say = (s: State, b: Beat) => { s.log.push({ seq: ++s.seq, b }); if (s.log.length > 24) s.log.splice(0, s.log.length - 24); };
export const ROBIN = 1;
export const left = (s: { deck: number[]; discard: number[] }) => s.deck.length + s.discard.length;

/** 牌堆摸空时把弃牌洗回来。都没有了就是 undefined */
function pull(s: State, rng: Rng) { if (!s.deck.length && s.discard.length) { s.deck = shuffle(s.discard, rng); s.discard = []; } return s.deck.pop(); }
export function setup(n: number, opts: Opts = BASE_OPTS, rng: Rng, first = rng(n)): State {
  if (opts.mode === "robin") { n = 2; first = 0; }
  let deck = shuffle(Array.from({ length: TOTAL }, (_, i) => i), rng); const aside: number[] = [], rows: number[][] = [];
  for (let r = 0; r < ROWS; r++) { const row: number[] = []; while (row.length < 3) { const c = deck.pop()!; (row.some(x => kindOf(x) === kindOf(c)) ? aside : row).push(c); } rows.push(row); }
  // 重样的先放一边，四排摆好后洗回去
  deck = shuffle([...deck, ...aside], rng);
  const s: State = { opts, n, round: 1, turn: 0, active: first, step: "lay", deck, discard: [], rows, hands: Array.from({ length: n }, () => []), kept: Array.from({ length: n }, () => []), log: [], seq: 0, robin: 0, winners: [], why: null, stats: { took: Array(n).fill(0), flocks: Array(n).fill(0), best: Array(n).fill(0) } };
  for (let k = 0; k < HAND; k++) for (let i = 0; i < n; i++) s.hands[(first + i) % n].push(s.deck.pop()!);
  if (opts.mode !== "expert") for (let i = 0; i < n; i++) s.kept[(first + i) % n].push(s.deck.pop()!);
  if (opts.mode === "robin") for (let i = 0; i < opts.extra; i++) s.kept[ROBIN].push(s.deck.pop()!);
  say(s, { t: "deal", round: 1, first }); return s;
}

/** 从一头放下去会夹到什么：最近的同种鸟挡在哪里，就拿走它之前的全部。 */
export function trapped(row: readonly number[], kind: number, side: Side): number[] {
  const at = side === "l" ? row.findIndex(c => kindOf(c) === kind) : row.findLastIndex(c => kindOf(c) === kind);
  return at < 0 ? [] : side === "l" ? row.slice(0, at) : row.slice(at + 1);
}
const single = (row: number[]) => row.every(c => kindOf(c) === kindOf(row[0]));
/** 只剩一种鸟时一张张补到两种。牌全用光就先停在那里，以后有牌再补 */
function refill(s: State, r: number, rng: Rng) { const out: number[] = []; while (single(s.rows[r])) { const c = pull(s, rng); if (c === undefined) break; s.rows[r].push(c); out.push(c); } return out; }
function place(s: State, seat: number, cards: number[], r: number, side: Side, rng: Rng, top?: true) {
  const kind = kindOf(cards[0]), row = s.rows[r], took = trapped(row, kind, side), rest = side === "l" ? row.slice(took.length) : row.slice(0, row.length - took.length);
  s.rows[r] = side === "l" ? [...cards, ...rest] : [...rest, ...cards]; s.hands[seat].push(...took); s.stats.took[seat] += took.length; s.stats.best[seat] = Math.max(s.stats.best[seat], took.length);
  const fill = took.length ? refill(s, r, rng) : [];
  say(s, { t: "lay", seat, kind, cards, row: r, side, took, fill, ...(top ? { top } : {}) }); return took.length;
}
function flock(s: State, seat: number, kind: number, rng: Rng) {
  const cards = s.hands[seat].filter(c => kindOf(c) === kind), k = keeps(kind, cards.length), keep = cards.slice(0, k), toss = cards.slice(k);
  s.hands[seat] = s.hands[seat].filter(c => kindOf(c) !== kind); s.kept[seat].push(...keep); s.discard.push(...toss); s.stats.flocks[seat]++; say(s, { t: "flock", seat, kind, keep, toss }); late(s, rng);
}
/** 前面因为没牌而欠着的排，现在补上 */
function late(s: State, rng: Rng) { s.rows.forEach((row, r) => { if (!single(row)) return; const cards = refill(s, r, rng); if (cards.length) say(s, { t: "fill", row: r, cards }); }); }
export const won = (cards: readonly number[]): Why | null => { const c = tally(cards); return c.filter(n => n > 0).length >= 7 ? "seven" : c.filter(n => n >= 3).length >= 2 ? "pairs" : null; };
function finish(s: State, seats: number[], why: Why) { s.step = "over"; s.winners = seats; s.why = why; say(s, { t: "win", seats, why }); }

/** 抢收藏：手牌最多的对手里，谁能被抢 */
export function victims(s: Pick<State, "active" | "kept"> & { counts: number[] }) { const most = Math.max(...s.counts.filter((_, i) => i !== s.active)); return s.counts.flatMap((n, i) => i !== s.active && n === most && s.kept[i].length ? [i] : []); }
const counts = (s: State) => s.hands.map(h => h.length);
function endTurn(s: State, rng: Rng) {
  const why = won(s.kept[s.active]); if (why) return finish(s, [s.active], why);
  if (s.hands[s.active].length) return next(s, (s.active + 1) % s.n);
  if (s.opts.mode === "steal" && victims({ active: s.active, kept: s.kept, counts: counts(s) }).length) { s.step = "steal"; return; }
  clean(s, rng);
}
/** 有人出完了：其他人的手牌全弃掉，停一下让大家看清 */
function clean(s: State, rng: Rng) { const lost = counts(s); for (const h of s.hands) { s.discard.push(...h); h.length = 0; } say(s, { t: "empty", seat: s.active, lost }); s.step = "round"; void rng; }
/** 重新发牌。凑不齐每人 8 张就比收藏的张数，一样多一起赢 */
export function nextRound(s: State, rng: Rng) {
  if (s.step !== "round") fail("还没到重新发牌的时候");
  if (left(s) < HAND * s.n) { const top = Math.max(...s.kept.map(k => k.length)); finish(s, s.kept.flatMap((k, i) => k.length === top ? [i] : []), "short"); return; }
  for (let k = 0; k < HAND; k++) for (let i = 0; i < s.n; i++) s.hands[(s.active + i) % s.n].push(pull(s, rng)!);
  late(s, rng); s.round++; say(s, { t: "deal", round: s.round, first: s.active }); s.turn++; s.step = isRobin(s) ? "robin" : "lay"; s.robin = 0;
}
const isRobin = (s: State) => s.opts.mode === "robin" && s.active === ROBIN;
function next(s: State, seat: number) { s.active = seat; s.turn++; s.step = isRobin(s) ? "robin" : "lay"; s.robin = 0; }

export function apply(s: State, seat: number, m: Move, rng: Rng) {
  if (s.step === "over") fail("这局已经打完了"); if (seat !== s.active || s.step === "robin" || s.step === "round") fail("还没轮到你");
  switch (m.type) {
    case "LAY": {
      if (s.step !== "lay") fail("这回合已经放过鸟了"); if (!Number.isInteger(m.row) || !s.rows[m.row] || m.side !== "l" && m.side !== "r") fail("放不到那里");
      const cards = s.hands[seat].filter(c => kindOf(c) === m.kind); if (!cards.length) fail("手里没有这种鸟"); s.hands[seat] = s.hands[seat].filter(c => kindOf(c) !== m.kind);
      s.step = !place(s, seat, cards, m.row, m.side, rng) && left(s) >= 2 ? "draw" : "flock"; break;
    }
    case "DRAW": { if (s.step !== "draw") fail("现在不能摸牌"); const got = [pull(s, rng)!, pull(s, rng)!]; s.hands[seat].push(...got); say(s, { t: "draw", seat, hidden: got, n: 2 }); s.step = "flock"; break; }
    case "PASS": if (s.step === "draw") { s.step = "flock"; break; } if (s.step !== "flock") fail("要先放一种鸟"); endTurn(s, rng); break;
    case "FLOCK": { if (s.step !== "flock") fail(s.step === "draw" ? "先决定摸不摸牌" : "要先放一种鸟"); if (!keeps(m.kind, s.hands[seat].filter(c => kindOf(c) === m.kind).length)) fail("张数还不够成群"); flock(s, seat, m.kind, rng); endTurn(s, rng); break; }
    case "STEAL": {
      if (s.step !== "steal") fail("现在不能拿别人的收藏"); if (!victims({ active: seat, kept: s.kept, counts: counts(s) }).includes(m.seat) || !s.kept[m.seat].includes(m.card)) fail("只能从手牌最多的对手那里拿");
      s.kept[m.seat] = s.kept[m.seat].filter(c => c !== m.card); s.kept[seat].push(m.card); say(s, { t: "steal", seat, from: m.seat, card: m.card }); const why = won(s.kept[seat]); if (why) finish(s, [seat], why); else clean(s, rng); break;
    }
    default: fail("没有这个操作");
  }
}
/** 罗宾走一步：每排从牌堆翻一张，哪头夹得多放哪头，一样多放右边；四排走完把能成的群全成了 */
export function robinStep(s: State, rng: Rng) {
  if (s.step !== "robin") fail("还没轮到罗宾");
  if (s.robin < ROWS) { const r = s.robin++, c = pull(s, rng); if (c === undefined) return; const k = kindOf(c); place(s, ROBIN, [c], r, trapped(s.rows[r], k, "l").length > trapped(s.rows[r], k, "r").length ? "l" : "r", rng, true); return; }
  const have = tally(s.hands[ROBIN]), k = have.findIndex((n, i) => keeps(i, n) > 0); if (k >= 0) flock(s, ROBIN, k, rng); else endTurn(s, rng);
}

/** 给某个座位看的样子：别人的手牌只有张数。罗宾的手牌是公开的 */
export interface View {
  opts: Opts; n: number; round: number; turn: number; active: number; step: Step; rows: number[][]; hand: number[] | null; counts: number[]; kept: number[][]; open: number[] | null;
  deck: number; discard: number; log: { seq: number; b: Beat }[]; seq: number; robin: number; winners: number[]; why: Why | null; stats: State["stats"];
}
export function viewFor(s: State, seat: number): View {
  return { opts: s.opts, n: s.n, round: s.round, turn: s.turn, active: s.active, step: s.step, rows: s.rows, hand: s.hands[seat] ?? null, counts: counts(s), kept: s.kept, open: s.opts.mode === "robin" ? s.hands[ROBIN] : null, deck: s.deck.length, discard: s.discard.length,
    log: s.log.map(x => x.b.t === "draw" && x.b.seat !== seat ? { seq: x.seq, b: { ...x.b, hidden: null } } : x), seq: s.seq, robin: s.robin, winners: s.winners, why: s.why, stats: s.stats };
}
