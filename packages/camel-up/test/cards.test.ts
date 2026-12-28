import { expect, it, describe } from "vitest";
import { actions, pick, places, play, rank, settle, start, view, type RaceCard, type State } from "../cards.ts";
const zero = () => 0;
const rng = (seed: number) => (k: number) => (seed = (seed * 16807) % 2147483647) % k;
/** 所有人按牌序分完牌 */
function prep(s: State, draw = zero as (n: number) => number) {
  while (s.prep)
    for (let i = 0; i < s.players.length; i++) {
      const need = pick(s, i);
      if (need) s = play(s, i, "pick:" + Array.from({ length: need.count }, (_, k) => k), draw);
    }
  return s;
}
const go = (n = 3, trophies = false) => prep(start(n, 0, zero, { edition: 2016, trophies }));
function put(s: State, at: Record<number, number[]>, deck: RaceCard[]) {
  s.cells = [[], ...Array.from({ length: s.deal.length }, (_, k) => [k + 1])];
  s.track = Array.from({ length: s.deal.length + 2 }, (_, k) => at[k] ?? []);
  s.deck = deck;
  s.turn = 0;
  return s;
}
describe("2016 纸牌版", () => {
  it("五张设置卡：发、弃、给、情报之后牌堆 10 或 12 张，每人剩 1 张", () => {
    for (const [n, len, size] of [[2, 15, 12], [3, 16, 12], [4, 17, 12], [5, 18, 10], [6, 19, 12]]) {
      const s = go(n);
      expect([s.deal.length, s.deck.length]).toEqual([len, size]);
      expect(s.players.every((p) => p.hand.length === 1)).toBe(true);
    }
    expect(() => settle({ edition: 2016 }, 7)).toThrow();
  });
  it("别人的手牌、牌堆和没亮的情报看不到；情报一起亮", () => {
    let s = start(3, 0, zero, { edition: 2016 });
    for (const a of ["pick:0,1,2,3", "pick:0,1,2", "pick:0"]) s = play(s, 0, a, zero);
    expect(view(s, 1).intel).toEqual([null, null, null]);
    expect(view(s, 1).players[0].hand).toEqual([null]);
    expect("deck" in view(s, 1)).toBe(false);
    s = prep(s);
    expect(s.event!.intel).toHaveLength(3);
    expect(() => play(s, 0, "pick:0", zero)).toThrow();
  });
  it("每回合一个跑道动作，押注先后都行；手里的 +2 只走 1", () => {
    let s = put(go(), { 1: [0, 1], 3: [2], 5: [3], 6: [4] }, [[2, 1], [3, 1], [0, 2]]);
    s.players[0].hand = [[1, 2]];
    s = play(s, 0, "win:1", zero);
    expect(actions(s, 0).some((a) => /^(win|mid|first|last)/.test(a))).toBe(false);
    s = play(s, 0, "hand:0", zero);
    expect(s.event).toMatchObject({ steps: 1 });
    expect(s.track[2]).toEqual([1]);
    expect(s.turn).toBe(1);
    s = play(s, 1, "deck", zero);
    expect(s.track[3]).toEqual([2, 0]);
    expect(actions(s, 1)).toContain("end");
    expect(actions(s, 1)).not.toContain("deck");
    expect(play(s, 1, "end", zero).turn).toBe(2);
  });
  it("狐狸退一格压底，棕榈进一格上背，用完收回；相邻会连着触发", () => {
    let s = put(go(), { 2: [0], 4: [1], 5: [2, 3], 8: [4] }, [[4, 1], [1, 2], [0, 2]]);
    s.track[4] = [];
    s.track[2] = [0, 1];
    s.marks = { fox: 4, palm: 3 };
    s.players[2].marks = ["fox", "palm"];
    // 0 走 2 到 4，狐狸退到 3，棕榈进到 4
    s = play(s, 0, "deck", zero);
    expect(s.event!.stops).toEqual([{ at: 4, mark: "fox" }, { at: 3, mark: "palm" }, { at: 4, mark: undefined }]);
    expect(s.track[4]).toEqual([0, 1]);
    expect(s.players[2].marks).toEqual([]);
    s = put(go(), { 2: [0], 3: [1], 5: [2, 3], 8: [4] }, [[4, 1], [0, 2]]);
    s.marks = { fox: 4 };
    s = play(s, 0, "deck", zero);
    expect(s.track[3]).toEqual([0, 1]);
  });
  it("狐狸棕榈不能放在最后一只后面、有骆驼的格子和终点", () => {
    const s = put(go(), { 3: [0, 1], 5: [2, 3], 8: [4] }, [[4, 1], [0, 2]]);
    const at = actions(s, 0).filter((a) => a.startsWith("fox")).map((a) => +a.split(":")[1]);
    expect(at).toEqual([4, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16]);
  });
  it("翻掉最后一张立刻结段，没押的不能再押；第三名票 2/1/1，持狐狸扣 1，最少剩 1 块", () => {
    let s = put(go(), { 1: [0], 3: [1], 5: [2], 7: [3], 9: [4] }, [[0, 1]]);
    s.players[0].bets = [
      { kind: "win", color: 4, value: 5 },
      { kind: "mid", color: 2, value: 2 },
      { kind: "mid", color: 3, value: 2 },
      { kind: "mid", color: 0, value: 2 },
    ];
    s.players[1].marks = ["fox"];
    s.marks = { fox: 14 };
    s.players[2].bets = [1, 1, 1, 1].map(() => ({ kind: "win", color: 0, value: 2 }));
    s = play(s, 0, "deck", zero);
    expect(s.event!.leg!.rows.map((r) => r.after)).toEqual([10, 2, 1]);
    expect(s.leg).toBe(2);
    expect(s.prep).toBe(true);
    // 钱最少的先走
    expect(s.turn).toBe(2);
  });
  it("开段时领头和最后之间整张空的跑道卡并成一格；离终点不到 3 格就接长", () => {
    let s = put(go(), { 2: [0], 7: [1], 14: [2, 3, 4] }, [[0, 1]]);
    s = play(s, 0, "deck", zero);
    expect(s.event!.longer).toBe(1);
    s = prep(s);
    expect(s.cells.at(-1)).toEqual([17]);
    expect(s.event!.storm).toEqual([[5, 6], [9, 10], [11, 12]]);
    expect(s.track.findIndex((r) => r.includes(2))).toBe(11);
    expect(s.cells[11]).toEqual([14]);
  });
  it("终局押注每种只能有一张，换新的要退旧的；7 / 3 / -1", () => {
    let s = put(go(), { 1: [0], 3: [1], 5: [2], 7: [3], 16: [4] }, [[0, 1], [4, 1], [0, 1]]);
    s.players[0].first = 2;
    s.firsts = [0, 1, 3, 4];
    s.players[1].last = 1;
    s.lasts = [0, 2, 3, 4];
    s = play(s, 0, "first:4", zero);
    expect(s.firsts).toContain(2);
    s = play(s, 0, "deck", zero);
    s.turn = 1;
    s = play(s, 1, "deck", zero);
    expect(s.done).toBe(true);
    expect(s.players.map((p) => p.money)).toEqual([10, 6, 3]);
  });
  it("没出发的都算第五", () => {
    const s = put(go(), { 0: [0, 1], 2: [2, 3], 3: [4] }, [[0, 1]]);
    expect(places(s)).toEqual([5, 5, 3, 2, 1]);
  });
  it("追赶奖杯：第二段起放在末名的夺冠牌和头名的垫底牌上，每只杯 +2", () => {
    let s = put(go(3, true), { 1: [0], 3: [1], 5: [2], 7: [3], 9: [4] }, [[1, 1]]);
    s = play(s, 0, "deck", zero);
    expect(s.trophies).toEqual({ left: 4, first: [1, 0, 0, 0, 0], last: [0, 0, 0, 0, 1] });
    s = prep(s);
    put(s, { 3: [1], 5: [2], 7: [3], 9: [4], 16: [0] }, [[1, 1], [0, 1]]);
    s.players[0].first = 0;
    s.players[1].last = 4;
    s = play(s, 0, "deck", zero);
    expect(s.final!.rows[0].list[0].got).toBe(9);
    expect(s.final!.rows[1].list[0].got).toBe(-1);
  });
});
describe("2023 纸牌版（4 人）", () => {
  const open = () => prep(start(4, 0, zero, { edition: 2023 }));
  it("牌堆 8 张加 2 张黑骆驼，每人 1 张亮在面前；别的人数还没有依据", () => {
    const s = open();
    expect(s.deck).toHaveLength(10);
    expect(s.deck.filter(([c]) => c === 5)).toHaveLength(2);
    expect(view(s, 0).players[1].hand).toHaveLength(1);
    expect(view(s, 0).players[1].hand[0]).not.toBeNull();
    for (const n of [2, 3, 5, 6]) expect(() => settle({ edition: 2023 }, n)).toThrow();
  });
  it("用别人的牌付 1 块；黑骆驼倒着走，驮着人多走 1 格，不过起点", () => {
    let s = put(open(), { 2: [5, 0], 6: [1, 2], 7: [3, 4] }, [[0, 1], [5, 2], [5, 0]]);
    s.players[1].hand = [[3, 2]];
    const t = play(s, 0, "hand:1", zero);
    expect(t.players.map((p) => p.money)).toEqual([2, 4, 3, 3]);
    expect(t.track[9]).toEqual([3, 4]);
    s = play(s, 0, "deck", zero);
    expect(s.track[1]).toEqual([5, 0]);
    expect(rank(s)).toEqual([4, 3, 2, 1, 0]);
  });
  it("狐狸每人每段只能放一次；对黑骆驼方向反过来", () => {
    let s = put(open(), { 2: [0], 6: [1, 2], 7: [3, 4], 10: [5] }, [[0, 1], [0, 1], [5, 1]]);
    s = play(s, 0, "fox:9", zero);
    s.turn = 0;
    s.moved = false;
    s = play(s, 0, "deck", zero);
    expect(s.event!.stops!.map((x) => x.at)).toEqual([9, 10]);
    s.turn = 0;
    s.moved = false;
    expect(actions(s, 0).some((a) => a.startsWith("fox"))).toBe(false);
  });
  it("新一段时黑骆驼落在第四名后面，就搬到领头前三格，背上的留下", () => {
    let s = put(open(), { 2: [5, 0], 6: [1, 2], 7: [3, 4] }, [[0, 1]]);
    s = play(s, 0, "deck", zero);
    expect(s.track[2]).toEqual([]);
    expect(s.track[10]).toEqual([5]);
    s = put(open(), { 3: [0], 6: [5, 1, 2], 7: [3, 4] }, [[0, 1]]);
    s = play(s, 0, "deck", zero);
    expect(s.track[6]).toEqual([1, 2]);
    s = put(open(), { 3: [0], 6: [1, 5, 2], 7: [3, 4] }, [[0, 1]]);
    expect(play(s, 0, "deck", zero).track[6]).toEqual([1, 5, 2]);
  });
  // Round Setup：跑道已经接满，领头前面不足三格时，黑驼站上终点格。
  // https://www.rulespal.com/camel-up-the-card-game/rulebook
  function nearFinish(leader: number) {
    const s = put(open(), {}, [[0, 1]]);
    while (s.cells.length < 25) s.cells.push([s.cells.length]);
    s.track = Array.from({ length: s.cells.length + 1 }, () => []);
    s.track[3] = [5];
    s.track[4] = [0];
    s.track[20] = [1, 2];
    s.track[leader] = [3, 4];
    return s;
  }
  it("满 24 格：领先在 21 格时黑驼在 24，领先在 22/23/24 格时黑驼站终点，不结束", () => {
    for (const leader of [21, 22, 23, 24]) {
      const t = play(nearFinish(leader), 0, "deck", zero);
      expect(t.done).toBe(false);
      expect(t.leg).toBe(2);
      expect(t.track).toHaveLength(t.cells.length + 1);
      expect(t.track[Math.min(leader + 3, t.cells.length)]).toEqual([5]);
      expect(rank(t)).toEqual([4, 3, 2, 1, 0]);
    }
  });
  it("黑驼站终点时普通参赛驼到达它背上，才立即结束比赛", () => {
    const t = prep(play(nearFinish(23), 0, "deck", zero));
    const finish = t.cells.length;
    expect(t.done).toBe(false);
    expect(t.track[finish]).toEqual([5]);
    expect(finish - t.track.findIndex((r) => r.includes(4))).toBe(2);
    t.deck = [[4, 2]];
    const won = play(t, t.turn, "deck", zero);
    expect(won.done).toBe(true);
    expect(won.track[finish]).toEqual([5, 4]);
    expect(rank(won)[0]).toBe(4);
    expect(won.final!.place[4]).toBe(1);
  });
  it("黑驼从终点往回走时正常移动，不能靠它单独触发终局", () => {
    const t = prep(play(nearFinish(23), 0, "deck", zero));
    const finish = t.cells.length;
    t.deck = [[4, 1], [5, 1]];
    const next = play(t, t.turn, "deck", zero);
    expect(next.done).toBe(false);
    expect(next.track[finish - 1]).toEqual([5]);
    expect(next.track[finish]).toEqual([]);
    expect(rank(next)).toEqual([4, 3, 2, 1, 0]);
  });
});
it("随便出牌也都能打完，五只骆驼不多不少", () => {
  for (const [edition, trophies, counts] of [
    [2016, false, [2, 3, 4, 5, 6]],
    [2016, true, [2, 4, 6]],
    [2023, false, [4]],
  ] as const)
    for (const n of counts)
      for (let round = 1; round <= 15; round++) {
        const draw = rng(n * 131 + round);
        let s = start(n, n - 1, draw, { edition, trophies });
        while (!s.done && s.version < 4000) {
          if (s.prep) {
            s = prep(s, draw);
            continue;
          }
          const a = actions(s, s.turn);
          s = play(s, s.turn, a[draw(a.length)], draw);
          const all = s.track.flat().filter((c) => c < 5).sort();
          expect(all).toEqual([0, 1, 2, 3, 4]);
          expect(s.track).toHaveLength(s.cells.length + 1);
          expect(s.players.every((p) => p.money >= 0)).toBe(true);
        }
        expect(s.done).toBe(true);
      }
});
