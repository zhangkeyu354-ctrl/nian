import type { Beat } from "./engine.ts";
/** 每件事演多久（毫秒）。画面照这个演，服务器照这个等，两边对得上。 */
export const BEAT = { deal: 1100, turn: 260, draw: 620, back: 460, place: 480, bite: 820, shift: 760, swap: 860, guess: 1500, trade: 1150, pair: 1250, again: 900, skip: 200, refill: 640, crown: 2600, tie: 1500, win: 700 } as const;
export const beatMs = (b: Beat): number => BEAT[b.t];
