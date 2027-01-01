import { label, NAME, power, rank, type Play } from "../../../../packages/guandan/src/cards.ts";
import type { Mode } from "../../../../packages/guandan/src/engine.ts";
export const short = (name: string) => name.replace(/^电脑·/, "");
export const PLACE = ["头游", "二游", "三游", "四游", "五游", "末游"];
export const place = (i: number, n: number) => i === n - 1 ? "末游" : PLACE[i];
export const lvl = (n: number) => label(n);
/** 念出来的话 */
export function say(p: Play, decks: number): string {
  const r = (i: number) => label(rank(p.face[i])), n = p.cards.length;
  switch (p.k) {
    case "one": return rank(p.face[0]) > 14 ? r(0) : `单${r(0)}`; case "two": return rank(p.face[0]) > 14 ? `对${r(0)}` : `对${r(0)}`; case "three": return `三个${r(0)}`; case "full": return `三个${r(0)}带对${r(3)}`;
    case "run": return `顺子 ${r(0)} 到 ${r(4)}`; case "tube": return `三连对 ${r(0)}${r(2)}${r(4)}`; case "plate": return `钢板 ${r(0)}${r(3)}`; case "flush": return `同花顺 ${r(0)} 到 ${r(4)}`; case "bomb": return `${"零一二三四五六七八九十"[n] ?? n}个${r(0)}`; case "kings": return n === decks * 2 ? "天王炸" : "四大天王";
  }
}
/** 演出时盖的大字；普通牌不盖 */
export const stamp = (p: Play, decks: number) => { const f = power(p, decks); return p.k === "kings" ? "天王炸" : p.k === "flush" ? "同花顺" : f >= 8 ? "超级炸弹" : f ? `${"零一二三四五六七八九十"[p.cards.length]}炸` : p.k === "plate" ? "钢板" : p.k === "tube" ? "三连对" : p.k === "run" ? "顺子" : ""; };
export { NAME };
export const MODES: { k: Mode; name: string; text: string }[] = [
  { k: "up", name: "升级赛", text: "四个人，两副牌，对家是搭档。从 2 打到 A，先过 A 的一队赢" },
  { k: "turn", name: "团团转", text: "四个人各算各的分。每副翻一张明牌，抓到同一张的两个人临时搭档" },
  { k: "six", name: "六人局", text: "三副牌，隔一个是队友，三个打三个" },
];
