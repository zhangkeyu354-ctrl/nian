import { describe, expect, it } from "vitest";
import { createSP, reduceSP, assertInvariants, viewForSP, DOGS, TRICKS, yardTotal, type SPState, type Command } from "../src/index.ts";
import { botMove } from "../src/bot.ts";

function playOut(n: number, seed: number, set: "beginner" | "random" = "random") {
  let s = createSP(Array.from({ length: n }, (_, i) => "P" + i), { seed, tricks: set });
  let guard = 0;
  while (s.phase !== "FINISHED" && guard++ < 4000) {
    s = reduceSP(s, botMove(s, s.turn));
    assertInvariants(s);
  }
  return { s, guard };
}
/** 直接摆出局面方便测试 */
function setup(fn: (s: SPState) => void, tricks = ["howl", "walk", "run", "rollover", "fetch", "beg"] as any) {
  const s = createSP(["A", "B"], { seed: 7, tricks, first: 0 });
  fn(s);
  return s;
}

describe("数据", () => {
  it("32 张狗卡、22 块把戏，与 BGA 一致", () => {
    expect(DOGS).toHaveLength(32);
    expect(TRICKS).toHaveLength(22);
    expect(DOGS.find((d) => d.name === "Doog")).toMatchObject({ paws: 2, slots: [6, 5, 3, 2] });
    expect(DOGS.reduce((a, d) => a + d.paws, 0)).toBe(17);
    for (const c of ["green", "blue", "yellow", "purple"]) expect(TRICKS.filter((t) => t.color === c)).toHaveLength(5);
  });
});

describe("开局", () => {
  it("每人 2 张狗、1 个骨头、院子 1 颗骰；随机组合必含嚎叫和打滚且每色一块", () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = createSP(["A", "B", "C"], { seed, tricks: "random" });
      expect(s.players.every((p) => p.dogs.length === 2 && p.treats === 1 && p.yard.length === 1)).toBe(true);
      const ids = s.tricks.map((t) => t.id);
      expect(ids).toContain("howl");
      expect(ids).toContain("rollover");
      for (const c of ["green", "blue", "yellow", "purple"]) expect(TRICKS.filter((t) => t.color === c && ids.includes(t.id))).toHaveLength(1);
      assertInvariants(s);
    }
  });
});

describe("规则", () => {
  it("院子超过 7 爆院：狗卡和院子上的骰子全清，回合结束", () => {
    let s = setup((s) => {
      s.players[0].yard = [6];
      s.players[0].dogs[0].dice[0] = s.players[0].dogs[0].dice[0] ?? null;
    });
    const p0 = s.players[0];
    p0.dogs[0].dice[0] = DOGS[p0.dogs[0].card - 1].slots[0];
    s = reduceSP(s, { type: "TRICK", actor: 0, tile: 1 }); // 散步：掷 2
    const st = s.step!;
    expect(st.kind).toBe("PLACE");
    // 强行全埋
    s.step = { ...(st as any), dice: [6, 6] };
    s = reduceSP(s, { type: "PLACE", actor: 0, targets: ["yard", "yard"] });
    expect(s.players[0].yard).toEqual([]);
    expect(s.players[0].dogs.every((d) => d.dice.every((x) => x === null))).toBe(true);
    expect(s.turn).toBe(1);
    expect(s.log.some((l) => l.type === "BUST")).toBe(true);
  });
  it("院子正好 7 不爆", () => {
    let s = setup((s) => (s.players[0].yard = [3]));
    s = reduceSP(s, { type: "TRICK", actor: 0, tile: 0 }); // 嚎叫：掷 1
    s.step = { ...(s.step as any), dice: [4] };
    s = reduceSP(s, { type: "PLACE", actor: 0, targets: ["yard"] });
    expect(yardTotal(s.players[0])).toBe(7);
    expect(s.log.some((l) => l.type === "BUST")).toBe(false);
  });
  it("点数必须和格子一致，同一格不能放两颗", () => {
    let s = setup(() => {});
    s = reduceSP(s, { type: "TRICK", actor: 0, tile: 1 });
    const card = DOGS[s.players[0].dogs[0].card - 1];
    s.step = { ...(s.step as any), dice: [card.slots[0], card.slots[0]] };
    expect(() => reduceSP(s, { type: "PLACE", actor: 0, targets: [{ dog: 0, slot: 0 }, { dog: 0, slot: 0 }] })).toThrow("同一格");
    const wrong = card.slots[0] === 6 ? 5 : 6;
    s.step = { ...(s.step as any), dice: [wrong, 1] };
    expect(() => reduceSP(s, { type: "PLACE", actor: 0, targets: [{ dog: 0, slot: 0 }, "yard"] })).toThrow("点数");
  });
  it("填满所有狗自动计分、补抽，把戏继续", () => {
    let s = setup((s) => {
      const p = s.players[0];
      p.yard = [];
      p.dogs = [{ card: 14, dice: [null], scored: false }]; // 伯特：只有一个 1 格
      s.deck = s.deck.filter((c) => c !== 14);
      s.players[1].dogs = s.players[1].dogs.filter((d) => d.card !== 14);
      // 把多出来的牌还回牌堆以保持总数
    });
    // 修正牌数：把 p0 原来的狗放回牌堆
    const all = new Set([...s.deck, ...s.players.flatMap((p) => p.dogs.map((d) => d.card))]);
    for (let c = 1; c <= 32; c++) if (!all.has(c)) s.deck.push(c);
    s = reduceSP(s, { type: "TRICK", actor: 0, tile: 1 }); // 散步
    s.step = { ...(s.step as any), dice: [1, 2] };
    s = reduceSP(s, { type: "PLACE", actor: 0, targets: [{ dog: 0, slot: 0 }, "yard"] });
    expect(s.players[0].dogs[0].scored).toBe(true);
    expect(s.players[0].dogs).toHaveLength(2);
    expect(s.step?.kind).toBe("CHOICE"); // 散步还可以再掷 1 颗
  });
  it("花骨头重掷全部；追踪可只重掷部分；捡球必须放下所选点数的全部", () => {
    let s = setup(() => {}, ["howl", "track", "run", "rollover", "fetch", "beg"]);
    s = reduceSP(s, { type: "TRICK", actor: 0, tile: 4 }); // 捡球
    expect(s.step && s.step.kind === "PLACE" && s.step.dice.length).toBe(8);
    s.step = { ...(s.step as any), dice: [2, 2, 3, 4, 5, 6, 1, 2] };
    expect(() => reduceSP(s, { type: "PLACE", actor: 0, targets: ["yard", "discard", "discard", "discard", "discard", "discard", "discard", "discard"] })).toThrow();
    const ok = reduceSP(s, { type: "PLACE", actor: 0, targets: ["discard", "discard", "discard", "discard", "discard", "discard", "yard", "discard"] });
    expect(ok.players[0].yard.at(-1)).toBe(1);
    const r = reduceSP(s, { type: "REROLL", actor: 0 });
    expect(r.players[0].treats).toBe(0);
    expect(() => reduceSP(s, { type: "REROLL", actor: 0, pick: [0] })).toThrow("追踪");
  });
  it("只剩 1 块正面的把戏：放 1 个骨头，其余翻回正面", () => {
    let s = setup(() => {});
    s.tricks.forEach((t, i) => (t.up = i <= 1));
    s = reduceSP(s, { type: "TRICK", actor: 0, tile: 5 === 5 ? 1 : 1 });
    // 散步掷完放到院子并结束
    s.step = { ...(s.step as any), dice: [1, 1] };
    s.players[0].yard = [];
    s = reduceSP(s, { type: "PLACE", actor: 0, targets: ["yard", "yard"] });
    s = reduceSP(s, { type: "STOP", actor: 0 });
    expect(s.tricks.every((t) => t.up)).toBe(true);
    expect(s.tricks[0].treats).toBe(1);
  });
  it("寻宝：能凑 8 就必须正好 8", () => {
    let s = setup(() => {}, ["howl", "walk", "run", "rollover", "search", "beg"]);
    s.players[0].yard = [];
    s = reduceSP(s, { type: "TRICK", actor: 0, tile: 4 });
    s.step = { ...(s.step as any), dice: [5, 3, 1, 1, 1, 1, 1] };
    const t = (k: number[]) => [0, 1, 2, 3, 4, 5, 6].map((i) => (k.includes(i) ? "yard" : "discard")) as any;
    expect(() => reduceSP(s, { type: "PLACE", actor: 0, targets: t([0]) })).toThrow("8");
    const ok = reduceSP(s, { type: "PLACE", actor: 0, targets: t([1, 2, 3, 4, 5, 6]) });
    expect(ok.log.some((l) => l.type === "BUST")).toBe(true); // 8 点全埋会爆院
  });
  it("看门：比说的数字大的必须弃掉", () => {
    let s = setup(() => {}, ["howl", "walk", "run", "rollover", "guard", "beg"]);
    s.players[0].yard = [];
    s = reduceSP(s, { type: "TRICK", actor: 0, tile: 4, guard: 2 });
    s.step = { ...(s.step as any), dice: [1, 2, 3, 6] };
    expect(() => reduceSP(s, { type: "PLACE", actor: 0, targets: ["yard", "yard", "yard", "discard"] })).toThrow();
    const ok = reduceSP(s, { type: "PLACE", actor: 0, targets: ["yard", "yard", "discard", "discard"] });
    expect(yardTotal(ok.players[0])).toBe(3);
  });
  it("单人模式：Aila 在玩家回合后行动", () => {
    let s = createSP(["我"], { seed: 3 });
    expect(s.aila).toBeTruthy();
    s = reduceSP(s, { type: "TRICK", actor: 0, tile: s.tricks.findIndex((t) => t.id === "beg") });
    expect(s.log.some((l) => l.type === "AILA")).toBe(true);
    expect(s.turn).toBe(0);
  });
  it("视图不泄露牌序", () => {
    const s = createSP(["A", "B"], { seed: 1 });
    const v = viewForSP(s) as any;
    expect(v.deck).toBeUndefined();
    expect(v.rng).toBeUndefined();
    expect(v.top).toBe(s.deck[0]);
  });
});

describe("人机整局", () => {
  it("1–4 人、两种把戏组合各跑 40 局都能正常结束", () => {
    for (const n of [1, 2, 3, 4])
      for (const set of ["beginner", "random"] as const)
        for (let seed = 1; seed <= 40; seed++) {
          const { s, guard } = playOut(n, seed * 97 + n, set);
          expect(s.phase, `n=${n} seed=${seed} ${set}`).toBe("FINISHED");
          expect(guard).toBeLessThan(4000);
        }
  }, 20_000);
  it("每种把戏都会被人机用到并且不报错", () => {
    const used = new Set<string>();
    for (let seed = 1; seed <= 120; seed++) {
      let s = createSP(["A", "B", "C"], { seed, tricks: "random" });
      let g = 0;
      while (s.phase !== "FINISHED" && g++ < 4000) {
        const c: Command = botMove(s, s.turn);
        if (c.type === "TRICK") used.add(s.tricks[c.tile].id);
        s = reduceSP(s, c);
      }
    }
    expect(used.size).toBe(22);
  });
});
