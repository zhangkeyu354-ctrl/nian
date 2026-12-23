/** 目标、皇帝板块、舞厅、排练室、名人、酒店入口。出处见 docs/grand-hotel/资料核对.md。 */
import type { Fx } from "./cards.ts";

export interface Objective { id: string; group: "A" | "B" | "C"; mod: number; text: string }
export const OBJECTIVES: Objective[] = [
  { id: "money", group: "A", mod: 0, text: "手上有 20 克朗" },
  { id: "emperor", group: "A", mod: 0, text: "皇帝轨道到 10 格以上" },
  { id: "staff", group: "A", mod: 0, text: "雇了 6 名以上员工" },
  { id: "room", group: "A", mod: 0, text: "酒店里有 12 间以上房间（空房也算）" },
  { id: "rows", group: "B", mod: 0, text: "住满 2 层楼" },
  { id: "cols", group: "B", mod: 0, text: "住满 2 列" },
  { id: "groups", group: "B", mod: 0, text: "住满 6 组房间" },
  { id: "color", group: "B", mod: 0, text: "住满某一种颜色的全部房间" },
  { id: "each", group: "C", mod: 0, text: "红、蓝、黄房间各住 3 间以上" },
  { id: "ry", group: "C", mod: 0, text: "住 4 间红房和 3 间黄房" },
  { id: "yb", group: "C", mod: 0, text: "住 4 间黄房和 3 间蓝房" },
  { id: "br", group: "C", mod: 0, text: "住 4 间蓝房和 3 间红房" },
  { id: "champagne", group: "A", mod: 1, text: "厨房里有 7 瓶香槟" },
  { id: "dancers", group: "B", mod: 1, text: "舞厅里共有 7 名舞者（阳台也算）" },
  { id: "green", group: "C", mod: 1, text: "送走 4 位绿色客人" },
  { id: "kitchen", group: "A", mod: 5, text: "厨房里馅饼、蛋糕、红酒、咖啡各有 3 份" },
  { id: "top", group: "B", mod: 5, text: "顶楼住了 3 间以上" },
  { id: "big", group: "C", mod: 5, text: "送走 5 位点了 3 份以上的客人" },
];
export const OBJECTIVE_VP = [15, 10, 5];

export interface Tile { id: string; group: "A" | "B" | "C"; mod: number; good: Fx[]; goodText: string; badText: string }
export const TILES: Tile[] = [
  { id: "A-money", group: "A", mod: 0, good: ["m:3"], goodText: "得 3 克朗", badText: "付 3 克朗，付不起扣 5 分" },
  { id: "A-items", group: "A", mod: 0, good: ["any:2"], goodText: "任选 2 份餐饮", badText: "清空厨房" },
  { id: "A-staff", group: "A", mod: 0, good: ["draw3:3"], goodText: "抽 3 名员工，便宜 3 克朗雇 1 名", badText: "退回 2 张员工手牌，不够扣 5 分" },
  { id: "A-room", group: "A", mod: 0, good: ["room:1:99"], goodText: "免费准备 1 间房", badText: "拆掉最高的 1 间空房，没有就扣 5 分" },
  { id: "B-items", group: "B", mod: 0, good: ["item:S1C1W1K1"], goodText: "馅饼、蛋糕、红酒、咖啡各 1 份", badText: "清空厨房和客人桌上的餐饮" },
  { id: "B-money", group: "B", mod: 0, good: ["m:5"], goodText: "得 5 克朗", badText: "付 5 克朗，付不起扣 7 分" },
  { id: "B-staff", group: "B", mod: 0, good: ["draw3:99"], goodText: "抽 3 名员工，免费雇 1 名", badText: "退回 3 张员工手牌，不够扣 7 分" },
  { id: "B-room", group: "B", mod: 0, good: ["room:1:99:2:occ"], goodText: "在一、二楼免费准备 1 间房并直接住满", badText: "拆掉最高的 2 间空房，不够扣 7 分" },
  { id: "C-points", group: "C", mod: 0, good: ["v:8"], goodText: "得 8 分", badText: "扣 8 分" },
  { id: "C-room", group: "C", mod: 0, good: ["room:1:99:4:occ"], goodText: "免费准备 1 间房并直接住满", badText: "拆掉最高一层的 1 间住客房，再往下一层拆 1 间" },
  { id: "C-count", group: "C", mod: 0, good: ["perStaff:2"], goodText: "每名已雇员工得 2 分", badText: "每名已雇员工扣 2 分" },
  { id: "C-free", group: "C", mod: 0, good: ["hire:1:99"], goodText: "免费雇 1 名员工", badText: "辞退 1 名终局员工，没有就扣 10 分" },
  { id: "A-champagne", group: "A", mod: 1, good: ["item:H2"], goodText: "得 2 瓶香槟", badText: "交出 2 瓶香槟，不够扣 5 分" },
  { id: "B-dance", group: "B", mod: 1, good: ["dance:1:99"], goodText: "免费送 1 名舞者进舞厅", badText: "撤走中间舞厅的 1 名舞者，没有就扣 7 分" },
  { id: "C-dance", group: "C", mod: 1, good: ["perDancer:2"], goodText: "每名舞者得 2 分", badText: "撤走右边舞厅的 2 名舞者，不够扣 10 分" },
  { id: "A-mix", group: "A", mod: 5, good: ["m:2", "any:1"], goodText: "得 2 克朗和任选 1 份餐饮", badText: "付 2 克朗和 1 份餐饮，付不起扣 5 分" },
  { id: "B-draw", group: "B", mod: 5, good: ["draw:3", "v:4"], goodText: "抽 3 张员工牌，得 4 分", badText: "退回 3 张员工手牌，不够扣 7 分" },
  { id: "C-goals", group: "C", mod: 5, good: ["perGoal:5"], goodText: "每个已完成的公共目标得 5 分", badText: "清空钱和厨房" },
];

export interface Hall { id: string; name: string; en: string; /** 2/3/4 人时三排的位子，从下往上 */ slots: Record<2 | 3 | 4, [number, number, number]>; /** 中排、上排奖励 */ bonus: [Fx[], Fx[], Fx[]]; text: string }
export const HALLS: Hall[] = [
  { id: "apollo", name: "阿波罗厅", en: "Apollosaal", slots: { 2: [1, 2, 2], 3: [2, 3, 2], 4: [3, 3, 3] }, bonus: [[], ["m:2"], ["m:3"]], text: "舞者人数 × 你站到的最高排数" },
  { id: "strauss", name: "金花束厅", en: "Goldener Strauß", slots: { 2: [3, 0, 2], 3: [3, 2, 2], 4: [4, 3, 2] }, bonus: [[], ["e:1"], ["e:3"]], text: "每排单独比人数：第一 7 分，第二 2 分" },
  { id: "odeon", name: "奥德翁厅", en: "Odeonsaal", slots: { 2: [1, 3, 1], 3: [2, 3, 2], 4: [3, 3, 3] }, bonus: [[], ["occ:1:3"], ["occ:1", "v:3"]], text: "1/2/3/4/5 名舞者得 1/4/9/16/25 分" },
  { id: "sperl", name: "施佩尔厅", en: "Zum Sperl", slots: { 2: [2, 2, 1], 3: [3, 2, 2], 4: [4, 3, 2] }, bonus: [[], ["item:C1"], ["item:S1W1K1"]], text: "比总人数：3–4 人局前三名 15/10/5 分，2 人局 10/3 分" },
  { id: "bridge", name: "链桥厅", en: "Zur Kettenbrücke", slots: { 2: [3, 2, 1], 3: [3, 3, 2], 4: [4, 4, 2] }, bonus: [[], ["v:2"], ["v:5"]], text: "每 2 名舞者得 7 分" },
];
/** 排练室四格依次有 1、2、3、4 名舞者，清空一格得到对应奖励。 */
export const REHEARSALS: Fx[][][] = [
  [["m:1"], ["v:2", "room:1:1"], ["e:2", "item:H1"], ["v:2", "occ:3"]],
  [["one:SC"], ["e:2"], ["v:1", "occ:2"], ["item:H2", "m:3"]],
  [["one:WK"], ["v:1", "occ:1"], ["e:1", "item:H2"], ["room:2:99"]],
  [["m:1"], ["any:2"], ["draw:2", "item:H2"], ["hire:1:4"]],
];

export interface Celebrity { id: string; name: string; en: string; m1?: boolean; text: string }
export const CELEBRITIES: Celebrity[] = [
  { id: "christie", name: "阿加莎·克里斯蒂", en: "Agatha Christie", text: "每次皇帝前进后，可便宜 2 克朗雇 1 名员工" },
  { id: "einstein", name: "爱因斯坦", en: "Albert Einstein", text: "本轮一次：厨房里最多 4 份餐饮换成别的餐饮" },
  { id: "chaplin", name: "卓别林", en: "Charlie Chaplin", text: "每次得分再加 2 分" },
  { id: "magie", name: "伊丽莎白·马吉", en: "Elizabeth Magie", text: "每次得到克朗后，可便宜 1 克朗准备 1 间房" },
  { id: "puccini", name: "普契尼", en: "Giacomo Puccini", m1: true, text: "每次雇员工后得 1 瓶香槟和 2 分" },
  { id: "tolkien", name: "托尔金", en: "J. R. R. Tolkien", text: "每住进 1 间房得 2 分" },
  { id: "gandhi", name: "甘地", en: "Mahatma Gandhi", text: "准备房间不花钱" },
  { id: "curie", name: "居里夫人", en: "Marie Curie", text: "每次雇员工后任选 2 份餐饮" },
  { id: "matahari", name: "玛塔·哈里", en: "Mata Hari", m1: true, text: "每送 1 名舞者得 1 分，皇帝前进 1 格" },
  { id: "picasso", name: "毕加索", en: "Pablo Picasso", m1: true, text: "每次得到香槟后得 1 分和任选 1 份餐饮" },
  { id: "freud", name: "弗洛伊德", en: "Sigmund Freud", text: "送走客人时可以少上 1 份（只点 1 份的不行）" },
  { id: "churchill", name: "丘吉尔", en: "Winston Churchill", text: "每次皇帝前进时多走 1 格" },
];

export interface Entrance { id: string; name: string; en: string; m1?: boolean; start: string; text: string }
export const ENTRANCES: Entrance[] = [
  { id: "paulwei", name: "保尔威城堡", en: "Chateau Paulwei", start: "CWK", text: "开局可多付钱准备 2 间房。住满一组的奖励更高：蓝 4/8/13/20 分，红 2/4/8/13 克朗，黄前进 2/4/8/13 格。" },
  { id: "corogari", name: "科罗加里", en: "Corogari Zant-Mainz", start: "SW", text: "每轮拿第二颗骰子时看两颗的和：7 没有；6/8 便宜 1 克朗雇人；5/9 馅饼和红酒；4/10 1 克朗和皇帝 1 格；3/11 蛋糕和咖啡；2/12 免费备 1 间房和 1 分。" },
  { id: "dove", name: "白鸽", en: "Dove", start: "SW", text: "开局多备 1 间免费房。每住满一列，用掉 1 枚奖励牌拿上半；每住满一层，拿下半。" },
  { id: "kaufman", name: "考夫曼", en: "Kaufman", start: "SCWK", text: "开局可多选 1 位客人，咖啡厅有 4 张桌子。接客时可再付钱接第二位。每轮送走 2/3/4/5 位客人得 1/3/6/9 分。" },
  { id: "mayenfels", name: "迈恩费尔斯", en: "Mayenfels", start: "CK", text: "开局抽 1 张员工牌，再便宜 3 克朗雇 1 名。之后每次雇人得 1 克朗并抽 1 张员工牌。" },
  { id: "ninas", name: "妮娜之梦", en: "Ninas Melange", start: "SCWK", text: "有 3 个个人目标，1–3/4–5/6–7 轮完成得 15/10/5 分。终局共完成 4/5/6 个目标再得 3/6/10 分。" },
  { id: "stroup", name: "斯特鲁普", en: "Stroup", start: "SCWK", text: "每组房间住进第一间时：蓝 3 分，红 2 克朗，黄皇帝前进 2 格。" },
  { id: "wray", name: "雷大酒店", en: "The Grand Wray Hotel", start: "S", text: "开局皇帝前进 2 格。每回合一次，皇帝退 1/2/3 格，拿一块 A/B/C 皇帝板块的奖励。" },
  { id: "kozi", name: "科齐宫", en: "The Kozi Palace, Vienna", start: "CK", text: "用骰子时，可以先从相邻的点数挪 1 颗过来。" },
  { id: "ren", name: "雷恩", en: "The Ren", m1: true, start: "SCWH", text: "舞厅每排的奖励翻倍。舞厅计分时，独占人数第一再得 4 分。" },
];
export const DOVE: { id: string; col: Fx; row: Fx; name: string }[] = [
  { id: "staff", col: "hire:1:99", row: "hire:1:3", name: "雇员工" },
  { id: "money", col: "m:6", row: "m:3", name: "克朗" },
  { id: "emperor", col: "e:4", row: "e:2", name: "皇帝" },
  { id: "items", col: "any:4", row: "any:2", name: "餐饮" },
  { id: "points", col: "v:8", row: "v:4", name: "分数" },
];
export const EMPEROR_VP = [0, 1, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 8, 9];
export const GROUP_BONUS = { B: [2, 5, 9, 15], R: [1, 3, 6, 10], Y: [1, 3, 6, 10] };
export const GROUP_BONUS_PAULWEI = { B: [4, 8, 13, 20], R: [2, 4, 8, 13], Y: [2, 4, 8, 13] };
/** 准备房间时盖住的印刷分数，格子 = 楼层*5+列。 */
export const ROOM_VP: Record<number, number> = { 13: 1, 14: 1, 17: 2, 18: 2, 19: 2 };
