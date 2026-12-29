import { card, WHEN } from "../../../../packages/mindbug/src/cards.ts";
import type { Ask, News, View } from "../../../../packages/mindbug/src/engine.ts";
export const short = (name: string) => name.replace(/^电脑·/, "");
export type Who = (i: number | undefined) => string;
/** 一条动静写成一句话；空串就是不用说 */
export function line(q: News, v: View, who: Who): string {
  const n = (c: number | undefined) => c === undefined || v.ids[c] === undefined ? "一张牌" : `「${card(v.ids[c]).name}」`, by = who(q.by), foe = who(q.by === undefined ? undefined : 1 - q.by), all = (cs: number[] = []) => cs.map(n).join("、");
  switch (q.k) {
    case "open": return `翻牌比大小，${by}先手`; case "turn": return `轮到${by}`; case "play": return `${by}打出${n(q.c)}`; case "bug": return `${by}用夺心魔虫抢走了${n(q.c)}`; case "nobug": return ""; case "enter": return "";
    case "fx": { const d = q.c === undefined ? null : card(v.ids[q.c]); return d?.when ? `${n(q.c)}${WHEN[d.when]}：${by === "你" ? d.text : d.text.replace(/对手|你/g, m => m === "你" ? by : foe)}` : ""; } case "mute": return `${n(q.c)}的登场效果被织亡婆婆封住了`;
    case "attack": return q.n === 2 ? `${n(q.c)}再攻击一次` : `${by}派${n(q.c)}攻击`; case "hunt": return `猎手点名${n(q.to)}来挡`; case "guard": return `${by}派${n(q.to)}去挡`; case "pass": return `${by}不挡`; case "clash": return `${n(q.c)}对上${n(q.to)}`;
    case "hit": return `${by}失去 ${q.n} 点生命`; case "lose": return `${by}失去 ${q.n} 点生命`; case "heal": return `${by}回复 ${q.n} 点生命`; case "hurt": return `${n(q.c)}靠坚韧撑住，受伤了`; case "dead": return `${all(q.cs)}阵亡`;
    case "take": return `${by}控制了${all(q.cs)}`; case "drop": return `${by}弃掉${all(q.cs)}`; case "steal": return `${by}偷走${foe} ${q.n} 张手牌`; case "give": return `${by}给了${foe}一张牌`; case "back": return `${by}收回 ${q.cs?.length} 张弃牌`;
    case "stay": return `${n(q.c)}这回合不能挡`; case "sneak": return `${n(q.c)}这回合获得潜行`; case "revive": return `${by}从弃牌堆打出${n(q.c)}`; case "win": return `${by}赢了`; default: return "";
  }
}
/** 问我什么：标题一句，按钮两句（选了 / 不选） */
export function prompt(a: Ask, v: View, foe: string): { say: string; yes: string; no?: string } {
  const id = a.src === undefined ? 0 : v.ids[a.src], from = id ? `「${card(id).name}」` : "";
  switch (a.k) {
    case "bug": return { say: `${foe}要打出它。用夺心魔虫抢过来吗？`, yes: "抢过来", no: "让它上场" };
    case "hunt": return { say: "猎手可以指定谁来挡，点对面一只", yes: "就挑它", no: "让对方自己选" };
    case "guard": return { say: `${from}打过来了，点一只去挡`, yes: "派它去挡", no: "不挡，失去 1 命" };
    case "frenzy": return { say: `${from}还能再攻击一次`, yes: "再攻击一次", no: "收手" };
    case "first": return { say: "它们同时阵亡，先结算谁的效果？", yes: "先结算它" };
    case "rise": return { say: "你失去了生命，浴火鬣狗可以从弃牌堆打出来", yes: "打出来", no: "先留着" };
    case "pile": return { say: `${from}：从${a.to === v.me ? "你" : "对手"}的弃牌堆打出一张`, yes: "打出它" };
    case "drop": return { say: `${from}：弃掉 ${a.min} 张手牌`, yes: `弃掉这 ${a.min} 张` };
    case "give": return { say: `${from}：给对手一张手牌`, yes: "给这张" };
    case "keep": return { say: "对手给了你这张牌", yes: "马上打出", no: "收进手里" };
    case "board": return id === 3 ? { say: `${from}：选一只力量 6 或更高的，归你`, yes: "控制它" } : id === 14 ? { say: `${from}：选最多 2 只力量 5 或更低的，归你`, yes: "控制它们", no: "都不要" } : id === 44 ? { say: `${from}：选一只，这回合不能挡`, yes: "就是它" } : { say: `${from}：选一只，击败它`, yes: "击败它" };
    default: return { say: "", yes: "" };
  }
}
