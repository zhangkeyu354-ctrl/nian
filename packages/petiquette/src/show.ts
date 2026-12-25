import type { Mode, State } from "./engine.ts";
/** 演出的时间点（毫秒），网页和服务器共用：倒计时等演完才开始走。 */
export const DEAL = { fly: 340, gap: 170, flip: 420, hold: 500 } as const;
export const dealMs = 6 * DEAL.gap + DEAL.fly + 6 * 150 + DEAL.flip + DEAL.hold;
/** 亮牌：盖着的牌排好 → 一起翻 → 一组一组连起来 → 发徽章 */
export const REVEAL = { gather: 900, flip: 700, look: 700, group: 1000, coins: 900 } as const;
export const revealMs = (s: Pick<State, "log">, mode: Mode) => { const last = s.log.at(-1); if (!last) return 0; const groups = mode === "coop" ? 1 : new Set(last.picks.filter((c, i) => c !== null && last.gains[i] > 0)).size; return REVEAL.gather + REVEAL.flip + REVEAL.look + Math.max(1, groups) * REVEAL.group + REVEAL.coins; };
export const showMs = (s: State) => s.phase === "think" || s.phase === "lead" ? dealMs : s.phase === "show" ? revealMs(s, s.mode) : 0;
