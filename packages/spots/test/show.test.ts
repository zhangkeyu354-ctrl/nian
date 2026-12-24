import { describe, expect, it } from "vitest";
import { createSP, reduceSP, viewForSP, type SPState } from "../src/index.ts";
import { botMove } from "../src/bot.ts";
import { BEAT, advance, bustOdds, freshLog, showMs } from "../src/show.ts";

describe("演出推进", () => {
  it("一条条演完，牌桌和服务器的结果一致（整局，1–4 人）", () => {
    const seen = new Set<string>();
    for (let n = 1; n <= 4; n++)
      for (let seed = 1; seed <= 12; seed++) {
        let s = createSP(Array.from({ length: n }, (_, i) => "P" + i), { seed, tricks: "random" });
        for (let k = 0; k < 4000 && s.phase !== "FINISHED"; k++) {
          const next = reduceSP(s, botMove(s, s.turn)), to = viewForSP(next);
          let v = viewForSP(s);
          for (const e of freshLog(s, next)) { seen.add(e.type); v = advance(v, e, to); }
          const at = `n=${n} seed=${seed} k=${k} ${freshLog(s, next).map((e) => e.type)}`;
          expect(v.players.map((p) => [p.dogs, p.yard, p.treats]), at).toEqual(to.players.map((p) => [p.dogs, p.yard, p.treats]));
          expect(v.tricks, at).toEqual(to.tricks);
          expect(v.aila, at).toEqual(to.aila);
          expect(v.turn, at).toBe(to.turn);
          s = next;
        }
        expect(s.phase).toBe("FINISHED");
      }
    for (const t of ["TRICK", "ROLL", "PLACE", "BUST", "SCORE", "DRAW", "RESET", "WIN"]) expect(seen).toContain(t);
  });
  it("推进不改动旧局面", () => {
    const s = createSP(["A", "B"], { seed: 3, first: 0 }), v = viewForSP(s), before = JSON.stringify(v);
    const next = reduceSP(s, { type: "TRICK", actor: 0, tile: s.tricks.findIndex((t) => t.id === "walk") });
    for (const e of freshLog(s, next)) advance(v, e, viewForSP(next));
    expect(JSON.stringify(v)).toBe(before);
    expect(showMs(freshLog(s, next))).toBe(BEAT.TRICK + BEAT.ROLL);
  });
  it("记录存满以后还能认出新增的几条", () => {
    let s: SPState = createSP(["A", "B", "C", "D"], { seed: 5 });
    for (let k = 0; k < 300 && s.phase !== "FINISHED"; k++) {
      const next = reduceSP(s, botMove(s, s.turn));
      expect(freshLog(s, next).length).toBeGreaterThan(0);
      expect(freshLog(s, next).length).toBeLessThan(20);
      s = next;
    }
  });
});

describe("爆院可能性", () => {
  it("手算得出的几种情况", () => {
    expect(bustOdds([], 0, 1)).toBe(0);
    expect(bustOdds([], 7, 1)).toBe(1);
    expect(bustOdds([], 5, 1)).toBeCloseTo(4 / 6);
    expect(bustOdds([6, 5], 5, 1)).toBeCloseTo(2 / 6);
    expect(bustOdds([], 0, 2)).toBeCloseTo(15 / 36); // 两颗加起来 8 点以上
  });
});
