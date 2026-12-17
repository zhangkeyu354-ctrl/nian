import { expect, test } from "vitest";
import {
  revivalConfig,
  createThreshold,
  selectedEditionRules,
  originalConfig,
  type Card,
} from "../src/engine.ts";
import {
  allowsShort,
  allowsSeats,
  isSiteEdition,
} from "../src/site-editions.ts";

const rules = selectedEditionRules();
const pile = (s: ReturnType<typeof rules.deal>) =>
  (s.internal as { pile: Card[] }).pile;
const all = (s: ReturnType<typeof rules.deal>) =>
  pile(s)
    .concat(...s.privateZones.map((h) => h.cards))
    .sort();

test.each([
  [2, 42, 16],
  [3, 44, 22],
  [4, 38, 28],
  [5, 32, 0],
])(
  "2024 22-card expansion on original at %i seats: physical start/optional remnant",
  (n, full, quick) => {
    expect(isSiteEdition("fourth")).toBe(true);
    expect(allowsSeats("fourth", n)).toBe(true);
    const r = createThreshold({
      ...revivalConfig("fourth", n),
      rng: (n) => n - 1,
    });
    const s = r.deal(n);
    expect(pile(s)).toHaveLength(full);
    expect(pile(s).filter((k) => k === "hazard")).toHaveLength(n - 1);
    const allCards = all(s);
    expect(allCards.filter((k) => k === "zombie")).toHaveLength(n);
    expect(allCards).not.toContain("recover");
    expect(allCards.filter((k) => /^cat[1-5]$/.test(k))).toHaveLength(20);
    expect(allCards.filter((k) => /^zCat[1-4]$/.test(k))).toHaveLength(0);
    expect(allCards.filter((k) => k === "dig")).toHaveLength(4);
    expect(allCards.filter((k) => k === "clair")).toHaveLength(2);
    expect(allCards.filter((k) => k === "clone")).toHaveLength(2);
    expect(allCards.filter((k) => k === "shuffleNow")).toHaveLength(1);
    for (const [k, v] of [
      ["deadAttack", 3],
      ["grave", 1],
      ["feed", 2],
      ["super", 2],
    ] as const)
      expect(allCards.filter((a) => a === k)).toHaveLength(n === 2 ? 0 : v);
    expect(
      s.privateZones.every(
        ({ cards }) => cards.length === 8 && cards[0] === "zombie",
      ),
    ).toBe(true);
    expect(rules.publicInfo!(s)).toMatchObject({
      edition: "fourth",
      remaining: full,
    });
    expect(allowsShort("fourth", n)).toBe(quick > 0);
    if (quick > 0) {
      const short = r.deal(n, { short: true });
      expect(short.privateZones).toEqual(s.privateZones);
      expect(pile(short)).toHaveLength(quick);
      expect(pile(short).filter((k) => k === "hazard")).toHaveLength(n - 1);
    } else {
      // Only 28 non-risk cards remain after setup; this deck cannot be
      // shortened to 30 by inventing two additional cards.
      expect(full - (n - 1)).toBe(28);
      expect(() => r.deal(n, { short: true })).toThrow(/缩短/);
    }
  },
);

test("small expansion with the 56 base cards does not invent a sixth starting seat", () => {
  expect(allowsSeats("fourth", 6)).toBe(false);
  expect(isSiteEdition("fourthParty")).toBe(false);
  expect(() => rules.deal(6, { edition: "fourth" })).toThrow(/人数/);
});

test("2024 copy joins one real cat as a printed pair and cannot counter one's own action", () => {
  const r = createThreshold({
    ...revivalConfig("fourth", 3),
    rng: (n) => n - 1,
  });
  let s = r.deal(3);
  s.privateZones[0].cards = ["cat1", "cat1", "clone", "block"];
  s.privateZones[1].cards = ["scan", "block"];
  expect(() =>
    r.apply(s, 0, {
      op: "combo",
      indices: [0, 1, 2],
      target: 1,
      requested: "scan",
    }),
  ).toThrow(/同名/);
  s = r.apply(s, 0, { op: "combo", indices: [0, 2], target: 1 });
  expect(r.canAct!(s, 0, { op: "block", index: 1 })).toBe(false);
  s = r.apply(s, 1, { op: "pass" });
  s = r.apply(s, 2, { op: "pass" });
  expect(s.privateZones[0].cards).toEqual(["cat1", "block", "block"]);
});

test.each([2, 3, 4, 5])(
  "2024 56-card same-rules variant at %i seats conserves the sourced mechanical titles",
  (n) => {
    const s = rules.deal(n, { edition: "nsfwRules" });
    expect(isSiteEdition("nsfwRules")).toBe(true);
    expect(allowsSeats("nsfwRules", n)).toBe(true);
    expect(rules.publicInfo!(s)).toMatchObject({ edition: "nsfwRules" });
    expect(all(s).filter((k) => k === "hazard")).toHaveLength(n - 1);
    expect(all(s).filter((k) => k === "recover")).toHaveLength(
      n + Math.min(2, 6 - n),
    );
    for (const [k, v] of Object.entries(originalConfig.copies))
      if (k !== "recover")
        expect(all(s).filter((c) => c === k)).toHaveLength(v);
    expect(allowsShort("nsfwRules", n)).toBe(n < 4);
    if (n > 3)
      expect(() =>
        rules.deal(n, { edition: "nsfwRules", short: true }),
      ).toThrow(/缩短/);
  },
);
