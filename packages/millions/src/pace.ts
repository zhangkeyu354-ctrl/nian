/** 每个阶段停多久，前后端共用。0 是等人点，没有时限。talk 按房间设置。 */
export const PACE = { target: 2_600, choose: 30_000, line: 2_600, say: 20_000, talk: 120_000, vote: 12_000, close: 1_500, name: 20_000, steal: 20_000, call: 2_500, split: 4_200, tally: 15_000, over: 0 } as const;
/** 亮身份这一步按发生了什么停：没人来就快点过，有戏就演完。show 是满屏演出占多久，演完钱才飞 */
export const CALL = { none: 1_300, act: 3_900, alone: 3_900, clash: 3_900, named: 3_700 } as const, SHOW = { none: 0, act: 2_300, alone: 2_300, clash: 2_600, named: 2_300 } as const;
export const paceOf = (s: { phase: Phase; call?: { kind: keyof typeof CALL } | null }): number => s.phase === "call" && s.call ? CALL[s.call.kind] : PACE[s.phase];
export type Phase = keyof typeof PACE;
export const OFFLINE_MS = 45_000;
