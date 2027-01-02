import type { Settings } from "./data.ts";
/** 每个阶段停多久，前后端共用。0 是按房间的时限。learn 和 reveal 是演出时间 */
export const PACE = { deal: 3_200, zero: 0, answer: 2_600, teach: 0, reply: 0, learn: 4_200, say: 0, give: 0, reveal: 0, tidy: 60_000, over: 0 } as const;
export type Phase = keyof typeof PACE;
/** 揭晓：先压住一拍，再一份一份打开，最后落到桌上。看过一次以后加快，只有一份礼物时不多压 */
type Seen = { log: readonly { kind: string }[]; gifts: readonly unknown[] };
export const revealOf = (s: Seen) => { const again = s.log.filter(e => e.kind === "gift").length > 1; return { hold: s.gifts.length < 2 ? 600 : again ? 800 : 1_300, each: again ? 950 : 1_250, land: again ? 1_500 : 1_900 }; };
export const revealMs = (s: Seen) => { const r = revealOf(s); return r.hold + s.gifts.length * r.each + r.land; };
/** 学新字：舞台放大多久、整步多久 */
export const learnOf = (s: Pick<Seen, "log">) => s.log.filter(e => e.kind === "teach").length > 2 ? { big: 1_500, all: 2_800 } : { big: 2_600, all: 4_200 };
export const answerOf = (s: Pick<Seen, "log">) => s.log.length > 1 ? { big: 1_300, all: 1_800 } : { big: 2_000, all: 2_600 };
export function paceOf(s: { phase: Phase } & Seen, set: Settings): number | null {
  switch (s.phase) { case "over": return null; case "reveal": return revealMs(s); case "learn": return learnOf(s).all; case "answer": return answerOf(s).all; default: return PACE[s.phase] || (set.clock ? set.clock * 1000 : null); }
}
export const OFFLINE_MS = 45_000;
