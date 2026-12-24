import { describe, expect, it } from "vitest";
import { apply, ARTHUR_ROW, arrange, arthurRow, CARDS, choices, crossesOf, feasible, freeLeft, FRUITS, nextCol, pinkGain, price, ranking, setup, SHEETS, total, units, viewFor, waiting, whyNot, type Face, type Move, type State } from "../src/engine.ts";
import { botMove, safeMove } from "../src/bot.ts";

const seeded = (seed: number) => (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
/** 骰子按给定点数出。 */
const faces = (...list: Face[]) => { const q = [...list]; return () => { const f = q.shift()!; const i = FRUITS.indexOf(f as never); return i < 0 ? 5 : i; }; };
const o = "orange", w = "watermelon", k = "kiwi", s = "strawberry", b = "blackberry", x = "cross", c = "wild";
function game(cards: number[] = [], n = 2, sheet = 0) { const g = setup(n, { sameSheet: false }, seeded(5)); g.players.forEach((p, i) => { p.sheet = i ? (sheet + i) % 6 : sheet; p.marks = SHEETS[p.sheet].map(r => r.cells.map(q => q.crossed ? 1 : 0)); }); g.players[0].cards = cards.map(id => ({ id })); g.market = [1, 2, 25, 37, 5].map(id => cards.includes(id) ? 21 : id); g.deck = CARDS.map(q => q.id).filter(id => !cards.includes(id) && !g.market.includes(id)); g.deckLeft = g.deck.length; return g; }
const roll = (g: State, ...f: Face[]) => apply(g, g.actor, { type: "ROLL", red: f.length > 5 - (g.players[g.actor].cards.some(q => q.id === 17) ? 1 : 0) }, faces(...f));
const go = (g: State, m: Move, seat = 0, ...f: Face[]) => apply(g, seat, m, f.length ? faces(...f) : seeded(3));
const me = (g: State) => g.players[0];

describe("数据", () => {
  it("42 张牌：24 绿、12 粉、6 黄，编号不重复", () => { const n = (t: string) => CARDS.filter(q => q.kind === t).length; expect([CARDS.length, n("green"), n("pink"), n("yellow")]).toEqual([42, 24, 12, 6]); CARDS.forEach((q, i) => expect(q.id).toBe(i + 1)); });
  it("6 张记分纸各 36 格，都是 1 个预印叉、20 星、3 红骰、3 重掷", () => {
    expect(SHEETS.length).toBe(6);
    for (const sheet of SHEETS) { const cells = sheet.flatMap(r => r.cells), n = (t: string) => cells.filter(q => q.bonus === t).length; expect(cells.length).toBe(36); expect(cells.filter(q => q.crossed).length).toBe(1); expect([n("s") + n("S") * 3, n("r"), n("o")]).toEqual([20, 3, 3]); expect(sheet.map(r => r.repeat)).toEqual([3, 6, 9, 13, 18, 24]); }
  });
});
describe("串水果", () => {
  it("组合判定", () => {
    expect(feasible([5, 0, 0, 0, 0], [2])).toBe(false); expect(feasible([3, 2, 0, 0, 0], [2])).toBe(true); expect(feasible([1, 1, 1, 1, 1], [4])).toBe(true); expect(feasible([5, 0, 0, 0, 0], [5])).toBe(true); expect(feasible([4, 0, 0, 0, 0], [0, 0])).toBe(true); expect(feasible([4, 0, 0, 0, 0], [0, 1])).toBe(false); expect(feasible([3, 2, 0, 0, 0], [1, 0])).toBe(true);
  });
  it("预印叉跳过、领心领奖；末格能反复用", () => {
    const g = game(); roll(g, o, o, o, o, o); go(g, { type: "SCORE", rows: [5] }); expect(me(g).hearts).toBe(7); expect(me(g).marks[5]).toEqual([1, 2, 0, 0, 0, 0]);
    const h = game([], 2, 5); roll(h, o, o, k, s, x); go(h, { type: "SCORE", rows: [0] }); expect([me(h).hearts, me(h).stars]).toEqual([2, 1]);
    const e = game([20]); me(e).marks[0] = [1, 1, 1, 1, 1, 1]; roll(e, o, o, k, s, w); go(e, { type: "SCORE", rows: [0] }); expect(me(e).hearts).toBe(6);
  });
  it("有能串的不能拿安慰奖；凑不出才行，每个只能拿一次", () => {
    const g = game(); roll(g, o, o, k, s, w); expect(() => go(g, { type: "CATCH", slot: 0 })).toThrow("先串"); const h = game(); roll(h, o, k, s, w, x); expect(choices(h)).toEqual([]); me(h).caught = [true, false, false]; expect(() => go(h, { type: "CATCH", slot: 0 })).toThrow("拿过"); go(h, { type: "CATCH", slot: 2 }); expect(me(h).reroll).toBe(1);
  });
  it("没有「一次串多串」就只能串一行", () => { const g = game(); roll(g, o, o, k, k, w); expect(() => go(g, { type: "SCORE", rows: [0, 0] })).toThrow("一串"); });
  it("48 心得 6 心：封顶 50，多的变星，打完这一轮才结束", () => {
    const g = game(); me(g).hearts = 48; me(g).marks[1] = [1, 1, 1, 1, 1, 1]; roll(g, o, o, o, k, w); go(g, { type: "SCORE", rows: [1] }); expect([me(g).hearts, me(g).stars, g.last]).toEqual([50, 4, true]); go(g, { type: "DONE" }); expect(g.phase).toBe("start"); expect(g.actor).toBe(1);
    roll(g, o, o, k, k, w); go(g, { type: "SCORE", rows: [0] }, 1); go(g, { type: "DONE" }, 1); expect(g.phase).toBe("over"); expect(g.winners).toEqual([0]);
  });
  it("第一列标满只给一次 3 星", () => { const g = game(); me(g).marks.forEach((r, i) => { if (i) r[0] = 1; }); roll(g, o, o, k, s, b); go(g, { type: "SCORE", rows: [0] }); expect(me(g).stars).toBe(1 + 3); expect(me(g).first).toBe(true); });
});
describe("重掷和标记", () => {
  it("红骰只能第一次掷时加；免费一次，之后花标记", () => {
    const g = game(); me(g).red = 1; me(g).reroll = 1; roll(g, o, k, s, w, x, c); expect(g.dice.length).toBe(6); expect(me(g).red).toBe(0); go(g, { type: "REROLL", dice: [4] }, 0, o); expect(freeLeft(g)).toBe(0); expect(g.dice[4].face).toBe(o); go(g, { type: "REROLL", dice: [1] }, 0, o); expect(me(g).reroll).toBe(0); expect(() => go(g, { type: "REROLL", dice: [1] })).toThrow("次数");
  });
  it("M10 标记通用，M24 一枚顶两次，不凭空多出", () => { const g = game([10, 24]); me(g).red = 1; roll(g, o, k, s, w, x); go(g, { type: "REROLL", dice: [0] }); go(g, { type: "REROLL", dice: [0] }); expect(me(g).red).toBe(0); go(g, { type: "REROLL", dice: [0] }); expect(() => go(g, { type: "REROLL", dice: [0] })).toThrow(); });
  it("标记共 12 枚，拿光就少拿", () => { const g = game([31]); g.players[1].reroll = 11; go(g, { type: "USE", card: 31 }); expect(me(g).reroll).toBe(1); });
});
describe("划叉", () => {
  it("最后有几个叉，每个对手各划几格，拿奖励不拿心；能同时划，不等当前玩家", () => {
    const g = game([], 3); roll(g, o, o, k, x, x); go(g, { type: "SCORE", rows: [0] }); expect(waiting(g).sort()).toEqual([0, 1, 2]); for (const i of [2, 1]) for (let q = 0; q < 2; q++) go(g, { type: "CROSS", row: 0, col: nextCol(g.players[i], 0) }, i);
    expect(g.players[1].hearts).toBe(0); expect(g.players[1].stars).toBeGreaterThan(0); go(g, { type: "DONE" }); expect(g.actor).toBe(1);
  });
  it("只能划最前面；重复点同一格会被拦住", () => { const g = game(); roll(g, o, o, k, x, x); go(g, { type: "SCORE", rows: [0] }); expect(() => go(g, { type: "CROSS", row: 0, col: 3 }, 1)).toThrow("最前面"); go(g, { type: "CROSS", row: 0, col: 0 }, 1); expect(() => go(g, { type: "CROSS", row: 0, col: 0 }, 1)).toThrow("标过"); });
  it("对手没划完，不会换人", () => { const g = game(); roll(g, o, o, k, x, w); go(g, { type: "SCORE", rows: [0] }); go(g, { type: "DONE" }); expect(waiting(g)).toEqual([1]); go(g, { type: "CROSS", row: 1, col: 0 }, 1); expect(g.actor).toBe(1); });
});
describe("买牌", () => {
  it("价钱 3、3、2、1、0，买走后上面的往下移；只能买一张，下回合才生效", () => {
    const g = game(); me(g).stars = 5; roll(g, o, o, k, s, w); go(g, { type: "SCORE", rows: [0] }); const before = [...g.market], top = g.deck[0]; expect([0, 1, 2, 3, 4, 5].map(i => price(g, 0, i))).toEqual([3, 3, 2, 1, 0, 3]);
    go(g, { type: "BUY", slot: 2 }); expect(g.market).toEqual([top, before[0], before[1], before[3], before[4]]); expect(me(g).stars).toBe(4); expect(me(g).cards).toEqual([{ id: 25, fresh: true }]); expect(() => go(g, { type: "BUY", slot: 4 })).toThrow();
  });
  it("盲抽不动市场；M08 减 1，M22、M23 免费", () => { const g = game([8, 22, 23]); me(g).stars = 4; roll(g, o, o, k, s, w); go(g, { type: "SCORE", rows: [0] }); g.market = [39, 26, 6, 7, 10]; expect([0, 1, 2, 3, 4, 5].map(i => price(g, 0, i))).toEqual([0, 0, 1, 0, 0, 2]); const m = [...g.market]; go(g, { type: "BUY", slot: 5 }); expect(g.market).toEqual(m); });
  it("牌堆空了，市场最上面留空位", () => { const g = game(); g.deck = []; g.deckLeft = 0; roll(g, o, o, k, s, w); go(g, { type: "SCORE", rows: [0] }); go(g, { type: "BUY", slot: 4 }); expect(g.market[0]).toBeNull(); expect(price(g, 0, 5)).toBeNull(); });
});
describe("逐张能力牌", () => {
  const score = (cards: number[], f: Face[], rows: number[], change?: (g: State) => void) => { const g = game(cards); change?.(g); roll(g, ...f); go(g, { type: "SCORE", rows }); return me(g); };
  it("M01–M04 添水果、连着变", () => {
    expect(units((() => { const g = game([1, 2]); roll(g, k, k, s, b, x); return g; })()).length).toBe(7); const g = game([1, 3, 4]); roll(g, w, s, k, b, x); expect(choices(g)).toContain(3); expect(arrange(g, [3])!.counts[2]).toBe(4); go(g, { type: "SCORE", rows: [3] });
    const h = game([3]); roll(h, w, w, o, b, x); expect(() => go(h, { type: "SCORE", rows: [0], assign: { d0: "kiwi", d1: "kiwi" } })).toThrow("不能这样变");
  });
  it("M05 每个新叉 1 星，预印的不算", () => { const g = game([5]); expect(me(g).stars).toBe(0); me(g).cards.push({ id: 34 }); go(g, { type: "USE", card: 34 }); for (let i = 0; i < 3; i++) go(g, { type: "CROSS", row: 4, col: i }); expect(me(g).stars).toBe(3); });
  it("M06 付 1 星只重掷叉；M07 付 2 星换红骰标记", () => { const g = game([6, 7]); me(g).stars = 3; roll(g, o, k, x, x, s); go(g, { type: "STAR_REROLL" }, 0, w, x); expect(g.dice.map(d => d.face)).toEqual([o, k, w, x, s]); expect(freeLeft(g)).toBe(1); go(g, { type: "BUY_RED" }); expect([me(g).stars, me(g).red]).toEqual([0, 1]); expect(() => go(g, { type: "STAR_REROLL" })).toThrow("星不够"); });
  it("M09 四颗草莓拆两个两连", () => { const p = score([9], [s, s, s, s, x], [0, 0]); expect(p.hearts).toBe(1 + 2); expect(p.marks[0].slice(0, 3)).toEqual([2, 2, 0]); const g = game([9]); roll(g, s, s, s, s, x); expect(() => go(g, { type: "SCORE", rows: [3, 1] })).toThrow(); });
  it("M11 随便划，不能划末格", () => { const g = game([11]); me(g).pend = [{ row: null }]; go(g, { type: "CROSS", row: 5, col: 4 }); expect(me(g).marks[5][4]).toBe(1); expect(nextCol(me(g), 5)).toBe(1); me(g).pend = [{ row: null }]; expect(() => go(g, { type: "CROSS", row: 5, col: 6 })).toThrow(); });
  it("M12 红骰算两个，两块棉花糖可以各当各的", () => { const g = game([12]); me(g).red = 1; roll(g, o, k, s, x, x, c); expect(units(g).length).toBe(7); expect(choices(g)).toContain(4); });
  it("M13 纸上奖励翻倍，含安慰奖和首列，不含溢出", () => { const p = score([13], [o, o, k, s, w], [0], g => me(g).marks.forEach((r, i) => { if (i) r[0] = 1; })); expect(p.stars).toBe(2 + 6); const g = game([13]); roll(g, o, k, s, w, x); go(g, { type: "CATCH", slot: 1 }); expect(me(g).red).toBe(2); expect(score([13], [o, o, o, k, w], [1], h => { me(h).hearts = 49; }).stars).toBe(2 + 1); });
  it("M14 对手的叉翻倍", () => { const g = game(); g.players[1].cards = [{ id: 14 }]; roll(g, o, o, x, x, w); go(g, { type: "SCORE", rows: [0] }); expect(g.players[1].pend.length).toBe(4); });
  it("M15 + M42 自己划两格", () => { const g = game([15, 42]); roll(g, o, o, k, s, w); go(g, { type: "SCORE", rows: [0] }); expect(me(g).pend.length).toBe(2); expect(() => go(g, { type: "BUY", slot: 4 })).toThrow("划完"); });
  it("M16 弃粉牌得 3 星", () => { const g = game([16, 30]); go(g, { type: "USE", card: 30 }); expect([me(g).stars, me(g).red]).toEqual([3, 2]); });
  it("M17、M18、M19 相乘；M18 只少一次", () => { const g = game([17]); roll(g, o, o, k, s); expect(g.dice.length).toBe(4); expect(score([17, 18, 19], [o, o, k, s], [0], h => { me(h).marks[0][0] = 1; }).hearts).toBe(16); expect(score([19], [o, o, k, s, x], [0], h => { me(h).marks[0] = [1, 1, 0, 0, 0, 0]; }).hearts).toBe(2); const h = game([18, 21]); roll(h, o, o, k, s, w); expect(freeLeft(h)).toBe(1); const e = game([18]); roll(e, o, o, k, s, w); expect(freeLeft(e)).toBe(0); });
  it("M25 抽来马上能用，牌堆不够就少抽", () => { const g = game([25]); g.deck = [2]; g.deckLeft = 1; go(g, { type: "USE", card: 25 }); expect(me(g).cards).toEqual([{ id: 2 }]); roll(g, k, k, s, b, x); expect(units(g).some(u => u.id === "o")).toBe(true); });
  it("M26–M28 按面前的水果算，用过的棉花糖定下来", () => {
    const g = game([26]); roll(g, o, o, s, w, x); go(g, { type: "USE", card: 26 }); expect(me(g).hearts).toBe(6); const h = game([27]); me(h).red = 1; roll(h, k, k, o, s, x, c); expect(pinkGain(h, 27)).toEqual({ n: 6, lock: { d5: "kiwi" } }); go(h, { type: "USE", card: 27 }); expect(me(h).stars).toBe(6); expect(units(h).find(u => u.id === "d5")!.can).toEqual(["kiwi"]);
    const e = game([28]); me(e).hearts = 47; roll(e, o, o, k, s, x); go(e, { type: "USE", card: 28 }); expect([me(e).hearts, me(e).stars]).toEqual([50, 3]);
  });
  it("M29、M32 只在这回合有", () => { const g = game([29, 32]); roll(g, o, k, s, b, x); go(g, { type: "USE", card: 29 }); go(g, { type: "USE", card: 32 }); expect(units(g).length).toBe(9); expect(choices(g)).toContain(4); go(g, { type: "SCORE", rows: [4] }); expect(units(g).length).toBeGreaterThan(0); for (const i of [1]) while (g.players[i].pend.length) apply(g, i, safeMove(g, i)!, seeded(1)); go(g, { type: "DONE" }); expect(g.extra).toEqual([]); });
  it("M33 叉变棉花糖后对手不划", () => { const g = game([33]); roll(g, o, o, k, x, x); expect(crossesOf(g)).toBe(2); go(g, { type: "USE", card: 33 }); go(g, { type: "SCORE", rows: [3] }); expect(g.players[1].pend).toEqual([]); });
  it("M35 每行一格，满行跳过", () => { const g = game([35]); me(g).marks[0] = [1, 1, 1, 1, 1, 1]; const n = me(g).marks.flat().filter(Boolean).length; go(g, { type: "USE", card: 35 }); expect(me(g).marks.flat().filter(Boolean).length).toBe(n + 5); expect(me(g).pend).toEqual([]); });
  it("M36 捡回别的粉牌，不能捡自己", () => { const g = game([36]); expect(whyNot(g, 0, 36)).toContain("没有"); g.discard = [30]; expect(() => go(g, { type: "USE", card: 36, pick: 36 })).toThrow(); go(g, { type: "USE", card: 36, pick: 30 }); expect(me(g).cards.map(q => q.id)).toEqual([30]); expect(g.discard).toEqual([36]); });
  it("M37–M41 按最后的水果算，不限串上的；安慰奖也触发", () => {
    expect(score([37], [k, k, k, o, x], [0]).hearts).toBe(1 + 3); expect(score([38, 40], [b, b, o, o, x], [0]).stars).toBe(1 + 2); expect(score([39], [o, o, o, k, x], [1]).stars).toBe(1 + 3); expect(score([2, 41], [o, o, o, o, o], [5]).stars).toBe(10); expect(score([41], [o, o, o, o, o], [5]).stars).toBe(0); const g = game([39]); roll(g, o, k, s, w, x); go(g, { type: "CATCH", slot: 1 }); expect(me(g).stars).toBe(1);
  });
  it("刚买的牌还不生效", () => { const g = game(); me(g).cards = [{ id: 21, fresh: true }]; roll(g, o, k, s, w, x); expect(freeLeft(g)).toBe(1); });
});
describe("单人对亚瑟", () => {
  const solo = (level = 0) => { const g = setup(2, { sameSheet: false }, seeded(8), 0, level); g.players.forEach((p, i) => { p.sheet = i; if (!level) p.marks = SHEETS[i].map(r => r.cells.map(q => q.crossed ? 1 : 0)); }); return g; };
  it("亚瑟先手，三档预划 0、2、4 格，不给奖励", () => { for (const [l, n] of [[0, 1], [1, 13], [2, 25]]) { const g = setup(2, { sameSheet: false }, seeded(8), 0, l); expect(g.actor).toBe(1); expect(g.players[1].marks.flat().filter(Boolean).length).toBe(n); expect(g.players[1].stars).toBe(0); expect(g.players[0].marks.flat().filter(Boolean).length).toBe(1); } });
  it("红骰六面对应六行，给玩家 1 个叉，不买牌", () => { for (const [f, r] of Object.entries(ARTHUR_ROW)) { const g = solo(); go(g, { type: "ARTHUR" }, 1, f as Face); expect(g.players[1].marks[r]).toContain(2); expect(g.players[0].pend.length).toBe(1); expect(g.players[1].cards).toEqual([]); } });
  it("红骰、重掷标记马上换成叉，挑标记最少、最上面的行", () => { const g = solo(); g.players[1].marks[0] = [1, 1, 0, 0, 0, 0]; expect(arthurRow(g.players[1])).toBe(1); go(g, { type: "ARTHUR" }, 1, o); const p = g.players[1]; expect(p.marks[0][2]).toBe(2); expect(p.marks[1][0]).toBe(1); expect([p.red, p.reroll]).toEqual([0, 0]); });
  it("同分算亚瑟赢", () => { const g = solo(); go(g, { type: "ARTHUR" }, 1, o); g.last = true; g.players[0].pend = []; g.actor = 0; g.phase = "start"; g.bought = false; roll(g, o, k, s, w, w); go(g, { type: "SCORE", rows: [0] }); g.players[1].hearts = total(g.players[0]) - g.players[1].stars; go(g, { type: "DONE" }); expect(g.phase).toBe("over"); expect(g.winners).toEqual([1]); expect(ranking(g)[0]).toBe(1); });
});
describe("整局", () => {
  it("牌堆顺序不外传", () => { const v = viewFor(game()); expect(v.deck).toEqual([]); expect(v.deckLeft).toBeGreaterThan(0); });
  for (const [n, solo] of [[2, null], [3, null], [4, null], [5, null], [2, 0], [2, 1], [2, 2]] as const) for (const mode of ["电脑", "兜底"]) it(`${solo === null ? n + " 人" : "单人难度 " + solo}，${mode}打完`, () => {
    const rnd = seeded(n * 7 + (solo ?? 9)), g = setup(n, { sameSheet: n === 4 }, rnd, n - 1, solo); let i = 0; const turns = Array(n).fill(0);
    while (g.phase !== "over" && i++ < 6000) {
      const seat = waiting(g)[rnd(waiting(g).length)], m = mode === "电脑" ? botMove(g, seat, 3)! : safeMove(g, seat)!; if (m.type === "ROLL" || m.type === "ARTHUR") turns[seat]++; apply(g, seat, m, rnd);
      for (const p of g.players) { expect(p.hearts).toBeLessThanOrEqual(50); expect(Math.min(p.stars, p.red, p.reroll)).toBeGreaterThanOrEqual(0); } expect(g.players.reduce((a, p) => a + p.red, 0)).toBeLessThanOrEqual(12);
      const all = [...g.deck, ...g.market.filter(Boolean), ...g.discard, ...g.players.flatMap(p => p.cards.map(q => q.id))]; expect(new Set(all).size).toBe(42); expect(all.length).toBe(42);
    }
    expect(g.phase).toBe("over"); expect(new Set(turns).size).toBe(1); expect(g.winners.length).toBeGreaterThan(0);
  });
});
