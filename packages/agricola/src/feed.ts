import type { Goods, Request, Trade } from "../engine/index.mjs";

const WORTH: Goods = { wood: 2, clay: 1.6, reed: 2.6, stone: 2.4, food: 1.5, grain: 2.2, vegetable: 4, sheep: 2.6, boar: 3.4, cattle: 4.4, horse: 4, fuel: 0.8, begging: -8, fruit: 3, cider: 2.4 };
export const worth = (g: Goods | undefined) => Object.entries(g ?? {}).reduce((n, [k, v]) => n + (WORTH[k as keyof Goods] ?? 0) * (v ?? 0), 0);
export type Sale = { sourceId: string; exchangeIndex: number; count: number };
export const tradeKey = (t: { sourceId: string; exchangeIndex: number }) => t.sourceId + "/" + t.exchangeIndex;
/** 换来的东西以后还能再换多少次：看手里剩的货、每种换法的上限、同一张牌的上限。 */
export function room(q: Request, have: Goods, sales: Map<string, number>, t: Trade) {
  const left: Goods = { ...have }; let same = 0;
  for (const x of q.exchangeCatalog ?? []) { const n = sales.get(tradeKey(x)) ?? 0; if (!n) continue; if (x.sourceId === t.sourceId) same += n; for (const [k, v] of Object.entries(x.from)) left[k as "food"] = (left[k as "food"] ?? 0) - (v ?? 0) * n; }
  return Math.max(0, Math.min((t.max ?? 99) - (sales.get(tradeKey(t)) ?? 0), (q.maxTradeTimesBySourceId?.[t.sourceId] ?? 99) - same, ...Object.entries(t.from).filter(([, v]) => v).map(([k, v]) => Math.floor((left[k as "food"] ?? 0) / v!))));
}
/** 食物（或燃料）不够时，挑损失最小的几样换：种子留一份，不够再动它。 */
export function fill(q: Request, have: Goods, want: "food" | "fuel"): Sale[] {
  const need = want === "food" ? q.remaining ?? 0 : q.required ?? 0, sales = new Map<string, number>(); let short = need - (have[want] ?? 0);
  const list = (q.exchangeCatalog ?? []).filter(t => (t.to[want] ?? 0) > 0).map(t => ({ t, loss: (worth(t.from) + (t.from.grain && (have.grain ?? 0) <= 1 ? 3 : 0)) / (t.to[want] ?? 1) })).sort((a, b) => a.loss - b.loss);
  for (const { t } of list) while (short > 0 && room(q, have, sales, t) > 0) { sales.set(tradeKey(t), (sales.get(tradeKey(t)) ?? 0) + 1); short -= t.to[want] ?? 0; }
  return (q.exchangeCatalog ?? []).flatMap(t => sales.get(tradeKey(t)) ? [{ sourceId: t.sourceId, exchangeIndex: t.exchangeIndex, count: sales.get(tradeKey(t))! }] : []);
}
