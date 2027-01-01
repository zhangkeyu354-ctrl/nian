/** 每个阶段停多久，前后端共用。0 是等人点，没有时限。talk 按房间设置。 */
export const PACE = { target: 2_600, choose: 30_000, line: 2_600, say: 20_000, talk: 120_000, vote: 12_000, close: 1_500, name: 20_000, steal: 20_000, call: 2_500, split: 3_200, tally: 15_000, over: 0 } as const;
export type Phase = keyof typeof PACE;
export const OFFLINE_MS = 45_000;
