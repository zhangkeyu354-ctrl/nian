import type { NMEvent } from "../../six-nimmt/src/index.ts";

/** 牛头王每一步演出占多久（毫秒）。界面照着演，服务器照着推迟倒计时和人机，两边只改这里。 */
export const NM_SHOW = {
  /** 扣着的牌飞上桌、逐张翻开：固定部分 + 每张 */
  reveal: 900, revealEach: 130,
  place: 640,
  /** 放成第 6 张时，那张牌先落进第 6 格 */
  sixth: 620,
  charge: 1750,
  mark: 420,
  special: 700,
  tail: 200,
} as const;

/** 人多时整体快一点 */
export const nmPace = (players: number) => (players > 6 ? 0.8 : 1);

/** 这一批事件一共要演多久 */
export function nmShowTime(events: NMEvent[], players: number): number {
  let ms = 0;
  for (const e of events) {
    if (e.t === "REVEAL") ms += NM_SHOW.reveal + e.plays.length * NM_SHOW.revealEach;
    else if (e.t === "PLACE") ms += NM_SHOW.place;
    else if (e.t === "TAKE") ms += NM_SHOW.charge + (e.why === "full" ? NM_SHOW.sixth : 0);
    else if (e.t === "MARK") ms += NM_SHOW.mark;
    else if (e.t === "SPECIAL") ms += NM_SHOW.special;
  }
  return ms ? Math.round(ms * nmPace(players)) + NM_SHOW.tail : 0;
}
