import { describe, expect, it } from "vitest";
import { actions, play, rank, settle, start, view, type Rules, type State } from "../index.ts";
const zero = () => 0;
/** 依次给出这些数，之后都是 0 */
const seq = (...list: number[]) => () => list.shift() ?? 0;
const put = (s: State, at: Record<number, number[]>) => {
  s.track = s.track.map((_, n) => at[n] ?? []);
  return s;
};
const second = (n = 3) => start(n, 0, zero, { edition: 2 });
describe("第二版", () => {
  it("开局：五只普通骆驼在 1–3 格，两只倒着走的在 14–16 格，票是 5/3/2/2", () => {
    for (let seed = 1; seed < 40; seed++) {
      let k = seed;
      const s = start(3, 0, (n) => (k = (k * 16807) % 2147483647) % n, { edition: 2 });
      expect([1, 2, 3].flatMap((n) => s.track[n]).sort()).toEqual([0, 1, 2, 3, 4]);
      expect([14, 15, 16].flatMap((n) => s.track[n]).sort()).toEqual([5, 6]);
      expect(s.tickets[0]).toEqual([5, 3, 2, 2]);
    }
    expect(() => settle({ edition: 2 }, 2)).toThrow();
  });
  it("灰骰倒着走，驮着上面的一起走，名次不算它们", () => {
    const s = put(second(), { 5: [0], 8: [1, 6, 2], 9: [3], 10: [4], 14: [5] });
    // 骰子堆最后一颗是灰骰；3 = 黑 1
    const t = play(s, 0, "roll", seq(5, 3));
    expect(t.track[8]).toEqual([1]);
    expect(t.track[7]).toEqual([6, 2]);
    expect(rank(t)).toEqual([4, 3, 1, 2, 0]);
  });
  it("只有一只驮着普通骆驼就动它，不管灰骰是什么颜色", () => {
    const s = put(second(), { 5: [0, 1, 3, 4], 8: [6, 2], 14: [5] });
    const t = play(s, 0, "roll", seq(5, 0));
    expect(t.event).toMatchObject({ color: 6, face: 5, to: 7 });
  });
  it("两只都驮着就看颜色；直接叠在一起动上面那只", () => {
    let s = put(second(), { 5: [0, 1, 3], 8: [6, 2], 14: [5, 4] });
    expect(play(s, 0, "roll", seq(5, 0)).event!.color).toBe(5);
    s = put(second(), { 5: [0, 1, 3, 4], 8: [6, 5, 2] });
    expect(play(s, 0, "roll", seq(5, 3)).event!.color).toBe(5);
    s = put(second(), { 5: [0, 1, 3, 4], 8: [6, 2, 5] });
    expect(play(s, 0, "roll", seq(5, 0)).event!.color).toBe(6);
  });
  it("倒着走的踩到观众牌，方向也反过来；嘘声压到最底下", () => {
    let s = put(second(), { 3: [0, 1, 2, 3, 4], 9: [6], 14: [5] });
    s.players[1].tile = { space: 8, step: 1 };
    expect(play(s, 0, "roll", seq(5, 3)).event).toMatchObject({ hit: 8, to: 7 });
    s = put(second(), { 3: [0, 1, 2, 3], 9: [4, 6], 14: [5] });
    s.players[1].tile = { space: 8, step: -1 };
    const t = play(s, 0, "roll", seq(5, 3));
    expect(t.track[9]).toEqual([6, 4]);
    expect(t.players[1].money).toBe(4);
  });
  it("掷满五颗就结段，金字塔里剩一颗", () => {
    let s = second();
    for (let k = 0; k < 5; k++) s = play(s, s.turn, "roll", zero);
    expect(s.leg).toBe(2);
    expect(s.dice).toHaveLength(6);
  });
  it("倒着越过起点也立刻结束，被驮过去的算最后", () => {
    const s = put(second(), { 1: [5, 0], 4: [1], 5: [2], 6: [3], 7: [4], 12: [6] });
    const t = play(s, 0, "roll", seq(5, 2));
    expect(t.done).toBe(true);
    expect(rank(t)).toEqual([4, 3, 2, 1, 0]);
  });
  it("六人起能搭档：各自照抄对方最赚的一张，对方不少拿", () => {
    let s = put(second(6), { 1: [0], 2: [1], 3: [2], 4: [3], 5: [4], 16: [5, 6] });
    expect(actions(second(5), 0).some((a) => a.startsWith("pal"))).toBe(false);
    s = play(s, 0, "pal:3", zero);
    expect(actions(s, 1)).not.toContain("pal:0");
    s.players[3].bets = [{ color: 4, value: 5 }, { color: 0, value: 3 }];
    s.players[0].bets = [{ color: 0, value: 5 }];
    s.dice = [0, 1];
    s.rolled = [[1, 1], [2, 1], [3, 1], [4, 1]];
    s.turn = 1;
    const leg = play(s, 1, "roll", zero).event!.leg!;
    expect(leg.rows[0].pal).toMatchObject({ from: 3, got: 5 });
    expect(leg.rows[3].pal).toBeUndefined();
    expect(leg.rows.map((r) => r.after)).toEqual([7, 4, 3, 7, 3, 3]);
  });
});
describe("超级杯", () => {
  it("一：跑道 20 格，末名的支援骰进塔，六颗掷完才结段", () => {
    let s = start(2, 0, zero, { edition: 1, long: true });
    expect(s.length).toBe(20);
    expect(s.dice).toEqual([0, 1, 2, 3, 4, 10]);
    expect(s.tickets[0]).toEqual([5, 3, 2, 2]);
    for (let k = 0; k < 5; k++) s = play(s, s.turn, "roll", zero);
    expect(s.leg).toBe(1);
    const t = play(s, s.turn, "roll", zero);
    expect(s.dice).toHaveLength(1);
    expect(t.leg).toBe(2);
  });
  it("一的进阶：做完一步能退一张掷骰票，加非领先骆驼的支援骰；拿走最后一张就不行", () => {
    let s = put(start(2, 0, zero, { edition: 1, long: true, spicy: true }), {
      1: [0], 4: [1], 5: [2], 6: [3], 12: [4],
    });
    s = play(s, 0, "roll", zero);
    expect(s.turn).toBe(0);
    expect(actions(s, 0)).toEqual(["die:1", "die:2", "die:3", "pass"]);
    const t = play(s, 0, "die:2", zero);
    expect(t.players[0].rolls).toBe(0);
    expect(t.dice).toHaveLength(6);
    expect(t.turn).toBe(1);
    const end = structuredClone(s);
    Object.assign(end, { phase: null, turn: 1, dice: [1] });
    expect(play(end, 1, "roll", zero).leg).toBe(2);
  });
  it("二：相机一次一人，拍到一叠按只数收钱后收回；地形不能放相机格", () => {
    let s = put(start(2, 0, zero, { edition: 1, camera: true }), { 1: [0, 1, 2], 6: [3], 8: [4] });
    s = play(s, 0, "cam:2", zero);
    expect(actions(s, 1).some((a) => a.startsWith("cam"))).toBe(false);
    expect(actions(s, 1)).not.toContain("tile:2:1");
    expect(actions({ ...s, turn: 0 }, 0)).toContain("cam:3");
    const t = play(s, 1, "roll", zero);
    expect(t.players[0].money).toBe(6);
    expect(t.camera).toBeNull();
  });
  it("三：名次牌盖自己的票或从堆底拿票，押中 +3，没中 -1", () => {
    let s = put(start(2, 0, zero, { edition: 1, spots: true }), { 1: [0], 5: [1], 6: [2], 7: [3], 8: [4] });
    s = play(s, 0, "ticket:3", zero);
    s = play(s, 1, "spot:4:new:0", zero);
    expect(s.tickets[0]).toEqual([5, 3, 2]);
    s = play(s, 0, "spot:2:own:0", zero);
    expect(actions(s, 1).some((a) => a.startsWith("spot:2"))).toBe(false);
    expect(actions(s, 1)).not.toContain("spot:3:own:0");
    s.dice = [0];
    const leg = play(s, 1, "roll", zero).event!.leg!;
    expect(leg.rows.map((r) => r.list[0].got)).toEqual([3, -1]);
  });
  it("四：九个人必须全开，全开能到十个人", () => {
    expect(() => settle({ edition: 1 }, 9)).toThrow();
    expect(settle({ edition: 1, long: true, camera: true, spots: true, pals: true }, 10).pals).toBe(true);
    expect(settle({ edition: 1, pals: true }, 5).pals).toBe(false);
  });
});
describe("裁判骆驼", () => {
  it("每段开始由先手右边的人摆；整叠落到那格就拆开，名次不变，之后各走各的", () => {
    let s = start(3, 0, zero, { edition: 1, referee: true });
    expect([s.turn, s.phase]).toEqual([2, "ref"]);
    put(s, { 1: [0, 1, 2], 6: [3], 8: [4] });
    s = play(s, 2, "ref:2", zero);
    expect(s.turn).toBe(0);
    expect(actions(s, 0)).not.toContain("tile:2:1");
    s = play(s, 0, "roll", zero);
    expect(s.referee).toBeNull();
    expect(rank(s)).toEqual([4, 3, 2, 1, 0]);
    // 蓝骆驼站在中间，自己走
    s = play(s, 1, "roll", zero);
    expect(s.track[2]).toEqual([0, 2]);
    expect(s.track[3]).toEqual([1]);
  });
  it("后来的一叠上最前面那只的背，只跟它走", () => {
    let s = start(3, 0, zero, { edition: 1, referee: true });
    put(s, { 1: [3], 2: [0, 1, 2], 9: [4] });
    Object.assign(s, { phase: null, turn: 0, loose: [0, 1, 2], dice: [3, 0, 2] });
    s = play(s, 0, "roll", zero);
    expect(s.track[2]).toEqual([0, 1, 2, 3]);
    s = play(s, 1, "roll", zero);
    expect(s.track[3]).toEqual([0]);
    s = play(s, 2, "roll", zero);
    expect(s.track[2]).toEqual([1]);
    expect(s.track[3]).toEqual([0, 2, 3]);
  });
});
describe("撒哈拉大奖赛", () => {
  const w = (at: Record<number, number[]>) => put(start(2, 0, zero, { edition: 1, whirl: true }), at);
  it("规则书两个例子", () => {
    let s = w({ 1: [0, 1, 2, 3], 5: [4] });
    expect(play(s, 0, "roll", seq(4, 2)).event!.path).toEqual([6, 8, 7]);
    s = w({ 1: [2, 3, 4], 8: [0, 1] });
    expect(play(s, 0, "roll", seq(1, 0)).event!.to).toBe(9);
    expect(play(s, 0, "roll", seq(0, 0)).event!.to).toBe(7);
  });
  it("别人都过了 9 就放行；旋风格不能铺地形", () => {
    const s = w({ 8: [0], 9: [1, 2], 11: [3, 4] });
    expect(play(s, 0, "roll", zero).event!.to).toBe(9);
    expect(actions(s, 0).filter((a) => /^tile:[678]:/.test(a))).toEqual([]);
    expect(() => settle({ edition: 1, long: true, whirl: true }, 3)).toThrow();
  });
});
it("各种组合、各种人数都能打完，押注不外泄，钱不为负", () => {
  const all = { long: true, camera: true, spots: true, pals: true };
  const sets: [Partial<Rules>, number[]][] = [
    [{ edition: 2 }, [3, 4, 5, 6, 7, 8]],
    [{ edition: 1, ...all }, [2, 5, 6, 8, 9, 10]],
    [{ edition: 1, ...all, spicy: true, referee: true }, [2, 3, 6, 10]],
    [{ edition: 1, referee: true }, [2, 4, 8]],
    [{ edition: 1, whirl: true, referee: true, camera: true, spots: true, pals: true }, [2, 6, 8]],
    [{ edition: 1, whirl: true }, [2, 5]],
  ];
  for (const [rules, counts] of sets)
    for (const n of counts)
      for (let round = 1; round <= 8; round++) {
        let seed = n * 97 + round;
        const draw = (k: number) => (seed = (seed * 16807) % 2147483647) % k;
        let s = start(n, n - 1, draw, rules);
        while (!s.done && s.version < 3000) {
          const a = actions(s, s.turn);
          s = play(s, s.turn, draw(3) || !a.includes("roll") ? a[draw(a.length)] : "roll", draw);
          expect(rank(s).sort()).toEqual([0, 1, 2, 3, 4]);
          expect(s.players.every((p) => p.money >= 0)).toBe(true);
          if (!s.done)
            expect(view(s, 0).win.every((c, k) => (c === null) === (s.win[k].owner !== 0))).toBe(true);
        }
        expect(s.done).toBe(true);
      }
});
describe("裁判下场以后", () => {
  it("只剩一只就是普通骆驼，从它底下钻进去的能驮着它走", () => {
    let s = start(3, 0, zero, { edition: 1, referee: true });
    put(s, { 4: [0], 5: [1], 9: [2, 3, 4] });
    Object.assign(s, { phase: null, turn: 0, referee: 5, loose: [], dice: [0, 1, 1] });
    s.track[5] = [];
    s.track[4] = [1, 0];
    s = play(s, 0, "roll", zero);
    expect(s.track[5]).toEqual([0]);
    expect(s.loose).toEqual([]);
    // 有人把拆开的一排走到只剩一只，再从底下钻进来
    s.loose = [0];
    s.players[2].tile = { space: 6, step: -1 };
    s.track[4] = [];
    s.track[5] = [0];
    s.track[3] = [1];
    s = play(s, 1, "roll", (n) => (n === 3 ? 2 : 0));
    expect(s.track[5]).toEqual([1, 0]);
    s.players[2].tile = null;
    s = play(s, 2, "roll", zero);
    expect(s.track[6]).toEqual([1, 0]);
  });
});
