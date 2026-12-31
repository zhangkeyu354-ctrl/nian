/** 永恒牌的牌、族、场地、关卡。都照出版社英文第四版规则书的图逐张对过，出处见 docs/eternal-decks/规则.md。 */
export type Col = "R" | "B" | "G" | "Y" | "P";
export type Seatcol = "R" | "B" | "G" | "Y";
export type Color = Col | "RG" | "BY";
export const SEATS: Seatcol[] = ["R", "B", "G", "Y"];
export const COLNAME: Record<Color | "W", string> = { R: "红", B: "蓝", G: "绿", Y: "黄", P: "紫", RG: "红绿", BY: "蓝黄", W: "白" };
/** 一张牌含哪些颜色 */
export const parts = (c: Color): Col[] => c === "RG" ? ["R", "G"] : c === "BY" ? ["B", "Y"] : [c];

export const ETERNALS = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4", "C1", "C2", "C3", "C4", "D1", "D2", "D3", "D4", "E1", "E2", "E3", "E4", "F1", "F2", "F3"] as const;
export type Eid = (typeof ETERNALS)[number];
export type Family = "A" | "B" | "C" | "D" | "E" | "F";
/** n 数字牌，r 稀有牌，a 能力牌，s 骷髅牌，w 白骷髅，h 看不见只有牌背 */
export type Kind = "n" | "r" | "a" | "s" | "w" | "h";
/** 守门人的两张能力牌、钥匙奖励的爱心牌也算能力牌 */
export type Aid = Eid | "KJ" | "KS" | "KH";
/** o 是牌背：起始牌写颜色，族牌写族，x 随机牌，v 河里的稀有，p 紫星牌，k 守门人牌 */
export interface Card { id: number; k: Kind; c?: Color; n?: number; a?: Aid; o: string }

export interface Info { name: string; en: string; curse: string; ability?: string; deck?: string }
export const INFO: Record<Eid, Info> = {
  A1: { name: "凤凰", en: "PHOENIX", curse: "数字 1 不能放进场地", ability: "得到星星奖励", deck: "G3 R6 Y6 R7 R8 R8 R9 a" },
  A2: { name: "人鱼", en: "MERMAID", curse: "数字 4 不能放进场地", ability: "得到星星奖励", deck: "B1 G2 R5 B5 B6 B7 B7 a" },
  A3: { name: "国王", en: "KING", curse: "数字 6 不能放进场地", ability: "得到星星奖励", deck: "Y1 R3 G4 Y5 Y8 Y9 Y9 a" },
  A4: { name: "妖精", en: "FAIRY", curse: "数字 9 不能放进场地", ability: "得到星星奖励", deck: "G1 G1 B2 Y3 G6 G7 G8 a" },
  B1: { name: "幽灵", en: "GHOST", curse: "数字 5 和 7 不能放进场地", ability: "全桌亮出手牌，商量到这回合结束", deck: "G2 P2 P3 G6 G8 P9 r a" },
  B2: { name: "骷髅", en: "SKELETON", curse: "数字 2 和 8 不能放进场地", ability: "恢复 1 颗爱心", deck: "P1 Y3 Y4 P4 P7 Y9 r a" },
  B3: { name: "女巫", en: "WITCH", curse: "稀有牌不能放进场地", ability: "不用出牌，直接做一颗宝石（1、5、9 那颗不行）", deck: "B2 P3 B4 P5 P6 B7 P8 a" },
  B4: { name: "吸血鬼", en: "VAMPIRE", curse: "紫色牌不能放进场地", deck: "R1 B3 G3 Y3 R5 R8 r r" },
  C1: { name: "美杜莎", en: "MEDUSA", curse: "红色和红绿双色不能放进场地", ability: "从弃牌堆捡一张稀有牌，放回河边当奖励", deck: "BY1 G2 BY3 BY4 BY6 BY8 G8 a" },
  C2: { name: "牛头人", en: "MINOTAUR", curse: "蓝色和蓝黄双色不能放进场地", ability: "和场上任意一张牌交换，留在场上当稀有牌", deck: "R1 RG2 R4 RG4 RG5 R9 RG9 a" },
  C3: { name: "海妖", en: "KRAKEN", curse: "绿色和红绿双色不能放进场地", ability: "从河里拿 2 张牌到手里", deck: "BY2 B4 Y5 BY5 Y7 BY7 BY9 a" },
  C4: { name: "木乃伊", en: "MUMMY", curse: "黄色和蓝黄双色不能放进场地", ability: "从任意玩家的牌库一共抽 3 张", deck: "RG1 B1 RG3 B5 RG6 RG7 RG8 a" },
  D1: { name: "天马", en: "PEGASUS", curse: "每回合可以出一张或两张牌", deck: "Rs Rs Rs R1 B3 B6 G6 G9" },
  D2: { name: "巴龙", en: "BARONG", curse: "同色的牌可以两张相邻", deck: "Bs Bs Bs B2 G2 G3 Y8 Y9" },
  D3: { name: "灯神", en: "JINN", curse: "回合结束补到 4 张牌", deck: "Gs Gs Gs G4 R4 R5 Y6 Y7" },
  D4: { name: "九尾狐", en: "KYUBI", curse: "同数字的牌可以两张相邻", deck: "Ys Ys Ys Y3 B3 B5 R6 R9" },
  E1: { name: "雪人", en: "YETI", curse: "复苏时：每人弃掉牌库顶一张" },
  E2: { name: "独眼巨人", en: "CYCLOPS", curse: "复苏时：从上面一行的右端开始，弃掉场上两张牌" },
  E3: { name: "河童", en: "KAPPA", curse: "复苏时：弃掉一张河边的奖励牌" },
  E4: { name: "魔像", en: "GOLEM", curse: "复苏时：抢走最左边那颗已经送出的宝石" },
  F1: { name: "魔像 α", en: "GOLEM α", curse: "复苏时：把它身上的宝石送给一个醒着、还没有宝石的族，解除诅咒" },
  F2: { name: "魔像 β", en: "GOLEM β", curse: "复苏时：把它身上的宝石送给一个醒着、还没有宝石的族，解除诅咒" },
  F3: { name: "魔像 γ", en: "GOLEM γ", curse: "复苏时：把它身上的宝石送给一个醒着、还没有宝石的族，解除诅咒" },
};
export const ABILITY: Record<Aid, { name: string; text: string }> = {
  ...Object.fromEntries(ETERNALS.map(e => [e, { name: INFO[e].name, text: INFO[e].ability ?? "" }])) as Record<Eid, { name: string; text: string }>,
  KJ: { name: "守门人的宝石", text: "直接做成「三张同数字」那颗宝石，送给任意一族" },
  KS: { name: "洗牌", text: "全桌手牌收起来洗匀，从下一位开始轮流发回" },
  KH: { name: "爱心回满", text: "恢复全部爱心" },
};
export const familyOf = (e: Eid) => e[0] as Family;
export const family = (f: Family) => ETERNALS.filter(e => e[0] === f);
/** 诅咒禁的数字、颜色 */
export const BAN_NUM: Partial<Record<Eid, number[]>> = { A1: [1], A2: [4], A3: [6], A4: [9], B1: [5, 7], B2: [2, 8] };
export const BAN_COL: Partial<Record<Eid, Col>> = { B4: "P", C1: "R", C2: "B", C3: "G", C4: "Y" };

export const FIELDS = {
  CAMP: { name: "营地", rule: "没有额外规则", hard: 1 }, MOUNTAIN: { name: "山脉", rule: "数字越放越大", hard: 3 }, CAVE: { name: "洞穴", rule: "数字越放越小", hard: 3 },
  FOREST: { name: "森林", rule: "相邻数字不能连着，比如 4 旁边不能是 3 或 5", hard: 2 }, LAKE: { name: "湖泊", rule: "颜色按红、蓝、绿、黄循环", hard: 2 }, GRASSLAND: { name: "草原", rule: "只能放 1、2、3、4、8、9", hard: 2 },
  RIVERSIDE: { name: "河畔", rule: "只能放单数", hard: 3 }, VALLEY: { name: "山谷", rule: "只能放双数", hard: 4 }, DESERT: { name: "沙漠", rule: "相邻数字必须连着，比如 4 旁边只能是 3 或 5", hard: 5 },
  SWAMP: { name: "沼泽", rule: "颜色按红、蓝、绿、黄循环，只能放 1 到 5", hard: 5 },
  CASTLE: { name: "城堡", rule: "整行同一种颜色，数字越放越大", hard: 4 }, LOST: { name: "迷途森林", rule: "整行同一种颜色，相邻数字至少差 3", hard: 4 }, FOG: { name: "迷雾", rule: "整行同一个数字，相邻颜色不同", hard: 4 },
  FESTIVAL: { name: "节日", rule: "没有额外规则；翻开期间，全桌每回合可以出一张或两张牌", hard: 1 }, LABYRINTH: { name: "迷宫", rule: "左右数字对称：第一张和最后一张相同，往里依次类推，颜色不用对称", hard: 4 },
} as const;
export type FieldId = keyof typeof FIELDS;
export const TEN: FieldId[] = ["CAMP", "MOUNTAIN", "CAVE", "FOREST", "LAKE", "GRASSLAND", "RIVERSIDE", "VALLEY", "DESERT", "SWAMP"];
export const TOWN: FieldId[] = ["CASTLE", "LOST", "FOG", "FESTIVAL"];

/** 从手里做的宝石 */
export const RECIPES = {
  any2: { name: "任意两张", n: 2 }, any3: { name: "任意三张", n: 3 }, same3: { name: "三张同色", n: 3 }, diff3: { name: "三张不同色", n: 3 },
  one: { name: "一张 1 或 9", n: 1 }, pair: { name: "两张同数字", n: 2 }, trio: { name: "三张同数字", n: 3 }, r159: { name: "1、5、9 各一张", n: 3 },
  /** 幽灵镇：只给正在镇上的 B 族用 */
  four: { name: "一张 4", n: 1 }, town2: { name: "任意两张", n: 2 },
} as const;
export type Recipe = keyof typeof RECIPES;
/** 龙那关：河里凑够五张能换的七样东西。need 里 * 任意，S 骷髅，D 稀有，57 是 5 或 7 */
export const RIVERS = {
  v1: { name: "红、蓝、绿、黄加任意一张", need: ["R", "B", "G", "Y", "*"], gain: "jewel" }, v2: { name: "红、蓝、绿、黄、紫各一张", need: ["R", "B", "G", "Y", "P"], gain: "jewel" },
  v3: { name: "稀有、骷髅、红、蓝加任意一张", need: ["D", "S", "R", "B", "*"], gain: "jewel" }, v4: { name: "稀有、骷髅、绿、黄加任意一张", need: ["D", "S", "G", "Y", "*"], gain: "jewel" },
  key: { name: "五张 5 或 7", need: ["57", "57", "57", "57", "57"], gain: "key" }, star: { name: "两张绿 3 和三张 8", need: ["G3", "G3", "8", "8", "8"], gain: "star" },
  disc: { name: "稀有、紫骷髅、两张紫加任意一张", need: ["D", "PS", "P", "P", "*"], gain: "disc" },
} as const;
export type RiverRecipe = keyof typeof RIVERS;
export type AnyRecipe = Recipe | RiverRecipe;
export const recipeName = (r: AnyRecipe) => (RECIPES as Record<string, { name: string }>)[r]?.name ?? RIVERS[r as RiverRecipe].name;

/** 迷宫的十六张谜题，点表示不管 */
export const PUZZLES: string[][][] = [
  [["R", "R", "R"], ["B", "B", "B"], ["G", "G", "G"], ["Y", "Y", "Y"]],
  [["G.", "PR"], ["Y.", "PB"], ["R.", "PG"], ["B.", "PY"]],
  [["RG", "GR"], ["BR", "RB"], ["YB", "BY"], ["GY", "YG"]],
  [["B.P", ".G.", "P.Y"], ["PRP", "..R", "..P"], [".YG", "B.B", "RY."], ["Y.B", "GPG", ".R."]],
];
/** 静默关的任务 */
export const TASKS = {
  start: { name: "留住自己", text: "全队拿到第 3 或第 4 颗星星时，手里有一张自己颜色的 1 到 5" },
  n6: { name: "放一张 6", text: "第 3 颗星星之前，把一张 6 放进场地" }, n7: { name: "放一张 7", text: "第 3 颗星星之前，把一张 7 放进场地" }, n8: { name: "放一张 8", text: "第 3 颗星星之前，把一张 8 放进场地" }, n9: { name: "放一张 9", text: "第 3 颗星星之前，把一张 9 放进场地" },
  star: { name: "拿一颗星星", text: "亲手拿到一颗星星" }, jewel: { name: "做指定的宝石", text: "用三张同色、三张不同色或三张同数字做一颗宝石" }, late: { name: "送给后来的族", text: "把宝石送给第 7、8、9 个复苏的族" },
  column: { name: "一列同色", text: "放下最后一张，让上中下三行的同一列颜色相同" }, rare: { name: "留着稀有牌", text: "全队拿到第 2 或第 4 颗星星时，手里有稀有牌" }, twin: { name: "稀有挨着稀有", text: "把一张稀有牌放在另一张稀有牌的右边" },
} as const;
export type TaskKind = keyof typeof TASKS;

export type Stage = "P" | "A" | "B" | "C" | "D" | "E" | "F";
export type Level = "beginner" | "standard" | "expert" | "pro" | "plus";
export const LEVELS: Record<Level, { name: string; text: string }> = { beginner: { name: "入门", text: "场地规则最简单" }, standard: { name: "标准", text: "下面一行每圈换规则" }, expert: { name: "困难", text: "两行都每圈换规则" }, pro: { name: "专家", text: "没有稀有牌奖励，复苏的族更凶" }, plus: { name: "进阶", text: "场地简单，过关条件更难" } };
export const STAGES: Record<Stage, { name: string; en: string; goal: string; story: string; levels: Level[]; plus?: string }> = {
  P: { name: "练习", en: "PRACTICE", goal: "叫醒全部九个族", story: "出发之前，先认识一下永恒世界的住民。", levels: ["beginner"] },
  A: { name: "自然之星", en: "NATURE STAR", goal: "一起拿到 4 颗星星", story: "踏进永恒世界的旷野，和神秘的永恒族相遇。", levels: ["beginner", "standard", "expert", "pro", "plus"], plus: "场上只有 4 颗星星，河边没有稀有牌" },
  B: { name: "幽灵镇", en: "GHOST TOWN", goal: "叫醒四个 B 族，拿到 4 把钥匙", story: "一座看起来没有人的小镇，直到幽灵们探出头来。", levels: ["beginner", "standard", "expert", "pro", "plus"], plus: "守门人也来了，节日里必须一次出两张" },
  C: { name: "迷宫", en: "LABYRINTH", goal: "解开四层谜题，拿到 4 把钥匙", story: "拿着钥匙，却在迷宫里转了向。", levels: ["beginner", "standard", "expert", "pro", "plus"], plus: "每层两张谜题要一起拼出来" },
  D: { name: "守门人", en: "GATE KEEPER", goal: "打败守门人，拿到 4 把钥匙", story: "大门前站着一个巨大的身影。", levels: ["beginner", "standard", "expert", "pro", "plus"], plus: "每把钥匙要由对应颜色的人打下来，守门人会反击" },
  E: { name: "静默", en: "SILENT", goal: "完成各自的任务，拿到 4 把钥匙", story: "大门后面是一片没有声音的空间。", levels: ["beginner", "standard", "expert", "pro", "plus"], plus: "任务由上一位替你完成，第 4 颗星星要最后拿" },
  F: { name: "龙", en: "DRAGON", goal: "做到四件事，拿到 4 把钥匙", story: "一切谜团，都和那颗龙蛋有关。", levels: ["expert"] },
};
/** 三行各住哪一族 */
export function families(stage: Stage, level: Level): [Family, Family, Family] {
  const pro = level === "pro", hard = level === "expert";
  switch (stage) {
    case "P": return ["A", "B", "F"]; case "A": return pro ? ["A", "C", "E"] : ["A", "B", "C"]; case "B": return pro ? ["B", "A", "E"] : ["B", "C", "A"];
    case "C": return pro ? ["C", "D", "E"] : hard ? ["C", "A", "E"] : ["C", "A", "B"]; case "D": return pro ? ["D", "C", "E"] : ["D", "B", "C"]; case "E": return pro ? ["E", "B", "D"] : ["E", "B", "C"]; default: return ["A", "B", "C"];
  }
}
/** 个人称号：给自己加一点本事，或者加一点难度 */
export const PERKS = {
  destiny: { name: "跟着命运走", kind: "入门", text: "起始牌换成随机牌堆里的 8 张" }, rarity: { name: "稀有人格", kind: "入门", text: "能力牌可以盖着当稀有牌放进场地" }, apprentice: { name: "灯神的学徒", kind: "入门", text: "回合结束补到 4 张牌" },
  passion: { name: "热情的人", kind: "特长", text: "做宝石时，红牌可以当任意颜色和数字" }, calm: { name: "冷静的人", kind: "特长", text: "蓝 2、4、6、8 可以盖着当稀有牌放进场地" }, harmony: { name: "和气的人", kind: "特长", text: "送绿 1、3、5、7、9 不花爱心" }, challenger: { name: "挑战者", kind: "特长", text: "黄牌不受诅咒影响" },
  guide: { name: "引路人", kind: "帮手", text: "送牌不花爱心" },
  guardian: { name: "稀有守护者", kind: "高手", text: "不能把稀有牌放进场地" }, sealed: { name: "封印的贤者", kind: "高手", text: "能力牌打出去没有效果" }, broken: { name: "破碎的心", kind: "高手", text: "不能花爱心" }, two: { name: "两张的人", kind: "高手", text: "回合结束只补到 2 张牌" },
} as const;
export type Perk = keyof typeof PERKS;

/** 一局打完看看顺手做到了什么。规则书「创意模式」里能自动判断的几样 */
export const FEATS: Record<string, { name: string; text: string }> = {
  full: { name: "满天星", text: "拿到这一关全部的星星" }, purest: { name: "不留诅咒", text: "过关时每个复苏的族都有宝石" }, kind: { name: "心都还在", text: "过关时还有 3 颗爱心" }, nine: { name: "九族全醒", text: "九个族都复苏了" },
  bare: { name: "山顶没有稀有牌", text: "整局没有把稀有牌放进上面一行" }, honest: { name: "不靠稀有解谜", text: "解开的谜题里没有稀有牌、营地牌" }, exact: { name: "分毫不差", text: "打守门人时一点伤害都没有浪费" }, dry: { name: "细水长流", text: "过关时河边的奖励牌一张没用" },
};
