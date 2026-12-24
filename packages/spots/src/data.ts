/**
 * 狗运当骰 Spots（Jon Perry / Alex Hague / Justin Vickers，CMYK 2022）卡牌数据。
 * 32 张狗卡：取自 Board Game Arena 官方授权数字版的 cardData（2026-12-01 读取），名字/格子/爪印逐一一致。
 * 把戏文字：取自 BGA 官方实现 spots-tricks.js 的英文原文，中文为本站译文。
 */
export interface DogCard { id: number; name: string; zh: string; paws: number; slots: number[] }
const raw: [string, string, number, number[]][] = [
  ["Leif, Mudge, & Bucky", "三胞胎", 1, [1, 2, 3]],
  ["Bristles", "刷刷", 0, [1, 2]],
  ["Sundrop & Nori", "日落和海苔", 0, [2, 3]],
  ["Goliath", "巨人哥", 1, [2, 1, 5]],
  ["Gumbo", "秋葵", 1, [1, 6, 2]],
  ["Bongo", "邦戈", 0, [1, 3]],
  ["Pebble", "小石子", 1, [1, 4, 3]],
  ["Wilbur", "威尔伯", 1, [1, 3, 6]],
  ["Eloise", "艾洛伊丝", 0, [4, 1]],
  ["Cabbage, Taters, & Ham", "白菜土豆火腿", 1, [4, 5, 1]],
  ["Honcho", "老大", 1, [4, 6, 1]],
  ["Ursula", "乌苏拉", 0, [5, 1]],
  ["Mayor", "镇长", 0, [6, 1]],
  ["Burt", "伯特", 0, [1]],
  ["Wolfgang", "沃尔夫冈", 1, [3, 4, 2]],
  ["Raya", "拉雅", 1, [2, 3, 5]],
  ["Doog", "狗狗大", 2, [6, 5, 3, 2]],
  ["Jolene", "乔琳", 0, [4, 2]],
  ["Rogue", "侠盗", 1, [4, 2, 5]],
  ["Nutmeg", "肉豆蔻", 1, [2, 6, 4]],
  ["Xerxes", "薛西斯", 0, [5, 2]],
  ["Rupert", "鲁珀特", 1, [2, 5, 6]],
  ["Louise", "露易丝", 0, [2, 6]],
  ["Missy & Ma'am", "小姐和夫人", 0, [4, 3]],
  ["Mirabelle", "米拉贝尔", 1, [5, 3, 4]],
  ["Lil Beth", "小贝丝", 0, [5, 3]],
  ["Pierogi, Gyoza, & Momo", "饺子三兄弟", 1, [6, 5, 3]],
  ["Handsome", "帅帅", 0, [3, 6]],
  ["Frankie", "弗兰基", 0, [5, 4]],
  ["Zipper", "拉链", 1, [6, 4, 5]],
  ["Bitsy", "小不点", 0, [4, 6]],
  ["Gretchen", "格蕾琴", 0, [5, 6]],
];
export const DOGS: DogCard[] = raw.map(([name, zh, paws, slots], i) => ({ id: i + 1, name, zh, paws, slots }));
export const dog = (id: number) => DOGS[id - 1];

export type Color = "fixed" | "green" | "blue" | "yellow" | "purple";
export type TrickId =
  | "howl" | "rollover"
  | "beg" | "stay" | "gobble" | "chew" | "playdead"
  | "guard" | "scavenge" | "fetch" | "hunt" | "search"
  | "walk" | "trot" | "track" | "retrieve" | "dig"
  | "sprint" | "run" | "dogpile" | "chase" | "bolt";
export interface TrickDef { id: TrickId; color: Color; zh: string; en: string; text: string[]; beginner?: boolean; short?: string }
/** text 里的 "THEN" 是原版把戏板上的「然后」分隔箭头 */
export const TRICKS: TrickDef[] = [
  { id: "howl", color: "fixed", zh: "嚎叫", en: "Howl", text: ["狗卡不足 6 张时，抽牌堆顶 1 张狗卡加入你的狗群。", "THEN", "掷 1 颗骰。"] },
  { id: "rollover", color: "fixed", zh: "打滚", en: "Roll Over", text: ["把院子里埋着的骰子全部重掷，再放置或重新埋下。", "THEN", "你可以掷 1 颗骰。"] },
  { id: "beg", color: "green", zh: "讨食", en: "Beg", beginner: true, text: ["拿 1 个骨头。", "THEN", "你的狗卡上每有 1 个爪印，再拿 1 个骨头。"] },
  { id: "stay", color: "green", zh: "坐下", en: "Stay", text: ["除这块以外，每有 1 块背面朝上的把戏板，拿 1 个骨头。"] },
  { id: "gobble", color: "green", zh: "狼吞虎咽", en: "Gobble", text: ["拿 7 个骨头。", "THEN", "你最大的空格是几点，就还回几个骨头。"] },
  { id: "chew", color: "green", zh: "啃骨头", en: "Chew", text: ["骨头数量翻倍。", "THEN", "再拿 1 个骨头。"] },
  { id: "playdead", color: "green", zh: "装死", en: "Play Dead", text: ["掷 1 颗骰。", "THEN", "如果你把它埋下且没有爆院，按骰子点数拿骨头。"] },
  { id: "guard", color: "blue", zh: "看门", en: "Guard", text: ["先说一个数字，再掷 4 颗骰。", "比这个数字大的骰子弃掉，其余放置或埋下。"] },
  { id: "scavenge", color: "blue", zh: "翻垃圾", en: "Scavenge", text: ["掷 4 颗骰。", "点数小于院子总点数的骰子可以弃掉，其余放置或埋下。"] },
  { id: "fetch", color: "blue", zh: "捡球", en: "Fetch", beginner: true, text: ["掷 8 颗骰。", "选一个掷出的点数，把该点数的骰子全部放置或埋下，其余弃掉。"] },
  { id: "hunt", color: "blue", zh: "打猎", en: "Hunt", text: ["掷 2 颗骰，你的狗卡上每有 1 个爪印再多掷 1 颗。", "任选 2 颗放置或埋下，其余弃掉。"] },
  { id: "search", color: "blue", zh: "寻宝", en: "Search", text: ["掷 7 颗骰。", "如果能凑出，就放置或埋下一组点数总和正好为 8 的骰子，其余弃掉。"] },
  { id: "walk", color: "yellow", zh: "散步", en: "Walk", beginner: true, text: ["掷 2 颗骰。", "THEN", "你可以掷 1 颗骰。"] },
  { id: "trot", color: "yellow", zh: "小跑", en: "Trot", text: ["你可以把狗卡上的 1 颗骰挪到任意另一个空格（点数随格子改变）。", "THEN", "掷 2 颗骰。"] },
  { id: "track", color: "yellow", zh: "追踪", en: "Track", text: ["掷 3 颗骰。", "THEN", "这次花骨头重掷时，可以只重掷其中几颗。"] },
  { id: "retrieve", color: "yellow", zh: "叼回来", en: "Retrieve", text: ["拿 1 颗骰，设为牌堆顶狗卡上的任一点数，放置或埋下。", "THEN", "掷 2 颗骰。"] },
  { id: "dig", color: "yellow", zh: "刨坑", en: "Dig", text: ["你的狗卡上每有 1 个爪印，就可以把任意玩家院子里的一颗骰 +1 或 −1（1 再减就弃掉）。", "THEN", "掷 2 颗骰。"] },
  { id: "sprint", color: "purple", zh: "冲刺", en: "Sprint", text: ["你每有 1 张还有空格的狗卡，就掷 1 颗骰。", "这个把戏可以重复任意次。"] },
  { id: "run", color: "purple", zh: "奔跑", en: "Run", beginner: true, text: ["掷 3 颗骰。", "THEN", "你可以掷 1 颗骰，这一步可以重复任意次。"] },
  { id: "dogpile", color: "purple", zh: "叠罗汉", en: "Dogpile", text: ["拿 2 颗骰，再从你埋着的骰子或狗卡上的骰子里拿 1 颗（有的话），一起掷。", "这个把戏可以重复任意次。"] },
  { id: "chase", color: "purple", zh: "追尾巴", en: "Chase", text: ["掷 1 颗骰。", "这个把戏可以重复任意次，但每次要比上次多掷 1 颗（2、3、4…）。"] },
  { id: "bolt", color: "purple", zh: "狂奔", en: "Bolt", text: ["拿出 3–12 颗骰。", "THEN", "一次掷 1 颗。剩余未掷的骰子数不超过你的爪印数时，可以提前停下。"] },
];
const SHORT: Record<string, string> = {"howl": "抽 1 只狗，掷 1", "rollover": "院子全部重掷 +1", "beg": "拿 1+爪印数 根骨头", "stay": "背面板子各换 1 骨头", "gobble": "+7 骨头，减最大空格", "chew": "骨头翻倍再 +1", "playdead": "掷 1，埋下就拿骨头", "guard": "报个数，掷 4", "scavenge": "掷 4，小的可以弃", "fetch": "掷 8，挑一个点数", "hunt": "掷 2+爪印，只留 2", "search": "掷 7，凑正好 8", "walk": "掷 2，可再掷 1", "trot": "挪 1 颗骰，掷 2", "track": "掷 3，可挑着重掷", "retrieve": "自选 1 颗，再掷 2", "dig": "爪印 次改骰，掷 2", "sprint": "每只没完成的狗掷 1", "run": "掷 3，再一颗颗加", "dogpile": "2 颗 + 拿回 1 颗", "chase": "掷 1、2、3…越来越多", "bolt": "3–12 颗逐颗掷"};
for (const t of TRICKS) t.short = SHORT[t.id];
/** 需要先选参数（弹出面板）的把戏 */
export const NEEDS_SETUP: TrickId[] = ["guard", "bolt", "dig", "trot", "retrieve", "dogpile"];
export const trick = (id: TrickId) => TRICKS.find((t) => t.id === id)!;
export const BEGINNER: TrickId[] = ["howl", "walk", "run", "rollover", "fetch", "beg"];
/** 推荐组合：规则书第 17 页的思路——每局必含嚎叫、打滚，再每色各 1 块 */
export const COLORS: Color[] = ["green", "blue", "yellow", "purple"];
