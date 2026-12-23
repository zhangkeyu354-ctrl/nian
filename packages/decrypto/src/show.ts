/** 截码战的演出时长。网页按它演，服务器按它决定派对房什么时候弹总结算，改时长只改这里。 */
import type { Team } from "./index.ts";
/** 揭晓：先白队后黑队，密码一位一位翻，再看解码、截获 */
export type RevealKey = "d0" | "d1" | "d2" | "decode" | "intercept";
export interface RevealStep { at: number; team: Team; key: RevealKey }
const START = 700, DIGIT = 560, JUDGE = 780, NEXT = 950;
export function revealSteps(intercept: boolean): RevealStep[] {
  const out: RevealStep[] = [];
  let at = START;
  for (const team of [0, 1] as Team[]) {
    for (const key of ["d0", "d1", "d2"] as const) { out.push({ at, team, key }); at += DIGIT; }
    at += JUDGE - DIGIT;
    out.push({ at, team, key: "decode" });
    if (intercept) { at += JUDGE; out.push({ at, team, key: "intercept" }); }
    at += NEXT;
  }
  return out;
}
/** 新一轮的两扇门合上再打开 */
export const DOORS_MS = 1700;
/** 终局演出演完、看一眼，派对房再弹总结算 */
export const FINAL_MS = 7_000;
