import type { Ev } from "./engine.ts";
/** 每件事演多久（毫秒）。服务器按它等画面演完再让电脑动，网页按它排演出。 */
export const BEAT: Record<string, number> = {
  round: 900, gift: 600, traffic: 850, alarm: 1100, quiet: 1300, roll: 900, antic: 700, ready: 250, coffee: 450, place: 520, train: 650, calm: 800, dead: 700, axis: 1000, wind: 750, speed: 950, brake: 900, fly: 1000, radio: 850, static: 450, idle: 300, switch: 600, fuel: 700,
  fog: 650, bump: 800, black: 900, pass: 350, again: 500, picked: 650, flip: 600, swap: 800, offer: 300, offerback: 250, timeout: 900, drop: 1100, win: 1200, lose: 1400,
};
export const beatOf = (e: Ev) => BEAT[e.t] ?? 350;
export const beatMs = (l: Ev[]) => l.reduce((a, e) => a + beatOf(e), 0);
