import type { Stage } from "../../../../packages/eternal-decks/src/engine.ts";
import { FIELDS, INFO, recipeName, taskName, COLNAME, type AnyRecipe, type Card, type Ev, type FieldId, type Seatcol, type TaskKind } from "../../../../packages/eternal-decks/src/engine.ts";
import { cardName } from "./art.tsx";
import type { Cue } from "./sfx.ts";
export type Name = (i: number | undefined) => string;
const ROW = ["上面一行", "中间一行", "下面一行"];
export const DICE = ["", "每人弃掉牌库顶一张", "弃掉场上最右边两张牌", "弃掉一张河边的奖励牌", "抢走最左边那颗宝石"];
const jewelName = (s?: string) => !s || ["golem", "store", "cat"].includes(s) ? "宝石" : `「${recipeName(s as AnyRecipe)}」宝石`;
/** 一件事一句话，记录和提示行共用。返回空就是不值得说 */
export function say(e: Ev, name: Name): string {
  const who = name(e.seat), c = e.card && e.card.k !== "h" ? cardName(e.card as Card) : "一张牌", E = e.e ? INFO[e.e].name : "";
  switch (e.t) {
    case "first": return `${who}先手`; case "turn": return `轮到${who}`; case "play": return `${who}把${c}放到${ROW[e.row!]}${e.v ? "，盖住了骷髅" : ""}`; case "river": return `${who}把${c}放进河里`;
    case "draw": return e.seat2 !== undefined && e.seat2 !== e.seat ? `${who}从${name(e.seat2)}的牌库抽了一张` : `${who}补牌`; case "wake": return `${E}醒了，它的 ${e.v} 张牌进了${who}的牌库`;
    case "clear": return `${ROW[e.row!]}清空`; case "field": return `${ROW[e.row!]}换成${FIELDS[e.s as FieldId].name}：${FIELDS[e.s as FieldId].rule}`; case "close": return e.v === 4 ? `${ROW[e.row!]}走完了四圈` : `${ROW[e.row!]}的族都醒了`;
    case "camp": return `营地牌放到${ROW[e.row!]}`; case "puzzle": return `${who}解开了第 ${e.v! + 1} 层谜题`; case "hurt": return e.s === "short" ? `${who}打了 ${e.v} 点，可是这把钥匙要由别人来打` : `${who}对守门人打了 ${e.v} 点`;
    case "hp": return "守门人的体力回满了"; case "key": return `${who}拿到第 ${e.v} 把钥匙`; case "star": return `${who}拿到第 ${e.v} 颗星星`; case "jewel": return `${who}把${jewelName(e.s)}送给${E}，诅咒解除`; case "craft": return `${who}打出 ${e.cards?.length ?? 0} 张牌做宝石`;
    case "ability": return `${who}用了${c}${e.s === "sealed" ? "，没有效果" : ""}`; case "swap": return `${who}换回了场上的${c}`; case "give": return `${who}送给${name(e.seat2)}${c}`; case "drain": return "河满了，河里的牌都冲走了"; case "take": return `${who}拿走河边的${c}`; case "prize": return `${who}得到${c}`;
    case "heart": return e.v ? `恢复 ${e.v} 颗爱心` : "爱心本来就是满的"; case "reveal": return "大家亮出手牌，可以随便商量"; case "tasks": return "任务全部亮出来"; case "discs": return "可以用圆片了"; case "task": return `${who}完成任务「${taskName(e.s as TaskKind)}」`; case "newtask": return `${who}多了一个任务`;
    case "mill": return `${who}的牌库少了${c}`; case "kappa": return `河边少了${c}`; case "wreck": return `场上弃掉${e.card ? c : "营地牌"}`; case "steal": return `${E}的宝石被抢走了，诅咒又回来了`; case "attack": return `守门人反击：${DICE[e.v!]}`; case "gkplay": return `守门人把${c}放到${ROW[e.row!]}`; case "gkmiss": return `守门人的${c}没地方放`; case "gkcard": return `守门人翻开${c}`;
    case "shuffle": return "全桌的手牌洗匀重发"; case "medusa": return `${c}放到河边当奖励`; case "kraken": return `${who}从河里拿走${c}`; case "brew": return `${who}用河里的牌换了「${recipeName(e.s as AnyRecipe)}」`; case "board": return `${COLNAME[e.s as Seatcol]}色的个人复苏区完成`; case "keybonus": return `${who}选了钥匙奖励`; case "keyrare": return "一张稀有牌留在河里"; case "dragon": return "龙醒了"; case "disc": return e.s ? `${who}用了圆片` : `${who}用掉一枚圆片抽牌`; case "cat": return "爱猫找到了，带着最后一把钥匙"; case "catgem": return `${who}把最后一颗宝石给了猫`; case "keep": return e.seat2 === e.seat ? `${who}收藏了${c}` : `${who}把${c}收藏到${name(e.seat2)}那里`; case "golemgem": return `${who}得到一颗特别的宝石，能送给一个族`; case "lend": return `${who}给了${name(e.seat2)}一枚圆片`;
    case "win": return "过关了"; case "lose": return e.s ?? "这一局输了"; default: return "";
  }
}
export const SOUND: Record<string, Cue> = { play: "play", river: "river", draw: "draw", wake: "wake", field: "field", clear: "clear", close: "close", camp: "play", puzzle: "puzzle", hurt: "hurt", hp: "heart", key: "key", star: "star", jewel: "jewel", craft: "craft", ability: "able", swap: "flip", give: "give", drain: "drain", take: "give", prize: "give", heart: "heart", reveal: "flip", tasks: "flip", discs: "star", task: "task", newtask: "flip", mill: "off", kappa: "off", wreck: "breaks", steal: "breaks", attack: "quake", gkplay: "bone", gkmiss: "bone", gkcard: "bone", shuffle: "shuffle", medusa: "give", kraken: "river", brew: "craft", board: "task", keybonus: "key", keyrare: "river", dragon: "dragon", disc: "tick", cat: "wake", catgem: "star", keep: "give", golemgem: "jewel", lend: "give", first: "press" };

/** 每种场地「哪一行都一样」那条怎么算 */
export const neighbor = (f: string) => f === "LABYRINTH" ? "相邻的牌不能同色。这一圈要放双数张时，正中间两张数字相同，其他相邻的牌不能同数字" : f === "CASTLE" || f === "LOST" ? "这一行本来就要同一种颜色，所以同色能相邻，同数字不行" : f === "FOG" ? "这一行本来就要同一个数字，所以同数字能相邻，同色不行" : "相邻的牌不能同色，也不能同数字";
/** 每一章的目标怎么完成。桌上点目标条、菜单里的七章都用这份 */
export const STAGE_HOW: Record<Stage, [string, string][]> = {
  P: [["怎么过关", "三行都放满三圈，叫醒九个族"], ["宝石", "这一章不用手牌做宝石。叫醒魔像以后，把它身上的宝石送给一个醒着的族"], ["送牌", "不花爱心，也没有能力牌"]],
  A: [["怎么过关", "一起拿到 4 颗星星"], ["能力牌那颗", "全队一共打出三张自然族的能力牌，得一颗星星"]],
  B: [["怎么过关", "上面一行住着四个幽灵。每叫醒一个，它就搬到镇上，得一把钥匙"], ["镇上", "镇上只站一位，后来的会把前一位换到大家的复苏区"], ["节日", "翻开节日时，每回合可以出一张或两张牌"]],
  C: [["怎么解谜", "每层有两张图案，在三行场地里拼出其中一张，就拿一把钥匙，换下一层。四层都解开就过关"], ["怎么对图案", "图案从上到下就是场地的三行，从左到右就是相邻的几列。可以在任何一列开始，不能转，也不能翻"], ["空格子", "图案里空着的地方不限，有牌没牌、什么颜色都行"], ["什么牌算数", "只看颜色，不看数字。双色牌哪种颜色都算，稀有牌、营地牌和换上场的牛头人能力牌当任何颜色。没盖住的骷髅不算"], ["要当场拼成", "放下最后一张时图案正好成了才算。放满一行会清空，留意别把拼到一半的冲掉"]],
  D: [["怎么打伤害", "用同色的数字牌盖住骷髅，牌上是几就扣几点体力。稀有牌和营地牌也能盖，但不扣体力"], ["怎么拿钥匙", "四把钥匙分别在体力 15、10、5、0。打到线上就拿一把，多打的不算，体力回到 20，再打下一把"], ["守门人行动", "它隔几回合翻一张牌。翻到骷髅，就从上往下找第一行能放的放进去，都放不了就弃掉。翻到能力牌，会洗大家的手牌，或者替你们做一颗宝石"], ["牌翻完了", "它的牌堆空了以后，再轮到它行动，大家就输"]],
  E: [["怎么拿钥匙", "每种颜色完成两个任务，得一把钥匙。四把拿齐就过关"], ["谁来完成", "自己的任务自己做。点自己的牌库能看任务写了什么"], ["别人的任务", "平时看不见，拿到第二颗星星会亮出来"]],
  F: [["四件事，每件一把钥匙", "谁先谁后都行，四把拿齐就过关"], ["三种宝石", "从手里做出任意三张、三张同数字、1、5、9 这三种宝石"], ["个人复苏", "叫醒一族时可以放到自己的个人复苏区，诅咒只管你一个人。四种颜色都放上就成了，缺一种颜色时，可以从河里换一枚圆片补上"], ["五张 5 或 7", "河里正好是五张 5 或 7，稀有牌也算"], ["星星", "拿到 4 颗星星。这一章做 1、5、9 不给星星，河里两张绿 3 加三张 8 能换一颗"], ["龙", "下面一行走完四圈，龙就醒来。以后河边没有奖励牌也不会输"]],
};
export const PLUS_HOW: Partial<Record<Stage, string>> = { B: "守门人也会行动，隔几回合往场上放一张骷髅。它的牌堆空了再轮到它，大家就输。节日里必须一次出两张", C: "两张图案要同时在场上，左边那张在左、右边那张在右。稀有牌、营地牌和能力牌不能当颜色", D: "拿钥匙的线是 10、5、0、0，每把都要由写着的那种颜色的人来打。最后一把要正好打到 0。拿到钥匙以后，多打的点数要从自己牌库弃牌，守门人还会反击一次", E: "任务要由你的上一位替你完成。四把钥匙拿齐以后，第 4 颗星星要最后拿" };
/** 故事模式里每章多出来的要求 */
export const TALE_HOW = (st: Stage) => st === "B" ? "叫醒三个幽灵，再放满上面一行，猫带着最后一把钥匙回来。还要做完六种宝石，送给六个族" : st === "E" ? "没有起始任务。除了四把钥匙，还要让九个族都戴上宝石" : "除了上面这些，还要做完六种宝石，送给六个族";
