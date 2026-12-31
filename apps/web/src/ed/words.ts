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
