import { kindOf } from "../../../../packages/cubirds/src/data.ts";

/** 一排鸟怎么摆：同种的叠紧，不同种的挨着。地方够就都露出脸；不够时先收紧同种的，再收紧其余的。返回每张的左边位置和总宽。 */
export function fit(cards: readonly number[], W: number, w: number, near = .72, apart = 1.03) {
  const same = cards.map((c, i) => i > 0 && kindOf(c) === kindOf(cards[i - 1])), nA = same.filter(Boolean).length, nB = Math.max(0, cards.length - 1 - nA), low = Math.min(w * .13, 9), snug = w * .36, room = W - w;
  let a = w * near, b = w * apart;
  if (nA * a + nB * b > room) { a = nA ? Math.max(snug, (room - nB * b) / nA) : 0; if (nA * a + nB * b > room) b = nB ? Math.max(w * .5, (room - nA * a) / nB) : 0; if (nA * a + nB * b > room) a = nA ? Math.max(low, (room - nB * b) / nA) : 0; if (nA * a + nB * b > room) b = nB ? Math.max(low, (room - nA * a) / nB) : 0; if (nA * a + nB * b > room) { const k = Math.max(0, room) / (nA * a + nB * b); a *= k; b *= k; } }
  let x = 0; const at = cards.map((_, i) => i ? x += same[i] ? a : b : 0); return { at, width: cards.length ? x + w : 0 };
}
export interface Pile { kind: number; cards: number[] }
/** 手牌按鸟种分堆，堆的先后固定，不会每次摸牌都换位置 */
export function piles(hand: readonly number[]): Pile[] { const m = new Map<number, number[]>(); for (const c of [...hand].sort((a, b) => a - b)) m.set(kindOf(c), [...(m.get(kindOf(c)) ?? []), c]); return [...m].map(([kind, cards]) => ({ kind, cards })); }
/** 手牌：牌尽量大，堆里露出一条边，堆和堆之间留缝。高度够、堆又多时排两行。 */
export function spread(ps: readonly Pile[], W: number, H: number, ratio = 88 / 63) {
  const lay = (rows: number) => {
    const cut = Math.ceil(ps.length / rows), lines = Array.from({ length: rows }, (_, r) => ps.slice(r * cut, (r + 1) * cut)), gap = cut > 6 ? W < 330 ? 2 : 5 : cut > 4 ? 7 : 12; let w = Math.min(((H + 6) / rows - 6) / ratio - (H > 150 ? 36 : 28) / ratio, 150), step = .2;
    for (; w > 28; w -= 1) { step = w > 64 ? .2 : w > 50 ? .17 : w > 38 ? .13 : .1; if (lines.every(l => l.length * w + l.reduce((a, p) => a + Math.min(p.cards.length, 10) - 1, 0) * w * step + (l.length - 1) * gap <= W)) break; }
    return { w: Math.floor(w), step: w * step, gap, cut };
  };
  const one = lay(1); if (ps.length < 5) return one; const two = lay(2); return two.w > one.w * 1.12 ? two : one;
}
