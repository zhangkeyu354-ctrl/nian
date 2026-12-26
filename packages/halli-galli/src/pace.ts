import type { Event } from "./engine.ts";

/** 演出和节奏的时长都写在这里，前后端共用，单位毫秒。演出只在铃锁住的时候发生。 */
export const FLIP_MS = 230;
/** 翻牌动画到这一刻牌面才露出来，反应时间从这里算 */
export const REVEAL_MS = 105;
export const DEAL_MS = 1700;
export const HIT_MS = 1550;
export const MISS_MS = 1350;
export const OUT_MS = 900;
export const LAST_MS = 1600;
export const RECYCLE_MS = 1100;
export const OVER_MS = 3000;
/** 谁都没牌可翻，又没人按铃，等这么久再收回重翻 */
export const IDLE_MS = 5000;

export type Pace = "slow" | "normal" | "fast";
/** 两次翻牌之间至少隔多久 */
export const FLIP_GAP: Record<Pace, number> = { slow: 1000, normal: 700, fast: 450 };
/** 自己翻：最多等多久，到点替他翻 */
export const FLIP_WAIT: Record<Pace, number> = { slow: 5000, normal: 3000, fast: 2000 };
/** 自动翻：隔多久一张，每次上下浮动 15% */
export const AUTO_GAP: Record<Pace, number> = { slow: 2200, normal: 1600, fast: 1100 };
/** 自己翻的时候，电脑隔多久翻：从多少到多少 */
export const BOT_FLIP: Record<Pace, readonly [number, number]> = { slow: [1700, 2300], normal: [1150, 1650], fast: [750, 1100] };

export function beatMs(e: Event): number {
  switch (e.k) {
    case "deal": return DEAL_MS;
    case "hit": return HIT_MS;
    case "miss": return MISS_MS;
    case "out": return OUT_MS;
    case "last": return LAST_MS;
    case "recycle": return RECYCLE_MS;
    case "over": return OVER_MS;
    case "flip": return FLIP_MS;
  }
}
/** 几件事接着演一共多久。同时出局几个人只演一次。 */
export const showMs = (events: readonly Event[]) => events.reduce((n, e, i) => n + (e.k === "out" && events[i - 1]?.k === "out" ? 0 : beatMs(e)), 0);
