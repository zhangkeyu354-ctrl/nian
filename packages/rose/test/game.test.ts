import { expect, it } from "vitest";
import { deal, view, move, score, choices, blood, boards } from "../game.ts";
const zero = () => 0;
for (let n = 5; n <= 10; n++)
  it(n + "人整局、守恒和私密投影", () => {
    let seed = 713;
    const rand = (k: number) => (seed = (seed * 16807) % 2147483647) % k;
    const visited = new Set<number>();
    for (let g = 0; g < 35; g++) {
      let s = deal(n, rand);
      expect(new Set(s.players.map((p) => p.crystal)).size).toBe(n);
      expect(s.players.filter((p) => blood(p.role)).length).toBe(
        Math.floor((n - 1) / 2),
      );
      s.players.forEach((p, i) => {
        expect(p.hand).toEqual([p.role, 2, p.role === 4 ? 4 : 6]);
        const v = view(s, i);
        expect(v.awake.length > 0).toBe(![2, 5].includes(p.role));
        expect(
          v.players.every((q) => q.role === -1 && !q.crystal && !("hand" in q)),
        ).toBe(true);
      });
      for (let k = 0; k < 220 && s.phase !== "终局"; k++) {
        const i = s.seats.find((j) => choices(s, j).length)!;
        const a = choices(s, i);
        s = move(s, i, a[rand(a.length)], rand);
        const used = s.history.flatMap((h) => h.cards).length;
        const played =
          s.phase === "揭幕" ? 0 : s.played.filter((c) => c >= 0).length;
        if (
          used +
            played +
            Number(s.spare) +
            s.players.reduce((t, p) => t + p.hand.length, 0) !==
          n * 3 + 1
        )
          throw Error("牌数不守恒");
      }
      expect(s.phase).toBe("终局");
      for (const h of s.history) {
        visited.add(h.crystal);
        expect(h.cards.every((c) => "seat" in c === (h.crystal === 2))).toBe(
          true,
        );
      }
    }
    expect(visited.size).toBe(12);
  });
function start(m: number) {
  const s = deal(5, zero);
  s.phase = "传金币";
  s.coin = 4;
  s.players[0].crystal = m;
  return move(s, 4, 0, zero);
}
it("禁止越权、回传、重复确认", () => {
  const s = deal(6, zero);
  expect(() => move(move(s, 0, -1, zero), 0, -1, zero)).toThrow();
  s.phase = "传金币";
  s.players[1].used = true;
  expect(choices(s, 0)).toEqual([2, 3, 4, 5]);
  expect(() => move(s, 1, 2, zero)).toThrow();
});
it("强制、随机和绑定", () => {
  for (const m of [1, 12]) {
    const s = move(move(start(m), 0, 1, zero), 0, -1, zero);
    expect(choices(s, 1)).not.toContain(-1);
  }
  expect(move(start(4), 0, -1, zero).played[1]).toBe(1);
  expect(move(start(3), 0, -1, zero).played[4]).toBe(-2);
  const s = move(move(move(start(5), 0, 2, zero), 0, 1, zero), 0, -1, zero);
  expect(move(s, 1, -1, zero).played[2]).toBe(-1);
  expect(choices(move(s, 1, 0, zero), 2)).not.toContain(-1);
  expect(choices(move(start(8), 0, -1, zero), 1)).not.toContain(-1);
});
it("首末、备用幽魂、私看", () => {
  for (const x of [0, 1]) expect(move(start(6), 0, x, zero).order[0]).toBe(x);
  expect(move(start(7), 0, 1, zero).players[1].hand.length).toBe(4);
  const s = start(9);
  expect(s.players.map((p) => !!p.peek)).toEqual([
    false,
    false,
    false,
    true,
    false,
  ]);
  const t = move(start(11), 0, 1, zero);
  expect(t.players[0].peek).toContain("司教");
  expect(t.players[1].hand).toHaveLength(3);
});
it("换牌只在全员行动后，原牌回手", () => {
  let s = start(10);
  for (let k = 0; k < 5; k++) s = move(s, k, k === 1 ? 0 : -1, zero);
  expect(choices(s, 0)).toEqual([1, -1]);
  s = move(move(s, 0, 1, zero), 1, 0, zero);
  expect(s.players[1].hand).toEqual([1, 6]);
  expect(s.history[0].cards).toEqual([{ card: 2 }]);
});
it("白蔷薇、死亡、献祭与末轮兜底", () => {
  const check = (cards: number[], safe = false) => {
    const s = start(2);
    s.played = cards;
    s.safe = safe;
    score(s, zero);
    return s;
  };
  expect(check([0, 3]).win).toBe("血刃");
  expect(check([2, 3, 4, 6], true).dead).toBe(1);
  expect(check([2, 2, 1]).win).toBe("");
  expect(check([0, 1, 2, 2]).win).toBe("白方");
  expect(check([2, 1, 2, 2, 4]).win).toBe("血刃");
  for (const left of [2, 6]) {
    const s = start(2);
    s.history.length = 4;
    s.players.forEach((p) => (p.hand = [blood(p.role) ? 2 : left]));
    score(s, zero);
    expect(s.win).toBe(left === 6 ? "白方" : "血刃");
  }
  expect(boards[5]).toEqual([6, 7]);
});
