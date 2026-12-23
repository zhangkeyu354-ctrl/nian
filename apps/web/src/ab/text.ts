/** 法术的中文名和效果。short 写在法术钮上，done 念对以后喊出来。 */
export const SPELL: Record<number, { name: string; short: string; full: string }> = {
  1: { name: "古代巨龙", short: "别人都掉\n1～3 点", full: "掷骰子，其他所有人都掉这么多生命。念错的话，也要掷骰子，自己掉这么多" },
  2: { name: "黑暗幽灵", short: "别人都 −1\n我 +1", full: "其他所有人各掉 1 点生命，自己回 1 点" },
  3: { name: "甜蜜的梦", short: "我 +1～3", full: "掷骰子，自己回这么多生命" },
  4: { name: "猫头鹰", short: "拿一颗秘密石", full: "拿一颗秘密石，只有自己能看。这一轮活到最后，每颗多爬 1 层" },
  5: { name: "闪电风暴", short: "左右各 −1", full: "左边和右边的人各掉 1 点生命。两个人玩时，对手只掉 1 点" },
  6: { name: "暴风雪", short: "左边 −1", full: "左边的人掉 1 点生命" },
  7: { name: "火球", short: "右边 −1", full: "右边的人掉 1 点生命" },
  8: { name: "魔法药水", short: "我 +1", full: "自己回 1 点生命" },
};
