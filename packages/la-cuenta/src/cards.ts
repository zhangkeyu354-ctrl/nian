/** 买单（La Cuenta）牌表：100 张。每种菜 2 张、烧焦 0 到 -70，与站长 2026-12-23 发来的中文规则一致，见 docs/la-cuenta/计划书.md */
export type Kind = "dish" | "wine" | "burnt" | "upgrade" | "reverse" | "wc" | "coffee" | "cake" | "half" | "split" | "tip";
/** 0 蔬菜 1 肉类 2 海鲜 */
export type Cat = 0 | 1 | 2;
export interface Card { id: number; k: Kind; c?: Cat; p?: number }

export const CATS = [0, 1, 2] as const;
export const CAT_NAME = ["蔬菜", "肉类", "海鲜"] as const;
export const DISH_PRICES = [10, 20, 30, 40, 50, 60, 70, 100] as const;
export const DISH_NAME = [
  ["橄榄", "冷汤", "辣土豆", "土豆饼", "小青椒", "土豆沙拉", "蜜糖茄子", "奶酪拼盘"],
  ["辣香肠", "炸肉丸", "炖肉丸", "烤肉串", "血肠", "炖牛肚", "炖牛尾", "伊比利亚火腿"],
  ["青口贝", "炸沙丁鱼", "炸鱿鱼圈", "炸小鱿鱼", "鳀鱼小吃", "加利西亚章鱼", "蒜香虾", "鹅颈藤壶"],
] as const;
export const CAKE_PRICE = 40;
/** 第 1–5 瓶红酒合计多少钱；第 6 瓶起另算一轮 */
const WINE_TOTAL = [0, 30, 60, 120, 180, 240] as const;
export function wineTotal(bottles: number): number {
  let sum = 0;
  for (let n = bottles; n > 0; n -= 5) sum += WINE_TOTAL[Math.min(5, n)];
  return sum;
}
export const KIND_NAME: Record<Exclude<Kind, "dish">, string> = {
  wine: "红酒", burnt: "烧焦了", upgrade: "升级", reverse: "换方向", wc: "上厕所", coffee: "咖啡",
  cake: "生日蛋糕", half: "一人一半", split: "全桌平摊", tip: "加小费",
};
export const cardName = (c: Pick<Card, "k" | "c" | "p">): string =>
  c.k === "dish" ? DISH_NAME[c.c!][DISH_PRICES.indexOf(c.p as (typeof DISH_PRICES)[number])] : KIND_NAME[c.k];

const COUNTS: [Kind, number][] = [["wine", 10], ["reverse", 4], ["upgrade", 4], ["wc", 5], ["coffee", 10], ["cake", 1], ["half", 3], ["split", 1], ["tip", 6]];
export function buildDeck(): Card[] {
  const deck: Card[] = [];
  const add = (c: Omit<Card, "id">) => deck.push({ id: deck.length, ...c });
  for (let copy = 0; copy < 2; copy++) for (const c of CATS) for (const p of DISH_PRICES) add({ k: "dish", c, p });
  for (let i = 0; i < 8; i++) add({ k: "burnt", p: i ? -10 * i : 0 });
  for (const [k, n] of COUNTS) for (let i = 0; i < n; i++) add({ k });
  return deck;
}
