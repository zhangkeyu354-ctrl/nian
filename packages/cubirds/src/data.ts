/** 110 张鸟牌。张数和成群门槛照 2023 年 Pandasaurus 英文规则书和牌面，出处见 docs/cubirds/规则.md */
export const SPECIES = [
  { id: "flamingo", name: "火烈鸟", count: 7, small: 2, big: 3 },
  { id: "owl", name: "猫头鹰", count: 10, small: 3, big: 4 },
  { id: "toucan", name: "巨嘴鸟", count: 10, small: 3, big: 4 },
  { id: "duck", name: "鸭子", count: 13, small: 4, big: 6 },
  { id: "parrot", name: "鹦鹉", count: 13, small: 4, big: 6 },
  { id: "magpie", name: "喜鹊", count: 17, small: 5, big: 7 },
  { id: "warbler", name: "苇莺", count: 20, small: 6, big: 9 },
  { id: "robin", name: "知更鸟", count: 20, small: 6, big: 9 },
] as const;
export const KINDS = SPECIES.length, TOTAL = 110, HAND = 8, ROWS = 4, MIN = 2, MAX = 5;
/** 牌号 0–109 按上面的顺序排，同一种鸟连在一起 */
const OF = SPECIES.flatMap((s, k) => Array<number>(s.count).fill(k));
export const kindOf = (card: number) => OF[card];
/** 摊开几张能成群、留几张 */
export const keeps = (kind: number, n: number) => n >= SPECIES[kind].big ? 2 : n >= SPECIES[kind].small ? 1 : 0;

export type Mode = "standard" | "expert" | "steal" | "robin";
export const MODES: Record<Mode, { name: string; text: string }> = {
  standard: { name: "标准", text: "照规则书玩，每人开局先送一只收藏。" },
  expert: { name: "高手", text: "开局不送收藏，都从零开始。" },
  steal: { name: "抢收藏", text: "先出完手牌的人，从手牌最多的对手那里拿走一只收藏。" },
  robin: { name: "单人对罗宾", text: "一个人对知更鸟罗宾。它的手牌你全看得见。" },
};
export interface Opts { mode: Mode; /** 罗宾开局多几只收藏 */ extra: 0 | 1 | 2 }
export const BASE_OPTS: Opts = { mode: "standard", extra: 0 };
