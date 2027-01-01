import type { Auto } from "./engine.ts";
/** 自己会往下走的环节停多久（毫秒）。画面照这个演，服务器照这个等。 */
export const BEAT: Record<Exclude<Auto, null>, number> = { show: 1500, flip: 2200, pair: 3000, pass: 750, hammer: 1900, sold: 3400, reveal: 5200, stop: 3000 };
export type Pace = "slow" | "normal" | "fast";
/** 每一步给多少秒 */
export const LIMIT = { play: 60, pair: 25, price: 40, once: 30, fixed: 20, sealed: 40, /** 公开拍卖还没人出价 */ open: 16, /** 有人出价后，多久没人加就落槌 */ hammer: 8, ghost: 15, season: 45 } as const;
export const RATE: Record<Pace, number> = { slow: 1.75, normal: 1, fast: .65 };
/** 断线满这么久、且还有真人在桌上，才由电脑代打；回来就停。 */
export const OFFLINE_MS = 45_000;
