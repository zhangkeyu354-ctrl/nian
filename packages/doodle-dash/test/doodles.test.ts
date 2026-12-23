import { describe, expect, it } from "vitest";
import { doodleFor, doodleKind, partOf } from "../src/doodles.ts";
import { CARDS } from "../src/words.ts";
import { MAX_POINTS, MAX_STROKES } from "../src/index.ts";

describe("人机的画", () => {
  it("整个词对得上就用它，单字只认词尾，标了不算的不画", () => {
    expect(doodleKind(["雨伞"])).toBe("umbrella");
    expect(doodleKind(["斑马线"])).toBeNull();
    expect(doodleKind(["马桶"])).not.toBe("horse");
  });
  it("词库里每个词都画得出合规的画，同一颗种子画得一样", () => {
    for (const c of CARDS)
      for (const w of c.words) {
        const d = doodleFor(w.forms, 7);
        expect(d.length).toBeGreaterThan(0);
        const pts = d.flatMap((s) => s.p);
        expect(d.length).toBeLessThanOrEqual(MAX_STROKES);
        expect(pts.length / 2).toBeLessThanOrEqual(MAX_POINTS);
        expect(pts.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000)).toBe(true);
        expect(doodleFor(w.forms, 7)).toEqual(d);
      }
  });
  it("画到一半只留前面的笔画", () => {
    const d = doodleFor(["雨伞"], 3);
    const n = (s: { p: number[] }[]) => s.reduce((a, x) => a + x.p.length / 2, 0);
    expect(partOf(d, 0, 0).strokes).toEqual([]);
    expect(n(partOf(d, 0.5, 4).strokes)).toBe(Math.ceil(n(d) / 2));
    expect(partOf(d, 1, 9)).toEqual({ rev: 9, strokes: d });
  });
});
