/** JinxO 的演出时长。网页按它演，服务器按它决定派对房什么时候弹总结算，改时长只改这里。 */
export type CallOutcome = "none" | "jinx" | "many";
/** 喊完一个答案的演出：mark 是盖章、划掉的那一刻，end 是演完 */
export const CALL_SHOW: Record<CallOutcome, { mark: number; end: number }> = {
  none: { mark: 1250, end: 2150 },
  many: { mark: 650, end: 1900 },
  jinx: { mark: 780, end: 2600 },
};
/** 第三轮的成绩先停在桌上让大家看，到点自动进总结算（可以提前点） */
export const LAST_ROUND_MS = 10_000;
/** 领奖台演完、看一眼，派对房再弹总结算 */
export const PODIUM_MS = 5_500;
export const finishMs = (last: CallOutcome | undefined) => (last ? CALL_SHOW[last].end : 0) + LAST_ROUND_MS + PODIUM_MS;
