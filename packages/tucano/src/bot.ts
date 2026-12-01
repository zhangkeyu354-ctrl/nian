import { FRUITS, KIND_OF, JOKER, FLIP, GIFT, STEAL, isToucan, toucanHasEffect, type TCState, type Command } from "./index.ts";

/**
 * 简单人机：只看公开信息（自己翻面的牌也看不到）。
 * 估算「面前公开水果」的分数，挑让自己估分涨得最多的一列；巨嘴鸟先抢、再送、最后翻面。
 */
function est(counts: number[], others: number[][]) {
  let v = 0;
  FRUITS.forEach((f, k) => {
    const n = counts[k];
    if (!n) return;
    if (f.kind === "set") v += f.points![n] ?? 0;
    else {
      const max = Math.max(0, ...others.map((c) => c[k]));
      v += n * (n > max ? f.high! : f.low!);
    }
  });
  return v;
}
const countsOf = (cards: number[]) => {
  const c = FRUITS.map(() => 0);
  for (const x of cards) if (KIND_OF[x] < JOKER) c[KIND_OF[x]]++;
  return c;
};

export function botMove(s: TCState, seat: number): Command {
  const me = s.players[seat];
  const others = s.players.filter((_, i) => i !== seat).map((p) => countsOf(p.up));
  const base = est(countsOf(me.up), others);
  if (s.phase === "JOKER") {
    let best = -1, bestV = -Infinity;
    for (let k = 0; k < FRUITS.length; k++) {
      const c = countsOf([...me.up, ...me.down]);
      if (c[k] >= FRUITS[k].count) continue;
      c[k]++;
      const v = est(c, others);
      if (v > bestV) (bestV = v), (best = k);
    }
    return { type: "JOKER", actor: seat, fruit: best };
  }
  if (s.phase === "TOUCAN") {
    const order = [STEAL, GIFT, FLIP];
    const card = [...s.pending].sort((a, b) => order.indexOf(KIND_OF[a]) - order.indexOf(KIND_OF[b]))[0];
    const k = KIND_OF[card];
    if (!toucanHasEffect(s, seat, card) || k === FLIP) return { type: "TOUCAN", actor: seat, card };
    let best: Command | null = null, bestV = -Infinity;
    s.players.forEach((p, t) => {
      if (t === seat) return;
      const pool = k === STEAL ? p.up : me.up;
      for (const pick of new Set(pool)) {
        const mine = k === STEAL ? [...me.up, pick] : me.up.filter((x) => x !== pick);
        const theirs = k === STEAL ? p.up.filter((x) => x !== pick) : [...p.up, pick];
        const rest = s.players.filter((_, i) => i !== seat && i !== t).map((q) => countsOf(q.up));
        const v = est(countsOf(mine), [...rest, countsOf(theirs)]) - est(countsOf(theirs), [...rest, countsOf(mine)]) / 2;
        if (v > bestV) (bestV = v), (best = { type: "TOUCAN", actor: seat, card, target: t, pick });
      }
    });
    return best!;
  }
  let bestCol = 0, bestV = -Infinity;
  s.columns.forEach((col, i) => {
    if (!col.length) return;
    let v = est(countsOf([...me.up, ...col]), others) - base;
    for (const c of col) if (isToucan(c)) v += KIND_OF[c] === STEAL ? 3 : KIND_OF[c] === FLIP ? 1 : 0.5;
    if (col.some((c) => KIND_OF[c] === JOKER)) v += 4;
    v += Math.random() * 0.8;
    if (v > bestV) (bestV = v), (bestCol = i);
  });
  return { type: "TAKE", actor: seat, column: bestCol };
}
