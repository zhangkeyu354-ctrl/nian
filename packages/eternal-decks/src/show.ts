import type { Ev } from "./engine.ts";
/** 每件事演多久（毫秒）。服务器按它等画面演完再让电脑动，网页按它排演出。 */
export const BEAT: Record<string, number> = {
  first: 700, turn: 350, play: 620, river: 620, draw: 320, wake: 2600, clear: 620, field: 900, close: 800, camp: 800, puzzle: 1500, hurt: 1000, hp: 500, key: 1700, star: 1500, jewel: 1100, craft: 900, ability: 900, swap: 800, give: 800, drain: 800, take: 700,
  prize: 700, heart: 700, reveal: 900, tasks: 800, discs: 700, task: 1200, newtask: 600, mill: 420, kappa: 700, wreck: 500, steal: 900, attack: 1200, gkplay: 900, gkmiss: 600, gkcard: 800, shuffle: 1100, medusa: 700, kraken: 500, brew: 1000, board: 800, keybonus: 600, keyrare: 700, dragon: 3200, disc: 500, cat: 2600, catgem: 1300, keep: 800, golemgem: 900, lend: 600, win: 600, lose: 600,
};
export const beatOf = (e: Ev) => BEAT[e.t] ?? 400;
/** 连着抽的牌叠着演，不用一张张等 */
export const beatMs = (l: Ev[]) => l.reduce((a, e, i) => a + (e.t === "draw" && l[i + 1]?.t === "draw" ? 130 : beatOf(e)), 0);
