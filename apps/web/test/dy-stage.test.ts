import { describe, expect, it } from "vitest";
import { choose } from "../../../packages/collect/src/bot.ts";
import { apply, nextRound, setup, viewFor } from "../../../packages/collect/src/engine.ts";
import { BEAT } from "../../../packages/collect/src/pace.ts";
import { oneAway, pairsOf } from "../src/dy/bits.tsx";
import { fit, TALL } from "../src/dy/layout.ts";
import { framesOf, lookOf, script } from "../src/dy/stage.ts";

const rand = (seed: number) => { let x = seed; return (n: number) => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) % n; }; };
describe("小动物大眼萌画面", () => {
  it("演完以后和服务器给的桌面一模一样，每件事的时长也和服务器等的一样", () => {
    const seen = new Set<string>();
    for (const [n, peacock, mantis, team] of [[2, false, false, false], [4, true, false, true], [5, false, true, false], [3, true, true, false]] as const) for (let g = 1; g < 4; g++) {
      const rng = rand(g * 31 + n), s = setup(n, { peacock, mantis, team }, rng); let v = structuredClone(viewFor(s));
      for (let k = 0; s.step !== "over" && k < 900; k++) {
        if (s.step === "round") nextRound(s, rng); else apply(s, s.active, choose(viewFor(s), s.active, rng));
        const next = structuredClone(viewFor(s)), fresh = next.log.filter(x => x.seq > v.seq), me = g % n, f = script({ look: lookOf(v), seq: v.seq }, next, String, me);
        expect(f.length).toBeGreaterThan(0); expect(f.at(-1)!.look).toEqual(lookOf(next));
        for (const { b } of fresh) { seen.add(b.t); expect(framesOf(b, lookOf(v), String, null, me).reduce((a, x) => a + x.ms, 0)).toBe(BEAT[b.t]); } v = next;
      }
    }
    for (const t of ["bite", "shift", "swap", "guess", "trade", "again", "crown", "win", "back"]) expect(seen).toContain(t);
  });
  it("一列牌再长也放得下，从左到右不乱", () => { for (let n = 1; n <= 20; n++) for (const [W, H, m] of [[250, 60, 34], [310, 130, 46], [1100, 220, 46]]) { const f = fit(n, W, H, m); expect(f.width).toBeLessThanOrEqual(W + .01); expect(f.w * TALL).toBeLessThanOrEqual(Math.max(H, 24 * TALL) + .01); expect(f.at.every((x, i) => x >= -.01 && (!i || x - f.at[i - 1] >= 6))).toBe(true); } });
  it("差一张和章鱼几对的提示算得对", () => {
    const o = { peacock: false, mantis: false, team: false }, c = (...k: number[]) => k.map((x, i) => x * 8 + i % 8);
    expect(oneAway(c(1, 1, 1), o)).toBe(true); expect(oneAway(c(1, 2, 1, 1), o)).toBe(false); expect(oneAway(c(1, 1, 1, 1), o)).toBe(false); expect(oneAway(c(3, 0, 1, 2, 4, 5), o)).toBe(true);
    expect(pairsOf(c(6, 2, 2, 4, 4, 5))).toBe(2); expect(pairsOf(c(6, 2, 2, 4, 4, 5, 7))).toBe(3); expect(pairsOf(c(2, 2, 2, 2))).toBe(1);
  });
});
