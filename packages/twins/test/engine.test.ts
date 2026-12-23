import { describe, it, expect } from "vitest";
import { scoreRound, createTW, reduceTW, timeoutTW, viewForTW, appleOf, IMAGES, type Pair, type TWState } from "../src/index.ts";
const A = (pairs: Pair[]) => ({ pairs, apple: appleOf(pairs) });
describe("双胞胎计分", () => {
  it("指令测试例", () => {
    const a = A([[1, 2], [3, 4], [9, 10], [5, 6], [7, 0]]); // apple 8
    const b = A([[2, 1], [7, 8], [9, 10], [3, 5], [4, 6]]); // apple 0
    const c = A([[1, 2], [9, 10], [0, 3], [4, 5], [6, 7]]); // apple 8
    const d = A([[3, 4], [9, 10], [0, 1], [2, 5], [6, 8]]); // apple 7
    const { totals } = scoreRound([a, b, c, d]);
    // A: (1,2)3 + (3,4)2 + (9,10)4 + apple 8 shared with C → 4 = 13
    expect(totals[0]).toBe(3 + 2 + 4 + 4);
    expect(totals[1]).toBe(3 + 4);
    expect(totals[2]).toBe(3 + 4 + 4);
    expect(totals[3]).toBe(2 + 4);
  });
  it("8 人全相同单轮 56 分", () => {
    const p: Pair[] = [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]];
    expect(scoreRound(Array(8).fill(A(p))).totals).toEqual(Array(8).fill(56));
  });
  it("未配满没有烂苹果", () => expect(appleOf([[0, 1]])).toBeNull());
});
describe("流程", () => {
  it("四轮 44 张不重复、超时冻结、终局", () => {
    let s: TWState = createTW(["甲", "乙", "丙"], { seed: 7 });
    const seq = [0, 0, 0];
    const act = (seat: number, c: any) => (s = reduceTW(s, { ...c, seat, seq: ++seq[seat] }));
    for (let r = 0; r < 4; r++) {
      for (let p = 0; p < 3; p++) for (let k = 0; k < 5; k++) if (p < 2) act(p, { type: "PAIR", a: 2 * k, b: 2 * k + 1 });
      act(0, { type: "SUBMIT" });
      expect(viewForTW(s, 1).entries.length).toBe(0);
      s = timeoutTW(s);
      expect(s.phase).toBe("REVEAL");
      act(0, { type: "REVEAL_ALL" });
      expect(s.phase).toBe("ROUND_END");
      for (let p = 0; p < 3; p++) act(p, { type: "NEXT_ROUND" });
    }
    expect(s.phase).toBe("FINISHED");
    expect(new Set(s.used).size).toBe(44);
    // 甲乙每轮：5 对各 2 + 烂苹果 10 各 4 = 14
    expect(viewForTW(s, 0).totals).toEqual([56, 56, 0]);
    expect(IMAGES.length).toBeGreaterThanOrEqual(150);
  });
  it("揭晓：没人撞上的一起亮，撞上的逐组亮，最后一组也停得住", () => {
    let s = createTW(["甲", "乙", "丙"], { seed: 3 });
    const seq = [0, 0, 0], act = (seat: number, c: any) => (s = reduceTW(s, { ...c, seat, seq: ++seq[seat] }));
    const plans: Pair[][] = [[[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]], [[0, 1], [2, 3], [4, 6], [5, 7], [8, 9]], [[0, 1], [2, 4], [3, 5], [6, 8], [7, 10]]];
    plans.forEach((ps, p) => { ps.forEach(([a, b]) => act(p, { type: "PAIR", a, b })); act(p, { type: "SUBMIT" }); });
    const seen: number[][] = [];
    while (s.phase === "REVEAL") {
      const from = s.revealIndex;
      s = timeoutTW(s);
      if (s.phase === "REVEAL") seen.push(s.entries.slice(from, s.revealIndex).map((e) => e.points));
    }
    // 8 组独一份一起亮；(2,3)(8,9) 各 2 人、(0,1) 3 人逐组亮；丙的烂苹果没人撞上；甲乙的烂苹果最后亮
    expect(seen).toEqual([Array(8).fill(0), [2], [2], [3], [0], [4]]);
    expect(viewForTW(s, 0).stepCount).toBe(6);
    expect(s.phase).toBe("ROUND_END");
    expect(viewForTW(s, 0).totals).toEqual([11, 11, 3]);
  });
  it("拒绝重复用图", () => {
    let s = createTW(["a", "b", "c"], { seed: 1 });
    s = reduceTW(s, { type: "PAIR", seat: 0, seq: 1, a: 0, b: 1 });
    expect(() => reduceTW(s, { type: "PAIR", seat: 0, seq: 2, a: 1, b: 2 })).toThrow();
    expect(() => reduceTW(s, { type: "SUBMIT", seat: 0, seq: 2 })).toThrow();
  });
});
