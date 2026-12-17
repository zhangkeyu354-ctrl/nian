import { expect, test } from "vitest";
import { createThreshold, goodEvilConfig, type Card } from "../src/engine.ts";
const r = createThreshold({ ...goodEvilConfig, rng: () => 0 });

test("standalone God only mimics an applicable title, cannot create a new duel off the mat", () => {
  let s = r.deal(3);
  s.privateZones = [
    { cards: ["god", "armageddon", "mix", "mix"], known: [] },
    { cards: ["recover"], known: [] },
    { cards: ["block"], known: [] },
  ];
  expect(r.ownInfo!(s, 0).mimics).toEqual(
    expect.arrayContaining(["recover", "mix", "request", "raise", "reveal3"]),
  );
  expect(r.ownInfo!(s, 0).mimics).not.toContain("armageddon");
  expect(r.ownInfo!(s, 1).mimics).toBeUndefined();
  expect(() =>
    r.apply(s, 0, { op: "play", index: 0, as: "armageddon", target: 1 }),
  ).toThrow(/牌垫/);
  expect(() => r.apply(s, 0, { op: "play", index: 1, target: 1 })).toThrow(
    /牌垫/,
  );
  expect(() => r.apply(s, 0, { op: "play", index: 0, as: "block" })).toThrow();
  expect(() =>
    r.apply(s, 0, {
      op: "combo",
      indices: [2, 3],
      target: 1,
      requested: "god",
    }),
  ).toThrow();
  s = r.apply(s, 0, { op: "play", index: 0, as: "mix" });
  expect(r.publicInfo!(s)).toMatchObject({ godOwner: -1, prompt: "response" });
  expect(r.canAct!(s, 0, { op: "block", index: 0 })).toBe(false);
  expect((s.internal as { out: Card[] }).out).not.toContain("god");
  s = r.apply(s, 2, { op: "block", index: 0 });
  expect(r.publicInfo!(s)).toMatchObject({ godOwner: -1 });
});

test("only the initiator receives its chosen assignment; keep/swap reveals and does not mint risk cards", () => {
  let s = r.deal(3);
  s.privateZones = [
    { cards: ["armageddon", "recover"], known: [] },
    { cards: ["recover"], known: [] },
    { cards: ["targeted"], known: [] },
  ];
  const stock = () => s.internal as { pile: Card[]; out: Card[] };
  stock().pile = ["raise", "hazard", "cat1", "hazard"];
  const turn = (i: number, op: string, more = {}) =>
    (s = r.apply(s, i, { op, ...more }));
  turn(0, "play", { index: 0, target: 1 });
  turn(1, "pass");
  turn(2, "pass");
  expect(r.ownInfo!(s, 0).duelOrder).toBe(true);
  expect(r.ownInfo!(s, 1).duelOrder).toBeUndefined();
  expect(r.publicInfo!(s)).not.toHaveProperty("duelOrder");
  turn(0, "assign", { swap: false });
  expect(r.ownInfo!(s, 0).duelOrder).toBe(true);
  expect(r.ownInfo!(s, 1).duelOrder).toBeUndefined();
  expect(() => r.apply(s, 2, { op: "choose", swap: true })).toThrow();
  turn(1, "choose", { swap: true });
  expect(r.publicInfo!(s)).toMatchObject({
    godOwner: 1,
    duelReveal: { winner: 1, loser: 0 },
    threat: "devil",
  });
  turn(0, "protect", { index: 0 });
  expect(r.publicInfo!(s)).toMatchObject({
    godOwner: 1,
    prompt: null,
    actionSeat: 1,
  });
  expect(stock().pile).toEqual(["raise", "hazard", "cat1", "hazard"]);
  expect(stock().out).toEqual(["armageddon", "recover"]);
});

test("choosing an ordinary back is blind but does not take the visible special back", () => {
  const before = r.deal(2);
  before.privateZones = [
    { cards: ["mix", "mix"], known: [] },
    { cards: ["god", "cat2", "cat3"], known: [] },
  ];
  const after = (requested?: string) => {
    const s = r.apply(before, 0, {
      op: "combo",
      indices: [0, 1],
      target: 1,
      ...(requested ? { requested } : {}),
    });
    return r.apply(s, 1, { op: "pass" });
  };
  expect(after().privateZones[0].cards).toEqual(["cat2"]);
  expect(after().privateZones[1].cards).toContain("god");
  expect(after("god").privateZones[0].cards).toEqual(["god"]);
});
