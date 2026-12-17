import { test, expect } from "vitest";
import { createThreshold, neutralFixture, type Card } from "../src/engine.ts";
const rules = createThreshold({ ...neutralFixture, rng: (n) => n - 1 });
const start = (cards: Card[][], pile: Card[]) => {
  const s = rules.deal(cards.length);
  s.privateZones = cards.map((cards) => ({ cards, known: [] }));
  (s.internal as { pile: Card[] }).pile = pile;
  return s;
};
test("parameterized deck and hidden look, secret give, private reorder", () => {
  let s = start(
    [
      ["scan", "request", "arrange"],
      ["plain", "block"],
    ],
    ["mix", "hazard", "advance"],
  );
  const act = (i: number, op: string, more = {}) =>
    (s = rules.apply(s, i, { op, ...more }));
  act(0, "play", { index: 0 });
  expect(rules.canAct!(s, 1)).toBe(true);
  expect(() => act(0, "draw")).toThrow();
  act(1, "pass");
  expect(s.privateZones[0].known).toEqual(["mix", "hazard", "advance"]);
  expect(rules.publicInfo!(s)).not.toHaveProperty("pile");
  act(0, "play", { index: 0, target: 1 });
  act(1, "pass");
  act(1, "give", { index: 0 });
  expect(s.privateZones[0].cards).toEqual(["arrange", "plain"]);
  act(0, "play", { index: 0 });
  act(1, "pass");
  expect(() => act(0, "arrange", { order: [1, 1, 2] })).toThrow();
  act(0, "arrange", { order: [2, 0, 1] });
  act(0, "draw");
  expect(s.privateZones[0].cards).toEqual(["plain", "advance"]);
});
test("response counter-stack, pressure after exhausting one owed turn, and skip", () => {
  let s = start(
    [["pressure", "block"], ["block", "advance", "pressure"], []],
    ["plain", "plain", "hazard", "hazard"],
  );
  const act = (i: number, op: string, more = {}) =>
    (s = rules.apply(s, i, { op, ...more }));
  act(0, "play", { index: 0 });
  act(1, "block", { index: 0 });
  act(2, "pass");
  act(0, "block", { index: 0 });
  act(1, "pass");
  act(2, "pass");
  expect(rules.publicInfo!(s)).toMatchObject({ credits: 2, actionSeat: 1 });
  act(1, "play", { index: 0 });
  act(2, "pass");
  act(0, "pass");
  expect(rules.publicInfo!(s)).toMatchObject({ credits: 1, actionSeat: 1 });
  act(1, "play", { index: 0 });
  act(2, "pass");
  act(0, "pass");
  expect(rules.publicInfo!(s)).toMatchObject({ credits: 3, actionSeat: 2 });
});
test("rescue at any legal depth then elimination yields last survivor", () => {
  let s = start([["recover"], []], ["hazard", "plain"]);
  const act = (i: number, op: string, more = {}) =>
    (s = rules.apply(s, i, { op, ...more }));
  act(0, "draw");
  expect(() => act(0, "insert", { depth: -1 })).toThrow();
  act(0, "insert", { depth: 0 });
  act(1, "draw");
  expect(s.ranking).toEqual([0, 1]);
  expect(rules.publicInfo!(s)).toMatchObject({
    removed: [1],
    actionSeat: null,
  });
});
test("config rejects bad setup; voluntary no-play draw and trusted shuffle", () => {
  expect(() =>
    createThreshold({ ...neutralFixture, copies: { hazard: 1 } }),
  ).toThrow();
  expect(() => rules.deal(100)).toThrow();
  let s = start([["mix"], []], ["plain", "hazard", "advance"]);
  s.privateZones[1].known = ["plain"];
  s = rules.apply(s, 0, { op: "play", index: 0 });
  s = rules.apply(s, 1, { op: "pass" });
  expect(s.privateZones.every((h) => h.known.length === 0)).toBe(true);
  expect(rules.publicInfo!(s)).toMatchObject({ remaining: 3 });
  s = rules.apply(s, 0, { op: "draw" });
  expect(s.turn).toBe(1);
});

import { originalConfig } from "../src/engine.ts";
const original = createThreshold({ ...originalConfig, rng: (n) => n - 1 });
test.each([2, 3, 4, 5])(
  "Original %i seats: exact active composition and starter",
  (n) => {
    const s = original.deal(n, { starter: n - 1 }),
      d = s.internal as { pile: Card[] };
    expect(s.turn).toBe(n - 1);
    expect(
      s.privateZones.every(
        (h) =>
          h.cards.length === 8 &&
          h.cards[0] === "recover" &&
          !h.cards.includes("hazard"),
      ),
    ).toBe(true);
    const all = d.pile.concat(...s.privateZones.map((h) => h.cards));
    expect(all).toHaveLength(46 + n + Math.min(6 - n, 2) + n - 1);
    expect(all.filter((c) => c === "recover")).toHaveLength(
      n + Math.min(6 - n, 2),
    );
    expect(all.filter((c) => c === "hazard")).toHaveLength(n - 1);
  },
);
test("Original optional short deck does not remove hazards", () => {
  for (const n of [2, 3]) {
    const d = original.deal(n, { short: true }).internal as {
      pile: Card[];
      sidelined: Card[];
    };
    expect(d.sidelined).toHaveLength(
      Math.floor((d.pile.length + d.sidelined.length - (n - 1)) / 3),
    );
    expect(d.sidelined).not.toContain("hazard");
    expect(d.pile.filter((c) => c === "hazard")).toHaveLength(n - 1);
  }
  expect(() => original.deal(4, { short: true })).toThrow();
  expect(() => original.deal(3, { starter: 3 })).toThrow();
});
test("Original pair, trio response, selective protection and hidden eliminated hand", () => {
  let s = original.deal(3);
  s.privateZones = [
    { cards: ["scan", "scan", "cat4", "cat4", "cat4", "recover"], known: [] },
    { cards: ["recover", "mix", "advance"], known: [] },
    { cards: ["block"], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["hazard", "mix", "hazard"];
  const act = (i: number, op: string, fields = {}) =>
    (s = original.apply(s, i, { op, ...fields }));
  expect(() => act(0, "combo", { indices: [0, 0], target: 1 })).toThrow();
  act(0, "combo", { indices: [0, 1], target: 1 });
  act(1, "pass");
  act(2, "pass");
  expect(s.privateZones[0].cards).toContain("advance");
  act(0, "combo", { indices: [0, 1, 2], target: 1, requested: "mix" });
  expect(original.canAct!(s, 2, { op: "block", index: 0 })).toBe(true);
  act(2, "block", { index: 0 });
  act(0, "pass");
  act(1, "pass");
  expect(s.privateZones[1].cards).toContain("mix");
  act(0, "draw");
  expect(original.publicInfo!(s)).toMatchObject({
    prompt: "danger",
    discard: "block",
  });
  act(0, "protect", { index: 0 });
  expect(original.publicInfo!(s)).toMatchObject({
    prompt: "recover",
    discard: "recover",
  });
  act(0, "insert", { depth: 0 });
  act(1, "draw");
  act(1, "forfeit");
  expect(original.publicInfo!(s)).toMatchObject({
    removed: [1],
    discard: "hazard",
    actionSeat: 2,
  });
  expect((s.internal as { out: Card[] }).out).not.toContain("mix");
});
test("Original three matching asks for actual type or takes nothing", () => {
  let s = original.deal(2);
  s.privateZones = [
    { cards: ["cat3", "cat3", "cat3", "mix", "mix", "mix"], known: [] },
    { cards: ["recover", "scan"], known: [] },
  ];
  s = original.apply(s, 0, {
    op: "combo",
    indices: [0, 1, 2],
    target: 1,
    requested: "recover",
  });
  s = original.apply(s, 1, { op: "pass" });
  expect(s.privateZones[0].cards).toEqual(["mix", "mix", "mix", "recover"]);
  s = original.apply(s, 0, {
    op: "combo",
    indices: [0, 1, 2],
    target: 1,
    requested: "pressure",
  });
  s = original.apply(s, 1, { op: "pass" });
  expect(s.privateZones[0].cards).toEqual(["recover"]);
});

import {
  duelConfig,
  party120Config,
  selectedEditionRules,
} from "../src/engine.ts";
test("Duel has 32 cards, its own title groups and no Original short setup", () => {
  const r = createThreshold(duelConfig),
    s = r.deal(2);
  const d = s.internal as { pile: Card[] };
  expect(d.pile).toHaveLength(16);
  expect(
    d.pile
      .concat(...s.privateZones.map((h) => h.cards))
      .filter((c) => c === "cat4"),
  ).toHaveLength(0);
  expect(() => r.deal(3)).toThrow();
  expect(() => r.deal(2, { short: true })).toThrow();
});
test.each([
  [2, 45],
  [3, 46],
  [4, 70],
  [7, 73],
  [8, 118],
  [10, 120],
])("Party 120 %i people: exact active deck %i", (n, total) => {
  const r = createThreshold(party120Config(n)),
    s = r.deal(n);
  const d = s.internal as { pile: Card[] };
  const deck = d.pile.concat(...s.privateZones.map((h) => h.cards));
  expect(deck).toHaveLength(total);
  expect(deck.filter((c) => c === "hazard")).toHaveLength(n - 1);
  expect(deck.filter((c) => c === "wild")).toHaveLength(
    n < 4 ? 2 : n < 8 ? 4 : 6,
  );
  expect(s.privateZones.every((h) => h.cards.length === 8)).toBe(true);
});
test("Party 120 targeted stacking, bottom draw and cat-only wild combinations", () => {
  const r = createThreshold({ ...party120Config(3), rng: (n) => n - 1 });
  let s = r.deal(3);
  s.privateZones = [
    { cards: ["targeted", "wild", "cat2", "bottom"], known: [] },
    { cards: ["plain"], known: [] },
    { cards: ["targeted"], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = [
    "hazard",
    "mix",
    "request",
    "advance",
  ];
  const act = (i: number, op: string, more = {}) =>
    (s = r.apply(s, i, { op, ...more }));
  expect(() => act(0, "combo", { indices: [0, 1], target: 1 })).toThrow();
  act(0, "combo", { indices: [1, 2], target: 1 });
  act(1, "pass");
  act(2, "pass");
  expect(s.privateZones[0].cards).toContain("plain");
  act(0, "play", { index: 0, target: 2 });
  act(1, "pass");
  act(2, "pass");
  expect(r.publicInfo!(s)).toMatchObject({ credits: 2, actionSeat: 2 });
  act(2, "play", { index: 0, target: 0 });
  act(0, "pass");
  act(1, "pass");
  expect(r.publicInfo!(s)).toMatchObject({ credits: 4, actionSeat: 0 });
  act(0, "play", { index: 0 });
  act(1, "pass");
  act(2, "pass");
  expect(r.publicInfo!(s)).toMatchObject({
    credits: 3,
    actionSeat: 0,
    remaining: 3,
  });
  expect(s.privateZones[0].cards).toContain("advance");
  expect(r.publicInfo!(s)).not.toHaveProperty("pile");
});
test("room dispatch chooses independently and never silently falls back to Original", () => {
  const r = selectedEditionRules();
  expect(r.publicInfo!(r.deal(2, { edition: "duel" }))).toMatchObject({
    edition: "duel",
    remaining: 16,
  });
  expect(r.publicInfo!(r.deal(10, { edition: "party120" }))).toMatchObject({
    edition: "party120",
    remaining: 40,
  });
  expect(() => r.deal(3, { edition: "duel" })).toThrow();
  expect(() => r.deal(2, { edition: "122" })).toThrow();
});

import { originalImplodingConfig } from "../src/engine.ts";
const imploding = createThreshold({
  ...originalImplodingConfig,
  rng: (n) => n - 1,
});
test("Imploding setup caps at six; keeps combined hazard arithmetic including the two-risk duel", () => {
  const risks = (s: ReturnType<typeof imploding.deal>) =>
    (s.internal as { pile: Card[] }).pile.filter(
      (k) => k === "hazard" || k === "implodeDown",
    );
  expect(risks(imploding.deal(6))).toEqual([
    "hazard",
    "hazard",
    "hazard",
    "hazard",
    "implodeDown",
  ]);
  expect(risks(imploding.deal(2))).toEqual(["implodeDown"]);
  expect(risks(imploding.deal(2, { dualRisk: true, short: true }))).toEqual([
    "hazard",
    "implodeDown",
  ]);
  expect(() => imploding.deal(3, { dualRisk: true })).toThrow();
  expect(() => imploding.deal(7)).toThrow();
});
test("first hidden implosion returns face up without protection cost; second cannot be saved or countered", () => {
  let s = imploding.deal(2);
  s.privateZones = [
    { cards: ["recover"], known: [] },
    { cards: ["recover", "block"], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["implodeDown", "bottom"];
  const act = (i: number, op: string, more = {}) =>
    (s = imploding.apply(s, i, { op, ...more }));
  act(0, "draw");
  expect(imploding.publicInfo!(s)).toMatchObject({
    prompt: "implode",
    visibleTop: null,
  });
  expect(() => act(0, "protect", { index: 0 })).toThrow();
  expect(s.privateZones[0].cards).toEqual(["recover"]);
  act(0, "insert", { depth: 0 });
  expect(imploding.publicInfo!(s)).toMatchObject({
    visibleTop: "implodeUp",
    actionSeat: 1,
  });
  act(1, "draw");
  expect(s.ranking).toEqual([0, 1]);
  expect(imploding.publicInfo!(s)).toMatchObject({ discard: "implodeUp" });
  expect(() => act(1, "protect", { index: 0 })).toThrow();
});
test("Imploding reverse changes order, consumes only one owed turn; self-target is valid", () => {
  let s = imploding.deal(3);
  s.privateZones = [
    { cards: ["targeted", "reverse"], known: [] },
    { cards: [], known: [] },
    { cards: [], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["mix", "implodeDown"];
  const act = (i: number, op: string, more = {}) =>
    (s = imploding.apply(s, i, { op, ...more }));
  act(0, "play", { index: 0, target: 0 });
  act(1, "pass");
  act(2, "pass");
  expect(imploding.publicInfo!(s)).toMatchObject({
    credits: 2,
    actionSeat: 0,
    direction: 1,
  });
  act(0, "play", { index: 0 });
  act(1, "pass");
  act(2, "pass");
  expect(imploding.publicInfo!(s)).toMatchObject({
    credits: 1,
    actionSeat: 0,
    direction: -1,
  });
  act(0, "draw");
  expect(s.turn).toBe(2);
});

import { streakingConfig, streakImplodingConfig } from "../src/engine.ts";
const streaking = createThreshold({ ...streakingConfig, rng: (n) => n - 1 });
test("Streaking uses one additional hazard; combined pack swaps in exactly one imploding", () => {
  for (const cfg of [streakingConfig, streakImplodingConfig]) {
    const s = createThreshold(cfg).deal(4),
      d = s.internal as { pile: Card[] };
    expect(
      d.pile.filter((k) => k === "hazard" || k === "implodeDown"),
    ).toHaveLength(4);
    expect(d.pile.filter((k) => k === "implodeDown")).toHaveLength(
      cfg.imploding ? 1 : 0,
    );
    expect(
      d.pile
        .concat(...s.privateZones.map((h) => h.cards))
        .filter((k) => k === "hold"),
    ).toHaveLength(1);
  }
  expect(
    selectedEditionRules().publicInfo!(
      selectedEditionRules().deal(3, { edition: "streaking" }),
    ),
  ).toMatchObject({ edition: "streaking" });
});
test("a held hazard is secret; once the protective matching card is handed away the giver must resolve it", () => {
  let s = streaking.deal(3);
  s.privateZones = [
    { cards: ["hold", "recover"], known: [] },
    { cards: ["request"], known: [] },
    { cards: ["plain"], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["hazard", "mix", "hazard", "hazard"];
  const act = (i: number, op: string, more = {}) =>
    (s = streaking.apply(s, i, { op, ...more }));
  act(0, "draw");
  expect(s.privateZones[0].cards).toContain("hazard");
  expect(streaking.publicInfo!(s)).toMatchObject({
    actionSeat: 1,
    prompt: null,
  });
  act(1, "play", { index: 0, target: 0 });
  act(2, "pass");
  act(0, "pass");
  act(0, "give", { index: 0 });
  expect(streaking.publicInfo!(s)).toMatchObject({
    actionSeat: 0,
    prompt: "danger",
  });
  act(0, "protect", { index: 0 });
  act(0, "insert", { depth: 2 });
  expect(streaking.publicInfo!(s)).toMatchObject({
    actionSeat: 1,
    prompt: null,
  });
  expect(s.privateZones[1].cards).toEqual(["hold"]);
});
test("stolen risk triggers even if the receiving player holds protection, and blind marks reveal only marked faces", () => {
  let s = streaking.deal(3, { starter: 1 });
  s.privateZones = [
    { cards: ["hold", "hazard"], known: [], marked: [0] },
    { cards: ["cat4", "cat4", "recover", "blind", "mark"], known: [] },
    { cards: ["plain"], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["mix", "hazard", "hazard"];
  const act = (i: number, op: string, more = {}) =>
    (s = streaking.apply(s, i, { op, ...more }));
  act(1, "combo", { indices: [0, 1], target: 0 });
  act(2, "pass");
  act(0, "pass");
  expect(streaking.publicInfo!(s)).toMatchObject({
    actionSeat: 1,
    prompt: "danger",
  });
  act(1, "protect", { index: 0 });
  act(1, "insert", { depth: 1 });
  act(1, "play", { index: 0, target: 0 });
  act(2, "pass");
  act(0, "pass");
  expect(streaking.ownInfo!(s, 0).cards).toEqual(["hidden"]);
  expect(streaking.publicInfo!(s)).toMatchObject({
    marked: [["hold"], [], []],
  });
  expect(JSON.stringify(streaking.publicInfo!(s))).not.toContain('"cards"');
});
test("imploding overrides the Streaking passive protection; first flips, second kills", () => {
  const r = createThreshold({ ...streakImplodingConfig, rng: (n) => n - 1 });
  let s = r.deal(2);
  s.privateZones = [
    { cards: ["hold"], known: [] },
    { cards: ["recover"], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["implodeDown", "hazard"];
  s = r.apply(s, 0, { op: "draw" });
  expect(r.publicInfo!(s)).toMatchObject({ prompt: "implode", actionSeat: 0 });
  s = r.apply(s, 0, { op: "insert", depth: 0 });
  s = r.apply(s, 1, { op: "draw" });
  expect(s.ranking).toEqual([0, 1]);
});
test("Streaking five-card windows, top-bottom swap and garbage contribution all stay private", () => {
  let s = streaking.deal(2);
  s.privateZones = [
    { cards: ["scan5", "arrange5", "swap", "garbage", "hold"], known: [] },
    { cards: ["plain"], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = [
    "mix",
    "hazard",
    "cat1",
    "cat2",
    "cat3",
    "cat4",
    "hazard",
  ];
  const act = (i: number, op: string, more = {}) =>
    (s = streaking.apply(s, i, { op, ...more }));
  act(0, "play", { index: 0 });
  act(1, "pass");
  expect(s.privateZones[0].known).toHaveLength(5);
  expect(s.privateZones[1].known).toEqual([]);
  act(0, "play", { index: 0 });
  act(1, "pass");
  act(0, "arrange", { order: [4, 3, 2, 1, 0] });
  expect((s.internal as { pile: Card[] }).pile[0]).toBe("cat3");
  act(0, "play", { index: 0 });
  act(1, "pass");
  expect((s.internal as { pile: Card[] }).pile[0]).toBe("hazard");
  act(0, "play", { index: 0 });
  act(1, "pass");
  expect(streaking.publicInfo!(s)).toMatchObject({
    prompt: "garbage",
    actionSeat: 0,
  });
  act(0, "contribute", { index: 0 });
  act(1, "contribute", { index: 0 });
  expect(streaking.publicInfo!(s)).toMatchObject({
    prompt: null,
    remaining: 9,
  });
  expect(s.privateZones.every((h) => h.cards.length === 0)).toBe(true);
});
test("Streaking blind recovery discards failures without resolving their normal effect", () => {
  let s = streaking.deal(2);
  s.privateZones = [
    { cards: ["scan", "recover"], known: [], blind: true },
    { cards: ["plain"], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["hazard", "hazard", "mix"];
  const act = (i: number, op: string, more = {}) =>
    (s = streaking.apply(s, i, { op, ...more }));
  act(0, "draw");
  act(0, "protect", { index: 0 });
  expect(streaking.publicInfo!(s)).toMatchObject({
    prompt: "danger",
    discard: "scan",
  });
  expect(streaking.ownInfo!(s, 0).cards).toEqual(["hidden"]);
  act(0, "protect", { index: 0 });
  act(0, "insert", { depth: 1 });
  expect(streaking.publicInfo!(s)).toMatchObject({
    prompt: null,
    actionSeat: 1,
  });
  expect(s.privateZones[0].blind).toBe(false);
});

import { barkingConfig } from "../src/engine.ts";
const barking = createThreshold({ ...barkingConfig, rng: (n) => n - 1 });
test("Barking sets the six-card tower reserve before regular hands, and the short game preserves tower", () => {
  for (const short of [false, true]) {
    const s = barking.deal(2, { short }),
      d = s.internal as { pile: Card[]; stash: Card[]; sidelined: Card[] };
    expect(d.stash).toHaveLength(6);
    expect(d.stash).not.toContain("tower");
    expect(d.sidelined).not.toContain("tower");
    expect(
      d.pile
        .concat(...s.privateZones.map((x) => x.cards))
        .filter((c) => c === "tower"),
    ).toHaveLength(1);
    expect(barking.publicInfo!(s)).not.toHaveProperty("stash");
  }
});
test("Barking pair bypasses Nope, defense does not insert an extra hazard or consume the actor's turn", () => {
  let s = barking.deal(3);
  s.privateZones = [
    { cards: ["bark"], known: [] },
    { cards: ["bark", "recover", "block"], known: [] },
    { cards: [], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["mix", "hazard", "hazard"];
  const act = (i: number, op: string, more = {}) =>
    (s = barking.apply(s, i, { op, ...more }));
  act(0, "bark", { index: 0 });
  expect(barking.publicInfo!(s)).toMatchObject({
    prompt: "danger",
    actionSeat: 1,
  });
  expect(() => act(1, "block", { index: 1 })).toThrow();
  act(1, "protect", { index: 0 });
  expect(barking.publicInfo!(s)).toMatchObject({
    prompt: null,
    actionSeat: 0,
    remaining: 3,
  });
  act(0, "draw");
  expect(
    (s.internal as { out: Card[] }).out.filter((c) => c === "bark"),
  ).toHaveLength(2);
});
test("Barking tower intercepts the requested card; Bury and immediate reorder keep the draw private", () => {
  let s = barking.deal(2);
  s.privateZones = [
    { cards: ["tower", "bury"], known: [] },
    { cards: ["request", "now3"], known: [] },
  ];
  const d = s.internal as { pile: Card[]; stash: Card[] };
  d.pile = ["hazard", "advance", "mix"];
  d.stash = ["cat2"];
  const act = (i: number, op: string, more = {}) =>
    (s = barking.apply(s, i, { op, ...more }));
  act(0, "play", { index: 0 });
  act(1, "pass");
  expect(barking.canAct!(s, 1, { op: "play", index: 1 })).toBe(true);
  act(1, "play", { index: 1 });
  act(0, "pass");
  act(1, "arrange", { order: [0, 1, 2] });
  expect(s.turn).toBe(0);
  act(0, "play", { index: 0 });
  act(1, "pass");
  expect(barking.publicInfo!(s)).toMatchObject({
    prompt: "bury",
    actionSeat: 0,
  });
  expect(barking.ownInfo!(s, 0).seenDraw).toBe("hazard");
  expect(barking.ownInfo!(s, 1).seenDraw).toBeUndefined();
  act(0, "insert", { depth: 2 });
  act(1, "play", { index: 0, target: 0 });
  act(0, "pass");
  expect(s.privateZones[1].cards).toEqual(["cat2"]);
  expect(barking.publicInfo!(s)).toMatchObject({
    towerOwner: 0,
    stashCount: 0,
    prompt: null,
  });
});
test("Barking redirects risky draw with no recipient turn cost, and shares order only with the next seat", () => {
  let s = barking.deal(3);
  s.privateZones = [
    { cards: ["takeThat", "share3", "recover", "advance"], known: [] },
    { cards: [], known: [] },
    { cards: [], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["hazard", "mix", "cat2", "hazard"];
  const act = (i: number, op: string, more = {}) =>
    (s = barking.apply(s, i, { op, ...more }));
  act(0, "play", { index: 0, target: 1 });
  act(1, "pass");
  act(2, "pass");
  act(0, "play", { index: 0 });
  act(1, "pass");
  act(2, "pass");
  act(0, "arrange", { order: [0, 2, 1] });
  expect(s.privateZones[0].known).toEqual(["hazard", "cat2", "mix"]);
  expect(s.privateZones[1].known).toEqual(["hazard", "cat2", "mix"]);
  expect(s.privateZones[2].known).toEqual([]);
  act(0, "play", { index: 1 });
  act(1, "pass");
  act(2, "pass");
  act(1, "draw");
  expect(barking.publicInfo!(s)).toMatchObject({
    prompt: "danger",
    actionSeat: 0,
    redirected: [],
  });
  act(0, "protect", { index: 0 });
  act(0, "insert", { depth: 1 });
  expect(s.turn).toBe(2);
});

import { zombieConfig } from "../src/engine.ts";
test.each([
  [2, 25],
  [3, 35],
  [4, 60],
  [5, 61],
])(
  "Zombie %i players selects its official group, active deck %i",
  (n, total) => {
    const s = createThreshold(zombieConfig(n)).deal(n),
      d = s.internal as { pile: Card[] };
    const all = d.pile.concat(...s.privateZones.map((h) => h.cards));
    expect(all).toHaveLength(total);
    expect(all.filter((k) => k === "zombie")).toHaveLength(n === 4 ? 5 : n);
    expect(all.filter((k) => k === "recover")).toHaveLength(0);
    expect(all.filter((k) => k === "hazard")).toHaveLength(n - 1);
    expect(
      s.privateZones.every(
        (h) => h.cards[0] === "zombie" && h.cards.length === 8,
      ),
    ).toBe(true);
  },
);
test("Zombie keeps dead hands, requires resurrection choice and separately inserts both hazards; only Clair sees positions", () => {
  const r = createThreshold({ ...zombieConfig(3), rng: (n) => n - 1 });
  let s = r.deal(3);
  s.privateZones = [
    { cards: ["mix"], known: [] },
    { cards: ["zombie"], known: [] },
    { cards: ["clair", "advance"], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["hazard", "hazard", "scan", "plain"];
  const act = (i: number, op: string, more = {}) =>
    (s = r.apply(s, i, { op, ...more }));
  act(0, "draw");
  expect(s.privateZones[0].cards).toEqual(["mix"]);
  expect(r.publicInfo!(s)).toMatchObject({
    dead: [{ seat: 0, cause: "hazard" }],
    actionSeat: 1,
  });
  act(1, "draw");
  act(1, "protect", { index: 0 });
  expect(r.publicInfo!(s)).toMatchObject({ prompt: "revive" });
  act(1, "revive", { target: 0 });
  act(2, "watch", { index: 0 });
  act(1, "insert", { depth: 0 });
  expect(r.publicInfo!(s)).toMatchObject({ prompt: "recover", actionSeat: 1 });
  act(1, "insert", { depth: 2 });
  expect(r.publicInfo!(s)).toMatchObject({ dead: [], actionSeat: 2 });
  expect(r.ownInfo!(s, 2).observedDepths).toEqual([0, 2]);
  expect(r.ownInfo!(s, 0).observedDepths).toBeUndefined();
  expect(s.privateZones[0].cards).toEqual(["mix"]);
});
test("Zombie: active can Clone as previous zombie; Dig Deeper returns rejected card in original position", () => {
  const r = createThreshold({ ...zombieConfig(2), rng: (n) => n - 1 });
  let s = r.deal(2);
  s.privateZones = [
    { cards: ["dig", "clone"], known: [] },
    { cards: [], known: [] },
  ];
  const d = s.internal as { pile: Card[]; out: Card[] };
  d.pile = ["scan", "hazard", "plain"];
  d.out = ["zombie"];
  // Clone would no longer copy the older Zombie after Dig is played; resolve a direct hazard first.
  d.pile = ["hazard", "scan", "plain"];
  const act = (i: number, op: string, more = {}) =>
    (s = r.apply(s, i, { op, ...more }));
  act(0, "draw");
  act(0, "protect", { index: 1 });
  act(0, "insert", { depth: 2 });
  act(1, "draw");
  act(0, "play", { index: 0 });
  act(1, "pass");
  expect(r.ownInfo!(s, 0).seenDraw).toBe("plain");
  act(0, "next");
  expect(s.ranking).toEqual([1, 0]);
  expect((s.internal as { pile: Card[] }).pile[0]).toBe("plain");
});

import { recipeProfiles } from "../src/recipes.ts";
import { recipeConfig } from "../src/engine.ts";
test("all available official online recipe seats conserve assigned card counts, protected initial hands and hazard model", () => {
  expect(Object.keys(recipeProfiles)).toHaveLength(15);
  let tested = 0;
  for (const [id, groups] of Object.entries(recipeProfiles)) {
    for (const [count, p] of Object.entries(groups)) {
      const n = Number(count),
        r = selectedEditionRules(),
        s = r.deal(n, { edition: "recipe", recipe: id });
      const d = s.internal as { pile: Card[]; stash?: Card[] };
      const all = d.pile.concat(
        ...s.privateZones.map((h) => h.cards),
        d.stash ?? [],
      );
      expect(all.length, id + "/" + n).toBe(
        Object.values(p.copies).reduce((a, b) => a + b, 0) +
          p.hazards +
          p.implodes,
      );
      expect(all.filter((k) => k === "hazard")).toHaveLength(p.hazards);
      expect(all.filter((k) => k === "implodeDown")).toHaveLength(p.implodes);
      expect(
        s.privateZones.every((h) => h.cards.length === p.start + p.protection),
      ).toBe(true);
      expect(
        s.privateZones.every((h) =>
          h.cards.slice(0, p.protection).every((k) => k === "recover"),
        ),
      ).toBe(true);
      expect(r.publicInfo!(s)).toMatchObject({ edition: "recipe", recipe: id });
      tested++;
    }
  }
  expect(tested).toBeGreaterThan(45);
  expect(recipeProfiles["black-hole"][5].start).toBe(7);
  expect(recipeProfiles["nope-sauce"][5].start).toBe(7);
});
test("custom recipe requires bounded physical cards, valid ingredients and enough risk to finish", () => {
  const r = selectedEditionRules(),
    good = {
      start: 1,
      protection: 1,
      hazards: 3,
      implodes: 0,
      copies: { recover: 2, mix: 2 },
    };
  const s = r.deal(2, {
    edition: "recipe",
    recipe: "custom",
    recipeSpec: good,
  });
  expect(r.publicInfo!(s)).toMatchObject({ recipe: "custom", remaining: 3 });
  expect(() => recipeConfig(3, "custom", { ...good, hazards: 1 })).toThrow();
  expect(() =>
    recipeConfig(2, "custom", { ...good, copies: { recover: 999, mix: 2 } }),
  ).toThrow();
  expect(() =>
    recipeConfig(2, "custom", {
      ...good,
      copies: { god: 1, recover: 2, mix: 2 },
    }),
  ).toThrow();
  expect(() =>
    r.deal(2, { edition: "recipe", recipe: "black-hole" }),
  ).toThrow();
});

import { goodEvilConfig } from "../src/engine.ts";
const good = createThreshold({ ...goodEvilConfig, rng: () => 0 });
test("Good & Evil separates the special pair from its 53-card deck, including both options to raise", () => {
  let s = good.deal(5);
  const d = s.internal as { pile: Card[] };
  expect(d.pile.concat(...s.privateZones.map((h) => h.cards))).toHaveLength(53);
  expect(d.pile).not.toContain("god");
  expect(d.pile).not.toContain("devil");
  s.privateZones = [
    { cards: ["raise"], known: [] },
    { cards: [], known: [] },
    { cards: [], known: [] },
    { cards: [], known: [] },
    { cards: [], known: [] },
  ];
  d.pile = ["cat1", "cat2", "hazard"];
  const act = (i: number, op: string, more = {}) =>
    (s = good.apply(s, i, { op, ...more }));
  act(0, "play", { index: 0 });
  [1, 2, 3, 4].forEach((i) => act(i, "pass"));
  expect(good.ownInfo!(s, 0).seenDraw).toBe("hazard");
  expect(good.ownInfo!(s, 1).seenDraw).toBeUndefined();
  act(0, "top");
  expect((s.internal as { pile: Card[] }).pile).toEqual([
    "hazard",
    "cat1",
    "cat2",
  ]);
  expect(s.turn).toBe(1);
});
test("Armageddon: responder never sees assignments, the save does not create a card; God can defend but cannot copy Nope or hazards", () => {
  let s = good.deal(2);
  s.privateZones = [
    { cards: ["armageddon"], known: [] },
    { cards: ["recover"], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["mix", "hazard", "cat1"];
  const act = (i: number, op: string, more = {}) =>
    (s = good.apply(s, i, { op, ...more }));
  act(0, "play", { index: 0, target: 1 });
  act(1, "pass");
  expect(good.ownInfo!(s, 0).duelOrder).toBe(true);
  expect(good.ownInfo!(s, 1).duelOrder).toBeUndefined();
  expect(good.publicInfo!(s)).not.toHaveProperty("duelOrder");
  act(0, "assign", { swap: false });
  expect(() => act(0, "choose", { swap: false })).toThrow();
  act(1, "choose", { swap: false });
  expect(good.publicInfo!(s)).toMatchObject({
    godOwner: 0,
    prompt: "danger",
    actionSeat: 1,
  });
  act(1, "protect", { index: 0 });
  expect(good.publicInfo!(s)).toMatchObject({
    actionSeat: 1,
    remaining: 3,
    prompt: null,
  });
  act(1, "draw");
  expect(() => act(0, "play", { index: 0, as: "block" })).toThrow();
  expect(() => act(0, "play", { index: 0, as: "hazard" })).toThrow();
  act(0, "draw");
  act(0, "protect", { index: 0 });
  expect(good.publicInfo!(s)).toMatchObject({
    godOwner: -1,
    prompt: "recover",
  });
  act(0, "insert", { depth: 1 });
  expect((s.internal as { out: Card[] }).out).not.toContain("god");
});
test("public Reveal differs from private Scan, and a same-name pair can pick the visible-backed God card", () => {
  let s = good.deal(2);
  s.privateZones = [
    { cards: ["reveal3", "mix", "mix"], known: [] },
    { cards: ["cat1", "god"], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["hazard", "raise", "recover"];
  const act = (i: number, op: string, more = {}) =>
    (s = good.apply(s, i, { op, ...more }));
  act(0, "play", { index: 0 });
  act(1, "pass");
  expect(good.publicInfo!(s)).toMatchObject({
    revealed: ["hazard", "raise", "recover"],
  });
  act(0, "combo", { indices: [0, 1], target: 1, requested: "god" });
  act(1, "pass");
  expect(s.privateZones[0].cards).toEqual(["god"]);
  expect(good.publicInfo!(s)).toMatchObject({ godOwner: 0 });
});

import { crossConfig } from "../src/engine.ts";
test.each([
  "zombie-imploding",
  "zombie-streaking",
  "zombie-barking",
  "good-imploding",
  "good-streaking",
  "good-barking",
  "original-imploding-barking",
  "original-streaking-barking",
  "original-all3",
])("cross profile %s builds and aliases preserve risk arithmetic", (id) => {
  const cfg = crossConfig(4, id),
    r = selectedEditionRules(),
    s = r.deal(4, { edition: "cross", crossId: id });
  const d = s.internal as { pile: Card[] };
  expect(
    d.pile.filter((c) => c === "hazard" || c === "implodeDown"),
  ).toHaveLength(cfg.streaking ? 4 : 3);
  expect(r.publicInfo!(s)).toMatchObject({ crossId: id, edition: "cross" });
  expect(s.privateZones.every((h) => h.cards.length === 8)).toBe(true);
});
test("Zombie × Imploding: facing up cannot be defended, and a revival puts it back facing up", () => {
  const r = createThreshold({
    ...crossConfig(3, "zombie-imploding"),
    rng: (n) => n - 1,
  });
  let s = r.deal(3);
  s.privateZones = [
    { cards: ["zombie"], known: [] },
    { cards: ["zombie"], known: [] },
    { cards: [], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["implodeUp", "hazard", "plain"];
  const act = (i: number, op: string, more = {}) =>
    (s = r.apply(s, i, { op, ...more }));
  act(0, "draw");
  expect(r.publicInfo!(s)).toMatchObject({
    dead: [{ seat: 0, cause: "implodeUp" }],
    actionSeat: 1,
  });
  expect(() => act(0, "protect", { index: 0 })).toThrow();
  act(1, "draw");
  act(1, "protect", { index: 0 });
  act(1, "revive", { target: 0 });
  act(1, "insert", { depth: 1 });
  act(1, "insert", { depth: 0 });
  expect(r.publicInfo!(s)).toMatchObject({ visibleTop: "implodeUp", dead: [] });
});
test("Zombie × Barking: a virtual death retains both physical Bark cards for a future revival without making fake hazards", () => {
  const r = createThreshold({
    ...crossConfig(3, "zombie-barking"),
    rng: (n) => n - 1,
  });
  let s = r.deal(3);
  s.privateZones = [
    { cards: ["bark", "zombie"], known: [] },
    { cards: ["bark"], known: [] },
    { cards: [], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["hazard", "scan", "hazard"];
  const act = (i: number, op: string, more = {}) =>
    (s = r.apply(s, i, { op, ...more }));
  act(0, "bark", { index: 0 });
  expect(r.publicInfo!(s)).toMatchObject({
    dead: [{ seat: 1, cause: "bark" }],
    actionSeat: 0,
  });
  act(0, "draw");
  act(0, "protect", { index: 0 });
  act(0, "revive", { target: 1 });
  act(0, "insert", { depth: 0 });
  act(0, "insert", { depth: 0 });
  act(0, "insert", { depth: 0 });
  expect((s.internal as { pile: Card[] }).pile.slice(0, 3)).toEqual([
    "bark",
    "bark",
    "hazard",
  ]);
  expect(r.publicInfo!(s)).toMatchObject({ dead: [], actionSeat: 1 });
});
test("Good × Streaking: Devil cannot be held and God cannot copy the Streaking protection", () => {
  const r = createThreshold({
    ...crossConfig(2, "good-streaking"),
    rng: () => 0,
  });
  let s = r.deal(2);
  s.privateZones = [
    { cards: ["armageddon"], known: [] },
    { cards: ["hold", "recover"], known: [] },
  ];
  (s.internal as { pile: Card[] }).pile = ["mix", "hazard", "hazard"];
  const act = (i: number, op: string, more = {}) =>
    (s = r.apply(s, i, { op, ...more }));
  act(0, "play", { index: 0, target: 1 });
  act(1, "pass");
  act(0, "assign", { swap: false });
  act(1, "choose", { swap: false });
  expect(r.publicInfo!(s)).toMatchObject({
    prompt: "danger",
    actionSeat: 1,
    remaining: 3,
  });
  act(1, "protect", { index: 1 });
  act(1, "draw");
  expect(() => act(0, "play", { index: 0, as: "hold" })).toThrow();
});
test("Cat Burglar starts to the first player's right; mandatory token transfer happens even on an empty request and can't be countered", () => {
  const r = selectedEditionRules();
  let s = r.deal(3, { edition: "burglar", starter: 1 });
  s.privateZones = [
    { cards: ["recover"], known: [] },
    { cards: ["cat2"], known: [] },
    { cards: ["cat3"], known: [] },
  ];
  const d = s.internal as { pile: Card[] };
  d.pile = ["mix", "advance", "scan", "hazard"];
  const act = (i: number, op: string, more = {}) =>
    (s = r.apply(s, i, { op, ...more }));
  expect(r.publicInfo!(s)).toMatchObject({ actionSeat: 1, burglarHolder: 0 });
  expect(() => act(1, "burgle", { target: 2, requested: "cat3" })).toThrow();
  act(1, "draw");
  act(2, "draw");
  act(0, "burgle", { target: 1, requested: "cat5" });
  expect(r.publicInfo!(s)).toMatchObject({
    actionSeat: 0,
    burglarHolder: 1,
    prompt: null,
  });
  act(0, "draw");
  act(1, "burgle", { target: 2, requested: "cat3" });
  expect(s.privateZones[1].cards).toContain("cat3");
  expect(r.publicInfo!(s)).toMatchObject({ burglarHolder: 2 });
});
