/** 六种身份：short 写在钮上，full 写在规则里 */
export const ROLE: Record<number, { name: string; short: string; full: string }> = {
  1: { name: "清洁工", short: "偷看牌堆\n下一张", full: "偷看牌堆最上面那张，再放到最底下。决斗时打败幽灵" },
  2: { name: "厨师", short: "宝石 +1", full: "拿 1 颗宝石。决斗时打败吸血鬼" },
  3: { name: "管家", short: "我 +1\n别人都 −1", full: "自己回 1 点生命，其他所有人各掉 1 点" },
  4: { name: "活铠甲", short: "别人都 −2", full: "其他所有人各掉 2 点生命" },
  5: { name: "吸血鬼", short: "宝石 +2", full: "拿 2 颗宝石。决斗时怕厨师" },
  6: { name: "幽灵", short: "别人\n全部倒下", full: "其他所有人马上倒下。决斗时怕清洁工。幽灵一翻开就洗回牌堆" },
};
