import { CHALLENGES, SPECIALISTS, TOOLS, type ChallengeId, type SpecialistId } from "../../../../packages/the-gang/src/data.ts";
import type { View } from "../../../../packages/the-gang/src/engine.ts";
import { catOf, CATS, rankText } from "../../../../packages/the-gang/src/poker.ts";

/** 电脑的名字去掉「电脑·」，牌桌上只留一个好认的名字 */
export const short = (n: string) => Array.from(n.replace(/^电脑·/, "")).slice(0, 6).join("");
export const join = (x: string[], most = 3) => x.length <= most ? x.join("、") : `${x.slice(0, most).join("、")}等 ${x.length} 人`;
type Note = { icon: string; title: string; text: string };
/** 桌上发生的每件事，写成一句谁都看得懂的话 */
export function note(x: View["news"][number], name: (i: number) => string, me: number): Note | null {
  switch (x.k) {
    case "cat": return { icon: "s2", title: SPECIALISTS[2].name, text: `${name(x.seat)}说：我现在是${CATS[x.cat]}` };
    case "faces": return { icon: "s3", title: SPECIALISTS[3].name, text: "每个人报了手里有几张 J、Q、K，数字写在头像旁边" };
    case "sums": return { icon: "s8", title: SPECIALISTS[8].name, text: "每个人报了手牌的点数和，数字写在头像旁边" };
    case "count": return { icon: "s4", title: SPECIALISTS[4].name, text: `${name(x.seat)}手里有 ${x.count} 张 ${rankText(x.v)}` };
    case "muscle": return { icon: "s10", title: SPECIALISTS[10].name, text: `${name(x.seat)}会压过所有同牌型的人` };
    case "swap": return { icon: "s" + x.id, title: SPECIALISTS[x.id].name, text: `${name(x.seat)}换掉了一张手牌` };
    case "saw": return { icon: "s1", title: SPECIALISTS[1].name, text: x.to === me ? `你看到了${name(x.seat)}的一张手牌，别说出来` : `${name(x.to)}看过${name(x.seat)}的一张手牌` };
    case "redraw": return { icon: "h" + x.id, title: CHALLENGES[x.id].name, text: `${name(x.seat)}扔掉手牌，重新抽了 ${x.count} 张` };
    case "night": return { icon: "t-night", title: TOOLS.night.name, text: `${name(x.seat)}翻开了一张手牌` };
    case "tool": return { icon: "t-" + x.id, title: TOOLS[x.id].name, text: x.id === "bar" ? "这一场得手，一次开两座金库" : x.id === "jam" ? "这一场失手也不响警报" : `${name(x.seat)}用掉了${TOOLS[x.id].name}` };
    case "pass": return { icon: "s6", title: SPECIALISTS[6].name, text: "每个人都往左手边传了一张牌" };
    case "mix": return { icon: "s9", title: SPECIALISTS[9].name, text: "手牌全部混在一起，重新发过了" };
    case "joker": return { icon: "s9", title: "小丑", text: x.board ? "翻到小丑，这一格叠了两张，用哪张都行" : `${name(x.seat)}抽到小丑，换一张牌` };
    case "swapped": return { icon: "s7", title: "投票换牌", text: `换掉了第 ${x.at.map(i => i + 1).join("、")} 张` };
    case "guess": return { icon: x.what === "rank" ? "h4" : "h9", title: x.right ? "猜对了" : "猜错了", text: `大家猜的是${x.what === "rank" ? rankText(x.v) : CATS[x.v]}` };
  }
}
/** 没排对的原因，一句话说清是谁和谁 */
export function whyLost(v: View, name: (i: number) => string): string {
  const star = (i: number) => v.chips[4].find(c => c.hold === i)?.star ?? 0, w = v.wrong[0]; if (w === undefined) return v.missed ? "顺序都对，可是猜错了" : "";
  const over = v.order.filter(i => star(i) < star(w) && v.keys[i]! > v.keys[w]!).sort((a, b) => v.keys[b]! - v.keys[a]!)[0]; if (over === undefined) return "";
  const same = catOf(v.keys[over]!) === catOf(v.keys[w]!);
  return `${name(w)}拿了 ${star(w)} 星，可是只拿 ${star(over)} 星的${name(over)}牌更大${same ? `，都是${CATS[catOf(v.keys[w]!)]}，输在点数` : ""}`;
}
export const tagOf = (k: "h" | "s", id: number) => k === "h" ? CHALLENGES[id as ChallengeId] : SPECIALISTS[id as SpecialistId];
