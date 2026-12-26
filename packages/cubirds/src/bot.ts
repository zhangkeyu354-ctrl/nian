import { keeps, kindOf, KINDS, ROWS, SPECIES } from "./data.ts";
import { tally, trapped, victims, won, type Move, type Rng, type Side, type View } from "./engine.ts";

/** 一份收藏离赢还有多远：越大越接近。差得少的那条路权重高 */
export function worth(kept: readonly number[]) {
  if (won(kept)) return 100;
  const c = tally(kept), kinds = c.filter(n => n > 0).length, three = c.map(n => Math.min(3, n)).sort((a, b) => b - a), pair = three[0] + three[1];
  return kinds * kinds * .55 + pair * pair * .5 + kept.length * .3;
}
/** 收下 k 只这种鸟值多少 */
const gain = (kept: number[], kind: number, k: number) => { const card = SPECIES.slice(0, kind).reduce((a, s) => a + s.count, 0); return worth([...kept, ...Array<number>(k).fill(card)]) - worth(kept); };
/** 一手牌的潜力：离成群越近越值钱，按成群以后对收藏的好处折算 */
function promise(hand: number[], kept: number[]) {
  const c = hand; let sum = 0, best = 0;
  for (let k = 0; k < KINDS; k++) { if (!c[k]) continue; const s = SPECIES[k], one = gain(kept, k, 1), two = gain(kept, k, 2), near = Math.min(1, c[k] / s.small), far = Math.min(1, c[k] / s.big), v = near * near * one * .75 + far * far * (two - one) * .5; sum += v * .55; best = Math.max(best, v); }
  return sum + best * .45;
}
const pickFlock = (have: number[], kept: number[]) => { let k = -1, v = 0; have.forEach((n, i) => { const m = keeps(i, n); if (m) { const g = gain(kept, i, m) + (n >= SPECIES[i].big ? .5 : 0); if (g > v) { v = g; k = i; } } }); return { k, v }; };

/** 只看这个座位看得到的东西 */
export function choose(v: View, seat: number, rng: Rng): Move {
  const hand = v.hand ?? [], kept = v.kept[seat], have = tally(hand), noise = () => rng(100) / 500;
  if (v.step === "draw") return hand.length ? { type: "DRAW" } : { type: v.counts.some((n, i) => i !== seat && n >= 9) ? "PASS" : "DRAW" };
  if (v.step === "steal") {
    let best: Move | null = null, top = -1e9; for (const from of victims(v)) for (const card of v.kept[from]) { const g = worth([...kept, card]) - worth(kept) + (worth(v.kept[from]) - worth(v.kept[from].filter(c => c !== card))) * .8 + noise(); if (g > top) { top = g; best = { type: "STEAL", seat: from, card }; } }
    return best!;
  }
  if (v.step === "flock") {
    const f = pickFlock(have, kept); if (f.k < 0) return { type: "PASS" };
    // 再攒一两张就能多留一只，而且没人快赢，就等一等
    const s = SPECIES[f.k], n = have[f.k], wait = n < s.big && s.big - n <= 1 && gain(kept, f.k, 2) > gain(kept, f.k, 1) * 1.9 && f.v < 50 && v.kept.every((k, i) => i === seat || worth(k) < 16) && v.counts.every((c, i) => i === seat || c > 4); return wait ? { type: "PASS" } : { type: "FLOCK", kind: f.k };
  }
  let best: Move | null = null, top = -1e9;
  for (let kind = 0; kind < KINDS; kind++) {
    if (!have[kind]) continue;
    for (let row = 0; row < ROWS; row++) for (const side of ["l", "r"] as Side[]) {
      const took = trapped(v.rows[row], kind, side), after = have.slice(); after[kind] = 0; for (const c of took) after[kindOf(c)]++; const size = hand.length - have[kind] + took.length, f = pickFlock(after, kept);
      let score = promise(after, kept) + f.v * 1.3 + noise(); if (f.v > 50) score += 100;
      if (!took.length) score += .5; // 可以摸两张
      // 手牌出完能清掉别人的牌：别人牌越多越划算
      if (!size) score += Math.min(4, v.counts.reduce((a, c, i) => i === seat ? a : a + c, 0) / (v.n - 1) * .3);
      // 剩下的这一排别给下家留大便宜
      const rest = side === "l" ? v.rows[row].slice(took.length) : v.rows[row].slice(0, v.rows[row].length - took.length); score -= Math.max(0, rest.length + have[kind] - 7) * .06;
      if (score > top) { top = score; best = { type: "LAY", kind, row, side }; }
    }
  }
  return best!;
}
