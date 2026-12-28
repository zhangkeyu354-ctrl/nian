import { expect, test } from "vitest";
import * as o from "../offseason.ts";
const rng = (seed: number) => (n: number) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 2 ** 32) * n);
};
const D = (v: number): o.Good => ({ k: 0, v }),
  C = (v: number): o.Good => ({ k: 1, v }),
  P = (v: number): o.Good => ({ k: 2, v }),
  F = (v: number): o.Good => ({ k: 3, v });
const all = (c: o.Good[]) => c.map((_, i) => i);
const cards = (s: o.State) => [
  ...s.tower,
  ...s.discard,
  ...s.held,
  ...s.stalls.flatMap((m) => [...m.up, ...m.down]),
  ...s.players.flatMap((p) => p.camels.flat()),
  ...(s.step?.at === "draft" || s.step?.at === "want" ? s.step.cards : []),
  ...(s.step?.at === "load" ? [...s.step.cards, ...(s.step.draft?.cards ?? [])] : []),
];
const bidding = (auction: o.Auction, bids: number[], round = 2) => {
  const s = o.start(bids.length, 0, rng(1));
  s.auction = auction;
  s.round = round;
  s.players.forEach((p, i) => ((p.money = 20), (p.bid = bids[i])));
  return s;
};
test("卖价照规则书", () => {
  const v = (c: o.Good[]) => o.price(c, all(c));
  expect(v([D(2), D(1), D(1)])).toBe(2);
  expect(v([D(4), D(4), D(4), D(4)])).toBe(24);
  expect(v([D(1), D(1)])).toBe(0);
  expect(v([C(0), C(1), C(2), C(3), C(4)])).toBe(18);
  expect(v([C(0), C(0)])).toBe(0);
  expect(v([P(0), P(0)])).toBe(3);
  expect(v([P(3), P(5), P(0)])).toBe(6);
  expect(v([P(3), P(4), P(5)])).toBe(0);
  expect(v([F(0), F(0)])).toBe(4);
  expect(o.price([F(0), F(3)], [1])).toBe(0);
  expect(o.price([F(3)], [0])).toBe(5);
});
test("拍卖：并列往下找，全并列重拍", () => {
  const w = (...a: Parameters<typeof bidding>) => o.settleBids(bidding(...a));
  expect(w("high", [3, 1, 1, 3]).winner).toBe(null);
  expect(w("high", [3, 1, 0, 3]).winner).toBe(1);
  expect(w("high", [3, 0, 3]).winner).toBe(1);
  expect(w("low", [0, 4, 2]).winner).toBe(2);
  expect(w("low", [1, 1, 0]).winner).toBe(null);
  expect(w("zero", [0, 4, 2]).winner).toBe(0);
  expect(w("zero", [0, 0, 2])).toMatchObject({ winner: 2, lost: [2, 2, 0] });
  expect(w("zero", [0, 0, 0]).lost).toEqual([0, 0, 0]);
  expect(w("first", [3, 3, 1]).winner).toBe(1);
  expect(w("first", [3, 3, 1], 1).winner).toBe(2);
  const s = bidding("dates", [2, 3, 3]);
  s.players[1].camels[0] = [D(4)];
  expect(o.settleBids(s).winner).toBe(1);
  const f = bidding("few", [3, 3, 0]);
  f.players[1].camels[0] = [D(4)];
  expect(o.settleBids(f).score).toEqual([4, 3, 1]);
  expect(o.actions({ ...bidding("no2", [0, 0, 0]), players: bidding("no2", [0, 0, 0]).players.map((p) => ({ ...p, bid: null, money: 3 })) }, 0)).toEqual(["bid:0", "bid:1", "bid:3"]);
});
test("超重整堆掉光，新拿的也算", () => {
  let s = o.start(3, 0, rng(3));
  s.phase = "market";
  s.players[0].camels[0] = [P(0), P(0)];
  s.step = { at: "load", cards: [P(1), P(2), D(1)] };
  s = o.play(s, 0, "load:2", rng(3));
  expect(s.players[0].camels).toEqual([[], [], [D(1)], []]);
  expect(s.discard.length).toBe(4);
});
test("随机打完：3 到 5 人，牌不多不少，别人的钱和暗牌不外发", () => {
  const seen = new Set<string>();
  for (let g = 0; g < 240; g++) {
    const n = 3 + (g % 3),
      draw = rng(g * 7919 + 5);
    let s = o.start(n, g % n, draw),
      steps = 0;
    expect(s.stalls.length).toBe(n + 1);
    while (!s.done) {
      expect(++steps).toBeLessThan(3000);
      const who = s.players.map((_, i) => i).filter((i) => o.actions(s, i).length);
      expect(who.length).toBeGreaterThan(0);
      const i = who[draw(who.length)],
        legal = o.actions(s, i);
      let a = legal[draw(legal.length)];
      if (legal.some((x) => x.startsWith("sell:"))) a = legal[0];
      if (s.phase === "bid") a = legal[draw(Math.min(4, legal.length))];
      if (s.step?.at === "use" && a !== "skip") seen.add("T" + s.stalls[s.step.stall].tile);
      if (a.startsWith("sell:")) a += ":" + o.best(s.players[i].camels[+a.slice(5)]).join(",");
      seen.add(s.auction).add(s.phase);
      s = o.play(s, i, a, draw);
      expect(cards(s).length).toBe(127);
      for (const p of s.players) {
        expect(p.money).toBeGreaterThanOrEqual(0);
        p.camels.forEach((c, k) => {
          expect(c.length).toBeLessThanOrEqual(o.LOAD[k]);
          expect(new Set(c.map((x) => x.k)).size).toBeLessThan(2);
        });
      }
      if (!s.done && steps % 9 === 0) {
        const v = o.view(s, 0);
        expect("tower" in v || "discard" in v || "seen" in v).toBe(false);
        expect(v.players.slice(1).every((p) => p.money === null && (p.bid === null || p.bid === -1))).toBe(true);
        v.stalls.forEach((m, j) => expect(m.down.every((c) => !c) || s.seen[0].includes(j)).toBe(true));
      }
    }
    expect(s.final).toBe(true);
  }
  for (let t = 0; t < 12; t++) expect(seen).toContain("T" + t);
  for (const a of o.AUCTIONS) expect(seen).toContain(a);
});
test("点名抽货翻到不一样的同类货，自己挑一张；一样的直接拿", () => {
  const at = (top: o.Good[]) => {
    const s = o.start(3, 0, rng(3));
    s.phase = "market";
    s.turn = 0;
    s.stalls[0] = { tile: 0, up: [D(1)], down: [], coins: 0, by: 0 };
    s.step = { at: "use", stall: 0 };
    s.tower = [...top, ...s.tower];
    return o.play(s, 0, "use:3", rng(1));
  };
  let s = at([F(0), F(3), D(1)]);
  if (s.step?.at !== "want") {
    s = at([]); // 牌堆从另一头翻
    const t = o.start(3, 0, rng(3));
    t.phase = "market";
    t.turn = 0;
    t.stalls[0] = { tile: 0, up: [D(1)], down: [], coins: 0, by: 0 };
    t.step = { at: "use", stall: 0 };
    t.tower = [...t.tower, D(1), F(3), F(0)];
    s = o.play(t, 0, "use:3", rng(1));
  }
  expect(s.step?.at).toBe("want");
  const n = cards(s).length,
    pick = o.actions(s, 0);
  expect(pick).toHaveLength(2);
  const shown = (s.step as { cards: o.Good[] }).cards,
    best = shown.findIndex((c) => c.k === 3 && c.v === 3);
  expect(() => o.play(s, 0, `want:${shown.findIndex((c) => c.k === 0)}`, rng(1))).toThrow();
  const after = o.play(s, 0, `want:${best}`, rng(1));
  expect(cards(after)).toHaveLength(n);
  expect(after.event!.got).toContainEqual(F(3));
  expect(after.discard).toContainEqual(F(0));
});
test("换明牌：默认只换明牌；开了开关，别处的暗牌也能换", () => {
  const at = (anyswap: boolean) => {
    const s = o.start(3, 0, rng(3), { edition: 2021, anyswap });
    s.phase = "market";
    s.turn = 0;
    s.stalls = [
      { tile: 1, up: [D(1), F(0)], down: [P(0)], coins: 0, by: 0 },
      { tile: 0, up: [C(1)], down: [], coins: 0, by: null },
      { tile: 8, up: [], down: [F(3), D(4), C(5)], coins: 0, by: null },
      { tile: 3, up: [], down: [P(1)], coins: 0, by: null },
    ];
    s.step = { at: "use", stall: 0 };
    return s;
  };
  expect(o.actions(at(false), 0)).toEqual(["use:0:1:0", "use:1:1:0", "skip"]);
  const s = at(true),
    n = cards(s).length;
  // 没偷看过：一堆暗牌只算一个选项，也不告诉你是什么，抽到哪张由服务器定
  expect(o.actions(s, 0)).toEqual(["use:0:1:0", "use:0:2:0", "use:0:3:0", "use:1:1:0", "use:1:2:0", "use:1:3:0", "skip"]);
  expect(o.view(s, 0).stalls[2].down).toEqual([null, null, null]);
  const t = o.play(s, 0, "use:1:2:0", () => 2);
  expect(t.event!.dark).toBe(true);
  expect(t.event!.got).toContainEqual(C(5));
  expect(t.stalls[2].down).toEqual([F(3), D(4), F(0)]);
  expect(cards(t)).toHaveLength(n);
  // 偷看过：指哪张换哪张
  s.seen[0] = [2];
  expect(o.actions(s, 0)).toContain("use:0:2:1");
  const u = o.play(s, 0, "use:0:2:1", () => 0);
  expect(u.event!.got).toContainEqual(D(4));
  expect(u.stalls[2].down).toEqual([F(3), D(1), C(5)]);
});
test("加卖和偷看标记能攒，公用的一共 5 个", () => {
  const s = o.start(3, 0, rng(3));
  s.phase = "market";
  s.turn = 0;
  for (const [tile, key] of [
    [6, "extra"],
    [11, "peek"],
  ] as const) {
    s.stalls[0] = { tile, up: [D(1)], down: [], coins: 0, by: 0 };
    s.step = { at: "use", stall: 0 };
    s.players[0][key] = 2;
    s.players[1][key] = 2;
    expect(o.actions(s, 0)).toContain("use");
    const t = o.play(s, 0, "use", rng(1));
    expect(t.players[0].extra + t.players[0].peek + t.players[0].fresh).toBe(tile === 6 ? 3 : 5);
    s.players[2][key] = 1;
    expect(o.actions(s, 0)).toEqual(["skip"]);
  }
});
