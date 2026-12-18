import { describe, expect, it } from "vitest";
import {
  applyPkmAction, assertPkmInvariants, choosePkmAutoAction, createPkmGame, getPkmCard,
  getPkmCardProvenance, PKM_BALLS, PKM_COLORS, PKM_KOREAN_CARDS, PKM_POKEDEX, PKM_STAGES,
  pkmBallCount, pkmBonuses, pkmScore, viewPkmGame,
  type PkmGameState, type PkmPlayerState, type PkmTokens,
} from "../src/index.ts";

type PlayerFixture = Partial<Omit<PkmPlayerState, "id" | "balls">> & { balls?: Partial<PkmTokens> };
function board(opts: { a?: PlayerFixture; b?: PlayerFixture; front?: string[] } = {}): PkmGameState {
  const s = createPkmGame(["a", "b"], { seed: 1 });
  for (const [i, ply] of [opts.a, opts.b].entries()) {
    const who = s.players[i];
    if (!ply) continue;
    for (const key of ["captured", "reserved", "tucked"] as const) if (ply[key]) who[key] = [...ply[key]!];
    for (const ball of PKM_BALLS) {
      who.balls[ball] = ply.balls?.[ball] ?? 0;
      s.supply[ball] -= who.balls[ball];
    }
  }
  const used = new Set(s.players.flatMap((p) => [...p.captured, ...p.reserved, ...p.tucked]).concat(opts.front ?? []));
  for (const stage of PKM_STAGES) {
    const forced = (opts.front ?? []).filter((id) => getPkmCard(id).stage === stage);
    const others = PKM_KOREAN_CARDS.filter((card) => card.stage === stage && !used.has(card.id)).map((card) => card.id);
    s.market[stage] = forced.concat(others.splice(0, s.market[stage].length - forced.length));
    s.decks[stage] = others;
  }
  assertPkmInvariants(s);
  return s;
}

const SEEDS = [0, 1, 17, 131, 6303];
const TWOPINK = { type: "take", balls: { pink: 2 } } as const;
const TWORED = { type: "take", balls: { red: 2 } } as const;
const BULBA = "pkm-001-1";
const IVY = "pkm-002-1";
const IVY_OTHER = "pkm-002-2";
const CATERPIE = "pkm-010-1";
const SNORLAX = "pkm-143-1";

describe("韩版牌表、库存、先手", () => {
  it("90 张、55 种、35/30/15/5/5；同物种多实体；保留校勘状态", () => {
    expect(PKM_KOREAN_CARDS).toHaveLength(90);
    expect(PKM_POKEDEX).toHaveLength(55);
    expect(PKM_POKEDEX.every(entry => Object.keys(entry).sort().join(",") === "dex,name")).toBe(true);
    expect(Object.fromEntries(PKM_KOREAN_CARDS.map(({ dex, name }) => [dex, name]))).toEqual(
      Object.fromEntries(PKM_POKEDEX.map(({ dex, name }) => [dex, name])),
    );
    expect(PKM_STAGES.map((tier) => PKM_KOREAN_CARDS.filter((c) => c.stage === tier).length)).toEqual([35, 30, 15, 5, 5]);
    expect(PKM_KOREAN_CARDS.filter((c) => c.requiresMaster)).toHaveLength(10);
    expect(PKM_KOREAN_CARDS.filter((c) => c.evolution)).toHaveLength(65);
    expect(getPkmCard(BULBA)).toMatchObject({ name: "妙蛙种子", dex: 1, evolution: { toDex: 2, color: "pink", amount: 3 } });
    expect(getPkmCard(IVY).id).not.toBe(getPkmCard(IVY_OTHER).id);
    expect(getPkmCard(IVY).cost).not.toEqual(getPkmCard(IVY_OTHER).cost);
    expect(getPkmCard(SNORLAX)).toMatchObject({ stage: "rare", requiresMaster: true, bonus: { color: "pink", amount: 2 } });
    expect(getPkmCardProvenance(IVY).status).toBe("CHECK_REQUIRED");
  });

  it.each([[2, 4], [3, 5], [4, 7]])("%i 人开局，每色 %i，五颗大师球", (n, count) => {
    const ids = Array.from({ length: n }, (_, i) => String(i + 1));
    const opts = { seed: 6303, firstPlayerId: ids[n - 1] };
    const s = createPkmGame(ids, opts);
    expect(s).toEqual(createPkmGame(ids, opts));
    expect(s.market.rare).toHaveLength(1);
    expect(s.market.legendary).toHaveLength(1);
    expect(viewPkmGame(s, ids[0]).deckCounts).toEqual({ 1: 31, 2: 26, 3: 11, rare: 4, legendary: 4 });
    expect(PKM_COLORS.map((color) => s.supply[color])).toEqual(Array(5).fill(count));
    expect(s.supply.master).toBe(5);
    expect(s.firstPlayerId).toBe(opts.firstPlayerId);
    expect(s.turnPlayerId).toBe(opts.firstPlayerId);
    expect(() => applyPkmAction(s, ids[0], TWORED)).toThrow("还没轮到");
    assertPkmInvariants(s);
  });

  it("拒绝非法人数、重复座位、错误先手、错误种子与未开放扩展", () => {
    expect(() => createPkmGame(["a"])).toThrow("2 至 4");
    expect(() => createPkmGame(["a", "a"])).toThrow("座位");
    expect(() => createPkmGame(["a", "b"], { firstPlayerId: "x" })).toThrow("先手");
    expect(() => createPkmGame(["a", "b"], { seed: -1 })).toThrow("种子");
    expect(() => createPkmGame(["a", "b"], { variant: "fan-expansion" as "korean" })).toThrow("尚未开放");
  });
});

describe("取球、预订、捕捉和隐私", () => {
  it("双取前至少四颗；有三色不准少拿；不能直接取大师球；原状态不动", () => {
    const s = createPkmGame(["a", "b"], { seed: 0 });
    expect(() => applyPkmAction(s, "a", { type: "take", balls: { red: 1, pink: 1 } })).toThrow("不能一起拿");
    expect(() => applyPkmAction(s, "a", { type: "take", balls: { master: 1 } })).toThrow("不能一起拿");
    expect(() => applyPkmAction(s, "a", { type: "take", balls: { red: -1 } })).toThrow("数量");
    const next = applyPkmAction(s, "a", TWORED);
    expect(next.supply.red).toBe(2);
    expect(s.supply.red).toBe(4);
    expect(next.players[0].balls.red).toBe(2);
    expect(next.turnPlayerId).toBe("b");
    expect(() => applyPkmAction(next, "b", TWORED)).toThrow("四颗");
    const three = applyPkmAction(next, "b", { type: "take", balls: { red: 1, blue: 1, black: 1 } });
    expect(three.turnPlayerId).toBe("a");
    expect(three.round).toBe(2);
    assertPkmInvariants(three);
  });

  it.each([2, 1])("只剩 %i 个颜色时可以从每种取一颗", (left) => {
    const s = board({ a: { balls: { red: 4, blue: 4 } }, b: { balls: { black: 4, pink: left === 1 ? 4 : 0 } } });
    const balls = left === 2 ? { pink: 1, yellow: 1 } : { yellow: 1 };
    const after = applyPkmAction(s, "a", { type: "take", balls });
    assertPkmInvariants(after);
  });

  it("暗抽只给本人内容，不动明牌；五颗大师球缺货也可订；拒稀有与上限", () => {
    const s = board({ b: { balls: { master: 5 } }, front: [SNORLAX] });
    const ref = s.decks[1][0];
    expect(() => applyPkmAction(s, "a", { type: "reserve", source: { kind: "market", cardId: SNORLAX } })).toThrow("不能预订");
    const next = applyPkmAction(s, "a", { type: "reserve", source: { kind: "deck", stage: 1 } });
    expect(next.supply.master).toBe(0);
    expect(next.market[1]).toEqual(s.market[1]);
    expect(viewPkmGame(next, "a").own?.reserved[0].id).toBe(ref);
    expect(viewPkmGame(next, "b").players[0].reservedCount).toBe(1);
    expect(JSON.stringify(viewPkmGame(next, "b"))).not.toContain(ref);
    expect(JSON.stringify(viewPkmGame(next, null))).not.toContain(ref);
    expect(viewPkmGame(next, null).own).toBeNull();
    expect(viewPkmGame(next, "a").legal).toBeNull();
    expect(() => applyPkmAction(next, "b", { type: "capture", cardId: ref })).toThrow("自己预订");
    const full = board({ a: { reserved: [BULBA, IVY, IVY_OTHER] } });
    expect(() => applyPkmAction(full, "a", { type: "reserve", source: { kind: "deck", stage: 2 } })).toThrow("三张");
  });

  it("明牌预订补同阶，拿原空位；预订上限正确；牌堆空留空", () => {
    const s = board({ front: [BULBA] });
    const [firstReplacement] = s.decks[1];
    const next = applyPkmAction(s, "a", { type: "reserve", source: { kind: "market", cardId: BULBA } });
    expect(next.market[1][0]).toBe(firstReplacement);
    expect(next.players[0].reserved).toEqual([BULBA]);
    expect(next.players[0].balls.master).toBe(1);
    const endDeck = board({ front: [BULBA] });
    endDeck.players[1].captured.push(...endDeck.decks[1].splice(0));
    const after = applyPkmAction(endDeck, "a", { type: "reserve", source: { kind: "market", cardId: BULBA } });
    expect(after.market[1][0]).toBeNull();
    expect(viewPkmGame(after, "a").deckCounts[1]).toBe(0);
    assertPkmInvariants(after);
  });

  it("折扣不会消耗，普通牌可零费用，支持从自己的预订捕捉", () => {
    const yellow = PKM_KOREAN_CARDS.filter((c) => c.bonus.color === "yellow" && (c.stage === 3 || c.stage === "rare")).map((c) => c.id);
    expect(yellow.length).toBeGreaterThanOrEqual(4);
    const own = board({ a: { reserved: [BULBA], captured: yellow } });
    expect(pkmBonuses(own.players[0]).yellow).toBeGreaterThanOrEqual(4);
    const after = applyPkmAction(own, "a", { type: "capture", cardId: BULBA });
    expect(after.players[0].balls).toEqual(own.players[0].balls);
    expect(after.players[0].reserved).toHaveLength(0);
    expect(after.players[0].captured).toContain(BULBA);
    expect(pkmScore(after.players[0])).toBe(pkmScore(own.players[0]) + 1);
    assertPkmInvariants(after);
  });

  it("稀有和传说必须独立支付大师球，不和万能替代的同一颗混用", () => {
    const s = board({ a: { balls: { red: 2, black: 1, master: 3 } }, front: [SNORLAX] });
    expect(() => applyPkmAction(s, "a", { type: "capture", cardId: SNORLAX, payment: { red: 2, black: 1, master: 2 } })).toThrow("大师球");
    const after = applyPkmAction(s, "a", { type: "capture", cardId: SNORLAX });
    expect(after.players[0].balls.master).toBe(0);
    expect(after.players[0].balls.red).toBe(0);
    expect(after.supply.master).toBe(5);
    expect(pkmBonuses(after.players[0]).pink).toBe(2);
    assertPkmInvariants(after);
    const other = board({ a: { balls: { red: 3, black: 2, master: 2 } }, front: [SNORLAX] });
    const explicit = applyPkmAction(other, "a", { type: "capture", cardId: SNORLAX, payment: { red: 2, black: 2, master: 2 } });
    expect(explicit.players[0].balls.red).toBe(1);
    expect(explicit.players[0].balls.master).toBe(0);
    const noMaster = board({ a: { balls: { red: 3, black: 2 } }, front: [SNORLAX] });
    expect(() => applyPkmAction(noMaster, "a", { type: "capture", cardId: SNORLAX })).toThrow("大师球");
    const legend = board({ a: { balls: { red: 3, black: 3, yellow: 3, master: 1 } }, front: ["pkm-151-1"] });
    const caught = applyPkmAction(legend, "a", { type: "capture", cardId: "pkm-151-1" });
    expect(caught.players[0].captured).toContain("pkm-151-1");
    expect(pkmBallCount(caught.players[0].balls)).toBe(0);
  });
});

describe("回合末、进化、图鉴与等轮结算", () => {
  it("先退到十球，再可从两张同物种选一张进化，替换不花球，旧卡只入板下／图鉴", () => {
    const start = board({
      a: { balls: { red: 2, blue: 3, black: 2, yellow: 2, master: 1 }, captured: [BULBA, CATERPIE, SNORLAX] },
      front: [IVY, IVY_OTHER],
    });
    const before = pkmScore(start.players[0]);
    const overflow = applyPkmAction(start, "a", TWOPINK);
    expect(overflow.phase).toBe("discard");
    expect(pkmBallCount(overflow.players[0].balls)).toBe(12);
    expect(() => applyPkmAction(overflow, "a", { type: "evolve", fromId: BULBA, toId: IVY })).toThrow("球数");
    expect(() => applyPkmAction(overflow, "a", { type: "discard", balls: { pink: 1 } })).toThrow("十颗");
    const evolve = applyPkmAction(overflow, "a", { type: "discard", balls: { pink: 1, master: 1 } });
    expect(viewPkmGame(evolve, "a").legal?.evolutions.filter((e) => e.fromId === BULBA).map((e) => e.toId)).toEqual([IVY, IVY_OTHER]);
    const after = applyPkmAction(evolve, "a", { type: "evolve", fromId: BULBA, toId: IVY_OTHER });
    expect(after.players[0].balls).toEqual(evolve.players[0].balls);
    expect(after.players[0].captured).toContain(IVY_OTHER);
    expect(after.players[0].captured).not.toContain(BULBA);
    expect(after.players[0].tucked).toEqual([BULBA]);
    expect(pkmScore(after.players[0])).toBe(before + getPkmCard(IVY_OTHER).points - getPkmCard(BULBA).points);
    expect(pkmBonuses(after.players[0]).yellow).toBe(pkmBonuses(start.players[0]).yellow);
    expect(viewPkmGame(after, "a").own?.pokedex).toEqual([1, 2, 10, 143]);
    expect(viewPkmGame(after, "b").players[0].evolutionCount).toBe(1);
    expect(viewPkmGame(after, "b").own?.pokedex).toEqual([]);
    expect(() => applyPkmAction(after, "a", { type: "evolve", fromId: BULBA, toId: IVY })).toThrow("没轮到");
    assertPkmInvariants(after);
  });

  it("球不能替代进化折扣；可用本回合从场上预订的目标；进化可跳过", () => {
    const noBonus = board({ a: { balls: { pink: 4 }, captured: [BULBA] }, front: [IVY] });
    expect(applyPkmAction(noBonus, "a", TWORED).turnPlayerId).toBe("b");
    const ready = board({ a: { captured: [BULBA, CATERPIE, SNORLAX] }, front: [IVY] });
    const reserved = applyPkmAction(ready, "a", { type: "reserve", source: { kind: "market", cardId: IVY } });
    expect(reserved.phase).toBe("evolution");
    expect(applyPkmAction(reserved, "a", { type: "skipEvolution" }).players[0].reserved).toContain(IVY);
    const evolved = applyPkmAction(reserved, "a", { type: "evolve", fromId: BULBA, toId: IVY });
    expect(evolved.players[0].reserved).not.toContain(IVY);
    expect(evolved.market).toEqual(reserved.market);
  });

  it("只有没有合法主动作才允许系统接管跳过", () => {
    const s = board();
    expect(() => applyPkmAction(s, "a", { type: "pass" })).toThrow("不能跳过");
    const priced = PKM_KOREAN_CARDS.filter((c) => c.cost.yellow > 0 || c.cost.pink > 0);
    const stage = (tier: 1 | 2 | 3, start: number, end: number) => priced.filter((c) => c.stage === tier).slice(start, end).map((c) => c.id);
    const dead = board({
      a: { balls: { red: 4, blue: 4, black: 2 }, reserved: stage(3, 4, 7) },
      b: { balls: { black: 2, pink: 4, yellow: 4 } },
      front: [...stage(1, 0, 4), ...stage(2, 0, 4), ...stage(3, 0, 4)],
    });
    expect(dead.players[0].reserved).toHaveLength(3);
    expect(viewPkmGame(dead, "a").legal?.captures).toEqual([]);
    expect(choosePkmAutoAction(dead, "a")).toEqual({ type: "pass" });
    expect(applyPkmAction(dead, "a", { type: "pass" }).turnPlayerId).toBe("b");
  });

  it("过 18 不抢掉最后一人的回合；先比较进化、再桌面数，三项相同并列", () => {
    const cardsA = ["pkm-003-1", "pkm-006-1", "pkm-009-1", "pkm-018-1"];
    const cardsB = ["pkm-065-1", "pkm-149-1", "pkm-012-1", "pkm-015-1"];
    // A has 17 before capture; adding the one-point Bulbasaur triggers equality at 18.
    const initial = board({
      a: { captured: ["pkm-003-1", "pkm-006-1", "pkm-012-1", "pkm-018-1"], balls: { yellow: 4 } },
      b: { captured: ["pkm-065-1", "pkm-149-1"], balls: { pink: 0 } },
      front: [BULBA],
    });
    const pending = applyPkmAction(initial, "a", { type: "capture", cardId: BULBA });
    expect(pending.phase).not.toBe("finished");
    expect(pending.finalRound).toBe(true);
    expect(pending.turnPlayerId).toBe("b");
    expect(applyPkmAction(pending, "b", TWORED).phase).toBe("finished");
    for (const [aCards, aTuck, bTuck, winners] of [
      [cardsA, [BULBA], [], ["a"]],
      [cardsA, [], [], ["a", "b"]],
      [["pkm-003-1", "pkm-006-1", "pkm-009-1", "pkm-001-1", "pkm-004-1", "pkm-007-1"], [], [], ["a"]],
    ] as const) {
      const tie = board({ a: { captured: [...aCards], tucked: [...aTuck] }, b: { captured: cardsB, tucked: [...bTuck] } });
      tie.finalRound = true;
      tie.turnPlayerId = "b";
      tie.turnNumber = 2;
      const result = applyPkmAction(tie, "b", TWORED);
      expect(result.phase).toBe("finished");
      expect(result.ranking[0].score).toBe(18);
      expect(result.ranking[1].score).toBe(18);
      expect(result.winners).toEqual(winners);
      assertPkmInvariants(result);
    }
  });

  it.each([2, 3, 4])("%i 人：5 种洗牌固定种子全部实际打完且逐步守恒", (n) => {
    for (const seed of SEEDS) {
      const ids = Array.from({ length: n }, (_, i) => String(i + 1));
      let s = createPkmGame(ids, { seed, firstPlayerId: ids[n - 1] });
      for (let step = 0; step < 600 && s.phase !== "finished"; step++) {
        assertPkmInvariants(s);
        const actor = s.turnPlayerId!;
        const action = choosePkmAutoAction(s, actor);
        expect(action).not.toBeNull();
        s = applyPkmAction(s, actor, action!);
      }
      assertPkmInvariants(s);
      expect(s.phase).toBe("finished");
      expect(s.turnNumber).toBe(s.round * n);
      expect(s.ranking[0].score).toBeGreaterThanOrEqual(18);
      expect(s.players.some((p) => p.tucked.length > 0)).toBe(true);
    }
  });
});
