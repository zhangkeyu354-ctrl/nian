import { it, expect } from "vitest";
import { play, start, view, actions, rank } from "../index.ts";
const zero = () => 0;
it("carries the top and buries the group after a mirage", () => {
  let s = start(2, 0, zero);
  s.track[1] = [0, 1, 2];
  s.track[2] = [3, 4];
  s = play(s, 0, "tile:3:-1", zero);
  expect(actions(s, 1)).not.toContain("tile:4:1");
  s = play(s, 1, "roll", () => 1);
  expect(s.track[1]).toEqual([0]);
  expect(s.track[2]).toEqual([1, 2, 3, 4]);
  expect(s.players[0].money).toBe(4);
});
it("hides predictions, rejects reused cards and wrong turns", () => {
  const s = play(start(2, 0, zero), 0, "last:3", zero);
  expect(view(s, 1).last).toEqual([null]);
  expect(view(s, 0).last).toEqual([3]);
  expect(() => play(s, 0, "roll", zero)).toThrow();
  expect(actions(play(s, 1, "ticket:1", zero), 0)).not.toContain("win:3");
});
it("ends immediately, nets leg first, then applies cards individually", () => {
  const s = start(3, 0, zero);
  s.track[16] = s.track[1].splice(0);
  s.players[0].money = 0;
  s.players[0].bets = [
    { color: 0, value: 5 },
    { color: 1, value: 5 },
  ];
  s.win = [
    { owner: 0, color: 2 },
    { owner: 0, color: 4 },
    { owner: 1, color: 4 },
  ];
  s.last = [{ owner: 2, color: 0 }];
  const end = play(s, 0, "roll", zero);
  expect(end.done).toBe(true);
  expect(end.dice.length).toBe(4);
  expect(end.players.map((p) => p.money)).toEqual([8, 8, 11]);
});
it("resets terrain, dice and tickets after five rolls", () => {
  let s = play(start(2, 0, zero), 0, "tile:2:1", zero);
  for (let n = 0; n < 5; n++) s = play(s, s.turn, "roll", zero);
  expect(s.leg).toBe(2);
  expect(s.turn).toBe(0);
  expect(s.players[0].tile).toBeNull();
  expect(s.dice).toHaveLength(5);
  expect(s.track[3]).toEqual([0]);
});
it("finishes reproducible races for 2–8 players", () => {
  for (let n = 2; n <= 8; n++) {
    let seed = n;
    const draw = (k: number) => (seed = (seed * 16807) % 2147483647) % k;
    let s = start(n, n - 1, draw);
    while (!s.done && s.version < 500) {
      const a = actions(s, s.turn);
      s = play(s, s.turn, draw(3) ? a[draw(a.length)] : "roll", draw);
      expect(rank(s).sort()).toEqual([0, 1, 2, 3, 4]);
    }
    expect(s.done).toBe(true);
  }
});
