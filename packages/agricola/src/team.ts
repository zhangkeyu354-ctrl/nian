import type { Goods, Score } from "../engine/index.mjs";

/** 组队时对坐的两人是一队：0 和 2，1 和 3。 */
export const mateOf = (i: number) => (i + 2) % 4;
/** 官方附录：每一项只算两人里低的那个。返回每一项的队分和总分。 */
export function teamScore(a: Score | undefined, b: Score | undefined) {
  const of = (s: Score | undefined, k: string) => s?.categories.find(c => c.key === k)?.total ?? 0, rows = new Map<string, number>();
  for (const k of new Set([...a?.categories ?? [], ...b?.categories ?? []].map(c => c.key))) rows.set(k, Math.min(of(a, k), of(b, k)));
  return { rows, total: Math.round([...rows.values()].reduce((n, x) => n + x, 0) * 100) / 100 };
}
const FEE = ["wood", "clay", "reed", "stone", "food", "grain", "vegetable", "sheep", "boar", "cattle", "horse", "fuel"] as const;
/** 集市上动了哪几种货物，每种付 1 个给公家。 */
export const marketFee = (give: Goods, take: Goods): Goods => Object.fromEntries(FEE.filter(k => give[k] || take[k]).map(k => [k, 1]));
