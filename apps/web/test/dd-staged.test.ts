import { describe, expect, it } from "vitest";
import { stepTo } from "../src/dd/staged.ts";

const view = (o: object) => ({ phase: "DRAW", round: 1, restarts: 0, swapped: 0, version: 1, groupIndex: 0, guesses: [], revealed: {}, rolls: 0, finished: [], token: null, die: null, stopped: false, stopReason: null, vote: null, violation: null, ...o }) as never;

describe("秒懂演出衔接", () => {
  it("掷出停止：先停在画板上演完", () => {
    const s = stepTo(view({}), view({ phase: "REVEAL", stopReason: "die", rolls: 4 }));
    expect(s.beat?.kind).toBe("stop");
    expect(s.view).toMatchObject({ phase: "DRAW", stopped: true, rolls: 4 });
    expect(stepTo(view({}), view({ phase: "REVEAL", stopReason: "timeout" })).beat?.kind).toBe("timeout");
  });
  it("一次来了两个猜测，也一个一个演", () => {
    const g = [{ group: 0, text: "鸟", correct: false }, { group: 1, text: "伞", correct: true }];
    const end = view({ phase: "RESULT", guesses: g });
    const a = stepTo(view({ phase: "REVEAL" }), end);
    expect(a.beat).toMatchObject({ kind: "miss", text: "鸟" });
    const b = stepTo(a.view, end);
    expect(b.beat).toMatchObject({ kind: "hit", text: "伞" });
    expect(stepTo(b.view, end)).toEqual({ view: end, beat: null });
  });
  it("换了一轮就直接跳过去", () => {
    expect(stepTo(view({}), view({ round: 2, phase: "REVEAL" })).beat).toBeNull();
  });
});
