import { REVEAL_MS } from "./pace.ts";

/** 时间都用服务器同一个只增不减的钟，单位毫秒。规矩见 docs/halli-galli/最终方案.md 第 3 节。 */
export function medianRtt(history: readonly number[]) {
  const samples = history.filter(n => Number.isFinite(n) && n >= 0).slice(-5).sort((a, b) => a - b), i = samples.length >> 1;
  if (!samples.length) return 0;
  return Math.min(350, samples.length % 2 ? samples[i] : (samples[i - 1] + samples[i]) / 2);
}
export type Frame = { board: number; sentAt: number; valid: boolean };
export type Press = { seat: number; board: number; arrived: number; react: number; rtt: number };
/** 牌面露出后这么久之内，铃仍然可以算在上一个局面上 */
export const GRACE_MS = 60;
/** 手机报的反应时间最多比服务器估的快这么多：翻牌露脸 105 毫秒，加 55 毫秒给网络抖动和画面延迟。乱报也就占这 55 毫秒便宜 */
export const TRUST_MS = REVEAL_MS + 55;
/** 抢铃窗口从收到第一个铃起最多开多久 */
export const WINDOW_MS = 300;
const SLACK_MS = 45;

/** 这个铃算在哪个局面上、有多快。返回 undefined 就是忽略。中间结算过，previous 就不要传。 */
export function adjudicate(p: Press, current: Frame, previous?: Frame) {
  const rtt = medianRtt([p.rtt]), reported = Number.isFinite(p.react) && p.react > 0, prior = previous?.board === current.board - 1 ? previous : undefined, age = p.arrived - current.sentAt;
  if (age < 0) return;
  let frame = current;
  if (p.board !== current.board) {
    if (!prior || p.board !== prior.board || age >= rtt + REVEAL_MS + GRACE_MS) return;
    frame = prior;
  } else if (!current.valid && prior?.valid && reported && p.react < 150) frame = prior;
  const estimate = p.arrived - frame.sentAt - rtt;
  return { ...frame, seat: p.seat, arrived: p.arrived, fair: Math.max(0, estimate - TRUST_MS, reported ? p.react : estimate) };
}
export type Candidate = NonNullable<ReturnType<typeof adjudicate>>;

/** 只传按对的铃，按到达先后排。online 是在线真人的来回延迟。 */
export function race(first: Candidate, rest: readonly Candidate[], online: ReadonlyMap<number, number>) {
  const winner = rest.reduce((a, b) => (b.board < a.board || b.board === a.board && b.fair < a.fair ? b : a), first);
  const others = [...online].filter(([seat]) => seat !== winner.seat).map(([, rtt]) => medianRtt([rtt]));
  const deadline = others.length ? Math.min(first.arrived + WINDOW_MS, winner.sentAt + REVEAL_MS + winner.fair + Math.max(...others) + SLACK_MS) : first.arrived;
  return { winner, deadline: Math.max(first.arrived, deadline) };
}
