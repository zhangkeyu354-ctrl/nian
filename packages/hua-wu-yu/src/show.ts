/** 画物语的演出时长。网页按它演，服务器按它把倒计时往后推，改时长只改这里。 */
import type { HWRound } from "./index.ts";

/** 图收齐后洗乱、摊开、逐张翻面 */
export const openMs = (cards: number) => 900 + cards * 130 + 500;

export interface RevealPlan {
  /** 选票一张张飞到图上 */
  votesAt: number; voteGap: number;
  /** 逐张亮出混进来的图是谁的；order 是图的位置，票少的在前 */
  ownersAt: number; ownerGap: number; order: number[];
  /** 说书人的图（派对玩法：得票最多的图）亮起 */
  storyAt: number;
  /** 分数飞向各人 */
  scoreAt: number;
  end: number;
}
/** 说书人的图在第几张；派对玩法取得票最多的一张 */
export function starSlot(l: Pick<HWRound, "kind" | "table" | "votes" | "storyteller">) {
  if (l.kind !== "party") return l.table.findIndex((t) => t.owner === l.storyteller);
  const c = l.table.map((_, k) => l.votes.filter((x) => x === k).length);
  return c.indexOf(Math.max(...c));
}
export function revealPlan(l: HWRound): RevealPlan {
  if (l.kind === "void") return { votesAt: 0, voteGap: 0, ownersAt: 0, ownerGap: 0, order: [], storyAt: 0, scoreAt: 0, end: 900 };
  const all = [...l.votes, ...(l.votes2 ?? [])], cast = all.filter((x) => x !== null).length, star = starSlot(l);
  const count = l.table.map((_, k) => all.filter((x) => x === k).length);
  const order = l.table.map((_, k) => k).filter((k) => k !== star).sort((a, b) => count[a] - count[b] || a - b);
  const votesAt = 650, voteGap = Math.min(190, 1700 / Math.max(1, cast));
  const ownersAt = votesAt + cast * voteGap + 550, ownerGap = Math.min(430, 2200 / Math.max(1, order.length));
  const storyAt = ownersAt + order.length * ownerGap + 650, scoreAt = storyAt + 1500;
  return { votesAt, voteGap, ownersAt, ownerGap, order, storyAt, scoreAt, end: scoreAt + 1200 };
}
/** 最后领奖台演完、看一眼，派对房再弹总结算 */
export const FINAL_MS = 6500;
