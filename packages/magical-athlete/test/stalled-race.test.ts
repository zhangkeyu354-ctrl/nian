import { describe, expect, it } from "vitest";
import { createMAGame, reduceMA, testRace } from "../src/engine.ts";
import type { MACommand, MAState } from "../src/types.ts";
import { answer } from "./helpers.ts";

/** 冠军已冲线，其余选手挤在惊艳者身边；冠军放最后一位，不参与行动。 */
function pack(racers: string[], pos: number[], opts: { track?: "mild" | "wild" | "twisty-twirl"; endStalledRace?: boolean; rolls?: number[] } = {}) {
  const crossed = (q: MAState) => {
    q.race!.tokens.at(-1)!.place = 1;
    q.race!.finishers = ["scoocher"];
  };
  const s = testRace({
    racers: [...racers, "scoocher"],
    pos: [...pos, 30],
    track: opts.track ?? "mild",
    skipSetup: true,
    secondWindPreview: true,
    endStalledRace: opts.endStalledRace ?? true,
    rolls: opts.rolls,
  });
  // testRace 摆完就推进到第一个选择；把冠军补进当前局面和重放快照。
  crossed(s);
  const snapshot = JSON.parse(s.turn!.snapshot) as MAState;
  crossed(snapshot);
  s.turn!.snapshot = JSON.stringify(snapshot);
  return s;
}
function play(s: MAState, steps: number, value?: (s: MAState) => string | undefined) {
  for (let i = 0; i < steps && s.phase === "race"; i++) s = answer(s, value?.(s));
  return s;
}
const stalled = (s: MAState) => s.log.some((l) => l.fx?.kind === "stalled");

describe("谁都动不了时本场立刻结束（规则书 p23 #5）", () => {
  it("惊艳者 + 黏黏怪 + 水管：已冲线的拿金牌，没冲线的不拿银牌", () => {
    const s = play(pack(["sw_the_hose", "sw_stunner", "gunk"], [23, 24, 24]), 30);
    expect(stalled(s)).toBe(true);
    expect(s.phase).toBe("choose");
    expect(s.players.at(-1)!.chips.map((c) => c.kind)).toEqual(["gold"]);
    expect(s.players.slice(0, -1).flatMap((p) => p.chips)).toEqual([]);
    expect(s.log.find((l) => l.fx?.kind === "podium")!.fx).toMatchObject({ places: [{ racer: "scoocher", place: 1 }] });
  });

  it("有选择但怎么选都动不了，也会结束", () => {
    const s = play(pack(["sw_the_hose", "sw_stunner", "gunk", "genius"], [23, 24, 24, 23]), 30, (q) => q.pending!.options.at(-1)!.value);
    expect(stalled(s)).toBe(true);
  });

  it("原地反复拿星星分不算能前进：结束，已得的分保留", () => {
    const start = pack(["sw_the_hose", "sw_stunner", "gunk", "sw_soulmate"], [0, 1, 1, 1], { track: "wild" });
    const bond = (q: MAState) => {
      q.race!.tokens.find((t) => t.racer === "sw_soulmate")!.secondWind = { soulmate: "gunk" };
      q.players[3].chips.push({ kind: "bronze", value: 1, race: 0 });
    };
    bond(start);
    const snapshot = JSON.parse(start.turn!.snapshot) as MAState;
    bond(snapshot);
    start.turn!.snapshot = JSON.stringify(snapshot);
    const s = play(start, 20);
    expect(stalled(s)).toBe(true);
    expect(s.players[3].chips.length).toBeGreaterThan(0);
    expect(s.players.slice(0, 4).flatMap((p) => p.chips).every((c) => c.kind === "bronze")).toBe(true);
  });

  it("还有人不受影响就继续比赛", () => {
    const s = play(pack(["sw_the_hose", "sw_stunner", "gunk", "banana"], [23, 24, 24, 5], { rolls: Array(8).fill(1) }), 8);
    expect(stalled(s)).toBe(false);
    expect(s.phase).toBe("race");
  });

  it("有人能不掷骰直接走就继续比赛，哪怕他一直选择掷骰", () => {
    const s = play(pack(["sw_the_hose", "sw_stunner", "gunk", "legs"], [3, 4, 4, 3]), 40, (q) => q.pending!.options.find((o) => o.value === "roll")?.value);
    expect(stalled(s)).toBe(false);
    expect(s.phase).toBe("race");
  });

  it("没有黏黏怪时水管每回合走 1 格，不算停住", () => {
    const s = play(pack(["sw_the_hose", "sw_stunner", "centaur"], [3, 4, 4]), 2);
    expect(stalled(s)).toBe(false);
  });

  it("旧房间没有这项设置，照旧重放", () => {
    const s = play(pack(["sw_the_hose", "sw_stunner", "gunk"], [23, 24, 24], { endStalledRace: false }), 60);
    expect(stalled(s)).toBe(false);
    expect(s.phase).toBe("race");
    expect(s.settings).not.toHaveProperty("endStalledRace");
  });
});

describe("船长、跳蛙的插队不会被当成停住", () => {
  // 插队转一圈后引擎会叫停并轮到别人，推演必须走同一条路，否则能跑完的比赛会被提前结束。
  for (const extra of ["skipper", "sw_hopfrog"])
    it(`${extra} 在惊艳者身边反复行动时，远处的选手还能前进`, () => {
      const s = play(pack([extra, "sw_stunner", "gunk", "banana"], [3, 4, 4, 1], { rolls: Array(6).fill(1) }), 6);
      expect(stalled(s)).toBe(false);
      expect(s.phase).toBe("race");
    });
});

describe("固定骰下永远没人能冲线", () => {
  const fixed = (dice: Record<string, number>, mastermind = 7) => {
    const s = pack(["sw_the_hose", "sw_stunner", "gunk", "sw_soulmate", "mastermind"], [25, 26, 26, 9, mastermind], { track: "twisty-twirl" });
    const set = (q: MAState) => {
      q.race!.twist = { triggered: true, remaining: [], drawn: [6], fixedDice: dice };
      q.race!.tokens.find((t) => t.racer === "sw_soulmate")!.secondWind = { soulmate: "mastermind" };
    };
    set(s);
    const snapshot = JSON.parse(s.turn!.snapshot) as MAState;
    set(snapshot);
    s.turn!.snapshot = JSON.stringify(snapshot);
    return s;
  };
  it("灵魂伴侣每回合传送回去再走同样两格：结束", () => {
    expect(stalled(play(fixed({ p1: 1, p2: 1, p3: 1, p4: 3, p5: 1, p6: 1 }), 20))).toBe(true);
  });
  it("军师走 5 格、能越过惊艳者冲线：继续比赛", () => {
    expect(stalled(play(fixed({ p1: 1, p2: 1, p3: 1, p4: 3, p5: 6, p6: 1 }, 8), 12))).toBe(false);
  });
});

describe("8 人整局里真的出现过的死循环（固定种子）", () => {
  /** 随机作答，直到有一场被提前结束、整局打完或走满 limit 步 */
  function run(seed: number, limit: number) {
    let a = seed;
    const pick = <T,>(xs: T[]) => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return xs[Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * xs.length)];
    };
    let s = createMAGame({
      players: Array.from({ length: 8 }, (_, i) => ({ id: "p" + i, name: "P" + i })),
      seed,
      settings: { races: 4, variant: "standard", deal: "draft", bananaBackwardPass: true, independentMasterminds: true, secondWindPreview: true, twistMatchDeck: true, endStalledRace: true },
    });
    for (let i = 0; i < limit && s.phase !== "over" && !stalled(s); i++) {
      let c: MACommand;
      if (s.phase === "draft") c = { type: "DRAFT", player: s.draft!.order[s.draft!.step], racer: pick(s.draft!.pool) };
      else if (s.phase === "choose") {
        const p = s.players.find((x) => !x.choices.length)!;
        c = { type: "CHOOSE", player: p.id, racer: pick(p.hand.filter((x) => !p.used.includes(x))) };
      } else c = { type: "ANSWER", player: s.pending!.player, value: pick(s.pending!.options).value };
      s = reduceMA(s, c);
    }
    return s;
  }
  it("惊艳者 + 巨婴：走过去又被推回来，也会结束，冠军保留", () => {
    const s = run(1000063, 400);
    expect(stalled(s)).toBe(true);
    expect(s.log.find((l) => l.fx?.kind === "podium")!.fx).toMatchObject({ race: 0, places: [{ racer: "sw_null", place: 1 }] });
  }, 20000);
  it("惊艳者 + 船长插队 + 水管 + 黏黏怪：同样结束", () => {
    expect(stalled(run(2000330, 600))).toBe(true);
  }, 20000);
});
