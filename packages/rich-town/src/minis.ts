// 小游戏里和画面无关的部分：电脑的成绩、古墓第几步塌、服务器收成绩时的核对。网页和服务器都用。
import type { MiniId } from "./content.ts";
const R = Math.random, ri = (a: number, b: number) => a + Math.floor(R() * (b - a + 1)), g = () => (R() + R() + R()) / 3;
/** 电脑玩一局大概能拿多少，和真人用同一把尺子。 */
export const botMini: Record<MiniId, () => number> = {
  color: () => -(400 + g() * 420 + (R() < 0.25 ? 300 : 0)), draw: () => (R() < 0.13 ? -9999 : -(250 + g() * 260)), clock: () => -Math.round(60 + R() * R() * 1500), odd: () => -(3200 + g() * 6500), order: () => -(6800 + g() * 6600),
  count: () => -Math.floor(R() * R() * 8) - 0.05 - R() / 10, lights: () => ri(3, 8) + R() / 10, stack: () => ri(6, 17) + R() / 10, stopgo: () => Math.round(18 + g() * 44), unique: () => ri(1, 6), boxes: () => ri(0, 3), tomb: () => ri(2, 6),
  coins: () => ri(9, 26), mole: () => ri(8, 21), balloon: () => [0, 1, 2].reduce((n) => { const want = ri(5, 13); return n + (want < 5 + Math.floor((R() + R()) * 8) ? want : 0); }, 0), dodge: () => Math.round((7 + g() * 18) * 10) / 10, pairs: () => -(13000 + g() * 17000), needle: () => Math.round(110 + g() * 170), gun: () => ri(7, 21), shade: () => ri(7, 16), wire: () => ri(5, 15), gone: () => [0, 1, 2].reduce((n) => n + (R() < 0.78 ? ri(5, 9) : 0), 0), code: () => ri(4, 8),
  betray: () => ri(10, 30), minor: () => ri(0, 5), pass: () => 0, kick: () => ri(0, 3), rps: () => ri(0, 2), sealed: () => ri(0, 9) * 5, chest: () => (R() < 0.42 ? 0 : ri(5, 17)), liar: () => ri(1, 3), curl: () => -Math.round(8 + g() * 100), tug: () => ri(-90, 90),
};
export const tombFall = (seed: number) => { let x = seed; for (let i = 1; i < 9; i++) { x = (x * 48271) % 2147483647; if (i > 1 && x / 2147483647 < 0.1 + i * 0.05) return i; } return 9; };
/** 每款游戏能拿到的最好和最差成绩、按成绩算至少要花多少毫秒。只有自己玩自己的几款要核对。 */
const LIMIT: Partial<Record<MiniId, { best: number; worst: number; ms?: (v: number) => number }>> = {
  color: { best: -120, worst: -3000 }, draw: { best: -110, worst: -9999 }, clock: { best: 0, worst: -7000, ms: () => 1000 }, odd: { best: -900, worst: -60000, ms: (v) => Math.max(0, -v - 30000) }, order: { best: -2200, worst: -60000, ms: (v) => Math.max(0, -v - 30000) }, count: { best: 0, worst: -30, ms: () => 4500 },
  lights: { best: 10, worst: 0, ms: (v) => v * 500 }, stack: { best: 80, worst: 0, ms: (v) => v * 150 }, stopgo: { best: 150, worst: 0, ms: () => 13500 }, coins: { best: 60, worst: 0, ms: () => 13500 }, mole: { best: 50, worst: 0, ms: () => 13500 }, balloon: { best: 60, worst: 0, ms: (v) => v * 40 },
  dodge: { best: 30.1, worst: 0, ms: (v) => v * 950 }, pairs: { best: -3000, worst: -90000, ms: (v) => -v * 0.9 }, needle: { best: 300, worst: 0, ms: () => 1500 }, gun: { best: 27, worst: 0, ms: () => 6000 }, shade: { best: 70, worst: 0, ms: () => 17000 }, wire: { best: 25, worst: 0, ms: (v) => v * 120 },
  gone: { best: 30, worst: 0, ms: () => 7000 }, curl: { best: 0, worst: -500, ms: () => 1200 }, code: { best: 10, worst: 0 },
};
/** 没交成绩的人算最差的一档。 */
export const worstMini = (g: MiniId) => LIMIT[g]?.worst ?? 0;
/** 核对网页交上来的成绩：超出范围就夹住，快得不可能就算最差。ms 是从开赛到现在过了多久。 */
export function checkMini(g: MiniId, v: unknown, ms: number): number {
  const L = LIMIT[g]; if (!L || typeof v !== "number" || !Number.isFinite(v)) return worstMini(g);
  const x = Math.max(L.worst, Math.min(L.best, v)); return ms + 400 < (L.ms?.(x) ?? 0) ? L.worst : x;
}
