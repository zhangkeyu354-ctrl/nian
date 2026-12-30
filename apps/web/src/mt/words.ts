import { CARDS } from "../../../../packages/muffin-time/src/cards.ts";
import type { News, View } from "../../../../packages/muffin-time/src/engine.ts";
export const short = (name: string) => name.replace(/^电脑·/, "");
export const POSES = ["比耶", "叉腰", "捂脸", "举手", "鬼脸", "思考"], RPS = ["石头", "剪刀", "布"], ARM = ["行动", "陷阱", "反击"];
export const nameOf = (c: number) => `「${CARDS[c].name}」`;
/** 一条动静写成一句话；空串就是不用说 */
export function line(x: News, who: (i: number | undefined) => string): string {
  const w = who(x.w), t = who(x.t), by = who(x.by), n = x.n ?? 0, c = x.c === undefined || x.c < 0 ? "" : nameOf(x.c);
  switch (x.k) {
    case "start": return `${by}先走`; case "turn": return ""; case "win": return `${w}赢了`; case "call": return `${w}喊了「松饼时间」`; case "uncall": return `${w}的张数变了，刚才喊的不算`;
    case "draw": return `${w}摸了 ${n} 张`; case "steal": return `${t}从${w}手里抽走 ${n} 张`; case "drop": return `${w}弃了 ${x.cs?.length ?? n} 张`; case "scoop": return `${w}弃的 ${n} 张归了${t}`; case "gift": return `${w}给了${t} ${n} 张`;
    case "play": return x.t === undefined || x.t < 0 || x.t === x.by ? `${by}打出${c}` : `${by}对${t}打出${c}`; case "blocked": return `${c}被挡掉了`; case "keep": return `${w}收走${c}`; case "fetch": return x.cs ? `${w}拿到${nameOf(x.cs[0])}${x.cs.length > 1 ? `等 ${x.cs.length} 张` : ""}` : `${w}拿走 1 张`;
    case "set": return `${w}布下 ${n} 张陷阱`; case "untrap": return `${w}的 ${x.cs?.length} 张陷阱被弃掉`; case "backtrap": return x.w === x.t ? `${w}收回 ${n} 张陷阱` : `${t}拿走${w}的陷阱`; case "show": return `${w}亮出${(x.cs ?? []).map(nameOf).join("")}`;
    case "spin": return "大家的手牌转了一圈"; case "swap": return `${w}和${t}换了手牌`; case "halves": return `${w}和${t}平分了手牌`; case "pool": return `所有手牌混在一起重新分，每人 ${n} 张`; case "bury": return `${w}的 ${n} 张手牌塞回了牌库`; case "chair": return "陷阱留在原地，大家挪了一个座位"; case "reverse": return "换个方向轮流"; case "restart": return "这一局从头开始"; case "reshuffle": return "弃牌堆洗回牌库"; case "heapback": return "弃牌堆整叠放回牌库";
    case "banana": return "香蕉皮混进了牌库"; case "slip": return `${w}踩到香蕉皮`; case "chase": return `${w}抽到「来追我呀」`; case "goal": return `现在要 ${n} 张才算赢`; case "coin": return `${w}抛出${n ? "正面" : "反面"}`; case "skip": return `${w}这一回合跳过`; case "willskip": return `${w}下一回合要跳过`; case "jump": return `马上轮到${w}`; case "bear": return `${w}摸到了月亮熊`; case "held": return `现在不能获胜，${w}再等一轮`; case "tie": return `一样${x.s === "most" ? "多" : "少"}，再等一轮`;
    case "guess": return `${w}有 ${n} 张行动牌，${x.s === "ok" ? "猜中了" : "没猜中"}`; case "nowish": return `${w}没有这种牌`; case "nolemon": return "谁手里都没有「我的柠檬」"; case "forced": return `${by}逼${w}打出${c}`; case "aimed": return `${by}点了${w}的名`;
    case "accuse": return `${by}翻开${c}，说抓到${w}了`; case "guilty": return `${w}认了`; case "innocent": return `这次不算`; case "spotted": return `${by}点破了${w}头上的${c}`; case "poll": return `「${x.s}」都答完了`; case "game": return `${c}有结果了`;
    default: return "";
  }
}

/** 还在生效的牌：打出去以后要管一圈，得一直写在台面上 */
export const lasting = (v: View, who: (i: number) => string, me: number): string[] => {
  const t = (i: number) => `到${who(i)}下一回合`, own = (i: number) => i === me ? "只有你能" : `只有${who(i)}能`;
  return [...v.ends.map(e => e.k === "shoot" ? `${t(e.by)}手里还有牌，${who(e.by)}就赢` : `${t(e.by)}，手牌最${e.k === "most" ? "多" : "少"}的人赢`), ...v.nowin.map(i => `${t(i)}前，${own(i)}赢`), ...v.noact.map(i => `${t(i)}前，${own(i)}打行动牌`), ...v.nocounter.map(i => `${t(i)}前，谁都不能反击`), ...v.open.map(i => `${t(i)}前，手牌都亮着`), ...v.vows.map(q => q.by === me ? `${who(q.who)}要说宝宝腔。没说就点${who(q.who)}的松饼抓` : `到${who(q.by)}下一回合前，${who(q.who)}只能用宝宝腔说话`), ...v.sticks.filter(q => q.by === me).map(() => "你头上贴着牌，撑到下一回合没人说破就生效")];
};
