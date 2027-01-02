import type { Event } from "./engine.ts";
/** 每个动作演多久（毫秒）。画面照这个演，服务器照这个等，电脑和倒计时都等演完才动。 */
export const STEP = { wiz: 250, tower: 300 };
export function last(e: Event): number {
  switch (e.k) {
    case "wiz": return 260 + e.path.length * STEP.wiz + (e.enter ? 1500 : 120) + (e.web ? 350 : 0);
    case "tower": return 420 + e.path.length * STEP.tower + 380 + (e.cov.length || e.hagCov ? 350 : 0) + (e.web ? 350 : 0);
    case "keep": return 1250; case "fill": return 1150; case "spill": return 900; case "cast": return 950; case "play": return 520; case "roll": return 1150; case "turn": return 260; case "hag": case "raven": return 420 + Math.min(6, e.path.length) * 200;
    case "feather": return 450; case "swap": return 1100; case "rise": return e.enter ? 1900 : 800; case "peek": return 1300; case "place": case "fly": return 1000; case "shut": case "open": case "flip": case "hands": case "traded": return 700; case "last": return 1500; case "skip": case "skipped": case "dump": case "take": return 600; case "draw": return 300; case "fizz": case "fold": case "plume": return 450; case "over": return 1200;
  }
}
export type Pace = "slow" | "normal" | "fast";
export const RATE: Record<Pace, number> = { slow: 1.6, normal: 1, fast: .65 };
/** 每一步给多少秒 */
export const LIMIT = { turn: 75, dice: 45, nudge: 30, window: 12, again: 12, ward: 12, free: 30, precise: 15, guess: 30, trade: 30 };
export const OFFLINE_MS = 45_000;
