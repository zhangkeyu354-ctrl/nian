import { beats, BIG, deckOf, order, rank, read, sorted, suit, weigh, wild, type Play } from "./cards.ts";
import { neat } from "./sort.ts";

/** up 升级赛（四人两副牌）；turn 团团转（每副换搭档，个人算分）；six 六人三副牌 */
export type Mode = "up" | "turn" | "six";
export interface Opts {
  mode: Mode;
  /** 从几打起 */ start: number;
  /** 打几副结束；0 是一直打到有一方过 A */ hands: number;
  tribute: boolean;
  /** 洗不洗牌。不洗牌时上一副的牌型还粘在一起，炸弹特别多 */ shuffle: boolean;
  /** 打 A 三次不过，退回 2 */ back: boolean;
  /** 双上升几级 */ big: 3 | 4;
  /** 记牌器 */ memo: boolean;
}
export const DEFAULT: Opts = { mode: "up", start: 2, hands: 0, tribute: true, shuffle: true, back: false, big: 3, memo: true };
export const seatsOf = (m: Mode) => m === "six" ? 6 : 4;
export type NewsKind = "deal" | "resist" | "pay" | "give" | "play" | "pass" | "win" | "wind" | "out" | "end" | "over";
/** 桌上发生的一件事，前端照着演 */
export interface News { id: number; k: NewsKind; by: number; to?: number; card?: number; play?: Play; n?: number; left?: number }
export interface Gift { from: number; to: number; card: number; back: number | null }
export interface Score { order: number[]; team: number; up: number; from: [number, number]; to: [number, number]; pts: number[]; passed: boolean; fell: number | null; hands: number[][]; /** 这一副打的是几 */ was: number }
export type Phase = "gift" | "play" | "score" | "over";
export interface State {
  opts: Opts; n: number; decks: number; hand: number; level: number;
  /** 两队各打到几。0 队坐双号位，1 队坐单号位 */ lv: [number, number]; host: number; fails: [number, number];
  /** 出牌的次序：第几个位置坐的是谁。隔一个是搭档 */ ring: number[];
  hands: number[][]; phase: Phase; turn: number; last: { by: number; play: Play } | null;
  /** 这一圈各人出了什么 */ round: (Play | "pass" | null)[]; passed: number;
  out: number[]; before: number[] | null; gifts: Gift[]; resist: boolean;
  /** 定先手、定搭档的明牌 */ flip: number | null; mate: number | null;
  gone: number[]; pile: number[]; points: number[]; score: Score | null; ready: number[]; winner: number | null; seq: number; step: number; news: News[];
}
export type Rng = (n: number) => number;
export type Move = { type: "PLAY"; cards: number[]; pick?: number } | { type: "PASS" } | { type: "GIVE"; card: number } | { type: "NEXT" };
const no = (m: string): never => { throw Error(m); };
export const spot = (s: Pick<State, "ring">, p: number) => s.ring.indexOf(p);
export const teamOf = (s: Pick<State, "ring">, p: number) => spot(s, p) % 2;
export const after = (s: Pick<State, "ring" | "n">, p: number, by = 1) => s.ring[(spot(s, p) + by + s.n) % s.n];
const tell = (s: State, k: NewsKind, by: number, more: Partial<News> = {}) => { s.news.push({ id: ++s.seq, k, by, ...more }); if (s.news.length > 40) s.news.splice(0, s.news.length - 40); };
const mix = (a: number[], rng: Rng) => { for (let i = a.length - 1; i > 0; i--) { const j = rng(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** 不洗牌：上一副怎么出的就怎么收起来，切几刀，九张九张地发。第一副没有旧牌，把同点数的先粘成三到五张 */
function stack(s: State, rng: Rng) {
  const all = deckOf(s.decks); if (s.opts.shuffle) return { deck: mix(all, rng), by: 1 };
  let deck = s.pile;
  if (deck.length !== all.length) { const lumps: number[][] = []; for (let r = 2; r <= BIG; r++) { const same = mix(all.filter(c => rank(c) === r), rng); while (same.length) lumps.push(same.splice(0, 3 + rng(3))); } deck = mix(lumps.map((_, i) => i), rng).flatMap(i => lumps[i]); }
  for (let i = 0; i < 3; i++) { const at = 10 + rng(deck.length - 20); deck = [...deck.slice(at), ...deck.slice(0, at)]; }
  return { deck, by: 9 };
}
function deal(s: State, rng: Rng) {
  const { deck, by } = stack(s, rng), start = rng(s.n), hands: number[][] = s.hands.map(() => []); s.hand++; s.pile = [];
  deck.forEach((c, i) => hands[s.ring[(start + Math.floor(i / by)) % s.n]].push(c));
  Object.assign(s, { hands: hands.map(h => sorted(h, s.level)), phase: "play", last: null, round: s.hands.map(() => null), passed: 0, out: [], gifts: [], resist: false, flip: null, mate: null, gone: Array(18).fill(0), score: null, ready: [] });
  tell(s, "deal", 0, { n: s.hand }); const old = s.before;
  if (!old || s.opts.mode === "turn") {
    // 翻一张明牌，抓到它的人先出。王和红桃 2 要重翻
    let c: number; do c = deck[rng(deck.length)]; while (rank(c) > 14 || wild(c, 2)); s.flip = c; const first = s.hands.findIndex(h => h.includes(c)); s.turn = first;
    if (s.opts.mode === "turn") { // 另一张一样的牌在谁手里，谁就换到对面当搭档
      const twin = c < 54 ? c + 54 : c - 54, p = s.hands.findIndex(h => h.includes(twin)); if (p !== first) { const a = spot(s, p), b = (spot(s, first) + 2) % 4; [s.ring[a], s.ring[b]] = [s.ring[b], s.ring[a]]; s.mate = p; } }
    s.step++; return;
  }
  const top = old[0], full = s.n / 2, swept = old.slice(0, full).every(p => teamOf(s, p) === teamOf(s, top));
  s.turn = top; s.step++; if (!s.opts.tribute) return;
  const payers = swept ? old.slice(full) : [old[s.n - 1]], takers = swept ? old.slice(0, full) : [top];
  // 该进贡的一方把大王抓齐了，就不用贡
  if (payers.reduce((n, p) => n + s.hands[p].filter(c => rank(c) === BIG).length, 0) >= s.decks) { s.resist = true; tell(s, "resist", payers.find(p => s.hands[p].some(c => rank(c) === BIG))!); return; }
  const best = payers.map(p => ({ p, c: tax(s.hands[p], s.level, s.decks) })).sort((a, b) => weigh(b.c, s.level) - weigh(a.c, s.level) || (spot(s, a.p) - spot(s, top) + s.n) % s.n - (spot(s, b.p) - spot(s, top) + s.n) % s.n);
  best.forEach(({ p, c }, i) => { s.gifts.push({ from: p, to: takers[i], card: c, back: null }); move(s, c, p, takers[i]); tell(s, "pay", p, { to: takers[i], card: c }); });
  s.phase = "gift"; s.turn = best[0].p;
}
const move = (s: State, c: number, from: number, to: number) => { s.hands[from] = s.hands[from].filter(x => x !== c); s.hands[to] = sorted([...s.hands[to], c], s.level); };
/** 进贡：除红桃级牌外最大的一张。几张一样大时，挑拆了最不心疼的花色 */
function tax(hand: number[], lv: number, decks: number) {
  const can = hand.filter(c => !wild(c, lv)), top = Math.max(...can.map(c => weigh(c, lv))), same = can.filter(c => weigh(c, lv) === top), kinds = same.filter((c, i) => same.findIndex(x => suit(x) === suit(c)) === i);
  return kinds.length < 2 ? kinds[0] : kinds.map(c => ({ c, v: neat(hand.filter(x => x !== c), lv, decks).cost })).sort((a, b) => a.v - b.v)[0].c;
}
/** 能还的牌：点数不超过 10，级牌不算；一张都没有就还最小的 */
export function giveable(hand: readonly number[], lv: number) { const low = hand.filter(c => weigh(c, lv) <= 10); if (low.length) return low; const min = Math.min(...hand.map(c => weigh(c, lv))); return hand.filter(c => weigh(c, lv) === min); }

export function setup(opts: Opts, rng: Rng): State {
  const n = seatsOf(opts.mode), lv = opts.mode === "turn" ? 2 : opts.start;
  const s: State = { opts: { ...opts }, n, decks: n / 2, hand: 0, level: lv, lv: [lv, lv], host: -1, fails: [0, 0], ring: Array.from({ length: n }, (_, i) => i), hands: Array.from({ length: n }, () => []), phase: "play", turn: 0, last: null, round: [], passed: 0, out: [], before: null, gifts: [], resist: false, flip: null, mate: null, gone: [], pile: [], points: Array(n).fill(0), score: null, ready: [], winner: null, seq: 0, step: 0, news: [] };
  deal(s, rng); return s;
}
const alive = (s: State) => s.ring.filter(p => s.hands[p].length);
const nextAlive = (s: State, p: number) => { let q = after(s, p); while (!s.hands[q].length) q = after(s, q); return q; };
/** 现在在等谁 */
export const waiting = (s: State): number[] => s.phase === "play" ? [s.turn] : s.phase === "gift" ? s.gifts.filter(g => g.back === null).map(g => g.to) : s.phase === "score" ? s.ring.filter(p => !s.ready.includes(p)) : [];
/** 这几张牌现在能出的几种出法 */
export const ways = (s: Pick<State, "level" | "decks" | "last">, cards: readonly number[]) => read(cards, s.level, s.decks).filter(p => beats(p, s.last?.play ?? null, s.decks));

export function apply(s: State, p: number, m: Move, rng: Rng) {
  if (!m || !waiting(s).includes(p)) no(s.phase === "over" ? "这一局已经打完了" : s.phase === "score" ? "已经准备好了" : "还没轮到你");
  if (m.type === "NEXT") { if (s.phase !== "score") no("这一副还没打完"); s.ready.push(p); if (s.ready.length === s.n) deal(s, rng); else s.step++; return; }
  if (m.type === "GIVE") {
    if (s.phase !== "gift") no("现在不用还牌"); const g = s.gifts.find(x => x.to === p && x.back === null) ?? no("你已经还过牌了");
    if (!s.hands[p].includes(m.card)) no("这张牌不在你手里"); if (!giveable(s.hands[p], s.level).includes(m.card)) no("只能还 10 或更小的牌");
    g.back = m.card; move(s, m.card, p, g.from); tell(s, "give", p, { to: g.from, card: m.card }); if (s.gifts.every(x => x.back !== null)) s.phase = "play"; s.step++; return;
  }
  if (s.phase !== "play") no("先等赢家还牌");
  if (m.type === "PASS") { if (!s.last) no("你领出，不能不要"); s.round[p] = "pass"; s.passed++; tell(s, "pass", p); step(s, p); return; }
  if (m.type !== "PLAY" || !Array.isArray(m.cards) || !m.cards.length || m.cards.length > 12) no("没有这个操作");
  if (new Set(m.cards).size !== m.cards.length || m.cards.some(c => !s.hands[p].includes(c))) no("这张牌不在你手里");
  const all = read(m.cards, s.level, s.decks); if (!all.length) no("这几张凑不成牌型"); const can = ways(s, m.cards); if (!can.length) no("压不住上家的牌"); const play = can[m.pick ?? 0] ?? can[0];
  if (!s.last) s.round.fill(null); s.hands[p] = s.hands[p].filter(c => !play.cards.includes(c)); s.last = { by: p, play }; s.round[p] = play; s.passed = 0; s.pile.push(...play.cards); for (const c of play.cards) s.gone[rank(c)]++;
  const left = s.hands[p].length; tell(s, "play", p, { play, left });
  if (!left) { s.out.push(p); tell(s, "out", p, { n: s.out.length }); if (finished(s)) { close(s); return; } }
  step(s, p);
}
/** 一方全走完就结束，剩下的人按手里还有几张排 */
const finished = (s: State) => [0, 1].some(t => s.ring.every((p, i) => i % 2 !== t || !s.hands[p].length));
function step(s: State, from: number) {
  s.step++; const by = s.last!.by, need = alive(s).filter(p => p !== by).length;
  if (s.passed < need) { s.turn = nextAlive(s, from); if (s.turn === by) s.turn = nextAlive(s, by); return; }
  s.last = null; s.passed = 0; if (s.hands[by].length) { s.turn = by; tell(s, "win", by); return; }
  let q = after(s, by, 2); while (!s.hands[q].length) q = after(s, q, 2); s.turn = q; tell(s, "wind", q, { to: by }); // 接风
}
function close(s: State) {
  const rest = alive(s).sort((a, b) => s.hands[a].length - s.hands[b].length), list = [...s.out, ...rest], t = teamOf(s, list[0]), from: [number, number] = [...s.lv], pts = Array<number>(s.n).fill(0); let up = 0, passed = false, fell: number | null = null; const was = s.level;
  const lastMine = teamOf(s, list[s.n - 1]) === t;
  if (s.n === 6) { const give = [5, 4, 3, 3, 1, 0]; let d = 0; list.forEach((p, i) => d += teamOf(s, p) === t ? give[i] : -give[i]); up = d >= 7 ? 3 : d >= 4 ? 2 : d >= 1 ? 1 : 0; }
  else { const i = list.findIndex((p, i) => i > 0 && teamOf(s, p) === t); up = i === 1 ? s.opts.big : i === 2 ? 2 : 1; const mine = i === 1 ? 6 : i === 2 ? 5 : 4; if (s.opts.mode === "turn") list.forEach(p => pts[p] = teamOf(s, p) === t ? mine : 6 - mine); }
  s.out = list; s.before = list; pts.forEach((v, i) => s.points[i] += v);
  if (s.opts.mode !== "turn") {
    // 过 A：打的是自己的 A，拿了头游，而且搭档不是末游
    const ace = s.lv[t] === 14 && s.level === 14 && s.host === t; passed = ace && !lastMine && up > 0; if (!passed) s.lv[t] = Math.min(14, s.lv[t] + up);
    const h = s.host; if (h >= 0 && s.level === 14 && from[h] === 14 && !(passed && t === h)) { s.fails[h]++; if (s.opts.back && s.fails[h] >= 3) { s.lv[h] = 2; s.fails[h] = 0; fell = h; } }
    s.host = t; s.level = s.lv[t];
  }
  s.score = { order: list, team: t, up, from, to: [...s.lv], pts, passed, fell, was, hands: s.hands.map(h => [...h]) }; s.pile.push(...rest.flatMap(p => s.hands[p])); s.last = null; s.ready = []; s.step++;
  const done = passed || s.opts.hands > 0 && s.hand >= s.opts.hands; s.phase = done ? "over" : "score"; tell(s, "end", list[0], { n: up });
  if (done) { s.winner = s.opts.mode === "turn" ? null : passed ? t : s.lv[0] === s.lv[1] ? t : s.lv[0] > s.lv[1] ? 0 : 1; tell(s, "over", s.winner ?? -1); }
}
/** 最后的名次：同队并列 */
export const ranking = (s: State) => s.opts.mode === "turn" ? [...s.ring].sort((a, b) => s.points[b] - s.points[a]) : [...s.ring].sort((a, b) => Number(teamOf(s, b) === s.winner) - Number(teamOf(s, a) === s.winner) || s.score!.order.indexOf(a) - s.score!.order.indexOf(b));

export interface View extends Omit<State, "hands" | "pile" | "gone"> {
  me: number; hand_: number[];
  /** 各人还剩几张；十张以上不报 */ left: (number | null)[];
  /** 自己走完了，可以看搭档的牌 */ mateHand: { who: number; cards: number[] }[];
  gone: number[] | null; waits: number[];
}
export function viewFor(s: State, me: number): View {
  const { hands, pile: _p, gone, ...rest } = s, mine = hands[me] ?? [], done = s.phase === "score" || s.phase === "over", team = me >= 0 ? teamOf(s, me) : -1;
  // 还贡的牌面只有给的人和收的人看得到；进贡是亮着的
  const seen = <T extends { card?: number; k?: string; by?: number; to?: number }>(q: T): T => q.k === "give" && me !== q.by && me !== q.to ? { ...q, card: undefined } : q;
  return { ...rest, news: s.news.map(seen), gifts: s.gifts.map(g => ({ ...g, back: g.back === null ? null : me === g.from || me === g.to ? g.back : -1 })), score: s.score, me, hand_: mine, waits: waiting(s),
    left: hands.map((h, i) => done || i === me || h.length <= 10 ? h.length : null), mateHand: me >= 0 && !mine.length && s.phase === "play" ? s.ring.filter(p => p !== me && teamOf(s, p) === team && hands[p].length).map(who => ({ who, cards: hands[who] })) : [], gone: s.opts.memo ? gone : null };
}
export { order };
