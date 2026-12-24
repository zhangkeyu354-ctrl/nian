import type { PublicAction } from "./index.ts";
/** 汽水走私犯的演出：把公开记录切成一段段，网页照着演，服务器照着推迟倒计时和派对房总结算。改时长只改这里。 */
export type Beat = {
  kind: "bribe" | "inspect" | "arrest" | "walk";
  actions: PublicAction[];
};

/** 收贿赂：瓶盖递过去 → 箱子依次打开 → 宣布 */
export const BRIBE = { open: 1000, each: 380, verdict: 550, hold: 1500 };
/** 开一个箱子：扫描 → 打开 */
export const INSPECT = { open: 950, end: 2700 };
/** 抓人：喊停 → 箱子依次打开 → 盖章 */
export const ARREST = { open: 800, each: 750, verdict: 750, hold: 2100 };
/** 过关：没被抓的人依次开箱领瓶盖 */
export const WALK = { start: 700, each: 950, many: 620, end: 1000 };
/** 终局名次看一会儿，派对房再弹总结算 */
export const FINAL_MS = 8000;

export function beatsOf(actions: readonly PublicAction[]): Beat[] {
  const out: Beat[] = [];
  const bribed = actions.filter((a) => a.type === "ACCEPT");
  actions.forEach((a, i) => {
    if (a.type === "INSPECT" || a.type === "DOG_REVEAL") out.push({ kind: "inspect", actions: [a] });
    else if (a.type === "CONFISCATE" || a.type === "WRONGFUL") out.push({ kind: "arrest", actions: [a] });
    else if (a.type === "ACCEPT" || a.type === "RELEASE") {
      const paid = a.type === "RELEASE" && actions[i - 1]?.type === "ACCEPT" && actions[i - 1].target === a.target;
      const last = out.at(-1);
      // 全收全放：一口气收好几份，并成一段走过去
      if (bribed.length > 1 || (a.type === "RELEASE" && !paid)) {
        if (last?.kind === "walk") last.actions.push(a);
        else out.push({ kind: "walk", actions: [a] });
      } else if (paid) last!.actions.push(a);
      else out.push({ kind: "bribe", actions: [a] });
    }
  });
  return out;
}
/** 过关这一段里，第 i 个人从第几毫秒开始开箱 */
export const walkStep = (people: number) => (people > 4 ? WALK.many : WALK.each);
export function beatMs(b: Beat): number {
  const boxes = b.actions.find((a) => a.type !== "ACCEPT")?.bottles?.length ?? 2;
  if (b.kind === "inspect") return INSPECT.end;
  if (b.kind === "walk") {
    const people = b.actions.filter((a) => a.type === "RELEASE").length;
    return WALK.start + people * walkStep(people) + WALK.end;
  }
  const t = b.kind === "bribe" ? BRIBE : ARREST;
  return t.open + (boxes - 1) * t.each + t.verdict + t.hold;
}
export const showMs = (actions: readonly PublicAction[]) =>
  beatsOf(actions).reduce((sum, b) => sum + beatMs(b), 0);
