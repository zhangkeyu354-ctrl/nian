import { expect, test } from "vitest";
import {
  createThreshold,
  party122AttackConfig,
  selectedEditionRules,
  type Card,
} from "../src/engine.ts";

const table = selectedEditionRules();
const edition = "party122Attack";
const categories: Card[] = [
  "recover",
  "pressure",
  "advance",
  "scan",
  "arrange",
  "mix",
  "bottom",
  "request",
  "block",
  "wild",
  "cat1",
  "cat2",
  "cat3",
  "cat4",
  "cat5",
];
const marked = [3, 4, 4, 3, 2, 2, 3, 2, 4, 2, 3, 3, 3, 3, 3];
const unmarked = [7, 7, 6, 3, 4, 4, 4, 4, 6, 4, 4, 4, 4, 4, 4];
type Stock = { pile: Card[]; out: Card[]; sidelined: Card[] };
test.each([2, 3, 4, 5, 6, 7, 8, 9, 10])(
  "122 turn order / %i: physical counts, marked subset, and no silent mixing",
  (n) => {
    const s = table.deal(n, { edition, starter: n - 1 });
    const { pile, sidelined } = s.internal as Stock;
    const cards = [...pile, ...s.privateZones.flatMap((h) => h.cards)];
    const expected =
      n <= 3
        ? marked
        : n <= 7
          ? unmarked
          : marked.map((x, i) => x + unmarked[i]);
    expect(s.turn).toBe(n - 1);
    for (const h of s.privateZones) {
      expect(h.cards).toHaveLength(8);
      expect(h.cards[0]).toBe("recover");
      expect(h.cards).not.toContain("hazard");
    }
    expect(sidelined).toEqual([]);
    expect(cards.length).toBe((n <= 3 ? 44 : n <= 7 ? 69 : 113) + n - 1);
    expect(categories.map((k) => cards.filter((v) => v === k).length)).toEqual(
      expected,
    );
    expect(pile.filter((k) => k === "hazard")).toHaveLength(n - 1);
    expect(cards).not.toContain("targeted");
    expect(cards).not.toContain("targeted3");
    expect(table.publicInfo!(s)).toMatchObject({
      edition,
      remaining: pile.length,
    });
    expect(() => table.deal(n, { edition, short: true })).toThrow();
    expect(() => table.deal(n, { edition, dualRisk: true })).toThrow();
  },
);

test("ambiguous/unsupported deck IDs are closed; 120 is still independent", () => {
  for (const n of [1, 11, 3.2])
    expect(() => table.deal(n, { edition })).toThrow();
  expect(() => table.deal(3, { edition: "party122" })).toThrow();
  expect(() =>
    table.deal(3, { edition: "party122Slap", copies: { targeted3: 1 } }),
  ).toThrow(/CHECK_REQUIRED/);
  const modern = table.deal(10, { edition: "party120" });
  expect(table.publicInfo!(modern)).toMatchObject({
    edition: "party120",
    remaining: 40,
  });
  expect(() =>
    table.apply(modern, 0, { op: "combo", indices: [0, 1, 2, 3, 4] }),
  ).toThrow();
  expect(table.publicInfo!(table.deal(10, { edition }))).toMatchObject({
    edition,
    remaining: 42,
  });
});

const five: Card[] = ["cat1", "request", "mix", "advance", "pressure"];
// Slap-specific behavior uses synthetic minimal hands. These numbers are NOT a
// deck list or a mode that the public selector can instantiate.
function scenario(
  hands: Card[][],
  pile: Card[],
  out: Card[] = [],
  slap = false,
) {
  const r = slap
    ? createThreshold({
        edition: "party122Slap",
        original: true,
        initialRecoveries: 0,
        startCards: 0,
        hazardsPerSeat: (n) => n - 1,
        scanCount: 3,
        copies: {
          targeted: 1,
          targeted3: 1,
          advance: 1,
          block: 1,
          scan: 1,
          recover: 1,
        },
        rng: (n) => n - 1,
      })
    : createThreshold({
        ...party122AttackConfig(hands.length),
        rng: (n) => n - 1,
      });
  let s = r.deal(hands.length);
  s.privateZones = hands.map((hand) => ({ cards: [...hand], known: [] }));
  Object.assign(s.internal as Stock, { pile: [...pile], out: [...out] });
  return {
    get stock() {
      return s.internal as Stock;
    },
    get state() {
      return s;
    },
    get info() {
      return r.publicInfo!(s) as {
        prompt: string | null;
        actionSeat: number;
        credits: number;
      };
    },
    get hands() {
      return s.privateZones.map((h) => h.cards);
    },
    own(i: number) {
      return r.ownInfo!(s, i);
    },
    act(i: number, op: string, more = {}) {
      s = r.apply(s, i, { op, ...more });
    },
    passAll() {
      let guard = 0;
      while (this.info.prompt === "response") {
        if (++guard > hands.length) throw Error("No response progress");
        this.act(this.info.actionSeat, "pass");
      }
    },
  };
}

test("turn-order pressure ignores target fields; responds, skips one turn and carries only remaining debt", () => {
  const b = scenario(
    [["pressure"], ["advance", "pressure"], ["pressure"]],
    ["cat2", "hazard", "hazard"],
  );
  b.act(0, "play", { index: 0, target: 2 });
  b.passAll();
  expect(b.info).toMatchObject({ actionSeat: 1, credits: 2 });
  b.act(1, "play", { index: 0 });
  b.passAll();
  expect(b.info).toMatchObject({ actionSeat: 1, credits: 1 });
  b.act(1, "play", { index: 0 });
  b.passAll();
  expect(b.info).toMatchObject({ actionSeat: 2, credits: 3 });
  b.act(2, "play", { index: 0 });
  b.passAll();
  expect(b.info).toMatchObject({ actionSeat: 0, credits: 5, remaining: 3 });
});

test("reclaim rejects reused positions and duplicate titles without spending cards", () => {
  const b = scenario([[...five, "mix"], ["cat1"]], ["hazard"]);
  for (const indices of [
    [0, 1, 2, 3, 2],
    [0, 1, 2, 3, 5],
    [0, 1, 2, 3, 6],
    [0, 1, 2, 3, 3.5],
    [0, 1, 2, 3, "4"],
  ]) {
    expect(() => b.act(0, "combo", { indices })).toThrow();
  }
  expect(b.hands[0]).toEqual([...five, "mix"]);
  expect(b.stock.out).toEqual([]);
});

test.each([false, true])(
  "a blocked five-title payment stays discarded without disclosing any choices (slap=%s)",
  (slap) => {
    const b = scenario(
      [five, ["block"], []],
      ["hazard", "hazard"],
      ["scan"],
      slap,
    );
    b.act(0, "combo", { indices: [0, 1, 2, 3, 4] });
    expect(b.info).toMatchObject({
      prompt: "response",
      reply: { kind: "reclaim", actor: 0, blocked: false },
    });
    expect(b.own(0).reclaimChoices).toBeUndefined();
    expect(() => b.act(0, "reclaim", { requested: "scan" })).toThrow();
    b.act(1, "block", { index: 0 });
    expect(b.info).toMatchObject({ reply: { blocked: true } });
    b.passAll();
    expect(b.info).toMatchObject({ prompt: null, actionSeat: 0 });
    expect(b.hands[0]).toEqual([]);
    expect(b.stock.out).toHaveLength(7);
    expect(b.own(0).reclaimChoices).toBeUndefined();
    expect(() => b.act(0, "reclaim", { requested: "scan" })).toThrow();
  },
);

test.each([false, true])(
  "counter-counter unlocks the private pick only after the last pass (slap=%s)",
  (slap) => {
    const b = scenario(
      [five, ["block"], ["block"]],
      ["hazard", "hazard"],
      ["scan", "scan"],
      slap,
    );
    b.act(0, "combo", { indices: [4, 2, 3, 1, 0] });
    b.act(1, "block", { index: 0 });
    b.act(2, "block", { index: 0 });
    b.act(0, "pass");
    expect(b.own(0).reclaimChoices).toBeUndefined();
    b.act(1, "pass");
    expect(b.info).toMatchObject({ prompt: "reclaim", actionSeat: 0 });
    expect(b.own(0).reclaimChoices?.filter((x) => x === "scan")).toHaveLength(
      1,
    );
    expect(b.own(1).reclaimChoices).toBeUndefined();
    expect(b.own(2).reclaimChoices).toBeUndefined();
    expect(JSON.stringify(b.info)).not.toContain("reclaimChoices");
    expect(() => b.act(1, "reclaim", { requested: "scan" })).toThrow();
    expect(() => b.act(0, "draw")).toThrow();
    expect(() => b.act(0, "reclaim", { requested: "recover" })).toThrow();
    b.act(0, "reclaim", { requested: "scan" });
    expect(b.hands[0]).toEqual(["scan"]);
    expect(b.stock.out.filter((x) => x === "scan")).toHaveLength(1);
    expect(b.info).toMatchObject({
      prompt: null,
      actionSeat: 0,
      credits: 1,
      remaining: 2,
    });
    expect(b.own(0).reclaimChoices).toBeUndefined();
    expect(() => b.act(0, "reclaim", { requested: "scan" })).toThrow();
  },
);

test("observers cannot infer a chosen title by watching the discard top change", () => {
  const first = scenario([five, []], ["hazard"], ["scan"]);
  const second = scenario([five, []], ["hazard"], ["scan"]);
  for (const b of [first, second]) {
    b.act(0, "combo", { indices: [0, 1, 2, 3, 4] });
    b.passAll();
  }
  first.act(0, "reclaim", { requested: "cat1" });
  second.act(0, "reclaim", { requested: "scan" });
  expect(first.info).toEqual(second.info);
  expect(first.own(1)).toEqual(second.own(1));
  expect(first.own(0)).not.toEqual(second.own(0));
});

test("a defeated hand and its risk join legacy discards; a reclaimed risk is never smuggled into a hand", () => {
  const b = scenario(
    [["scan"], [...five, "recover"], []],
    ["hazard", "hazard"],
  );
  b.act(0, "draw");
  expect(b.stock.out).toEqual(["scan", "hazard"]);
  expect(b.stock.sidelined).toEqual([]);
  b.act(1, "combo", { indices: [0, 1, 2, 3, 4] });
  b.passAll();
  expect(b.own(1).reclaimChoices).toContain("scan");
  b.act(1, "reclaim", { requested: "hazard" });
  expect(b.hands[1]).toEqual(["recover"]);
  expect(b.info).toMatchObject({ prompt: "danger", actionSeat: 1 });
  b.act(1, "protect", { index: 0 });
  b.act(1, "insert", { depth: 0 });
  expect(b.stock.pile).toEqual(["hazard", "hazard"]);
  expect(b.info).toMatchObject({ actionSeat: 2, prompt: null });
});

test("targeted double and triple actions choose a different player and stack only unfinished turns", () => {
  const b = scenario(
    [["targeted"], ["targeted"], ["targeted3", "advance"]],
    ["cat3", "hazard", "hazard"],
    [],
    true,
  );
  expect(() => b.act(0, "play", { index: 0, target: 0 })).toThrow();
  b.act(0, "play", { index: 0, target: 2 });
  b.passAll();
  expect(b.info).toMatchObject({ actionSeat: 2, credits: 2 });
  b.act(2, "play", { index: 1 });
  b.passAll();
  expect(b.info).toMatchObject({ actionSeat: 2, credits: 1 });
  expect(() => b.act(2, "play", { index: 0, target: 2 })).toThrow();
  expect(() => b.act(2, "play", { index: 0 })).toThrow();
  b.act(2, "play", { index: 0, target: 1 });
  b.passAll();
  expect(b.info).toMatchObject({ actionSeat: 1, credits: 4 });
  b.act(1, "play", { index: 0, target: 0 });
  b.passAll();
  expect(b.info).toMatchObject({ actionSeat: 0, credits: 6 });
});

test("a targeted triple can be stopped before settlement; a rescue consumes only one hand", () => {
  const blocked = scenario(
    [["targeted3"], ["block"], []],
    ["hazard", "hazard"],
    [],
    true,
  );
  blocked.act(0, "play", { index: 0, target: 2 });
  blocked.act(1, "block", { index: 0 });
  blocked.passAll();
  expect(blocked.info).toMatchObject({
    actionSeat: 0,
    credits: 1,
    remaining: 2,
  });
  const b = scenario(
    [["targeted3"], [], ["recover"]],
    ["hazard", "cat1", "cat2", "hazard"],
    [],
    true,
  );
  b.act(0, "play", { index: 0, target: 2 });
  b.passAll();
  expect(b.info).toMatchObject({ actionSeat: 2, credits: 3 });
  b.act(2, "draw");
  b.act(2, "protect", { index: 0 });
  b.act(2, "insert", { depth: 3 });
  expect(b.info).toMatchObject({ actionSeat: 2, credits: 2 });
  b.act(2, "draw");
  b.act(2, "draw");
  expect(b.info).toMatchObject({ actionSeat: 0, credits: 1 });
});
