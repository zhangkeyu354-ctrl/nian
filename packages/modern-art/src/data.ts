/** 五位画家按稀有到常见排。张数越少越稀有，同季张数一样时稀有的排前面。 */
export const ARTISTS = [
  { id: "line", name: "宋弦", color: "#e0402a", size: 12 },
  { id: "orb", name: "苏满", color: "#7a3f8a", size: 13 },
  { id: "cut", name: "季裁云", color: "#1f3fae", size: 14 },
  { id: "flow", name: "孟漾", color: "#0f7a62", size: 15 },
  { id: "knife", name: "石垒", color: "#b87a08", size: 16 },
] as const;
/** 五种卖法 */
export const TYPES = ["open", "double", "fixed", "sealed", "once"] as const;
export type Type = (typeof TYPES)[number];
export const TYPE_NAME: Record<Type, string> = { open: "公开", double: "双拍", fixed: "定价", sealed: "暗标", once: "一轮" };
/** 每位画家五种卖法各几张，顺序同 TYPES。三套独立的实体牌都是这个数。 */
export const MATRIX = [[3, 2, 2, 2, 3], [3, 2, 3, 3, 2], [3, 2, 3, 3, 3], [3, 3, 3, 3, 3], [4, 3, 3, 3, 3]] as const;
export type Card = { id: number; a: number; /** 这位画家的第几幅 */ k: number; t: Type };
export const CARDS: readonly Card[] = MATRIX.flatMap((row, a) => row.flatMap((n, t) => Array.from({ length: n }, () => ({ a, t: TYPES[t] })))).map((c, id, all) => ({ ...c, id, k: id - all.findIndex(x => x.a === c.a) }));
export const artistOf = (id: number) => CARDS[id].a;
export const typeOf = (id: number) => CARDS[id].t;

export const MIN = 2, MAX = 5, CASH = 100, SEASONS = 4, FIFTH = 5, BONUS = [30, 20, 10] as const;
/** 每季每人发几张。两个人时和四人一样，另外两份是没人的席位。 */
export const DEAL: Record<number, readonly number[]> = { 2: [9, 4, 4, 0], 3: [10, 6, 6, 0], 4: [9, 4, 4, 0], 5: [8, 3, 3, 0] };

/** 开局选项：各版说明书写法不同、或者没写清的地方 */
export const CHOICES = {
  /** 两个人合拍双拍时，钱归第二位卖家，还是两人平分（单数多的一万给第二位） */
  split: ["second", "even"],
  /** 所有人手牌打光的最后一张：不拍直接收场，还是照常拍 */
  last: ["stop", "sell"],
  /** 只剩 0 万又要定价：可以标 0 万，还是画直接归自己 */
  zero: ["free", "keep"],
  /** 三人局多一份没人的牌，每拍完一件可以翻一张 */
  ghost: [false, true],
  /** 由谁决定翻不翻 */
  ghostBy: ["seller", "winner"],
  /** 没人出价、卖家白拿的拍卖以后能不能翻 */
  ghostFree: [true, false],
  /** 双拍没人配上、卖家白拿以后能不能翻 */
  ghostLone: [false, true],
  /** 第一季谁先卖 */
  first: ["random", "host"],
  /** 现金公开还是藏着 */
  cash: ["hidden", "open"],
} as const;
export type Opts = { -readonly [K in keyof typeof CHOICES]: (typeof CHOICES)[K][number] };
export const BASE: Opts = { split: "second", last: "stop", zero: "free", ghost: false, ghostBy: "seller", ghostFree: true, ghostLone: false, first: "random", cash: "hidden" };
export function cleanOpts(raw: Partial<Opts> | undefined, old: Opts = BASE): Opts {
  const out = { ...old } as Record<string, unknown>;
  for (const k of Object.keys(CHOICES) as (keyof Opts)[]) { const v = raw?.[k]; if (v === undefined) continue; if (!(CHOICES[k] as readonly unknown[]).includes(v)) throw Error("没有这个选项"); out[k] = v; }
  return out as Opts;
}
