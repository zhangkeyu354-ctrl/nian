import { describe, expect, it } from "vitest";
import { holdMs, OPEN_MS, soloAt, stampAt, stepEnd } from "../src/show.ts";
import type { TWEntry } from "../src/index.ts";
const solo = (kind: TWEntry["kind"] = "pair"): TWEntry => ({ kind, points: 0, slots: [0, 1], seats: [0] });
const hit = (seats: number): TWEntry => ({ ...solo(), points: seats, seats: Array.from({length: seats}, (_, i) => i) });
describe("双胞胎揭晓节奏", () => {
  it("未撞答案全部翻开后，至少保留四秒；数量越多留得越久（最多八秒）", () => {
    let previous = 0;
    for (const n of [1, 5, 10, 20, 40]) {
      const entries = Array.from({length: n}, () => solo());
      const dwell = holdMs(entries, n) - soloAt(n - 1, n) - 360;
      expect(dwell).toBeGreaterThanOrEqual(4000);
      expect(dwell).toBeLessThanOrEqual(8000);
      expect(dwell).toBeGreaterThan(previous);
      previous = dwell;
    }
  });
  it("撞上答案在盖分后保留三秒，单独烂苹果也有阅读时间，不改揭晓分组", () => {
    const entries = [solo(), solo(), hit(3), solo("apple")];
    expect(holdMs(entries, 0)).toBe(OPEN_MS);
    expect(stepEnd(entries, 0)).toBe(2);
    expect(holdMs(entries, 3) - stampAt(3)).toBe(3000);
    expect(holdMs(entries, 4) - soloAt(0, 1) - 360).toBeGreaterThanOrEqual(4000);
  });
});
