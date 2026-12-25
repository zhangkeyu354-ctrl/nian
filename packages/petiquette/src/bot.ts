import { DECK, popular, taken, type Move, type Rng, type View } from "./engine.ts";
import { harmony } from "./pattern.ts";

/** 电脑只看得见题面，按「看起来多顺眼」挑，前几名里带点随机，跟真人一样有时对得上有时对不上。 */
export function choose(line: (number | null)[], r: Rng): number {
  const all = Array.from({ length: DECK }, (_, c) => c).filter(c => !taken(line, c)).map(c => [c, harmony(line, c)] as const).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 6);
  const w = all.map(x => Math.exp((x[1] - all[0][1]) / 2.6)), sum = w.reduce((a, b) => a + b, 0); let t = r(10_000) / 10_000 * sum;
  for (let i = 0; i < all.length; i++) { t -= w[i]; if (t < 0) return all[i][0]; } return all[0][0];
}
/** 电脑该做的下一步；没有就返回 null */
export function botMove(v: View, seat: number, r: Rng): Move | null {
  if (v.phase === "think" && !v.done[seat] || v.phase === "lead" && seat === v.lead) return { type: "PICK", card: choose(v.line, r) };
  if (v.phase === "team" && seat !== v.lead) {
    if (v.ideas[seat] === null) return { type: "IDEA", card: choose(v.line, r) };
    // 拿笔的是电脑：等每个人都提了建议，再交票数最多的
    if (seat === v.pen && v.ideas.every((c, i) => i === v.lead || c !== null)) return { type: "PICK", card: popular(v)! };
  }
  return v.phase === "show" && !v.ready[seat] ? { type: "NEXT" } : null;
}
