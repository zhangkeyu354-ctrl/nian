/** 全桌都掉线过，有人先回来时，这一步至少再留这么久，等后面的人连上。 */
export const RETURN_MS = 25_000;
/** 倒计时本来就够长的不动，只补快到点或已经过点的。 */
export const afterEmpty = (deadline: number, now: number) => Math.max(deadline, now + RETURN_MS);
