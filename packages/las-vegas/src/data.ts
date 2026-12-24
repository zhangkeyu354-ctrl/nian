/** 拉斯维加斯各版本的数据。金额单位都是「万」：1 = 10,000 分。出处见 docs/las-vegas/规则.md。 */
export type EditionId = "royale" | "classic" | "new";
export interface Edition { name: string; year: string; line: string; min: number; max: number; rounds: number; small: number; big: number; notes: Record<number, number> }
export const EDITIONS: Record<EditionId, Edition> = {
  royale: { name: "豪华版", year: "2019", line: "三轮，每人 7 小 1 大。能花筹码跳过，赌场旁边还有特别玩法", min: 2, max: 5, rounds: 3, small: 7, big: 1, notes: { 3: 11, 4: 11, 5: 13, 6: 15, 7: 13, 8: 11, 9: 9, 10: 7 } },
  classic: { name: "经典版", year: "2012", line: "四轮，每人 8 颗骰子。最简单，还能加林荫大道扩展", min: 2, max: 8, rounds: 4, small: 8, big: 0, notes: { 1: 6, 2: 8, 3: 8, 4: 6, 5: 6, 6: 5, 7: 5, 8: 5, 9: 5 } },
  new: { name: "新版", year: "2025", line: "三轮，每人 6 小 1 大，每家固定两张钞票，可以加老虎机", min: 2, max: 6, rounds: 3, small: 6, big: 1, notes: { 1: 4, 2: 4, 3: 5, 4: 5, 5: 6, 6: 6, 7: 6, 8: 4, 9: 4, 10: 4 } },
};
export const CASINOS = ["奇迹", "帝王", "海滨", "广场", "艳后", "日落", "老虎机"];
/** 林荫大道的彩虹钞：摆的时候按 4 万算，开奖前换成真钞。 */
export const RAINBOW = 0;
export const worthAtDeal = (v: number) => v === RAINBOW ? 4 : v;
/** 林荫大道总结卡：每家至少摆到多少钱。 */
export const FLOOR: Record<number, number> = { 2: 3, 3: 4, 4: 5, 5: 6, 6: 7, 7: 8, 8: 9 };

export const MODS = {
  notes: { name: "大钞和彩虹钞", text: "加入 5 张 10 万和 6 张彩虹钞。彩虹钞开奖前才翻出真正的面额。", max: 8 },
  big: { name: "大骰子", text: "每人一颗普通骰换成大骰，比多少时算 2 颗。", max: 7 },
  kick: { name: "踢人骰", text: "每人一颗普通骰换成踢人骰。放下时，能把同一家的一颗骰子踢回主人手里。", max: 7 },
  slot: { name: "老虎机", text: "多一家老虎机，哪个点数都收，但每个点数只收一次。颗数一样就比点数总和，再比最大的一颗。", max: 8 },
  bonus: { name: "目标钞票", text: "每轮暗中拿一个目标面额，赢到那张钞票就升一格，终局每格多拿 5 万。", max: 7 },
  action: { name: "行动牌", text: "每轮每人暗中拿一张行动牌，能收回骰子、提前开奖、平手算自己赢。", max: 8 },
} as const;
export type ModId = keyof typeof MODS;
export const MOD_IDS = Object.keys(MODS) as ModId[];

/** 行动牌：林荫大道和港版豪华版入门玩法共用这十张。when 是什么时候能用。 */
export const ACTIONS: Record<number, { name: string; text: string; when: "start" | "roll" | "after" | "both" | "pay" | "auto" }> = {
  1: { name: "收回骰子", text: "掷骰前或放完后，从一家赌场拿回任意颗自己的骰子。", when: "both" },
  2: { name: "两家都去", text: "放完后用。到你下次行动前，对手掷出两种以上点数时必须放两家。", when: "after" },
  3: { name: "歇一手", text: "这回合不掷骰，还能收回一颗自己放出去的骰子。", when: "start" },
  4: { name: "平手我赢", text: "你第一次行动时亮出。开奖时挑一家你平手的赌场，算你赢这场平手。", when: "auto" },
  5: { name: "再掷一次", text: "掷完后用。这一轮剩下的每个回合，你都能把骰子全部重掷一次。", when: "roll" },
  6: { name: "添一张钞票", text: "开奖前翻三张钞票，把中间那张添到任意一家。", when: "pay" },
  7: { name: "对子随便放", text: "掷出刚好两颗一样的，可以把这两颗放到任意一家。", when: "roll" },
  8: { name: "换张钞票", text: "刚赢到一张钞票时，可以换成牌堆最上面那张。换来多少只有你知道。", when: "pay" },
  9: { name: "加码", text: "放完后，再从手里拿任意颗骰子，一起放进同一家。", when: "after" },
  10: { name: "提前开奖", text: "放完后挑一家赌场。你下次行动结束时，可以让那一家先开奖。", when: "after" },
};

/** 豪华版 8 块双面板，同一个字母的两面不会同时出现。 */
export const TILES = {
  A1: { name: "猜拳头", text: "藏 1、2 或 3 个拳印让下家猜。没猜中你就拿奖：1 个得 2 筹码，2 个得 3 万，3 个得 4 万。" },
  A2: { name: "幸运彩池", text: "掷两颗黑骰，合计 7 或两颗一样就拿走彩池。没中，彩池涨 1 万，最多 8 万。" },
  B1: { name: "黄金时段", text: "开奖前，这家的第一名掷两颗黑骰，可以把它们当自己的骰子放进对应赌场。" },
  B2: { name: "猜大小", text: "掷两颗黑骰，然后猜下一次更大还是更小。猜对奖金往上走，猜错或一样就全没，随时能收手。" },
  C1: { name: "先到五", text: "第一个在这家凑到 5 颗的人，开奖时多拿 10 万。大骰算 2 颗。" },
  C2: { name: "倒霉鬼", text: "开奖时，在这家骰子最少的人要交 5 万，一颗没放也算。并列最少的都要交。" },
  D1: { name: "连锁分红", text: "数一数你在几家赌场有骰子，家数越多奖越大：1、2 家得筹码，3 到 6 家得 3 到 6 万。" },
  D2: { name: "包场", text: "放完后，这家只有你最多，就拿到包场牌。拿着它，每回合能不掷骰，直接挑一颗骰子放到任意一家。" },
  E1: { name: "禁止入内", text: "把禁止牌挪到另一家，那家不能再放也不能再拿。每挪一次，按轨道拿奖。" },
  E2: { name: "关进酒吧", text: "每个还有骰子的对手，被扣 1 颗到酒吧，每人最多 2 颗。你自己被扣的全部拿回来。" },
  F1: { name: "搅局", text: "挑一组灰骰放进任意一家。灰骰像另一个玩家，会抢名次，也会跟人打平。" },
  F2: { name: "搬灰骰", text: "开轮时每家都有灰骰。挑一颗灰骰搬到奖格，拿那一格的奖：筹码、3 万，或者多放、收回一颗骰子。" },
  G1: { name: "黑盒", text: "开奖时，这家的第一名要在两堆暗奖里挑一堆。两堆由下家来分，一共 10 万。" },
  G2: { name: "加倍下注", text: "把这家自己的骰子挪几颗到旁边的加注区。加注区单独开奖，第一名 6 万，第二名 3 万。" },
  H1: { name: "占座领奖", text: "挑一颗刚掷出或刚放下的骰子，占住对应点数的座位，开奖时领那个座位的奖。后来的人能把你挤走。" },
  H2: { name: "黑骰任选", text: "掷两颗黑骰，挑一个点数领奖：1、2 得筹码，3 得 3 万，4 触发别家玩法，5 多放或收回一颗，6 占住 6 万的金座。" },
} as const;
export type TileId = keyof typeof TILES;
export const TILE_IDS = Object.keys(TILES) as TileId[];
/** 放骰子时就触发的板；其余的在开奖时才算。 */
export const ON_PLACE: TileId[] = ["A1", "A2", "B2", "C1", "D1", "D2", "E1", "E2", "F1", "F2", "G2", "H1", "H2"];

export interface Prize { cash?: number; chips?: number }
export const PUNCH: Prize[] = [{}, { chips: 2 }, { cash: 3 }, { cash: 4 }];
export const POT = [3, 4, 5, 6, 7, 8];
export const FIFTY: Prize[] = [{}, { chips: 1 }, { cash: 3 }, { cash: 4 }, { cash: 6 }];
export const PAYDAY: Prize[] = [{}, { chips: 1 }, { chips: 2 }, { cash: 3 }, { cash: 4 }, { cash: 5 }, { cash: 6 }];
export const SIGN: Prize[] = [{ chips: 2 }, {}, { cash: 3 }, {}, { chips: 1 }, {}];
export const GRAY_GROUPS = [1, 1, 2, 2, 3], GRAY_START = [1, 1, 1, 2, 2, 2], GRAY_SLOTS = [2, 3, 4];
export const BOX = [0, 0, 0, 2, 2, 6], DOUBLE = [6, 3], FIVE = 10, FINE = 5, GOLD = 6;
export const NICE: Prize[] = [{ chips: 1 }, { chips: 2 }, { cash: 3 }, { cash: 4 }, { cash: 5 }, { cash: 6 }];
export const prizeText = (p: Prize) => p.cash ? `${p.cash} 万` : p.chips ? `${p.chips} 筹码` : "没有奖";
