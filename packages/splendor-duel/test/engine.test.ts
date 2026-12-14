import { describe, expect, it } from "vitest";
import { botMove } from "../src/bot.ts";
import {
  CF, COUNTERFEITERS, endPowers, payFor, handLimitCount,
  CARDS, COLORS, ROYALS, SPIRAL, assertInvariants, bonuses, card, colorPoints, createDuel, crowns, inLine, payment, points, reduceDuel, viewForDuel, zero,
  type Command, type DuelState, type Token,
} from "../src/index.ts";

const rng = (seed: number) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const run = (s: DuelState, ...cmds: Command[]) => cmds.reduce(reduceDuel, s);
/** 把棋盘整个换成指定内容（其余放回袋子，保持守恒） */
function setBoard(s: DuelState, cells: Record<number, Token>) {
  const pool = [...s.board.filter((x): x is Token => x !== null), ...s.bag];
  s.board = Array(25).fill(null);
  for (const [i, t] of Object.entries(cells)) { pool.splice(pool.indexOf(t), 1); s.board[Number(i)] = t; }
  s.bag = pool;
}
/** 把一张牌放进某人的牌区（从牌堆/桌上挪过来，保持守恒） */
function give(s: DuelState, seat: number, id: number, col = card(id).bonus) {
  for (const d of s.decks) { const i = d.indexOf(id); if (i >= 0) d.splice(i, 1); }
  for (const r of s.pyramid) { const i = r.indexOf(id); if (i >= 0) r[i] = s.decks[card(id).level - 1].pop() ?? null; }
  s.players[seat].cards.push({ id, col });
}
function putOnTable(s: DuelState, id: number, slot = 0) {
  const lv = card(id).level - 1;
  const old = s.pyramid[lv][slot];
  if (old === id) return;
  const at = s.pyramid[lv].indexOf(id);
  if (at >= 0) { s.pyramid[lv][at] = old; s.pyramid[lv][slot] = id; return; }
  const i = s.decks[lv].indexOf(id);
  if (i >= 0) s.decks[lv].splice(i, 1);
  if (old !== null) s.decks[lv].push(old);
  s.pyramid[lv][slot] = id;
}

describe("数据", () => {
  it("67 张珠宝卡、4 张皇室卡，总分 92、皇冠 28", () => {
    expect(CARDS.length).toBe(67);
    expect([1, 2, 3].map((l) => CARDS.filter((c) => c.level === l).length)).toEqual([30, 24, 13]);
    expect(createDuel(["a", "b"], { seed: 1 }).royals.length).toBe(4);
    expect(ROYALS.length).toBe(12);
    expect(CARDS.reduce((t, c) => t + c.points, 0)).toBe(92);
    expect(CARDS.reduce((t, c) => t + c.crowns, 0)).toBe(28);
  });
  it("螺旋顺序覆盖全部 25 格，从正中间开始", () => {
    expect(new Set(SPIRAL).size).toBe(25);
    expect(SPIRAL[0]).toBe(12);
  });
});

describe("开局", () => {
  it("棋盘 25 枚全满，金字塔 5/4/3，后手 1 张特权", () => {
    const s = createDuel(["甲", "乙"], { seed: 1, start: 0 });
    expect(s.board.every((x) => x !== null)).toBe(true);
    expect(s.bag.length).toBe(0);
    expect(s.pyramid.map((r) => r.length)).toEqual([5, 4, 3]);
    expect(s.players.map((p) => p.privileges)).toEqual([0, 1]);
    assertInvariants(s);
  });
});

describe("拿宝石", () => {
  it("相邻直线 1~3 枚；有间隔、拐弯、黄金混拿都不行", () => {
    expect(inLine([0, 1, 2])).toBe(true);
    expect(inLine([0, 6, 12])).toBe(true);
    expect(inLine([4, 8, 12])).toBe(true);
    expect(inLine([0, 2])).toBe(false);
    expect(inLine([0, 1, 6])).toBe(false);
    const s = createDuel(["甲", "乙"], { seed: 2, start: 0 });
    setBoard(s, { 0: "red", 1: "red", 2: "gold", 5: "blue", 10: "green" });
    expect(() => reduceDuel(s, { actor: 0, type: "TAKE", cells: [0, 1, 2] })).toThrow(/黄金/);
    expect(() => reduceDuel(s, { actor: 0, type: "TAKE", cells: [1, 10] })).toThrow(/直线/);
    const t = reduceDuel(s, { actor: 0, type: "TAKE", cells: [0, 1] });
    expect(t.players[0].gems.red).toBe(2);
    expect(t.turn).toBe(1);
    assertInvariants(t);
  });
  it("一次拿 3 枚同色：对手得 1 特权；拿 2 珍珠也一样", () => {
    const s = createDuel(["甲", "乙"], { seed: 3, start: 0 });
    setBoard(s, { 0: "red", 1: "red", 2: "red", 10: "pearl", 11: "pearl" });
    const t = reduceDuel(s, { actor: 0, type: "TAKE", cells: [0, 1, 2] });
    expect(t.players[1].privileges).toBe(2);
    const u = reduceDuel(t, { actor: 1, type: "TAKE", cells: [10, 11] });
    expect(u.players[0].privileges).toBe(1);
  });
  it("桌上特权没了就从对手那里拿", () => {
    const s = createDuel(["甲", "乙"], { seed: 4, start: 0 });
    s.players[1].privileges = 3;
    setBoard(s, { 0: "red", 1: "red", 2: "red" });
    const t = reduceDuel(s, { actor: 0, type: "TAKE", cells: [0, 1, 2] });
    expect(t.players[1].privileges).toBe(3); // 已经 3 张，不再拿
    s.players[1].privileges = 2;
    s.players[0].privileges = 1;
    const u = reduceDuel(s, { actor: 0, type: "TAKE", cells: [0, 1, 2] });
    expect(u.players.map((p) => p.privileges)).toEqual([0, 3]);
  });
});

describe("特权与补充", () => {
  it("特权每张拿 1 枚非黄金，任意位置；补充后不能再用", () => {
    const s = createDuel(["甲", "乙"], { seed: 5, start: 1 });
    setBoard(s, { 0: "red", 24: "pearl", 12: "gold" });
    s.players[1].privileges = 2;
    expect(() => reduceDuel(s, { actor: 1, type: "PRIVILEGE", cells: [12] })).toThrow(/黄金/);
    const t = reduceDuel(s, { actor: 1, type: "PRIVILEGE", cells: [0, 24] });
    expect(t.players[1].gems.red).toBe(1);
    expect(t.players[1].gems.pearl).toBe(1);
    expect(t.players[1].privileges).toBe(0);
    expect(t.turn).toBe(1); // 还要做主行动
    const u = reduceDuel(t, { actor: 1, type: "REFILL" });
    expect(u.players[0].privileges).toBe(2); // 先手开局没有，后手开局 1 张；乙先手，所以甲本来就有 1 张
    expect(u.board.filter((x) => x).length).toBe(25 - 2); // 手里拿着 2 枚
    expect(() => reduceDuel(u, { actor: 1, type: "REFILL" })).toThrow();
    assertInvariants(u);
  });
  it("拿不了也买不了时必须先补充", () => {
    const s = createDuel(["甲", "乙"], { seed: 6, start: 0 });
    setBoard(s, {});
    expect(() => reduceDuel(s, { actor: 0, type: "TAKE", cells: [0] })).toThrow();
    const v = viewForDuel(s, 0);
    expect(v.mustRefill).toBe(true);
  });
});

describe("扣牌与买牌", () => {
  it("拿 1 枚黄金后扣一张牌（明牌或牌堆顶）", () => {
    const s = createDuel(["甲", "乙"], { seed: 7, start: 0 });
    const t = run(s, { actor: 0, type: "TAKE", cells: [s.board.indexOf("gold")] });
    expect(t.phase).toBe("RESERVE");
    const u = reduceDuel(t, { actor: 0, type: "RESERVE", level: 3, slot: "deck" });
    expect(u.players[0].reserved[0].hidden).toBe(true);
    expect(viewForDuel(u, 1).players[0].reserved[0].id).toBeNull();
    expect(u.turn).toBe(1);
    assertInvariants(u);
  });
  it("珍珠不能被折扣抵，黄金可以当任何东西用（包括珍珠）", () => {
    const id = CARDS.findIndex((c) => c.cost.blue === 2 && c.cost.green === 2 && c.cost.pearl === 1);
    const blueCard = CARDS.findIndex((c) => c.bonus === "blue" && c.level === 1);
    const p = { name: "甲", gems: { ...zero(), blue: 1, green: 2, gold: 1 }, cards: [{ id: blueCard, col: "blue" as const }], reserved: [], royals: [], privileges: 0 };
    expect(payment(p, id)).toEqual({ blue: 1, green: 2, gold: 1 });
    p.gems.gold = 0;
    expect(payment(p, id)).toBeNull();
  });
  it("买百搭卡要先有带颜色的牌，买完选一列", () => {
    const s = createDuel(["甲", "乙"], { seed: 9, start: 0 });
    const wild = CARDS.find((c) => c.wild && c.level === 1)!.id;
    putOnTable(s, wild, 0);
    const p = s.players[0];
    // 给足宝石：从棋盘拿（守恒）
    for (const [k, n] of Object.entries(card(wild).cost)) for (let i = 0; i < n!; i++) { const j = s.board.indexOf(k as Token); if (j >= 0) { s.board[j] = null; p.gems[k as Token]++; } else { s.bag.splice(s.bag.indexOf(k as Token), 1); p.gems[k as Token]++; } }
    expect(() => reduceDuel(s, { actor: 0, type: "BUY", id: wild })).toThrow(/百搭/);
    give(s, 0, CARDS.find((c) => c.bonus === "green" && c.level === 1 && !c.ab.length)!.id);
    const t = reduceDuel(s, { actor: 0, type: "BUY", id: wild });
    expect(t.phase).toBe("JOKER");
    expect(() => reduceDuel(t, { actor: 0, type: "JOKER", col: "red" })).toThrow();
    const u = reduceDuel(t, { actor: 0, type: "JOKER", col: "green" });
    expect(bonuses(u.players[0]).green).toBe(2);
    expect(colorPoints(u.players[0]).green).toBe(card(wild).points);
    assertInvariants(u);
  });
});

describe("能力与皇室卡", () => {
  it("皇冠到 3 时选皇室卡；拿特权的皇室卡立刻给特权", () => {
    const s = createDuel(["甲", "乙"], { seed: 10, start: 0 });
    const crownCards = CARDS.filter((c) => c.crowns === 1 && c.level === 1).map((c) => c.id);
    give(s, 0, crownCards[0]);
    give(s, 0, crownCards[1]);
    const id = crownCards[2];
    putOnTable(s, id, 0);
    const p = s.players[0];
    for (const [k, n] of Object.entries(card(id).cost)) for (let i = 0; i < n!; i++) { const j = s.board.indexOf(k as Token); s.board[j] = null; p.gems[k as Token]++; }
    expect(bonuses(p)).toBeTruthy();
    const t = reduceDuel(s, { actor: 0, type: "BUY", id });
    expect(crowns(t.players[0])).toBe(3);
    expect(t.phase).toBe("ROYAL");
    const scroll = ROYALS.find((r: { ab: string[] }) => r.ab.includes("privilege"))!.id;
    const u = reduceDuel(t, { actor: 0, type: "ROYAL", id: scroll });
    expect(u.players[0].privileges).toBe(1);
    expect(points(u.players[0])).toBe(2);
    expect(u.turn).toBe(1);
    assertInvariants(u);
  });
  it("再来一回合：同一个人继续", () => {
    const s = createDuel(["甲", "乙"], { seed: 11, start: 0 });
    const id = CARDS.find((c) => c.ab.includes("again") && c.level === 1)!.id;
    putOnTable(s, id, 0);
    const p = s.players[0];
    for (const [k, n] of Object.entries(card(id).cost)) for (let i = 0; i < n!; i++) { const j = s.board.indexOf(k as Token); s.board[j] = null; p.gems[k as Token]++; }
    const t = reduceDuel(s, { actor: 0, type: "BUY", id });
    expect(t.turn).toBe(0);
    expect(t.phase).toBe("TURN");
  });
});

describe("人机整局", () => {
  it("人机对打 120 局都能正常结束，宝石、卡牌、特权始终守恒", () => {
    let turns = 0;
    const by = { points: 0, crowns: 0, color: 0 };
    for (let g = 0; g < 120; g++) {
      let s = createDuel(["机甲", "机乙"], { seed: 7000 + g, start: g % 2 });
      const rand = rng(g + 3);
      let steps = 0;
      while (s.phase !== "FINISHED") {
        const c = botMove(s, s.turn, rand);
        expect(c, `第 ${g} 局卡住：${s.phase}`).not.toBeNull();
        s = reduceDuel(s, c!);
        assertInvariants(s);
        if (++steps > 3000) throw Error(`第 ${g} 局太长了`);
      }
      expect(s.winner).not.toBeNull();
      for (const w of s.winBy) by[w]++;
      turns += s.round;
    }
    expect(turns / 120).toBeLessThan(40);
    // 三种胜利方式都会出现
    expect(by.points).toBeGreaterThan(0);
    expect(by.crowns + by.color).toBeGreaterThan(0);
  }, 120_000);
});

describe("扩展：赝品商", () => {
  it("开局：袋子多 4 枚玻璃（棋盘 25 格放满、袋里剩 4 枚），3 张赝品商卡，皇室卡 12 选 4", () => {
    const s = createDuel(["甲", "乙"], { seed: 21, start: 0, counterfeiters: true });
    expect(s.board.every((x) => x !== null)).toBe(true);
    expect(s.bag.length).toBe(4);
    expect(s.cfRow.length).toBe(3);
    expect(s.royals.length).toBe(4);
    expect(s.royalBox.length).toBe(8);
    expect(COUNTERFEITERS.length).toBe(17);
    assertInvariants(s);
  });
  it("玻璃换算：付 1 枚玻璃抵 2 个绿色；玻璃不够可以用黄金补", () => {
    const p = { gems: { ...zero(), glass: 1, green: 2 }, cards: [], cf: [0] };
    expect(payFor(p, { green: 4 })).toEqual({ green: 2, glass: 1 });
    const q = { gems: { ...zero(), gold: 1, green: 2 }, cards: [], cf: [0] };
    expect(payFor(q, { green: 4 })).toEqual({ green: 2, gold: 1 });
    const r = { gems: { ...zero(), green: 2 }, cards: [], cf: [0] };
    expect(payFor(r, { green: 4 })).toBeNull();
    // 「任选一色 −3」只能用一次
    const any3 = { gems: { ...zero(), glass: 4 }, cards: [], cf: [5] };
    expect(payFor(any3, { red: 3 })).toEqual({ glass: 2 });
    expect(payFor(any3, { red: 3, blue: 3 })).toBeNull();
  });
  it("玻璃不算 10 枚上限（有那张赝品商时）", () => {
    const p = { gems: { ...zero(), glass: 3, red: 9 }, cards: [], cf: [CF.GLASS_FREE] };
    expect(handLimitCount(p)).toBe(9);
    expect(handLimitCount({ ...p, cf: [] })).toBe(12);
  });
  it("回合结束能力：付 1 玻璃 + 1 特权再来一回合", () => {
    let s = createDuel(["甲", "乙"], { seed: 22, start: 0, counterfeiters: true });
    // 把「再来一回合」赝品商给甲，借 1 枚玻璃（从袋子拿，守恒）
    for (const arr of [s.cfDeck, s.cfRow]) { const i = arr.indexOf(CF.AGAIN); if (i >= 0) arr.splice(i, 1, ...(arr === s.cfRow ? [s.cfDeck.pop()!] : [])); }
    s.players[0].cf.push(CF.AGAIN);
    const gi = s.bag.indexOf("glass");
    if (gi >= 0) { s.bag.splice(gi, 1); } else { s.board[s.board.indexOf("glass")] = null; }
    s.players[0].gems.glass = 1;
    s.players[0].privileges = 1;
    s.players[1].privileges = 0;
    assertInvariants(s);
    const line = [0, 1, 2].filter((i) => s.board[i] && s.board[i] !== "gold");
    s = reduceDuel(s, { actor: 0, type: "TAKE", cells: [line[0]] });
    expect(s.phase).toBe("ENDPOWER");
    expect(endPowers(s, 0)).toContain(CF.AGAIN);
    s = reduceDuel(s, { actor: 0, type: "ENDPOWER", power: CF.AGAIN });
    expect(s.turn).toBe(0);
    expect(s.players[0].privileges).toBe(0);
    expect(s.players[0].gems.glass).toBe(0);
    assertInvariants(s);
  });
  it.each([0, 1, 2])("人机开赝品商对打 60 局（第 %i 组）都能正常结束，所有东西守恒", (k) => {
    for (let g = 0; g < 60; g++) {
      let s = createDuel(["机甲", "机乙"], { seed: 9100 + k * 100 + g, start: g % 2, counterfeiters: true });
      const rand = rng(g * 7 + k);
      let steps = 0;
      while (s.phase !== "FINISHED") {
        const c = botMove(s, s.turn, rand);
        expect(c, `第 ${g} 局卡住：${s.phase}`).not.toBeNull();
        s = reduceDuel(s, c!);
        assertInvariants(s);
        if (++steps > 4000) throw Error(`第 ${g} 局太长了`);
      }
      expect(s.winner).not.toBeNull();
    }
  }, 120_000);
});
