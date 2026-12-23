import { describe, expect, it } from "vitest";
import { alive, HAND, REMOVED, SPELLS, what, type WhatOptions, type WhatState } from "../src/what.ts";
import { chances, unseen } from "../src/what-bot.ts";

const seeded = (seed: number) => (max: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * max); };
const start = (n: number, opts: Partial<WhatOptions> = {}, seed = 1) => what.setup(n, { easy: false, last: false, ...opts }, 0, seeded(seed));
/** 摆一个指定手牌的局面 */
const rig = (s: WhatState, hands: number[][]) => { let id = 100; hands.forEach((h, i) => { s.seats[i]!.stones = h.map(n => ({ id: id++, n, not: [] })); }); return s; };
const die = (v: number) => (max: number) => max === 3 ? v - 1 : 0;
const cast = (s: WhatState, n: number, seat = s.turn, roll = 1) => what.apply(s, seat, { type: "CAST", n }, die(roll));
const hp = (s: WhatState) => s.seats.map(p => p.hp);
const all = (s: WhatState) => [...s.seats.flatMap(p => [...p.stones.map(x => x.n), ...p.secrets]), ...s.pool.map(x => x.n), ...s.vault.map(x => x.n), ...s.removed, ...s.cast].sort((a, b) => a - b);
const FULL = SPELLS.flatMap(n => Array<number>(n).fill(n)).sort((a, b) => a - b);

describe("出包魔法师：发石头", () => {
  it.each([[2, 10], [3, 11], [4, 12], [5, 7]])("%i 人：每人 5 颗，公开移除和石堆数目对得上", (n, pool) => {
    const s = start(n); expect(s.seats.every(p => p.stones.length === HAND && p.hp === 6)).toBe(true);
    expect(s.removed).toHaveLength(REMOVED[n]!); expect(s.vault).toHaveLength(4); expect(s.pool).toHaveLength(pool); expect(all(s)).toEqual(FULL);
  });
  it("人数不对不能开", () => { expect(() => start(1)).toThrow(); expect(() => start(6)).toThrow(); });
});
describe("八种法术念对", () => {
  const four = () => { const s = rig(start(4), [[1, 2, 3, 4, 5], [8, 8, 8, 8, 8], [8, 8, 8], [7, 7, 7]]); s.seats[0]!.hp = 3; return s; };
  it("1 远古巨龙：掷骰，其他人都扣", () => { const s = four(); cast(s, 1, 0, 3); expect(hp(s)).toEqual([3, 3, 3, 3]); expect(s.cast).toEqual([1]); expect(s.seats[0]!.stones).toHaveLength(4); });
  it("2 黑暗幽灵：其他人扣 1，自己回 1", () => { const s = four(); cast(s, 2); expect(hp(s)).toEqual([4, 5, 5, 5]); });
  it("3 甜蜜的梦：掷骰回血，最多 6", () => { const s = four(); cast(s, 3, 0, 2); expect(hp(s)[0]).toBe(5); s.seats[0]!.stones.push({ id: 200, n: 3, not: [] }); cast(s, 3, 0, 3); expect(hp(s)[0]).toBe(6); });
  it("4 猫头鹰：拿一颗秘密石；拿光了也能念，只是没得拿", () => {
    const s = rig(start(3), [[4, 4, 4, 4, 4, 4], [8], [8]]); for (let i = 1; i <= 4; i++) { cast(s, 4, 0); expect(s.seats[0]!.secrets).toHaveLength(i); }
    cast(s, 4, 0); expect(s.seats[0]!.secrets).toHaveLength(4); expect(s.log.at(-1)).toMatchObject({ ok: true, owl: false }); expect(s.phase).toBe("play");
  });
  it("5 闪电：左右都扣；两人局只扣一次", () => { const s = four(); cast(s, 5); expect(hp(s)).toEqual([3, 5, 6, 5]); const t = rig(start(2), [[5, 8], [8, 8]]); cast(t, 5); expect(hp(t)).toEqual([6, 5]); });
  it("6 暴风雪打左边（下家），7 火球打右边（上家）", () => { const s = rig(start(4), [[6, 7, 8], [8], [8], [8]]); cast(s, 6); expect(hp(s)).toEqual([6, 5, 6, 6]); cast(s, 7); expect(hp(s)).toEqual([6, 5, 6, 5]); });
  it("8 魔药：自己回 1，不超过 6", () => { const s = rig(start(2), [[8, 8, 8], [1]]); s.seats[0]!.hp = 5; cast(s, 8); cast(s, 8); expect(hp(s)[0]).toBe(6); });
});
describe("念错和连着念", () => {
  it("念错扣 1 血、回合结束、补到 5 颗，并记住这几颗都不是它", () => {
    const s = rig(start(3), [[5, 8, 8], [1], [2]]); cast(s, 7, 0);
    expect(hp(s)).toEqual([5, 6, 6]); expect(s.turn).toBe(1); expect(s.seats[0]!.stones).toHaveLength(5); expect(s.seats[0]!.stones.map(x => x.not)).toEqual([[7], [7], [7], [], []]);
  });
  it("念错 1 号按骰子扣，不再多扣 1", () => { const s = rig(start(3), [[5, 8], [1], [2]]); cast(s, 1, 0, 3); expect(hp(s)).toEqual([3, 6, 6]); expect(s.log[0]).toMatchObject({ ok: false, roll: 3, hurt: [[0, 3]] }); });
  it("接着念只能一样或更大；硬念更小的扣 1 血并结束回合，石头不会被拿走", () => {
    const s = rig(start(3), [[3, 4, 5, 5, 8], [1], [2]]); cast(s, 3); cast(s, 5); cast(s, 5); expect(s.turn).toBe(0); cast(s, 4);
    expect(hp(s)[0]).toBe(5); expect(s.turn).toBe(1); expect(s.log.at(-2)).toMatchObject({ foul: true, ok: false }); expect(s.cast).toEqual([3, 5, 5]); expect(s.seats[0]!.stones.filter(x => x.n === 4 && x.id >= 100)).toHaveLength(1);
  });
  it("违规念 1 号只扣 1，不掷骰", () => { const s = rig(start(3), [[1, 8, 8], [1], [2]]); cast(s, 8); cast(s, 1, 0, 3); expect(hp(s)[0]).toBe(5); expect(s.log.at(-2)).not.toHaveProperty("roll"); });
  it("简易玩法可以随便接", () => { const s = rig(start(3, { easy: true }), [[3, 5, 4, 8], [1], [2]]); cast(s, 3); cast(s, 5); cast(s, 4); expect(s.turn).toBe(0); expect(hp(s)[0]).toBe(6); });
  it("至少念一个才能收手；收手补牌；石堆空了就不补", () => {
    const s = rig(start(3), [[8, 8, 8], [1], [2]]); expect(() => what.apply(s, 0, { type: "STOP" }, die(1))).toThrow("至少"); cast(s, 8); s.pool = [];
    what.apply(s, 0, { type: "STOP" }, die(1)); expect(s.seats[0]!.stones).toHaveLength(2); expect(s.turn).toBe(1); expect(s.phase).toBe("play");
  });
  it("没轮到、乱传编号都不行", () => { const s = start(3); expect(() => cast(s, 5, 1)).toThrow("还没轮到"); expect(() => cast(s, 9)).toThrow(); expect(() => cast(s, 1.5)).toThrow(); });
});
describe("一轮怎么结束", () => {
  it("石头念光：石堆没空也马上赢，拿 3 分加秘密石，其他人 0", () => {
    const s = rig(start(3), [[8], [1], [2]]); s.seats[0]!.secrets = [6]; s.seats[1]!.secrets = [5, 5]; expect(s.pool.length).toBeGreaterThan(0); cast(s, 8);
    expect(s.phase).toBe("review"); expect(s.result).toMatchObject({ reason: "empty", winner: 0, gains: [3, 0, 0], bonus: [1, 0, 0], hp: [6, 0, 0] }); expect(s.seats.map(p => p.score)).toEqual([4, 0, 0]);
  });
  it("打倒别人：打的人 3 分，还站着的 1 分加秘密石，倒下的 0；一次打倒几个也只有 3 分", () => {
    const s = rig(start(4), [[2, 8], [8], [8], [8]]); s.seats[1]!.hp = s.seats[2]!.hp = 1; s.seats[1]!.secrets = [7]; s.seats[3]!.secrets = [7]; cast(s, 2);
    expect(s.result).toMatchObject({ reason: "kill", winner: 0, gains: [3, 0, 0, 1], bonus: [0, 0, 0, 1] }); expect(s.log.at(-1)).toMatchObject({ out: [1, 2] });
  });
  it("自己反噬倒下：没有赢家，其他人各 1 分", () => { const s = rig(start(3), [[8], [1], [2]]); s.seats[0]!.hp = 1; cast(s, 5); expect(s.result).toMatchObject({ reason: "backfire", winner: null, gains: [0, 1, 1] }); expect(s.seats[0]!.stones).toHaveLength(1); });
  it("最后一颗同时念光又打倒人：算念光", () => { const s = rig(start(3), [[5], [1], [2]]); s.seats[1]!.hp = 1; cast(s, 5); expect(s.result).toMatchObject({ reason: "empty", gains: [3, 0, 0] }); });
  it("大家点继续才进下一轮，从最后行动的人的下一位开始，血和石头重来，分数保留", () => {
    const s = rig(start(3), [[8, 8], [8], [2]]); cast(s, 8); what.apply(s, 0, { type: "STOP" }, seeded(3)); cast(s, 8); expect(s.turn).toBe(1);
    for (const i of [0, 2]) what.apply(s, i, { type: "READY" }, seeded(3)); expect(s.phase).toBe("review"); expect(() => what.apply(s, 0, { type: "READY" }, seeded(3))).toThrow(); what.apply(s, 1, { type: "READY" }, seeded(3));
    expect(s).toMatchObject({ phase: "play", round: 2, turn: 2 }); expect(hp(s)).toEqual([6, 6, 6]); expect(s.seats.map(p => p.score)).toEqual([0, 3, 0]); expect(all(s)).toEqual(FULL);
  });
});
describe("到塔顶", () => {
  const end = (scores: number[], life: number[]) => { const s = rig(start(4), [[6, 8], [8], [8], [8]]); s.seats.forEach((p, i) => { p.score = scores[i]!; p.hp = life[i]!; }); cast(s, 6); return s; };
  it("几个人一起到 8：先比这一轮的分", () => { const s = end([5, 0, 7, 7], [2, 1, 6, 6]); expect(s.phase).toBe("over"); expect(s.result!.champions).toEqual([0]); });
  it("这一轮的分一样，比剩下的血", () => { const s = end([0, 0, 7, 7], [2, 1, 4, 6]); expect(s.result!.champions).toEqual([3]); expect(what.ranking(s)!.order[0]).toBe(3); });
  it("还一样就一起赢；分数最多显示 8", () => { const s = end([0, 0, 7, 7], [2, 1, 5, 5]); s.seats.forEach(p => expect(p.score).toBeLessThanOrEqual(8)); expect(s.result!.champions).toEqual([2, 3]); });
});
describe("最后幸存玩法", () => {
  it("倒下一个不结束，轮次和左右都跳过倒下的人；剩一个人时拿 2 分加秘密石", () => {
    const s = rig(start(4, { last: true }), [[6, 6, 6, 8], [8], [8], [8]]); s.seats[1]!.hp = s.seats[2]!.hp = s.seats[3]!.hp = 1; s.seats[0]!.secrets = [8]; cast(s, 6); expect(s.phase).toBe("play"); expect(alive(s)).toEqual([0, 2, 3]);
    cast(s, 6); expect(alive(s)).toEqual([0, 3]); cast(s, 6); expect(s.result).toMatchObject({ reason: "last", winner: 0, gains: [2, 0, 0, 0], bonus: [1, 0, 0, 0] });
  });
  it("反噬倒下后下一位接着玩；只剩一人就归他", () => {
    const s = rig(start(3, { last: true }), [[8], [8], [8, 8]]); s.seats[0]!.hp = s.seats[1]!.hp = 1; cast(s, 5); expect(s).toMatchObject({ phase: "play", turn: 1 }); cast(s, 5); expect(s.result).toMatchObject({ reason: "last", winner: 2, gains: [0, 0, 2] });
  });
  it("念光石头也是 2 分", () => { const s = rig(start(3, { last: true }), [[8], [1], [1]]); cast(s, 8); expect(s.result).toMatchObject({ reason: "empty", gains: [2, 0, 0] }); });
});
describe("谁能看到什么", () => {
  it("看得到别人的，看不到自己的；旁观谁的都看不到；石堆和秘密石只给数量", () => {
    const s = start(3); s.seats[1]!.secrets = [7]; const v = what.view(s, 0), text = JSON.stringify(what.view(s, -1).seats);
    expect(v.seats[0]!.stones.every(x => x.n === null)).toBe(true); expect(v.seats[1]!.stones.map(x => x.n)).toEqual(s.seats[1]!.stones.map(x => x.n));
    expect(v.seats[1]).toMatchObject({ secrets: 1, known: null }); expect(what.view(s, 1).seats[1]!.known).toEqual([7]); expect(v.pool).toBe(11); expect(v.vault).toBe(4); expect(text).not.toMatch(/"n":\d/); expect(v).not.toHaveProperty("nextId");
  });
  it("石头编号和数字没有关系", () => { const seen = new Set<string>(); for (let k = 1; k < 40; k++) for (const x of start(2, {}, k * 77).seats[0]!.stones) if (x.id === 0) seen.add(String(x.n)); expect(seen.size).toBeGreaterThan(3); });
  it("一轮结束后全部翻开", () => { const s = rig(start(2), [[8], [1]]); cast(s, 8); expect(what.view(s, -1).seats[1]!.stones[0]!.n).toBe(1); });
  it("没露面的数目：法术板、别人面前、自己的秘密石都要减掉", () => {
    const s = start(3, {}, 9), v = what.view(s, 0), left = unseen(v, 0); expect(left.reduce((a, b) => a + b)).toBe(HAND + 11 + 4);
    const p = chances(v, 0); for (const n of SPELLS) { expect(p[n]).toBeGreaterThanOrEqual(0); expect(p[n]).toBeLessThanOrEqual(1); if (!left[n]) expect(p[n]).toBe(0); }
  });
});
describe("电脑打完整局", () => {
  it.each([2, 3, 4, 5])("%i 人：四种玩法都能打完，石头始终 36 颗", n => {
    for (const easy of [false, true]) for (const last of [false, true]) for (let k = 1; k <= 25; k++) {
      const rng = seeded(k * 131 + n), s = what.setup(n, { easy, last }, rng(n), rng); let step = 0;
      while (s.phase !== "over") { expect(++step).toBeLessThan(6000); const seat = what.waiting(s)[0]!; what.apply(s, seat, what.bot(s, seat, rng), rng); expect(all(s)).toEqual(FULL); }
      expect(s.result!.champions.length).toBeGreaterThan(0); expect(what.ranking(s)!.order).toHaveLength(n);
    }
  });
  it("替掉线的人走：念过就收手，没念过才念", () => { const s = rig(start(3), [[8, 8], [1], [2]]); expect(what.idle(s, 0, seeded(1)).type).toBe("CAST"); cast(s, 8); expect(what.idle(s, 0, seeded(1))).toEqual({ type: "STOP" }); });
  it("电脑不看真实手牌：换掉看不见的石头，决定不变", () => { const s = start(3, {}, 5), a = what.bot(s, 0, seeded(2)); s.seats[0]!.stones.forEach(x => { x.n = 8; }); expect(what.bot(s, 0, seeded(2))).toEqual(a); });
});
