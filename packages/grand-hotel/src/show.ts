import type { Fxe } from "./engine.ts";

/** 每件事演多久（毫秒）。网页照这个排演出，服务器照这个让电脑等一等；改时长时两边一起变。 */
const BEAT: Record<string, number> = {
  roll: 1900, guest: 560, die: 440, items: 440, money: 240, vp: 240, emperor: 240, draw: 200, room: 320, occupy: 220, checkin: 640, ball: 520, dance: 1500,
  hire: 620, group: 1150, goal: 1300, celeb: 1300, key: 950, serve: 420, fill: 320, pass: 420, use: 420, punish: 300, bid: 520, bidpass: 420, entrance: 950, demolish: 320, recall: 320, fire: 320,
  order: 1300, stay: 760, mark: 620, star: 420, toll: 380, gear: 460, gift: 520,
};
export const beat = (e: Fxe) => BEAT[e.t] ?? 0;
/** 一次操作的全部演出加起来要多久。 */
export const beatMs = (events: Fxe[]) => { const sum = events.reduce((n, e) => n + beat(e), 0); return sum ? Math.min(5200, sum + 200) : 0; };
