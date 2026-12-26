import { kindOf } from "../../../../packages/cubirds/src/data.ts";

/** 一排鸟怎么摆：同种的叠紧，不同种的挨着。放不下时先收紧同种的，再收紧其余的。返回每张的左边位置和总宽。 */
export function fit(cards: readonly number[], W: number, w: number, near = .4, apart = 1.03) {
  const same = cards.map((c, i) => i > 0 && kindOf(c) === kindOf(cards[i - 1])), nA = same.filter(Boolean).length, nB = Math.max(0, cards.length - 1 - nA), low = Math.min(w * .13, 9), room = W - w;
  let a = w * near, b = w * apart;
  if (nA * a + nB * b > room) { a = nA ? Math.max(low, (room - nB * b) / nA) : 0; if (nA * a + nB * b > room) b = nB ? Math.max(low, (room - nA * a) / nB) : 0; if (nA * a + nB * b > room) { const k = Math.max(0, room) / (nA * a + nB * b); a *= k; b *= k; } }
  let x = 0; const at = cards.map((_, i) => i ? x += same[i] ? a : b : 0); return { at, width: cards.length ? x + w : 0 };
}
export interface Pile { kind: number; cards: number[] }
/** 手牌按鸟种分堆，堆的先后固定，不会每次摸牌都换位置 */
export function piles(hand: readonly number[]): Pile[] { const m = new Map<number, number[]>(); for (const c of [...hand].sort((a, b) => a - b)) m.set(kindOf(c), [...(m.get(kindOf(c)) ?? []), c]); return [...m].map(([kind, cards]) => ({ kind, cards })); }
/** 手牌一行放下：牌尽量大，堆里露出一条边，堆和堆之间留缝 */
export function spread(ps: readonly Pile[], W: number, H: number, ratio = 88 / 63) {
  const gap = ps.length > 6 ? 5 : ps.length > 4 ? 7 : 12, extra = ps.reduce((a, p) => a + Math.min(p.cards.length, 10) - 1, 0); let w = Math.min(H / ratio, 118), step = .2;
  for (; w > 30; w -= 1) { step = w > 64 ? .2 : w > 50 ? .17 : .13; if (ps.length * w + extra * w * step + (ps.length - 1) * gap <= W) break; }
  return { w: Math.floor(w), step: w * step, gap };
}
