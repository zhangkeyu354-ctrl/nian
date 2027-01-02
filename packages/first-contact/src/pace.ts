import type { Settings } from "./data.ts";
/** 每个阶段停多久，前后端共用。0 是按房间的时限。learn 和 reveal 是演出时间 */
export const PACE = { deal: 3_200, zero: 0, answer: 2_600, teach: 0, reply: 0, learn: 4_200, say: 0, give: 0, reveal: 0, tidy: 60_000, over: 0 } as const;
export type Phase = keyof typeof PACE;
/** 揭晓：先压住一拍，再一份一份打开，最后落到桌上 */
export const REVEAL = { hold: 1_300, each: 1_250, land: 1_900 } as const;
export const revealMs = (gifts: number) => REVEAL.hold + gifts * REVEAL.each + REVEAL.land;
export function paceOf(s: { phase: Phase; gifts: readonly unknown[] }, set: Settings): number | null {
  if (s.phase === "over") return null; if (s.phase === "reveal") return revealMs(s.gifts.length);
  return PACE[s.phase] || (set.clock ? set.clock * 1000 : null);
}
export const OFFLINE_MS = 45_000;
