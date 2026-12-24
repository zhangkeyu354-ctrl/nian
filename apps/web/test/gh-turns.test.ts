import { describe, expect, it } from "vitest";
import { apply, setup, waiting, type State } from "../../../packages/grand-hotel/src/engine.ts";
import { botMove, safeMove } from "../../../packages/grand-hotel/src/bot.ts";
import { turnPlan, whenMine } from "../src/gh/turns.tsx";

const dice = (seed: number) => (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
const table = (n: number, opts = {}) => {
  const rng = dice(7), s = setup(n, opts, rng, 0);
  const go = (stop: () => boolean) => { for (let i = 0; i < 9000 && !stop() && s.phase !== "over"; i++) { const who = waiting(s)[0]; apply(s, who, (botMove(s, who, rng) ?? safeMove(s, who, rng))!, rng); } };
  return { s, go };
};
const people = (s: State) => turnPlan(s).map(x => x.p);

describe("轮次提醒", () => {
  it("三人局来回走；万能钥匙局按顺序走两圈", () => {
    const a = table(3); a.go(() => a.s.phase === "turn"); expect(people(a.s)).toEqual([0, 1, 2, 2, 1, 0]);
    const b = table(3, { m4: true }); b.go(() => b.s.phase === "turn"); expect(people(b.s)).toEqual([0, 1, 2, 0, 1, 2]);
  });
  it("说的次数和真正轮到的次序一致", () => {
    const { s, go } = table(4); go(() => s.phase === "turn");
    expect([1, 2, 3].map(i => whenMine(s, i))).toEqual(["下一个就是你", "再等 1 次就到你", "再等 2 次就到你"]);
    const was = s.actor; go(() => s.turn.die); expect(whenMine(s, 1)).toBe("下一个就是你"); expect(turnPlan(s)[0]).toMatchObject({ p: was, state: "now" });
    go(() => s.actor === 1); expect(whenMine(s, 0)).toBe("再等 5 次就到你");
  });
  it("说了下一个是你，下一个行动的就是你", () => {
    for (const opts of [{}, { m4: true }]) {
      const { s, go } = table(3, opts); let seen = 0;
      while (s.phase !== "over") {
        go(() => s.phase === "turn" && s.turn.die); if (s.phase !== "turn") break;
        const { actor, round } = s, next = [0, 1, 2].filter(i => whenMine(s, i) === "下一个就是你");
        go(() => !s.turn.die || s.phase !== "turn"); if (s.phase === "turn" && s.round === round && next.length) { seen++; expect(next).toEqual(s.actor === actor ? [] : [s.actor]); }
      }
      expect(seen).toBeGreaterThan(10);
    }
  });
});
