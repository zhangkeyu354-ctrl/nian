/** 双胞胎的演出时长。网页按它演，服务器按它定揭晓倒计时，改时长只改这里。 */
import type { TWEntry } from "./index.ts";

/** 从第 i 条起，这一步要亮到第几条：没人撞上的同类一起亮，撞上的一组一组亮 */
export function stepEnd(entries: Pick<TWEntry, "kind" | "points">[], i: number) {
  if (i >= entries.length || entries[i].points) return Math.min(i + 1, entries.length);
  let j = i + 1;
  while (j < entries.length && !entries[j].points && entries[j].kind === entries[i].kind) j++;
  return j;
}
/** 已经亮了 shown 条，最近一步是从第几条开始的 */
export function stepStart(entries: Pick<TWEntry, "kind" | "points">[], shown: number) {
  let a = 0;
  while (a < shown) { const b = stepEnd(entries, a); if (b >= shown) break; a = b; }
  return a;
}
/** 一共分几步亮完 */
export function stepCount(entries: Pick<TWEntry, "kind" | "points">[]) {
  let n = 0;
  for (let a = 0; a < entries.length; a = stepEnd(entries, a)) n++;
  return n;
}
/** 收图、关灯 */
export const OPEN_MS = 1700;
/** 独一份的那些：第 k 张什么时候亮 */
export const soloAt = (k: number, n: number) => 250 + k * Math.min(240, 3200 / Math.max(1, n));
/** 撞上的一组：两张图碰到一起、第 k 个人亮出来、盖上分数 */
export const MEET_MS = 620;
export const whoAt = (k: number) => MEET_MS + 260 + k * 300;
export const stampAt = (seats: number) => whoAt(seats) + 120;
/** 亮到 shown 条以后停多久再往下 */
export function holdMs(entries: Pick<TWEntry, "kind" | "points" | "seats">[], shown: number) {
  if (!shown) return OPEN_MS;
  const a = stepStart(entries, shown), n = shown - a;
  if (entries[a].points) return stampAt(entries[a].seats.length) + 3000;
  // 未撞上的图片是整批展示（每组两张）；最后一组翻完后才开始留阅读/讨论时间。
  // 多图多留一些时间，但最多八秒，房主仍可随时提前下一组。
  const readingMs = Math.min(8000, 4000 + (n - 1) * 150);
  return soloAt(n - 1, n) + 360 + readingMs;
}
/** 颁奖演完、看一眼，派对房再弹总结算 */
export const FINAL_MS = 7000;
