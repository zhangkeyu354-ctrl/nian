import { CLOCK, TOKEN_IDS, tokenFits, type Clock, type Rule, type Suit, type TokenId } from "./data.ts";
import { AIMS } from "./aims.ts";
export * from "./data.ts";

/** 参考目标，按表盘时段排 */
export const aimOf = (clock: string, pointer: number) => AIMS[clock]?.[CLOCK[clock].printed ? 0 : pointer] ?? null;

export const MIN = 2, MAX = 4, SECTORS = 6;
/** 牌写成 S7、M12：日或月，加点数 */
export type Card = string;
export const suitOf = (c: Card) => c[0] as Suit, rankOf = (c: Card) => Number(c.slice(1));
export const DECK: Card[] = (["S", "M"] as const).flatMap(s => Array.from({ length: 12 }, (_, i) => s + (i + 1)));
export type Rng = (n: number) => number;
const mod = (a: number) => ((a % SECTORS) + SECTORS) % SECTORS;

/** n：全队第几张（从 1 起）。at：放在桌上哪个位置，表盘转了它也不动 */
export interface Placed { n: number; card: Card; by: number; up: boolean; at: number }
export interface Check { k: string; ok: boolean; /** 桌上哪几个位置 */ at: number[]; /** 对应哪条印刷规则 */ rule?: Rule; n?: number; got?: number; token?: TokenId }
export interface Result { pass: boolean; start: number; /** 表盘最后转了几格 */ rot: number; /** 指针原来在哪；挪过才有 */ from?: number; values: number[]; checks: Check[]; /** 没放完就失败了 */ early?: boolean }
export type Ev =
  | { n: number; t: "deal"; clock: string }
  | { n: number; t: "look"; seat: number }
  | { n: number; t: "give"; seat: number; to: number; suit: Suit; up: boolean }
  /** play 是全队第几张；v 只在明放时有 */
  | { n: number; t: "play"; seat: number; drop?: number; play: number; at: number; suit: Suit; v?: number }
  | { n: number; t: "draw"; seat: number; suit: Suit }
  | { n: number; t: "reserve" }
  | { n: number; t: "spin"; d: number }
  | { n: number; t: "bird"; /** 往哪边走 */ d: number; path: number[]; cross: boolean }
  | { n: number; t: "end"; pass: boolean };
export interface State {
  clock: string; tokens: TokenId[]; n: number; bonus: number;
  step: "talk" | "place" | "over";
  looked: boolean[]; hands: Card[][]; reserve: Card[][]; deck: Card[]; placed: Placed[];
  /** 谁先放的；还没人放就是 null */ first: number | null; turn: number | null;
  /** 托付：谁把哪张交给了谁 */ held: { card: Card; up: boolean; by: number; to: number } | null;
  /** 指针在桌上哪个位置，从那里开始数 */ pointer: number;
  /** 表盘顺时针转了几格 */ rot: number;
  /** 封住的一对，记其中一个 */ block: number | null;
  bird: number | null; night: boolean; crossed: number;
  /** 讨论时定的目标，按表盘时段记 */ plan: (number | null)[];
  events: Ev[]; seq: number; result: Result | null;
}
export type Move =
  | { type: "LOOK" }
  | { type: "POINT"; at: number }
  | { type: "AXIS"; at: number }
  | { type: "PLAN"; at: number; v: number | null }
  | { type: "PLAY"; card: Card; at: number; up: boolean }
  | { type: "GIVE"; card: Card; up: boolean }
  | { type: "DROP"; at: number };

const fail = (m: string): never => { throw Error(m); };
type Raw = Ev extends infer E ? E extends { n: number } ? Omit<E, "n"> : never : never;
const log = (s: State, e: Raw) => { s.events.push({ n: ++s.seq, ...e } as Ev); };
export const clockOf = (s: { clock: string }) => CLOCK[s.clock];
export const has = (s: { tokens: TokenId[] }, t: TokenId) => s.tokens.includes(t);
/** 桌上这个位置现在对着表盘的哪个时段 */
export const dialAt = (at: number, rot: number) => mod(at - rot);
export const worldOf = (dial: number, rot: number) => mod(dial + rot);
export const eyes = (s: { clock: string; tokens: TokenId[]; n: number; bonus: number }) => clockOf(s).dark ? 0 : Math.max(0, s.n + s.bonus - (has(s, "blind") ? 2 : 0));

/** 只看牌背就知道过不了的，讨论前重新发（出版社问答允许） */
function hopeless(c: Clock, dealt: Card[]) {
  const draws = c.rules.flat().some(r => r.k === "draw"), suns = dealt.filter(x => suitOf(x) === "S").length, moons = dealt.length - suns;
  if (draws) return false;
  let s = 0, m = 0; for (const r of c.rules.flat()) if (r.k === "mix") { s += r.s; m += r.m; } else if (r.k === "ext" && r.suit) { if (r.suit === "S") s = Math.max(s, 1); else m = Math.max(m, 1); }
  return suns < s || moons < m;
}
export function setup(n: number, clock: string, tokens: TokenId[], bonus: number, rng: Rng): State {
  const c = CLOCK[clock] ?? fail("没有这面钟"); if (n < MIN || n > MAX) fail("需要 2 到 4 个人");
  const deck = [...DECK];
  do for (let i = deck.length - 1; i > 0; i--) { const j = rng(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; } while (hopeless(c, deck.slice(0, 12)));
  const each = n === 2 ? 4 : 12 / n, hands: Card[][] = [], reserve: Card[][] = [], pile = deck.splice(0, 12);
  for (let i = 0; i < n; i++) { hands.push(pile.splice(0, each)); reserve.push(n === 2 ? pile.splice(0, 2) : []); }
  const on = TOKEN_IDS.filter(t => tokens.includes(t) && tokenFits(t, c)), pointer = c.printed ? 0 : c.hint ?? 0;
  const s: State = { clock, tokens: on, n, bonus, step: "talk", looked: hands.map(() => false), hands, reserve, deck, placed: [], first: null, turn: null, held: null, pointer, rot: 0, block: c.block ?? (on.includes("axis") ? 2 : null), bird: c.bird?.at ?? (on.includes("bird") ? pointer : null), night: true, crossed: 0, plan: [null, null, null, null, null, null], events: [], seq: 0, result: null };
  log(s, { t: "deal", clock }); return s;
}

/** 现在这张能不能出；能出返回 null */
export function whyNotCard(s: { clock: string; tokens: TokenId[] }, hand: Card[], card: Card): string | null {
  const c = clockOf(s), r = hand.map(rankOf);
  if (c.pick === "high" && rankOf(card) !== Math.max(...r)) return "这一关只能出手里最大的牌";
  if (c.pick === "low" && rankOf(card) !== Math.min(...r)) return "这一关只能出手里最小的牌";
  if (c.pick === "left" && hand[0] !== card) return "这一关只能出最左边的牌";
  if (has(s, "sun") && suitOf(card) === "M" && hand.some(x => suitOf(x) === "S")) return "还有日牌，要先出日牌";
  return null;
}
type Board = Pick<State, "clock" | "tokens" | "rot" | "block">;
export function whyNotAt(s: Board, at: number): string | null {
  if (s.block !== null && (at === s.block || at === mod(s.block + 3))) return "秒针指着这里，现在不能放";
  if (clockOf(s).rules[dialAt(at, s.rot)].some(r => r.k === "no")) return "这个时段现在不能放";
  return null;
}
export const upUsed = (placed: { up: boolean }[]) => placed.filter(p => p.up).length;
export function whyNotUp(s: Pick<State, "clock" | "tokens" | "n" | "bonus" | "night"> & { placed: { up: boolean }[]; held?: State["held"] }): string | null {
  if (clockOf(s).dark) return "这一关不能明放";
  if (has(s, "bird") && s.night) return "现在是夜里，不能明放";
  if (upUsed(s.placed) >= eyes(s)) return eyes(s) ? "明放的次数用完了" : "这一关没有明放的次数";
  return null;
}
/** 放一张牌会让沙影雀走几格 */
export const birdStep = (s: Board & { bird: number | null }, at: number) => {
  if (s.bird === null) return 0; const c = clockOf(s);
  return c.bird ? c.rules[dialAt(at, s.rot)].reduce((a, r) => a + (r.k === "bird" ? r.d : 0), 0) + (s.bird === at ? 1 : 0) : s.bird === at ? 2 : 0;
};
/** 沙影雀一格一格走过的地方；从指针前一格走到指针那格，或者反着走，就是越过指针 */
export function birdPath(from: number, step: number, pointer: number) {
  const path: number[] = []; let at = from, cross = false; const d = Math.sign(step);
  for (let i = 0; i < Math.abs(step); i++) { const to = mod(at + d); if (d > 0 ? to === pointer : at === pointer) cross = true; at = to; path.push(at); }
  return { path, cross };
}
/** 数到 4 张以后，要从这些人里等 */
export function waiting(s: State): number[] {
  if (s.step === "talk") return s.looked.flatMap((x, i) => x ? [] : [i]);
  if (s.step !== "place") return [];
  if (s.held) return [s.held.to];
  return s.turn === null ? s.hands.flatMap((h, i) => h.length ? [i] : []) : [s.turn];
}
const left = (s: State) => s.hands.reduce((a, h) => a + h.length, 0) + s.reserve.reduce((a, h) => a + h.length, 0);

function put(s: State, card: Card, up: boolean, by: number, at: number, drop?: number) {
  const c = clockOf(s), play = s.placed.length + 1, spot = dialAt(at, s.rot);
  s.placed.push({ n: play, card, by, up, at }); s.first ??= by;
  log(s, { t: "play", seat: by, ...(drop === undefined ? {} : { drop }), play, at, suit: suitOf(card), ...(up ? { v: rankOf(card) } : {}) });
  if (s.reserve.some(r => r.length) && s.hands.every((_, i) => s.placed.filter(p => p.by === i).length >= 2)) { s.hands.forEach((h, i) => { h.push(...s.reserve[i]); s.reserve[i] = []; }); log(s, { t: "reserve" }); }
  for (const r of c.rules[spot]) {
    if (r.k === "draw" && s.deck.length) { const x = s.deck.shift()!; s.hands[by].push(x); log(s, { t: "draw", seat: by, suit: suitOf(x) }); }
    if (r.k === "spin") { s.rot = mod(s.rot + r.d); if (c.printed) s.pointer = mod(s.pointer + r.d); log(s, { t: "spin", d: r.d }); }
  }
  const done = !left(s), step = birdStep(s, at), rule = c.bird?.cross ?? (has(s, "bird") ? "last" : null); let broke = false;
  if (s.bird !== null && step) {
    const { path, cross } = birdPath(s.bird, step, s.pointer); s.bird = mod(s.bird + step); if (has(s, "bird")) s.night = !s.night;
    log(s, { t: "bird", d: Math.sign(step), path, cross }); if (cross) { s.crossed = play; broke = rule === "never" || !done; }
  }
  if (s.block !== null) s.block = mod(s.block + 1);
  if (done || broke) { finish(s, broke && !done); return; }
  let next = by; do next = (next + 1) % s.n; while (!s.hands[next].length); s.turn = next;
}
export function apply(s: State, seat: number, move: Move) {
  const c = clockOf(s); if (!(seat >= 0 && seat < s.n)) fail("你不在这桌"); if (s.step === "over") fail("这一关已经结束了");
  const spot = (x: unknown) => Number.isInteger(x) && (x as number) >= 0 && (x as number) < SECTORS ? x as number : fail("没有这个时段");
  if (s.step === "talk") {
    if (s.looked[seat]) fail("你已经看过牌，不能再参与讨论");
    switch (move.type) {
      case "LOOK": s.looked[seat] = true; log(s, { t: "look", seat }); if (s.looked.every(Boolean)) s.step = "place"; return;
      case "POINT": if (c.printed) fail("这面钟的指针是印死的"); s.pointer = spot(move.at); if (has(s, "bird")) s.bird = s.pointer; return;
      case "AXIS": if (!has(s, "axis")) fail("没有用封轴标记"); s.block = spot(move.at); return;
      case "PLAN": { const at = spot(move.at), v = move.v; if (v !== null && !(Number.isInteger(v) && v >= 0 && v <= 40)) fail("目标写 0 到 40"); s.plan[at] = v; return; }
      default: fail("大家都看过牌才能开始放");
    }
  }
  if (move.type === "DROP") { const h = s.held ?? fail("没有交给你的牌"); if (h.to !== seat) fail("不是交给你的"); const why = whyNotAt(s, spot(move.at)); if (why) fail(why); s.held = null; put(s, h.card, h.up, h.by, move.at, seat); return; }
  if (move.type !== "PLAY" && move.type !== "GIVE") return fail("现在不能讨论了");
  if (s.held) fail("等交出去的牌放好"); if (s.turn !== null && s.turn !== seat) fail("还没轮到你");
  const hand = s.hands[seat], i = hand.indexOf(move.card); if (i < 0) fail("你手里没有这张牌");
  const why = whyNotCard(s, hand, move.card) ?? (move.up ? whyNotUp(s) : null); if (why) fail(why);
  if (move.type === "GIVE") {
    if (!has(s, "pass")) fail("这一关自己放牌"); const to = (seat + 1) % s.n;
    hand.splice(i, 1); s.first ??= seat; s.turn = seat; s.held = { card: move.card, up: !!move.up, by: seat, to }; log(s, { t: "give", seat, to, suit: suitOf(move.card), up: !!move.up }); return;
  }
  if (has(s, "pass")) fail("要把牌交给左手边的人放");
  const off = whyNotAt(s, spot(move.at)); if (off) fail(off);
  hand.splice(i, 1); put(s, move.card, !!move.up, seat, move.at);
}

// ── 结算 ──
/** 一堆牌按规则算出来的点数：用了「归零」标记时，两张以上的 10、11、12 当 0、1、2 */
export const worth = (cards: Card[], wrap: boolean) => cards.map(rankOf).map(v => wrap && cards.length > 1 && v >= 10 ? v - 10 : v);
const order = (start: number) => Array.from({ length: SECTORS }, (_, i) => mod(start + i));
/** piles 按桌上位置、放下的先后排 */
export function judge(s: Pick<State, "clock" | "tokens" | "rot" | "crossed">, placed: Placed[], start: number, complete = true): Result {
  const c = clockOf(s), wrap = has(s, "wrap"), piles = Array.from({ length: SECTORS }, (_, at) => placed.filter(p => p.at === at).sort((a, b) => a.n - b.n)), val = piles.map(p => worth(p.map(x => x.card), wrap)), sums = val.map(v => v.reduce((a, b) => a + b, 0)), values = c.diff ? val.map(v => v.length === 2 ? Math.abs(v[0] - v[1]) : 0) : sums;
  const seq = order(start), checks: Check[] = [], add = (x: Check) => checks.push(x), all = placed.map(p => ({ p, v: val[p.at][piles[p.at].indexOf(p)] })), world = (d: number) => worldOf(d, s.rot);
  const bare = seq.filter(i => !piles[i].length); add({ k: "fill", ok: !bare.length, at: bare });
  const down = seq.filter((i, k) => k && values[i] < values[seq[k - 1]]); add({ k: "rise", ok: !down.length, at: down });
  if (!c.uncapped) { const over = seq.filter(i => sums[i] > 24); add({ k: "cap", ok: !over.length, at: over }); }
  if (c.two) { const bad = seq.filter(i => piles[i].length !== 2); add({ k: "two", ok: !bad.length, at: bad }); }
  if (c.step) { const bad = seq.filter((i, k) => k && Math.abs(values[i] - values[seq[k - 1]]) < c.step!); add({ k: "step", ok: !bad.length, at: bad, n: c.step }); }
  if (c.gap) { const [a, b, n] = c.gap, got = Math.abs(values[world(a)] - values[world(b)]); add({ k: "gap", ok: got >= n, at: [world(a), world(b)], n, got }); }
  for (const [a, b] of c.same ?? []) add({ k: "same", ok: values[world(a)] === values[world(b)], at: [world(a), world(b)] });
  if (c.spread !== undefined) { const got = Math.max(...values) - Math.min(...values); add({ k: "spread", ok: got <= c.spread, at: [], n: c.spread, got }); }
  if (c.second !== undefined) { const q = order(world(c.second)), first = piles.map((p, i) => p.length ? val[i][0] : -1), bad = q.filter((i, k) => k && first[i] < first[q[k - 1]]); add({ k: "second", ok: !bad.length, at: bad }); }
  // 两个「最小」要分别放全场最小的两张
  const mins = c.rules.flatMap((r, d) => r.some(x => x.k === "ext" && !x.hi && !x.suit) ? [world(d)] : []);
  const low = all.map(x => x.v).sort((a, b) => a - b), pair = mins.length === 2 && [[0, 1], [1, 0]].some(([a, b]) => val[mins[0]].includes(low[a]) && val[mins[1]].includes(low[b]));
  c.rules.forEach((rules, d) => { const at = world(d), pile = piles[at], v = sums[at]; for (const r of rules) {
    const one = (ok: boolean, got?: number) => add({ k: r.k, ok, at: [at], rule: r, ...(got === undefined ? {} : { got }) });
    if (r.k === "n") one(pile.length === r.n, pile.length);
    else if (r.k === "mix") { const suns = pile.filter(p => suitOf(p.card) === "S").length; one(suns === r.s && pile.length - suns === r.m); }
    else if (r.k === "near") one(Math.abs(v - r.t) === Math.min(...sums.map(x => Math.abs(x - r.t))), v);
    else if (r.k === "ban") one(!val[at].some(x => r.v.includes(x)));
    else if (r.k === "sum") one(v >= r.lo && v <= r.hi, v);
    else if (r.k === "nth") one(complete && (r.at === "last" ? [placed.length] : r.at).every(n => placed.some(p => p.n === n && p.at === at)));
    else if (r.k === "ext") {
      if (mins.length === 2 && !r.hi) { one(pair || val[at].includes(low[0]) && !val[mins.find(m => m !== at)!].includes(low[0])); continue; }
      const pool = all.filter(x => !r.suit || suitOf(x.p.card) === r.suit), best = pool.length ? (r.hi ? Math.max : Math.min)(...pool.map(x => x.v)) : null; one(best !== null && pool.some(x => x.p.at === at && x.v === best), best ?? undefined);
    }
  } });
  if (has(s, "span")) { const got = Math.max(...values) - Math.min(...values); add({ k: "span", ok: got <= 12, at: [], got, token: "span" }); }
  const cross = c.bird?.cross ?? (has(s, "bird") ? "last" : null); if (cross) add({ k: "bird-" + cross, ok: cross === "never" ? !s.crossed : complete && s.crossed === placed.length && placed.length > 0, at: [], n: s.crossed, ...(has(s, "bird") ? { token: "bird" as const } : {}) });
  return { pass: complete && checks.every(x => x.ok), start, rot: s.rot, values, checks, ...(complete ? {} : { early: true }) };
}
function finish(s: State, early: boolean) {
  const c = clockOf(s); let r = judge(s, s.placed, s.pointer, !early);
  // 活动指针在翻开后还能挪：有一个起点过得了，就算过。用了昼夜标记就不能再挪。
  if (!early && !r.pass && !c.printed && !has(s, "bird")) { const all = order(s.pointer).slice(1).map(p => judge(s, s.placed, p)), ok = all.find(x => x.pass); if (ok) { r = { ...ok, from: s.pointer }; s.pointer = ok.start; } }
  s.step = "over"; s.turn = null; s.held = null; s.result = r; log(s, { t: "end", pass: r.pass });
}

// ── 每个人看到的 ──
export interface ViewCard { n: number; suit: Suit; v: number | null; by: number; up: boolean; at: number; /** 自己放的，只有自己看得到点数 */ mine?: boolean }
export interface View extends Pick<State, "clock" | "tokens" | "n" | "bonus" | "step" | "looked" | "first" | "turn" | "pointer" | "rot" | "block" | "bird" | "night" | "crossed" | "plan" | "events" | "seq" | "result"> {
  eyes: number; used: number; deck: number; placed: ViewCard[];
  /** 别人手里只看得到牌背；固定顺序的关按左右顺序，其余日在前 */
  backs: Suit[][]; spare: Suit[][];
  /** 自己的手牌：还没看牌时是 null */
  hand: Card[] | null; mySpare: Suit[];
  held: { by: number; to: number; suit: Suit; up: boolean; v: number | null; card?: Card } | null;
  wait: number[];
}
export function viewFor(s: State, me: number): View {
  const c = clockOf(s), over = s.step === "over", sort = (h: Card[]) => { const b = h.map(suitOf); return c.pick === "left" ? b : b.sort().reverse(); };
  const { clock, tokens, n, bonus, step, looked, first, turn, pointer, rot, block, bird, night, crossed, plan, events, seq, result } = s;
  return structuredClone({
    clock, tokens, n, bonus, step, looked, first, turn, pointer, rot, block, bird, night, crossed, plan, events, seq, result, eyes: eyes(s), used: upUsed(s.placed) + (s.held?.up ? 1 : 0), deck: s.deck.length,
    placed: s.placed.map(p => ({ n: p.n, suit: suitOf(p.card), v: p.up || over || p.by === me ? rankOf(p.card) : null, by: p.by, up: p.up || over, at: p.at, ...(p.by === me && !p.up ? { mine: true } : {}) })),
    backs: s.hands.map(sort), spare: s.reserve.map(sort), hand: me >= 0 && me < n && looked[me] ? s.hands[me] : null, mySpare: me >= 0 && me < n ? sort(s.reserve[me]) : [],
    held: s.held && { by: s.held.by, to: s.held.to, suit: suitOf(s.held.card), up: s.held.up, v: s.held.up || s.held.by === me ? rankOf(s.held.card) : null },
    wait: waiting(s),
  });
}
/** 这样放，凭自己看得到的东西就知道过不了的，写出原因。只用公开信息和自己的牌，不会漏出别人的点数。 */
export function doomed(v: View, card: Card | null, at: number, suit?: Suit): string[] {
  const c = CLOCK[v.clock], d = dialAt(at, v.rot), rules = c.rules[d], pile = v.placed.filter(p => p.at === at), play = v.placed.length + 1, out: string[] = [], wrap = has(v, "wrap"), rank = card ? rankOf(card) : null, sun = (card ? suitOf(card) : suit) === "S", spins = c.rules.flat().some(r => r.k === "spin");
  const left = v.backs.reduce((a, b) => a + b.length, 0) + v.spare.reduce((a, b) => a + b.length, 0) + (v.held ? 1 : 0), last = left === 1 && !rules.some(r => r.k === "draw" && v.deck);
  const here = (x: Rule) => x.k === "nth" && (x.at === "last" ? last : x.at.includes(play)); if (!spins) c.rules.forEach((rs, k) => { if (k !== d && rs.some(here)) out.push(`全队第 ${play} 张要放在 ${k + 1} 号时段`); });
  const most = c.two ? 2 : Math.min(9, ...rules.flatMap(r => r.k === "n" ? [r.n] : r.k === "mix" ? [r.s + r.m] : [])); if (!spins && pile.length + 1 > most) out.push(`${d + 1} 号时段只能有 ${most} 张`);
  for (const r of rules) {
    if (r.k === "mix" && pile.length < most && (sun ? pile.filter(p => p.suit === "S").length >= r.s : pile.filter(p => p.suit === "M").length >= r.m)) out.push(`${d + 1} 号时段${sun ? "日牌" : "月牌"}多了`);
    if (r.k === "ban" && rank !== null && r.v.includes(rank) && !(wrap && rank >= 10)) out.push(`${d + 1} 号时段不能有 ${rank}`);
  }
  if (rank !== null && !wrap) { const known = pile.reduce((a, p) => a + (p.v ?? 1), rank), cap = Math.min(c.uncapped ? 999 : 24, ...rules.flatMap(r => r.k === "sum" && !spins ? [r.hi] : [])); if (known > cap) out.push(`${d + 1} 号时段会超过 ${cap}`); }
  const step = birdStep(v, at); if (v.bird !== null && step) { const { cross } = birdPath(v.bird, step, v.pointer), rule = c.bird?.cross ?? "last"; if (cross && (rule === "never" || !last)) out.push("沙影雀会越过指针"); }
  if (last && v.bird !== null && (c.bird?.cross ?? "last") === "last" && !birdPath(v.bird, step, v.pointer).cross) out.push("最后一张没能让沙影雀越过指针");
  return out;
}
