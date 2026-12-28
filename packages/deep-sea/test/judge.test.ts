import { expect, it, describe } from "vitest";
import { candidate } from "../candidate-checks.ts";
import { judge } from "../judge.ts";
import { deck, deal, move, view, collect, type Count, type Play } from "../table.ts";
// 固定种子，出错能复现
const seeded = (s: number) => (k: number) => { s = (s * 48271) % 2147483647; return s % k; };
const shuffle = (r: (k: number) => number) => { const a = deck.slice(); for (let i = a.length - 1; i > 0; i--) { const j = r(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function playout(n: Count, seed: number) {
  const r = seeded(seed), t = deal(n, shuffle(r)); t.pool = []; t.objectives = [[0, 0]]; t.phase = "play"; t.turn = t.cap;
  const tricks: Play[][] = []; let lead = t.cap;
  const hands = t.hands.map(h => h.slice()), W = (c: string, l: string) => c[0] === "s" ? 10 + +c[1] : c[0] === l[0] ? +c[1] : 0;
  for (let i = 0; i < Math.floor(40 / n); i++) {
    const trick: Play[] = [];
    for (let k = 0; k < n; k++) {
      const p = (lead + k) % n, f = k ? hands[p].filter(c => c[0] === trick[0][1][0]) : [], o = f.length ? f : hands[p], c = o[r(o.length)];
      hands[p].splice(hands[p].indexOf(c), 1); trick.push([p, c]);
    }
    lead = trick.reduce((a, b) => W(b[1], trick[0][1]) > W(a[1], trick[0][1]) ? b : a)[0]; tricks.push(trick);
  }
  return { cap: t.cap, tricks };
}
describe.each([3, 4, 5] as const)("%i 人", n => {
  it("96 项：两份独立写的判定终局一致，中途下的结论到终局不变", () => {
    const seen = new Map<number, Set<number>>();
    for (let g = 0; g < 260; g++) {
      const { cap, tricks } = playout(n, 977 + g * 131 + n);
      for (let id = 1; id <= 96; id++) for (let p = 0; p < n; p++) {
        if (p === cap && id >= 4 && id <= 6) continue;
        const forecast = id === 90 || id === 91 ? g % 5 : undefined, end = judge(id, p, { n, cap, tricks, forecast });
        expect(end[0], `#${id} 终局不能还没定`).not.toBe(0);
        expect(end[0] === 1, `#${id} 第 ${g} 局 座位 ${p}：${end[1]}`).toBe(candidate(id, p, { n, cap, tricks, forecast }));
        if (!seen.has(id)) seen.set(id, new Set()); seen.get(id)!.add(end[0]);
        if (g < 60) for (let k = 0; k < tricks.length; k++) {
          const mid = judge(id, p, { n, cap, tricks: tricks.slice(0, k), forecast })[0];
          if (mid) expect(mid, `#${id} 第 ${k} 墩后下早了结论`).toBe(end[0]);
        }
      }
    }
    // 随机打不出来的只应是极难的几项
    console.log(n, "随机对局没做成过的任务", [...seen].filter(([, s]) => !s.has(1)).map(([id]) => id).join(","));
  });
});
it("点数门槛的边界", () => {
  const one = (id: number, n: Count, cards: string[]) => judge(id, 0, { n, cap: 0, tricks: [cards.map((c, i) => [i, c] as Play)] })[0] === 1;
  expect(one(48, 3, ["p9", "p8", "p6"])).toBe(false); expect(one(48, 3, ["p9", "p8", "p7"])).toBe(true);
  expect(one(49, 3, ["p5", "p2", "p1"])).toBe(false); expect(one(49, 3, ["p4", "p2", "p1"])).toBe(true);
  expect(one(50, 3, ["p9", "p7", "p6"])).toBe(true); expect(one(50, 3, ["s1", "b9", "y9"])).toBe(false);
  expect(one(13, 4, ["p4", "y8", "g1", "b1"])).toBe(true); expect(one(14, 4, ["p6", "y1", "g1", "b1"])).toBe(false); expect(one(14, 4, ["p6", "y6", "g1", "b1"])).toBe(true);
});
it("少的那一色可以是零（95、96），两色相等必须各有至少一张（92）", () => {
  const tricks: Play[][] = [[[0, "y9"], [1, "y8"], [2, "y7"], [3, "y6"]], [[1, "b9"], [2, "b8"], [3, "b7"], [0, "p1"]], [[1, "b6"], [2, "b5"], [3, "b4"], [0, "p2"]]];
  expect(judge(95, 0, { n: 4, cap: 1, tricks })[0]).toBe(1); expect(judge(95, 1, { n: 4, cap: 1, tricks })[0]).toBe(-1);
  expect(judge(92, 0, { n: 4, cap: 1, tricks: [] })[0]).toBe(0);
});
// 站长 2026-12-28 给的《边界测试.csv》，去掉重复的 2 条全跑
describe("边界测试表", () => {
  /** 我赢第 won 墩，其余墩别人赢；整局 10 墩（4 人） */
  const wins = (won: number[]): Play[][] => Array.from({ length: 10 }, (_, i) => [[won.includes(i + 1) ? 0 : 1, "p9"], [won.includes(i + 1) ? 1 : 0, "p1"], [2, "y1"], [3, "y2"]] as Play[]);
  const ok = (id: number, n: Count, tricks: Play[][]) => judge(id, 0, { n, cap: 1, tricks })[0] === 1;
  const sum = (cards: string[]) => [cards.map((c, i) => [i, c] as Play)];
  it.each([[48, 3, "p9 b8 g6", false], [48, 3, "p9 b8 g7", true], [48, 4, "p9 b9 g9 y1", false], [48, 4, "p9 b9 g9 y2", true], [48, 5, "p9 b9 g9 y3 y1", false], [48, 5, "p9 b9 g9 y4 y1", true], [48, 5, "s1 b9 g9 y9 p5", false],
    [50, 4, "p9 b9 g2 y1", false], [50, 4, "p9 b9 g3 y1", true], [50, 4, "p9 b9 g4 y1", true], [50, 4, "p9 b9 g5 y1", false], [50, 4, "s1 b9 g9 y4", false], [10, 4, "p5 p1 y9 b2", true], [10, 4, "p9 p5 y1 b2", false]] as [number, Count, string, boolean][])("#%i %i 人 %s", (id, n, c, want) => expect(ok(id, n, sum(c.split(" ")))).toBe(want));
  it.each([[88, [2, 3, 4], true], [88, [2, 3, 5], false], [88, [2, 3, 4, 7], false], [88, [2, 3, 4, 5], false], [89, [2, 3], true], [89, [2, 4], false], [89, [2, 3, 7], false], [89, [2, 3, 4], false],
    [85, [2, 3, 7], true], [85, [2, 3, 4], true], [85, [2, 4, 6], false], [86, [2, 3, 4, 7], true], [86, [2, 3, 4, 5], true], [86, [2, 3, 5], false]] as [number, number[], boolean][])("#%i 赢第 %j 墩", (id, won, want) => expect(ok(id, 4, wins(won))).toBe(want));
});
