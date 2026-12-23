import { describe, expect, it } from "vitest";
import { COPIES, ROLES, who, type WhoState } from "../src/who.ts";
import { whoUnseen } from "../src/who-bot.ts";

const seeded = (seed: number) => (max: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * max); };
const rng = seeded(4), FULL = ROLES.flatMap(n => Array<number>(COPIES[n]!).fill(n));
const all = (s: WhoState) => [...s.deck, ...s.shown, ...s.seats.flatMap(p => p.card ? [p.card] : [])].sort((a, b) => a - b);
/** 指定每人的身份，牌库换成剩下的牌 */
const rig = (cards: number[], hp: number[] = cards.map(() => 5)) => {
  const s = who.setup(cards.length, {}, 0, seeded(1)), rest = [...FULL]; for (const c of cards) rest.splice(rest.indexOf(c), 1);
  s.seats.forEach((p, i) => { p.card = cards[i]!; p.hp = hp[i]!; }); s.deck = rest; return s;
};
const go = (s: WhoState, seat: number, m: Parameters<typeof who.apply>[2]) => who.apply(s, seat, m, rng), hp = (s: WhoState) => s.seats.map(p => p.hp), gems = (s: WhoState) => s.seats.map(p => p.gems);
const fight = (s: WhoState, a = 0, b = 1) => { go(s, a, { type: "DUEL", to: b }); go(s, b, { type: "ACCEPT" }); };

describe("我是谁：开局和猜身份", () => {
  it.each([3, 4, 5, 6])("%i 人：21 张，每人一张、5 血", n => { const s = who.setup(n, {}, 0, rng); expect(all(s)).toEqual(FULL); expect(s.deck).toHaveLength(21 - n); expect(hp(s).every(x => x === 5)).toBe(true); });
  it("2 人和 7 人不能开", () => { expect(() => who.setup(2, {}, 0, rng)).toThrow(); expect(() => who.setup(7, {}, 0, rng)).toThrow(); });
  it("猜错扣 1，牌照样翻开、换新的", () => { const s = rig([3, 1, 1]); go(s, 0, { type: "GUESS", n: 4 }); expect(hp(s)).toEqual([4, 5, 5]); expect(s.shown).toEqual([3]); expect(s.turn).toBe(1); expect(s.seats[0]!.card).toBeTruthy(); expect(all(s)).toEqual(FULL); });
  it("1 清洁工：看牌库顶，再放到最底；只有本人知道看到什么", () => {
    const s = rig([1, 3, 4]); s.deck = [6, 2, 5, 3]; go(s, 0, { type: "GUESS", n: 1 }); expect(s.seats[0]!.card).toBe(2); expect(s.deck).toEqual([5, 3, 6]);
    expect(who.view(s, 0).log[0]).toMatchObject({ peek: 6 }); for (const i of [1, 2, -1]) expect(who.view(s, i).log[0]).not.toHaveProperty("peek");
  });
  it("2 厨师得 1 颗、5 吸血鬼得 2 颗", () => { const s = rig([2, 5, 1]); go(s, 0, { type: "GUESS", n: 2 }); go(s, 1, { type: "GUESS", n: 5 }); expect(gems(s)).toEqual([1, 2, 0]); });
  it("3 管家回 1（不超过 5）其他人扣 1；4 活铠甲其他人扣 2", () => { const s = rig([3, 4, 1], [4, 5, 5]); go(s, 0, { type: "GUESS", n: 3 }); expect(hp(s)).toEqual([5, 4, 4]); go(s, 1, { type: "GUESS", n: 4 }); expect(hp(s)).toEqual([3, 4, 2]); });
  it("6 幽灵：其他人全部出局，得 3 颗；幽灵洗回牌库", () => { const s = rig([6, 4, 1]); go(s, 0, { type: "GUESS", n: 6 }); expect(s.phase).toBe("review"); expect(gems(s)).toEqual([3, 0, 0]); expect(s.shown.sort()).toEqual([1, 4]); expect(s.deck).toContain(6); });
});
describe("我是谁：决斗", () => {
  it("小的扣差值，两人都换牌，轮到挑战的人的下一位", () => { const s = rig([1, 4, 2]); fight(s); expect(hp(s)).toEqual([2, 5, 5]); expect(s.shown).toEqual([1, 4]); expect(s.turn).toBe(1); expect(s.log.map(e => e.t)).toEqual(["dare", "duel", "draw", "draw"]); });
  it("一样大各扣 1", () => { const s = rig([3, 3, 2]); fight(s); expect(hp(s)).toEqual([4, 4, 5]); });
  it("清洁工克幽灵、厨师克吸血鬼：对方直接出局，自己得 1 颗；幽灵洗回", () => {
    const s = rig([1, 6, 2]); fight(s); expect(hp(s)).toEqual([5, 0, 5]); expect(gems(s)).toEqual([1, 0, 0]); expect(s.shown).toEqual([1]); expect(all(s)).toEqual(FULL); expect(s.turn).toBe(2);
    const t = rig([5, 2, 1]); fight(t); expect(hp(t)).toEqual([0, 5, 5]); expect(gems(t)).toEqual([0, 1, 0]);
  });
  it("拒绝的人必须马上猜自己；挑战的人不换牌，之后轮到挑战者的下一位", () => {
    const s = rig([1, 4, 2]); go(s, 0, { type: "DUEL", to: 2 }); expect(() => go(s, 2, { type: "GUESS", n: 2 })).toThrow("应战"); go(s, 2, { type: "REFUSE" }); expect(() => go(s, 2, { type: "ACCEPT" })).toThrow(); go(s, 2, { type: "GUESS", n: 2 });
    expect(gems(s)).toEqual([0, 0, 1]); expect(s.seats[0]!.card).toBe(1); expect(s.turn).toBe(1); expect(s.log.find(e => e.t === "guess")).toMatchObject({ forced: true });
  });
  it("不能挑战自己和出局的人；不该你时不能动", () => { const s = rig([1, 4, 2], [5, 0, 5]); for (const to of [0, 1, 9]) expect(() => go(s, 0, { type: "DUEL", to })).toThrow(); expect(() => go(s, 2, { type: "GUESS", n: 1 })).toThrow("还没轮到"); });
});
describe("我是谁：结束", () => {
  it("只剩一人得 3 颗", () => { const s = rig([4, 1, 1], [5, 2, 0]); go(s, 0, { type: "GUESS", n: 4 }); expect(s.result).toMatchObject({ reason: "last", gains: [3, 0, 0] }); });
  it("最后两人一起倒下各得 1 颗；还有第三人在场就归他", () => { const s = rig([3, 3, 1], [1, 1, 0]); fight(s); expect(s.result).toMatchObject({ reason: "both", gains: [1, 1, 0] }); const t = rig([3, 3, 1], [1, 1, 5]); fight(t); expect(t.result).toMatchObject({ reason: "last", gains: [0, 0, 3] }); });
  it("抽走最后一张立刻结束，在场的各得 1 颗；决斗时第二个人就不再抽", () => {
    const s = rig([3, 2, 1]); s.deck = [4]; go(s, 0, { type: "GUESS", n: 5 }); expect(s.result).toMatchObject({ reason: "deck", gains: [1, 1, 1] });
    const t = rig([3, 2, 1]); t.deck = [4]; fight(t); expect(t.result).toMatchObject({ reason: "deck", gains: [1, 1, 1] }); expect(t.seats[1]!.card).toBeNull();
  });
  it("一到 7 颗立刻结束，不等这一轮打完", () => { const s = rig([5, 3, 1]); s.seats[0]!.gems = 5; go(s, 0, { type: "GUESS", n: 5 }); expect(s.phase).toBe("over"); expect(s.result).toMatchObject({ reason: "goal", champions: [0] }); });
  it("同时到 7：颗数最多的赢，一样多就一起赢", () => { const s = rig([3, 2, 1]); s.seats.forEach(p => { p.gems = 6; }); s.deck = [4]; go(s, 0, { type: "GUESS", n: 5 }); expect(s.result!.champions).toEqual([0, 1, 2]); });
  it("下一轮由最后行动的人先手，回满 5 血，石头保留", () => { const s = rig([2, 4, 1]); go(s, 0, { type: "GUESS", n: 2 }); s.seats[1]!.card = 6; go(s, 1, { type: "GUESS", n: 6 }); for (const i of [0, 1, 2]) go(s, i, { type: "READY" }); expect(s).toMatchObject({ round: 2, turn: 1, phase: "play" }); expect(gems(s)).toEqual([1, 3, 0]); expect(hp(s)).toEqual([5, 5, 5]); });
});
describe("我是谁：看得到什么、电脑", () => {
  it("自己的牌只知道有一张；旁观谁的都看不到", () => { const s = rig([2, 4, 1]), v = who.view(s, 0); expect(v.seats.map(p => p.card)).toEqual([0, 4, 1]); expect(who.view(s, -1).seats.map(p => p.card)).toEqual([0, 0, 0]); expect(v.deck).toBe(18); expect(whoUnseen(v, 0).reduce((a, b) => a + b)).toBe(19); });
  it.each([3, 4, 5, 6])("%i 人：电脑能打完，牌始终 21 张", n => {
    for (let k = 1; k <= 60; k++) { const r = seeded(k * 97 + n), s = who.setup(n, {}, r(n), r); let step = 0; while (s.phase !== "over") { expect(++step).toBeLessThan(3000); const i = who.waiting(s)[0]!; who.apply(s, i, who.bot(s, i, r), r); expect(all(s)).toEqual(FULL); } expect(who.ranking(s)!.order).toHaveLength(n); }
  });
  it("电脑不看自己的牌", () => { const s = rig([2, 4, 1]), a = who.bot(s, 0, seeded(2)); s.seats[0]!.card = 5; expect(who.bot(s, 0, seeded(2))).toEqual(a); });
});
