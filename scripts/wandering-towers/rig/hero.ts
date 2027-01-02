import { CARDS, TYPES } from "../../../packages/wandering-towers/src/data.ts"; import type { State } from "../../../packages/wandering-towers/src/engine.ts";
/** 样片用的中盘局面：塔叠起来了，人站得到处都是，轮到自己 */
const find = (t: number | "d", w: number | "d", nth = 0) => CARDS.flatMap((x, i) => TYPES[x].t === t && TYPES[x].w === w ? [i] : [])[nth];
export function stageHero(s: State): State {
  const b = s.board, T = Array.from({ length: 16 }, () => [] as number[]); T[1] = [0]; T[2] = [1]; T[4] = [3]; T[6] = [4, 2]; T[11] = [7, 5]; T[13] = [6]; T[14] = [8]; b.towers = T; b.keep = 14;
  const put = (own: number, k: number, at: number, l: number | "in") => { const w = b.own.findIndex((o, i) => o === own && i % 4 === k); b.wiz[w] = l === "in" ? "in" : { s: at, l }; };
  put(0, 0, 0, "in"); put(0, 1, 8, 0); put(0, 2, 6, 2); put(0, 3, 2, 0); put(1, 0, 5, 0); put(1, 1, 6, 2); put(1, 2, 11, 2); put(1, 3, 7, 0); put(2, 0, 5, 0); put(2, 1, 11, 2); put(2, 2, 0, "in"); put(2, 3, 4, 1); put(3, 0, 2, 1); put(3, 1, 1, 1); put(3, 2, 13, 1); put(3, 3, 12, 0);
  s.pots = [[2, 2], [3, 1], [3, 2], [4, 1], [2, 1], [4, 0]].slice(0, s.pots.length || 4).map(([empty, full]) => ({ empty: empty, full, spent: 5 - empty - full, hagEmpty: 0, hagFull: 0 })); s.hands[0] = [find(1, 5), find(3, 0), find(2, 2)]; return s;
}
