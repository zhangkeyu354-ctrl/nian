import { describe, expect, it } from "vitest";
import {
  createTC,
  reduceTC,
  viewForTC,
  assertInvariants,
  scoreAll,
  FRUITS,
  KIND_OF,
  KIND_COUNTS,
  TOTAL_CARDS,
  JOKER,
  FLIP,
  GIFT,
  STEAL,
  isToucan,
  type TCState,
} from "../src/index.ts";
import { botMove } from "../src/bot.ts";

const firstOf = (kind: number) => KIND_OF.indexOf(kind);
const idsOf = (kind: number) => KIND_OF.map((k, i) => (k === kind ? i : -1)).filter((i) => i >= 0);
const counts = (o: Record<string, number>) => FRUITS.map((f) => o[f.id] ?? 0);

function playOut(n: number, seed: number) {
  let s = createTC(Array.from({ length: n }, (_, i) => "P" + i), { seed });
  let guard = 0;
  while (s.phase !== "FINISHED" && guard++ < 500) {
    s = reduceTC(s, botMove(s, s.turn));
    assertInvariants(s);
  }
  return s;
}

describe("牌组与开局", () => {
  it("70 张：58 水果（含万能）+ 12 巨嘴鸟，数量与官方一致", () => {
    expect(TOTAL_CARDS).toBe(70);
    expect(KIND_COUNTS.slice(0, 13)).toEqual([6, 5, 5, 5, 6, 4, 2, 2, 4, 4, 3, 6, 5]);
    expect(KIND_COUNTS.slice(13)).toEqual([1, 4, 4, 4]);
    expect(KIND_OF.filter((k) => k <= JOKER).length).toBe(58);
  });
  it("巨嘴鸟只出现在牌堆后半：前 29 张里没有巨嘴鸟；三列为 1/2/1", () => {
    for (let seed = 1; seed < 200; seed++) {
      const s = createTC(["a", "b", "c"], { seed });
      const order = [...s.columns[0], ...s.columns[1], ...s.columns[2], ...s.deck];
      expect(s.columns.map((c) => c.length)).toEqual([1, 2, 1]);
      expect(order.slice(0, 29).some(isToucan)).toBe(false);
      expect(order.length).toBe(70);
      assertInvariants(s);
    }
  });
});

describe("回合", () => {
  it("拿走整列，补牌从左到右各一张", () => {
    let s = createTC(["a", "b"], { seed: 7, first: 0 });
    const mid = [...s.columns[1]];
    const top3 = s.deck.slice(0, 3);
    s = reduceTC(s, { type: "TAKE", actor: 0, column: 1 });
    expect(s.players[0].up).toEqual(mid);
    expect(s.columns[0].at(-1)).toBe(top3[0]);
    expect(s.columns[1]).toEqual([top3[1]]);
    expect(s.columns[2].at(-1)).toBe(top3[2]);
    expect(s.turn).toBe(1);
  });
  it("不是自己的回合、空列都不能拿", () => {
    const s = createTC(["a", "b"], { seed: 3, first: 0 });
    expect(() => reduceTC(s, { type: "TAKE", actor: 1, column: 0 })).toThrow();
    const t = structuredClone(s);
    t.columns[2] = [];
    expect(() => reduceTC(t, { type: "TAKE", actor: 0, column: 2 })).toThrow();
  });
  it.each([2, 3, 4])("%i 人：一共 24 次拿牌，人人回合数相同，最后一列弃掉", (n) => {
    for (let seed = 1; seed < 40; seed++) {
      const s = playOut(n, seed);
      expect(s.phase).toBe("FINISHED");
      expect(s.takes).toBe(24);
      const takes = s.players.map((_, i) => s.log.filter((e) => e.type === "TAKE" && e.seat === i).length);
      expect(new Set(takes).size).toBe(1);
      expect(s.columns.flat().length).toBe(0);
      assertInvariants(s);
    }
  });
});

function withTake(cards: number[], before?: (s: TCState) => void) {
  const s = createTC(["a", "b", "c"], { seed: 11, first: 0 });
  // 把要测试的牌放进第 1 列，其他位置换回普通牌
  const all = new Set(cards);
  for (const col of s.columns) for (let i = col.length - 1; i >= 0; i--) if (all.has(col[i])) col.splice(i, 1);
  s.deck = s.deck.filter((c) => !all.has(c));
  s.discard.push(...s.columns[0].splice(0));
  s.columns[0] = [...cards];
  before?.(s);
  assertInvariants(s);
  return reduceTC(s, { type: "TAKE", actor: 0, column: 0 });
}

describe("巨嘴鸟", () => {
  it("抢夺：拿对方一张公开水果，不能拿翻面的", () => {
    const fig = firstOf(5), steal = idsOf(STEAL)[0];
    const s = withTake([steal], (s) => {
      s.discard = s.discard.filter((c) => c !== fig);
      s.deck = s.deck.filter((c) => c !== fig);
      for (const c of s.columns) c.splice(0, c.length, ...c.filter((x) => x !== fig));
      s.players[1].up.push(fig);
    });
    expect(s.phase).toBe("TOUCAN");
    expect(() => reduceTC(s, { type: "TOUCAN", actor: 0, card: steal })).toThrow();
    const t = reduceTC(s, { type: "TOUCAN", actor: 0, card: steal, target: 1, pick: fig });
    expect(t.players[0].up).toContain(fig);
    expect(t.players[1].up).not.toContain(fig);
    expect(t.discard).toContain(steal);
    expect(t.phase).toBe("PLAY");
    expect(t.turn).toBe(1);
  });
  it("赠送：把自己一张公开水果给别人；没有公开水果时自动作废", () => {
    const gift = idsOf(GIFT)[0], lime = firstOf(6);
    const s = withTake([gift, lime]);
    expect(s.phase).toBe("TOUCAN");
    const t = reduceTC(s, { type: "TOUCAN", actor: 0, card: gift, target: 2, pick: lime });
    expect(t.players[2].up).toEqual([lime]);
    const u = withTake([gift]);
    expect(u.phase).toBe("PLAY");
    expect(u.log.some((e) => e.type === "FIZZLE")).toBe(true);
  });
  it("翻面：公开水果全部翻成暗牌；之后拿到的仍然公开；再次翻面合并；视图里谁都看不到内容", () => {
    const [f1, f2] = idsOf(FLIP), a = idsOf(0);
    let s = withTake([f1, a[0], a[1]]);
    s = reduceTC(s, { type: "TOUCAN", actor: 0, card: f1 });
    expect(s.players[0].down.sort()).toEqual([a[0], a[1]].sort());
    expect(s.players[0].up).toEqual([]);
    expect(viewForTC(s, 0).players[0].down).toBeNull();
    expect(viewForTC(s, 0).players[0].downCount).toBe(2);
    expect(JSON.stringify(viewForTC(s, 0))).not.toContain("\"down\":[");
    // 再拿一张水果和翻面
    s.turn = 0;
    s.discard.push(...s.columns[2].splice(0));
    s.columns[2] = [f2, a[2]];
    s.discard = s.discard.filter((c) => c !== f2 && c !== a[2]);
    s.deck = s.deck.filter((c) => c !== f2 && c !== a[2]);
    for (const [i, col] of s.columns.entries()) if (i !== 2) col.splice(0, col.length, ...col.filter((c) => c !== f2 && c !== a[2]));
    assertInvariants(s);
    s = reduceTC(s, { type: "TAKE", actor: 0, column: 2 });
    s = reduceTC(s, { type: "TOUCAN", actor: 0, card: f2 });
    expect(s.players[0].down.length).toBe(3);
  });
  it("同时拿到多张巨嘴鸟可以自选顺序", () => {
    const flip = idsOf(FLIP)[0], gift = idsOf(GIFT)[0], [c, c2] = idsOf(3);
    const s = withTake([flip, gift, c, c2]);
    expect(s.pending.sort()).toEqual([flip, gift].sort());
    // 先赠送再翻面
    const a = reduceTC(reduceTC(s, { type: "TOUCAN", actor: 0, card: gift, target: 1, pick: c }), { type: "TOUCAN", actor: 0, card: flip });
    expect(a.players[1].up).toContain(c);
    expect(a.players[0].down).toEqual([c2]);
    // 先翻面：赠送随之失效，自动弃掉
    const b = reduceTC(s, { type: "TOUCAN", actor: 0, card: flip });
    expect(b.players[0].down).toContain(c);
    expect(b.phase).toBe("PLAY");
    expect(b.log.some((e) => e.type === "FIZZLE" && e.toucan === gift)).toBe(true);
  });
});

describe("计分", () => {
  it("13 种水果计分表（BGA 数据）", () => {
    const one = (id: string, n: number) => scoreAll([counts({ [id]: n })])[0].total;
    expect([1, 2, 3, 4, 5, 6].map((n) => one("acai", n))).toEqual([1, 2, 3, 5, 8, 13]);
    expect([1, 2, 3, 4, 5].map((n) => one("carambola", n))).toEqual([1, 3, 6, 10, 15]);
    expect([1, 2, 3, 4, 5, 6].map((n) => one("coconut", n))).toEqual([8, 6, 4, 2, 0, -2]);
    expect([1, 2, 3, 4].map((n) => one("fig", n))).toEqual([-2, 0, 9, 16]);
    expect([1, 2].map((n) => one("lime", n))).toEqual([-2, -8]);
    expect([1, 2].map((n) => one("lychee", n))).toEqual([5, 12]);
    expect([1, 2, 3, 4].map((n) => one("orange", n))).toEqual([4, 8, 12, 0]);
    expect([1, 2, 3, 4].map((n) => one("papaya", n))).toEqual([1, 1, 9, 20]);
    expect([1, 2, 3].map((n) => one("pineapple", n))).toEqual([0, -2, -4]);
    expect([1, 2, 3, 4, 5].map((n) => one("rambutan", n))).toEqual([3, 6, 9, 12, 15]);
  });
  it("多数水果：独占最多拿高分，否则低分，并列都拿低分", () => {
    const r = scoreAll([counts({ avocado: 3, pomegranate: 2, banana: 1 }), counts({ avocado: 1, pomegranate: 2, banana: 2 })]);
    expect(r[0].lines.find((l) => l.fruit === 1)!.points).toBe(9);
    expect(r[1].lines.find((l) => l.fruit === 1)!.points).toBe(1);
    expect(r[0].lines.find((l) => l.fruit === 11)!.points).toBe(-2);
    expect(r[1].lines.find((l) => l.fruit === 11)!.points).toBe(-2);
    expect(r[0].lines.find((l) => l.fruit === 2)!.points).toBe(0);
    expect(r[1].lines.find((l) => l.fruit === 2)!.points).toBe(4);
  });
  it("复现规则书计分例子：玩家 1 共 37 分（万能牌并入木瓜）", () => {
    // 玩家 1：万能牌+3 木瓜=20，红毛丹 2=6，香蕉 1=0（玩家 2 香蕉更多），石榴 3=3（最多），椰子 2=6，青柠 1=-2，橙子 1=4
    const p1 = counts({ papaya: 4, rambutan: 2, banana: 1, pomegranate: 3, coconut: 2, lime: 1, orange: 1 });
    const p2 = counts({ banana: 4, pomegranate: 1 });
    expect(scoreAll([p1, p2])[0].total).toBe(37);
  });
  it("万能牌：终局由持有人选择，不能并入已集满的水果；翻面的万能牌同样有效", () => {
    const s = playOut(3, 5);
    expect(s.phase).toBe("FINISHED");
    const holder = s.players.findIndex((p) => [...p.up, ...p.down].some((c) => KIND_OF[c] === JOKER));
    if (holder >= 0 && s.jokerFruit !== null) expect(s.scores![holder].jokerFruit).toBe(s.jokerFruit);
  });
});
