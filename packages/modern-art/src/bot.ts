import { artistOf, CARDS, FIFTH, typeOf } from "./data.ts";
import { matches, sellable, worth, type Move, type Rng, type View } from "./engine.ts";

/** 每位画家还有几张没露过面（不算我手里的） */
function unseen(v: View) { const left = [0, 0, 0, 0, 0]; for (const c of CARDS) left[c.a]++; for (const e of v.log) for (const c of e.cards) left[artistOf(c)]--; for (const c of v.lot && !v.lot.result && v.step !== "stop" ? v.lot.cards : []) left[artistOf(c)]--; for (const c of v.hand) left[artistOf(c)]--; return left; }
/** 假想这一季打完，平均每幅画值多少 */
function expect(v: View, counts: readonly number[], rng: Rng, runs = 36) {
  if (counts.some(c => c >= FIFTH)) return worth(counts, v.marks);
  const left = unseen(v), hand = [0, 0, 0, 0, 0], out = [0, 0, 0, 0, 0]; for (const c of v.hand) hand[artistOf(c)]++;
  for (let r = 0; r < runs; r++) {
    const c = [...counts];
    for (let k = 0; k < 21 && !c.some(x => x >= FIFTH); k++) { const w = c.map((x, a) => Math.round((left[a] + hand[a] * 1.5 + .3) * (1 + x * .55) * (1 + v.marks[a] / 60) * 10)); let x = rng(w.reduce((p, q) => p + q, 0)); let a = 0; while (x >= w[a]) x -= w[a++]; c[a]++; }
    worth(c, v.marks).forEach((x, a) => { out[a] += x / runs; });
  }
  return out;
}
const mood = (rng: Rng) => .9 + rng(21) / 100;
export function choose(v: View, me: number, rng: Rng): Move {
  const cash = v.cash[me] ?? 0, n = v.held.length, l = v.lot, others = (n - 1) / n;
  if (v.step === "play") {
    const seen = new Map<string, number>(); for (const c of sellable(v.hand, n)) seen.set(artistOf(c) + typeOf(c), c);
    let best = sellable(v.hand, n)[0], top = -Infinity; const memo = new Map<number, number[]>();
    for (const c of seen.values()) {
      const a = artistOf(c), t = typeOf(c), counts = v.counts.map((x, i) => x + (i === a ? 1 : 0)), ends = counts[a] >= FIFTH; if (!memo.has(a)) memo.set(a, expect(v, counts, rng)); const e = memo.get(a)!;
      const mine = v.own[me].reduce((s, x) => s + e[artistOf(x)], 0), rest = v.own.flatMap((o, i) => i === me ? [] : o).reduce((s, x) => s + e[artistOf(x)], 0) / Math.max(1, n - 1);
      const pair = t === "double" ? matches(v.hand, c).length ? 1.75 : .45 : 1, score = (ends ? 0 : e[a] * others * .85 * pair) + (mine - rest) * .7 + rng(6);
      if (score > top) { top = score; best = c; }
    }
    return { type: "PLAY", card: best };
  }
  if (v.step === "ghost") { const before = expect(v, v.counts, rng), diff = v.own[me].reduce((s, x) => s + before[artistOf(x)], 0) - v.own.flatMap((o, i) => i === me ? [] : o).reduce((s, x) => s + before[artistOf(x)], 0) / (n - 1); return { type: diff > 0 && rng(3) ? "FLIP" : "SKIP" }; }
  if (!l) return { type: "PASS" };
  const a = artistOf(l.cards[0]), e = expect(v, v.counts, rng)[a];
  if (v.step === "pair") {
    const can = matches(v.hand, l.cards[0]); if (!can.length || v.counts[a] === FIFTH - 1 && rng(4) || e < 8) return { type: "SKIP" };
    const order = ["open", "sealed", "once", "fixed"]; return { type: "PAIR", card: [...can].sort((x, y) => order.indexOf(typeOf(x)) - order.indexOf(typeOf(y)))[0] };
  }
  const total = e * l.cards.length, mine = l.sellers.at(-1) === me, cap = Math.min(cash, Math.floor(total * (mine ? .5 : others * .95) * mood(rng)));
  if (v.step === "price") return { type: "PRICE", n: Math.max(cash ? 1 : 0, Math.min(cash, Math.round(total * others * .8 * mood(rng)))) };
  if (l.type === "sealed") return { type: "BID", n: Math.max(0, Math.round(cap * (.72 + rng(20) / 100))) };
  if (l.type === "fixed") return cap >= l.bid ? { type: "BID", n: l.bid } : { type: "PASS" };
  if (cap <= l.bid) return { type: "PASS" };
  if (l.type === "once") return { type: "BID", n: mine ? l.bid + 1 : Math.max(l.bid + 1, Math.round(cap * (.8 + rng(15) / 100))) };
  return { type: "BID", n: Math.min(cap, l.bid + 1 + rng(Math.max(1, Math.round((cap - l.bid) * .4)))) };
}
/** 到点没动静时替他做的事：能不花钱就不花钱 */
export function timeout(v: View, me: number, rng: Rng): Move {
  if (v.step === "play" || v.step === "price") return choose(v, me, rng); if (v.step === "pair" || v.step === "ghost") return { type: "SKIP" }; return v.lot?.type === "sealed" ? { type: "BID", n: 0 } : { type: "PASS" };
}
