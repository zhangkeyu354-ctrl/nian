/** 每个阶段停多久，前后端共用。0 是等人点，没有时限。 */
export const PACE = {
  memo: 30_000, act: 45_000, swap: 1_500, look: 8_000, claim: 1_100, poll: 15_000, said: 420,
  reveal: 2_700, pick: 20_000, fx: 1_900, guess: 20_000, peek: 15_000, show: 5_000, told: 2_600, fine: 1_300, over: 0,
} as const;
export type Phase = keyof typeof PACE;
/** 这些要等人想，房主选“不限时”就一直等 */
export const THINK: Phase[] = ["memo", "act", "look", "poll", "pick", "guess", "peek"];
export const OFFLINE_MS = 45_000;
