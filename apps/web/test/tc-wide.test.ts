import { describe, expect, it } from "vitest";
import { FRUITS } from "../../../packages/tucano/src/index.ts";
import { fitColumns, fitSide, pendingWidth, SIDE_RATIO, WIDE_PAD, WIDE_STACK_GAP, WIDE_STEP } from "../src/tc/wide.ts";

const R = 271 / 144;
const rowsH = (n: number, w: number, inner: number, gx: number, gy: number, r = SIDE_RATIO) => {
  const rows = Math.max(1, Math.ceil(n / Math.floor((inner + gx) / (w + gx))));
  return rows * w * r + (rows - 1) * gy;
};

describe("牌面分数和规则一致", () => {
  // 牌上的数字是网页自己写的，不能和真正计分的表对不上
  it("每种水果", async () => {
    const { SCORES, MAJOR_BAR } = await import("../src/tc/cards.tsx");
    FRUITS.forEach((f, k) => {
      if (f.kind === "major") expect(MAJOR_BAR[k].slice(0, 2)).toEqual([f.low, f.high]);
      else expect(SCORES[k].pts).toEqual(f.points!.slice(1));
    });
  });
});

describe("巨嘴鸟电脑排版", () => {
  // 最小的电脑窗口 900×600：右边 400 宽、牌桌高 528（Antigravity 2026-12-26 查到「我的水果出框」）
  it.each([[[9, 9, 9], 9], [[11, 8, 8], 11], [[13, 6, 5], 12], [[1, 1, 1], 14]])("最小窗口：对手 %j 种、我 %i 种，右边放得下", (opps, mine) => {
    const s = fitSide(opps, mine, 400, 528);
    const total = opps.reduce((a, n) => a + Math.max(74, rowsH(n, s.opp, 300, 8, 12, s.ratio) + 28) + 8, 0) + rowsH(mine, s.mine, 366, 10, 12) + 66 + 98;
    expect(total).toBeLessThanOrEqual(528);
  });
  // 牌宽 × 0.17 约等于对手牌上最小的计分字号。1366×650 的小笔记本，四个人各有八九种水果也要读得出来
  it.each([[[9, 9, 9], 9], [[10, 8, 9], 10], [[11, 10, 7], 8]])("小笔记本：对手 %j 种、我 %i 种，数字不小于 8 像素", (opps, mine) => {
    expect(fitSide(opps, mine, 669, 580).opp * 0.18).toBeGreaterThanOrEqual(8);
  });
  it.each([1, 2, 3, 4, 5, 6, 7])("一次用 %i 只巨嘴鸟，和按钮排在同一行", (n) => {
    expect(n * pendingWidth(n, 400) + (n - 1) * 6 + 16 + 180).toBeLessThanOrEqual(400 - 24);
  });
  it.each([[[1, 1, 1]], [[7, 3, 1]], [[12, 1, 1]], [[9, 8, 2]]])("三列 %j 张都放得下", (cols) => {
    for (const [w, h] of [[458, 488], [750, 540], [960, 840]]) {
      const { cw, rows } = fitColumns(cols, w, h);
      const width = cols.reduce((a, n) => { const k = Math.ceil(n / rows); return a + k * cw + (k - 1) * WIDE_STACK_GAP + WIDE_PAD * 2; }, 36);
      expect(width).toBeLessThanOrEqual(w);
      expect(cw * R * (1 + WIDE_STEP * (rows - 1)) + WIDE_PAD * 2 + 34).toBeLessThanOrEqual(h + 1);
    }
  });
});
