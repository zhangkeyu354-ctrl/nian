import { describe, expect, it } from "vitest";
import { choose } from "../../../packages/cubirds/src/bot.ts";
import { TOTAL, type Mode } from "../../../packages/cubirds/src/data.ts";
import { apply, nextRound, robinStep, setup, viewFor } from "../../../packages/cubirds/src/engine.ts";
import { beatMs } from "../../../packages/cubirds/src/pace.ts";
import { fit, piles, spread } from "../src/fn/layout.ts";
import { lookOf, script } from "../src/fn/stage.ts";

const rand = (seed: number) => { let x = seed; return (n: number) => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) % n; }; };
describe("方鸟画面", () => {
  it("演完以后和服务器给的桌面一模一样，时长也和服务器等的一样", () => {
    for (const [mode, n] of [["standard", 2], ["steal", 4], ["expert", 5], ["robin", 1]] as [Mode, number][]) for (const me of [0, 1, -1]) for (let g = 1; g < 6; g++) {
      const rng = rand(g * 31 + n), s = setup(n, { mode, extra: 0 }, rng), seat = mode === "robin" && me === 1 ? 0 : me; let v = structuredClone(viewFor(s, seat));
      for (let k = 0; s.step !== "over" && k < 900; k++) {
        if (s.step === "round") nextRound(s, rng); else if (s.step === "robin") robinStep(s, rng); else apply(s, s.active, choose(viewFor(s, s.active), s.active, rng), rng);
        const next = structuredClone(viewFor(s, seat)), f = script({ look: lookOf(v), seq: v.seq }, next, seat, i => "甲乙丙丁戊"[i]), fresh = next.log.filter(x => x.seq > v.seq); if (f.length) { const sort = (x: number[] | null) => x && [...x].sort((a, b) => a - b), end = f.at(-1)!.look, want = lookOf(next); expect(end.rows).toEqual(want.rows); expect(sort(end.hand)).toEqual(sort(want.hand)); expect(sort(end.open)).toEqual(sort(want.open)); expect(end.counts).toEqual(want.counts); expect(end.kept).toEqual(want.kept); expect(f.reduce((a, x) => a + x.ms, 0)).toBe(fresh.reduce((a, x) => a + beatMs(x.b), 0)); }
        v = next;
      }
    }
  });
  it("一排再长也放得下，手牌八种也放得下", () => {
    const rng = rand(5); for (let g = 0; g < 300; g++) { const cards = Array.from({ length: 1 + rng(34) }, () => rng(TOTAL)), W = 200 + rng(500), w = 40 + rng(60), r = fit(cards, W, w); expect(r.width).toBeLessThanOrEqual(W + .01); expect(r.at.every((x, i) => !i || x > r.at[i - 1])).toBe(true); const p = piles(cards), q = spread(p, 366, 120); if (cards.length < 23) expect(p.length * q.w + p.reduce((a, x) => a + Math.min(x.cards.length, 10) - 1, 0) * q.step + (p.length - 1) * q.gap).toBeLessThanOrEqual(368); }
  });
});
