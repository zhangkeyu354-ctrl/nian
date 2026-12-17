import { expect, test } from "vitest";
import { createThreshold, type Card, zombieConfig } from "../src/engine.ts";

test.each([
  [2, [4, 4, 0, 0], 25],
  [3, [0, 0, 4, 4], 35],
  [4, [4, 4, 4, 4], 60],
  [5, [4, 4, 4, 4], 61],
] as const)(
  "standalone 2025 uses the proper cat titles at %i seats",
  (n, cats, count) => {
    const r = createThreshold(zombieConfig(n));
    const s = r.deal(n);
    const all = (s.internal as { pile: Card[] }).pile.concat(
      ...s.privateZones.map((h) => h.cards),
    );
    expect(all).toHaveLength(count);
    expect(
      [1, 2, 3, 4].map((id) => all.filter((k) => k === `zCat${id}`).length),
    ).toEqual(cats);
    expect(all.some((k) => /^cat[1-5]$/.test(k))).toBe(false);
    expect(
      s.privateZones.every(
        (h) => h.cards.length === 8 && h.cards[0] === "zombie",
      ),
    ).toBe(true);
    expect(all.filter((k) => k === "hazard")).toHaveLength(n - 1);
    expect(all.filter((k) => k === "zombie")).toHaveLength(n === 4 ? 5 : n);
    expect(r.publicInfo!(s)).toMatchObject({ edition: "zombie", dead: [] });
  },
);

test("dead cannot act normally, but may spend an opposing Nope; active may mirror it as a physical Clone", () => {
  const r = createThreshold({ ...zombieConfig(3), rng: (n) => n - 1 });
  let s = r.deal(3);
  s.privateZones = [
    { cards: ["block", "advance"], known: [] },
    { cards: ["scan", "clone", "block"], known: [] },
    { cards: ["zombie", "clone"], known: [] },
  ];
  const stock = () => s.internal as { pile: Card[]; out: Card[] };
  stock().pile = ["hazard", "scan", "zCat3", "hazard"];
  const act = (seat: number, op: string, more = {}) =>
    (s = r.apply(s, seat, { op, ...more }));
  act(0, "draw");
  expect(s.privateZones[0].cards).toEqual(["block", "advance"]);
  expect(r.canAct!(s, 0, { op: "draw" })).toBe(false);
  act(1, "play", { index: 0 });
  expect(r.canAct!(s, 1, { op: "block", index: 1 })).toBe(false);
  act(0, "block", { index: 0 });
  expect(() => r.apply(s, 2, { op: "block", index: 1 })).toThrow();
  act(1, "block", { index: 0 });
  expect(stock().out).toEqual(["scan", "block", "clone"]);
  act(2, "pass");
  act(0, "pass");
  expect(r.publicInfo!(s)).toMatchObject({ actionSeat: 1, credits: 1 });
  expect(r.ownInfo!(s, 1).known).toEqual(["scan", "zCat3", "hazard"]);
  expect(r.ownInfo!(s, 2).known).toEqual([]);
});

test("same-title pair supports a Clone from your hand with a matching species, never two species", () => {
  const r = createThreshold({ ...zombieConfig(3), rng: (n) => n - 1 });
  let s = r.deal(3);
  s.privateZones = [
    { cards: ["zCat3", "zCat4", "clone"], known: [] },
    { cards: ["zombie"], known: [] },
    { cards: ["scan"], known: [] },
  ];
  expect(() =>
    r.apply(s, 0, { op: "combo", indices: [0, 1], target: 1 }),
  ).toThrow();
  s = r.apply(s, 0, { op: "combo", indices: [0, 2], target: 1 });
  s = r.apply(s, 1, { op: "pass" });
  s = r.apply(s, 2, { op: "pass" });
  expect(s.privateZones[0].cards).toEqual(["zCat4", "zombie"]);
  expect(s.privateZones[1].cards).toEqual([]);
});
