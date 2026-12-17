import { expect, test } from "vitest";
import {
  createThreshold,
  partySlapConfig,
  selectedEditionRules,
  type Card,
} from "../src/engine.ts";
import {
  allowsSeats,
  allowsShort,
  allowsDoubleRisk,
} from "../src/site-editions.ts";

const variants = ["partySlapReverse", "partySlapNoReverse"] as const;
const counted: Card[] = [
  "recover",
  "block",
  "advance",
  "request",
  "mix",
  "scan",
  "targeted",
  "targeted3",
  "arrange",
  "bottom",
  "wild",
  "reverse",
  "cat1",
  "cat2",
  "cat3",
  "cat4",
  "cat5",
];
const paw = [3, 4, 4, 2, 2, 3, 3, 1, 2, 3, 2, 0, 3, 3, 3, 3, 3];
const without = {
  partySlapReverse: [7, 6, 6, 4, 4, 3, 5, 1, 3, 3, 3, 4, 4, 4, 4, 4, 4],
  partySlapNoReverse: [7, 6, 6, 4, 4, 3, 5, 2, 4, 4, 4, 0, 4, 4, 4, 4, 4],
};

test.each(variants)(
  "exact sourced %s marked, plain, and mixed inventories for every player count",
  (edition) => {
    const rules = selectedEditionRules();
    for (let n = 2; n <= 10; n++) {
      const s = rules.deal(n, { edition, starter: n - 1 }),
        pool = (s.internal as { pile: Card[] }).pile;
      const all = pool.concat(...s.privateZones.map((h) => h.cards));
      const expected =
        n <= 3
          ? paw
          : n <= 7
            ? without[edition]
            : paw.map((count, i) => count + without[edition][i]);
      expect(all.length).toBe((n <= 3 ? 44 : n <= 7 ? 69 : 113) + n - 1);
      expect(counted.map((k) => all.filter((c) => c === k).length)).toEqual(
        expected,
      );
      expect(pool.filter((c) => c === "hazard")).toHaveLength(n - 1);
      expect(all).not.toContain("pressure");
      expect(
        s.privateZones.every(
          (h) => h.cards.length === 8 && h.cards[0] === "recover",
        ),
      ).toBe(true);
      expect(rules.publicInfo!(s)).toMatchObject({
        edition,
        actionSeat: n - 1,
      });
      expect(allowsSeats(edition, n)).toBe(true);
      expect(allowsShort(edition, n)).toBe(false);
      expect(allowsDoubleRisk(edition, n)).toBe(false);
    }
    expect(allowsSeats(edition, 11)).toBe(false);
    expect(() => rules.deal(11, { edition })).toThrow();
    expect(() => rules.deal(3, { edition, short: true })).toThrow();
  },
);

test.each(variants)(
  "same printed double, one skip, triple on %s with old optional reverse only in the former",
  (edition) => {
    const r = createThreshold({
      ...partySlapConfig(edition, 4),
      rng: (n) => n - 1,
    });
    let s = r.deal(4);
    s.privateZones = [
      { cards: ["targeted"], known: [] },
      {
        cards: edition === "partySlapReverse" ? ["reverse"] : ["advance"],
        known: [],
      },
      { cards: ["advance", "targeted3"], known: [] },
      { cards: ["block"], known: [] },
    ];
    (s.internal as { pile: Card[] }).pile = [
      "cat2",
      "request",
      "cat3",
      "hazard",
      "hazard",
      "hazard",
    ];
    const op = (i: number, op: string, more = {}) =>
      (s = r.apply(s, i, { op, ...more }));
    const pass = () => {
      for (let i = 0; i < 4; i++) {
        const v = r.publicInfo!(s) as {
          prompt: string | null;
          actionSeat: number;
        };
        if (v.prompt !== "response") return;
        op(v.actionSeat, "pass");
      }
      throw Error("response did not finish");
    };
    op(0, "play", { index: 0, target: 2 });
    pass();
    expect(r.publicInfo!(s)).toMatchObject({
      actionSeat: 2,
      credits: 2,
      direction: 1,
    });
    op(2, "play", { index: 0 });
    pass();
    expect(r.publicInfo!(s)).toMatchObject({ actionSeat: 2, credits: 1 });
    op(2, "play", { index: 0, target: 1 });
    pass();
    expect(r.publicInfo!(s)).toMatchObject({ actionSeat: 1, credits: 4 });
    op(1, "play", { index: 0 });
    pass();
    expect(r.publicInfo!(s)).toMatchObject({
      actionSeat: 1,
      credits: 3,
      direction: edition === "partySlapReverse" ? -1 : 1,
    });
    op(1, "draw");
    op(1, "draw");
    op(1, "draw");
    expect(r.publicInfo!(s)).toMatchObject({
      actionSeat: edition === "partySlapReverse" ? 0 : 2,
      credits: 1,
    });
  },
);

test.each(variants)(
  "only actor can choose from this %s discard after five different titles and the reply window",
  (edition) => {
    const r = createThreshold({
      ...partySlapConfig(edition, 2),
      rng: (n) => n - 1,
    });
    let s = r.deal(2);
    s.privateZones = [
      { cards: ["cat1", "advance", "mix", "request", "targeted"], known: [] },
      { cards: ["recover"], known: [] },
    ];
    (s.internal as { out: Card[] }).out = ["scan"];
    s = r.apply(s, 0, { op: "combo", indices: [0, 1, 2, 3, 4] });
    expect(r.ownInfo!(s, 0).reclaimChoices).toBeUndefined();
    s = r.apply(s, 1, { op: "pass" });
    expect(r.ownInfo!(s, 1).reclaimChoices).toBeUndefined();
    expect(r.ownInfo!(s, 0).reclaimChoices).toContain("scan");
    expect(() => r.apply(s, 1, { op: "reclaim", requested: "scan" })).toThrow();
    s = r.apply(s, 0, { op: "reclaim", requested: "scan" });
    expect(s.privateZones[0].cards).toEqual(["scan"]);
    expect(r.publicInfo!(s)).toMatchObject({ actionSeat: 0, prompt: null });
  },
);
