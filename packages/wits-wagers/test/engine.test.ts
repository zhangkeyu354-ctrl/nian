import { describe, it, expect } from "vitest";
import { createWW, reduceWW, timeoutWW, viewForWW, layout, winningSlot, QUESTIONS, ODDS, type WWState, type WWCommand } from "../src/index.ts";

type P = WWCommand extends infer T ? (T extends unknown ? Omit<T, "seat" | "seq"> : never) : never;
const act = (s: WWState, seat: number, c: P) => reduceWW(s, { ...c, seat, seq: s.seq[seat] + 1 } as WWCommand);
const answerAll = (s: WWState, vals: number[]) => vals.reduce((t, v, i) => act(t, i, { type: "ANSWER", value: v }), s);
function withAnswer(s: WWState, a: number) {
  QUESTIONS[s.round.qi] = { ...QUESTIONS[s.round.qi], a };
  return s;
}

describe("一智千金引擎", () => {
  it("题库足够、答案都是正数", () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(200);
    expect(QUESTIONS.every((q) => q.a > 0 && q.q.length > 4)).toBe(true);
  });
  it("下注版：奇数个答案中间放 2 赔 1；偶数个中间空着；相同答案共用一格", () => {
    const odd = layout([10, 20, 30]);
    expect(odd.map((x) => x.value)).toEqual([null, null, null, 10, 20, 30, null, null]);
    expect(ODDS[4]).toBe(2);
    const even = layout([10, 20, 30, 40]);
    expect(even.map((x) => x.value)).toEqual([null, null, 10, 20, null, 30, 40, null]);
    const dup = layout([5, 5, 9]);
    expect(dup[3].seats).toEqual([0, 1]);
    const seven = layout([1, 2, 3, 4, 5, 6, 7]);
    expect(seven.slice(1).map((x) => x.value)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("最接近但不超过的答案赢；全部太大时「全部太大」格赢", () => {
    const sl = layout([1989, 1992]);
    expect(sl[winningSlot(sl, 1991)].value).toBe(1989);
    expect(winningSlot(sl, 1985)).toBe(0);
  });
  it("规则书赔付：标记算 1 分、赢了按赔率赔、加注的筹码输了没收；写出获胜答案 +3", () => {
    let s = createWW(["甲", "乙", "丙"], { seed: 1 });
    withAnswer(s, 25);
    s = answerAll(s, [10, 20, 30]); // 格子：3=10(3赔1) 4=20(2赔1) 5=30(3赔1)
    expect(s.phase).toBe("BET");
    expect(viewForWW(s, 1).answers).toEqual([10, 20, 30]);
    expect(() => act(s, 0, { type: "BET", bets: [{ slot: 4, extra: 1 }, null] })).toThrow(/第 1 题/);
    expect(() => act(s, 0, { type: "BET", bets: [{ slot: 1, extra: 0 }, null] })).toThrow(/有答案/);
    s = act(s, 0, { type: "BET", bets: [{ slot: 4, extra: 0 }, { slot: 0, extra: 0 }] });
    s = act(s, 1, { type: "BET", bets: [{ slot: 4, extra: 0 }, { slot: 4, extra: 0 }] });
    s = act(s, 2, { type: "BET", bets: [{ slot: 5, extra: 0 }, null] });
    for (const i of [0, 1, 2]) s = act(s, i, { type: "DONE_BET" });
    expect(s.phase).toBe("REVEAL");
    expect(s.round.winSlot).toBe(4);
    expect(s.chips).toEqual([2, 2 + 2 + 3, 0]);
    for (const i of [0, 1, 2]) s = act(s, i, { type: "NEXT" });
    expect(s.qn).toBe(1);
    // 第 2 题起可以加筹码，输了没收、赢了含本金按赔率
    withAnswer(s, 5);
    s = answerAll(s, [100, 200, 300]);
    s = act(s, 1, { type: "BET", bets: [{ slot: 0, extra: 3 }, { slot: 3, extra: 2 }] });
    expect(() => act(s, 0, { type: "BET", bets: [{ slot: 0, extra: 3 }, null] })).toThrow(/不够/);
    s = timeoutWW(s);
    expect(s.round.winSlot).toBe(0);
    expect(s.chips[1]).toBe(7 + (1 + 3) * 6 - 2);
  });
  it("没人写答案也不会卡住；7 题后结束", () => {
    let s = createWW(["甲", "乙", "丙"], { seed: 7 });
    let n = 0;
    while (s.phase !== "FINISHED" && n++ < 50) s = timeoutWW(s);
    expect(s.phase).toBe("FINISHED");
    expect(s.history.length).toBe(7);
    expect(new Set(s.order).size).toBe(7);
  });
});

describe("玩过了，换一题", () => {
  it("写答案阶段任何人都能换，换后答案清空；每人限 2 次；换掉的题不会再出", () => {
    let s = createWW(["甲", "乙", "丙"], { seed: 11 });
    const old = s.round.qi;
    s = act(s, 1, { type: "ANSWER", value: 5 });
    s = act(s, 0, { type: "SKIP" });
    expect(s.round.qi).not.toBe(old);
    expect(s.round.answers).toEqual([null, null, null]);
    expect(viewForWW(s, 2).swappedBy).toEqual([0]);
    expect(s.burned).toContain(QUESTIONS[old].q);
    s = act(s, 0, { type: "SKIP" });
    expect(() => act(s, 0, { type: "SKIP" })).toThrow(/2 次/);
    expect(viewForWW(s, 0).swapsLeft).toEqual([0, 2, 2]);
    s = answerAll(s, [1, 2, 3]);
    expect(() => act(s, 1, { type: "SKIP" })).toThrow(/写答案阶段/);
  });
  it("开局避开大家玩过的题（按题面文字记）", () => {
    const avoid = QUESTIONS.slice(0, QUESTIONS.length - 7).map((q) => q.q);
    const s = createWW(["甲", "乙", "丙"], { seed: 3, avoid });
    expect(s.order.every((i) => i >= QUESTIONS.length - 7)).toBe(true);
  });
});
