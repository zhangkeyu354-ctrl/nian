/** 一轮开始时，看局面估计落地的把握。先算十几个数，再过一个很小的网络；权重是拿模拟对局训练出来的 */
import { end, FUEL, has, LAST, noGear, sc, type State } from "./engine.ts";
import NET from "./sense.json" with { type: "json" };
export function facts(s: State): number[] {
  const S = sc(s), left = LAST - s.alt, turns = Math.max(1, left), far = end(s) - s.pos, all = left + 1, ahead = s.planes.slice(s.pos).reduce((a, b) => a + b, 0), gear = noGear(s) ? 0 : s.gear.filter(x => !x).length, flap = s.flaps.filter(x => !x).length, ice = has(S, "ice") ? 4 - s.brake : 0, brake = has(S, "ice") ? 0 : 3 - s.brake, interns = s.interns.filter(Boolean).length, tilt = S.track[s.pos]?.[2], dice = S.track.slice(s.pos + 1).reduce((a, c) => a + (c[1] ?? 0), 0), bends = S.track.slice(s.pos).filter(c => c[2]).length;
  const todo = ahead + gear + flap + brake + ice * 2 + interns, off = tilt ? Math.min(...tilt.map(t => Math.abs(t - s.axis))) : 0;
  return [left / 6, far / 7, far > 2 * left ? 1 : 0, far / turns / 2, far < left ? (left - far) / 6 : 0, ahead / 8, s.planes[s.pos] / 3, (s.planes[s.pos + 1] ?? 0) / 3, gear / 3, flap / 4, brake / 3, ice / 4, interns / 6, todo / all / 4, todo / 16, Math.abs(s.axis) / 2, off / 2, bends / 4, dice / 6, s.coffee / 3, s.rerolls / 3, has(S, "kerosene") || has(S, "leak") ? s.fuel / all / 6 : 1, s.fuel / FUEL, has(S, "leak") ? 1 : 0, has(S, "wind") ? 1 : 0, has(S, "wind") ? (Math.min(s.wind, 20 - s.wind)) / 10 : 0, s.alarms.filter(a => a.s === "on").length / 3, S.pick / 3];
}
type Net = { w1: number[][]; b1: number[]; w2: number[]; b2: number };
export function chance(s: State): number {
  const n = NET as unknown as Net | null, x = facts(s); if (x[2]) return 0; if (!n?.w1?.length) { const need = x[14] * 16 / ((LAST - s.alt + 1) * 4); return 1 / (1 + Math.exp(3 * need + 2 * Math.abs(x[3] - .5) + 1.2 * x[15] + 2 * x[16] - .5 * x[19] - 2)); }
  let o = n.b2; for (let i = 0; i < n.b1.length; i++) { let h = n.b1[i]; const w = n.w1[i]; for (let j = 0; j < x.length; j++) h += w[j] * x[j]; if (h > 0) o += h * n.w2[i]; } return 1 / (1 + Math.exp(-o));
}
