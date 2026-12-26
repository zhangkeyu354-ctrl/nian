import type { Mode } from "./data.ts";
import { judge, type Tops } from "./judge.ts";

export const LEVELS = {
  slow: { name: "慢半拍", react: [1100, 2000], miss: .15, slip: .025 },
  normal: { name: "普通", react: [750, 1350], miss: .07, slip: .015 },
  quick: { name: "眼疾手快", react: [520, 900], miss: .03, slip: .008 },
} as const;
export type Level = keyof typeof LEVELS;

/** 差一点就成立，电脑容易看花眼的局面 */
export function nearly(mode: Mode, tops: Tops): boolean {
  const v = judge(mode, tops); if (v.ok) return false;
  if (v.why.code === "counts") return Object.values(v.why.counts).some(n => n === 4 || n === 6);
  if (v.why.code === "hates") return true;
  if (mode === "junior") return tops.some((a, i) => a?.kind === "clown" && tops.some((b, j) => j > i && b?.kind === "clown" && a.color === b.color));
  return false;
}
/** 牌面露出以后隔多少毫秒按铃；不按就是 null。random 返回 0 到 1 */
export function reaction(mode: Mode, tops: Tops, level: Level, random: () => number): number | null {
  const { react: [from, to], miss, slip } = LEVELS[level], ok = judge(mode, tops).ok;
  if (ok ? random() < miss : random() >= slip * (nearly(mode, tops) ? 3 : .5)) return null;
  return from + (to - from) * random();
}
