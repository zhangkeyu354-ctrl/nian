import { describe, expect, test } from "vitest";
import { fitRack, fitZoom, keepOrder, reorder, wholeMeld } from "../src/rk/ui-model.ts";

describe("拉密手牌整理", () => {
  test("自己排的顺序：打出的去掉，新摸的放最后", () => {
    expect(keepOrder(["J1", "R05a", "B08a"], ["B08a", "K01a", "J1"])).toEqual(["J1", "B08a", "K01a"]);
  });
  test("拖着几张牌换位置，落在自己身上不动", () => {
    expect(reorder(["a", "b", "c", "d"], ["a", "c"], "d", true)).toEqual(["b", "d", "a", "c"]);
    expect(reorder(["a", "b", "c", "d"], ["d"], "a", false)).toEqual(["d", "a", "b", "c"]);
    expect(reorder(["a", "b"], ["a"], "a", true)).toEqual(["a", "b"]);
  });
  test("双击选整组：取更长的一种，凑不成就空", () => {
    const rack = ["R05a", "R06a", "R07b", "R08a", "B06a", "K06a", "O13a"];
    expect(wholeMeld(rack, "R06a")).toEqual(["R05a", "R06a", "R07b", "R08a"]);
    expect(wholeMeld(rack, "B06a")).toEqual(["R06a", "B06a", "K06a"]);
    expect(wholeMeld(rack, "O13a")).toEqual([]);
    expect(wholeMeld(["J1", ...rack], "J1")).toEqual([]);
    // 同数两张同色时，选中点的那一张
    expect(wholeMeld(["R06a", "R06b", "B06a", "K06a"], "R06b")).toEqual(["R06b", "B06a", "K06a"]);
  });
});
describe("拉密自动大小", () => {
  test("牌少放到最大，牌多按最小倍数滑动", () => {
    expect(fitZoom([3], 370, 400, 30, 1.2, 1.6).zoom).toBe(1.6);
    expect(fitZoom(Array(30).fill(4), 370, 300, 30, 1.2, 1.6).zoom).toBe(1.2);
  });
  test("再小一点能并排摆、少滑三成以上，才用更小的", () => {
    expect(fitZoom([5, 4, 5, 4, 5, 4, 5, 4], 374, 280, 30, 1.2, 1.6, 1).zoom).toBe(1);
    expect(fitZoom(Array(12).fill(8), 374, 280, 30, 1.2, 1.6, 1).zoom).toBe(1.2);
  });
  test("手牌始终放得进牌架", () => {
    for (const n of [1, 14, 22, 40]) {
      const f = fitRack(n, 480, 420, 96);
      expect(f.rows * f.cols).toBeGreaterThanOrEqual(n);
      expect(f.cols * f.w + (f.cols - 1) * 4).toBeLessThanOrEqual(480);
      expect(f.rows * f.w * 1.57).toBeLessThanOrEqual(420);
    }
  });
});
