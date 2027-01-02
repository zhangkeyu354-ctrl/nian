import { COLOR_NAME, ITEMS, WORDS, type Color } from "../../../../packages/first-contact/src/data.ts";
import type { Sign, View } from "../../../../packages/first-contact/src/engine.ts";
export const item = (v: View, cell: number) => ITEMS[v.items[cell]].name;
export const list = (a: string[]) => a.length < 2 ? a.join("") : a.slice(0, -1).join("、") + "和" + a.at(-1);
export const color = (v: View, p: number): Color => { const r = v.roles[p]; return r.side === "alien" ? r.color : "r"; };
export const alien = (v: View, p: number) => p === v.me ? "你" : v.coop ? "外星人" : COLOR_NAME[color(v, p)];
/** 这个星文在我这里是什么意思：外星人看得懂，地球人照自己的笔记，没记过就是不知道 */
export function meaning(v: View, s: Sign): string | null {
  const w = v.tongue ? [v.tongue.indexOf(s.glyph)] : v.mine ? v.mine.flatMap((g, i) => g.includes(s.glyph) ? [i] : []) : [];
  return w.length ? (s.not ? "不是" : "") + w.slice(0, 2).map(i => WORDS[i]).join("／") + (w.length > 1 ? "？" : "") : null;
}
