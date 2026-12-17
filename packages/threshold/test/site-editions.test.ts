import { test, expect } from "vitest";
import {
  createThreshold,
  originalImplodingConfig,
  selectedEditionRules,
  streakingConfig,
  barkingConfig,
  type Card,
} from "../src/engine.ts";
import {
  allowsDoubleRisk,
  allowsSeats,
  allowsShort,
  isSiteEdition,
} from "../src/site-editions.ts";

const expanded = createThreshold({
  ...originalImplodingConfig,
  rng: (n) => n - 1,
});
const risks = (s: ReturnType<typeof expanded.deal>) =>
  (s.internal as { pile: Card[] }).pile.filter(
    (c) => c === "hazard" || c === "implodeDown" || c === "implodeUp",
  );

test.each([2, 3, 4, 5, 6])(
  "isolated Imploding at %i seats has a single hidden imploder and exactly n-1 total threats",
  (n) => {
    expect(allowsSeats("imploding", n)).toBe(true);
    const s = expanded.deal(n, { edition: "imploding", starter: n - 1 });
    expect(s.privateZones.map((h) => h.cards.length)).toEqual(Array(n).fill(8));
    expect(s.privateZones.every((h) => h.cards[0] === "recover")).toBe(true);
    expect(risks(s)).toEqual([...Array(n - 2).fill("hazard"), "implodeDown"]);
    const short = expanded.deal(n, { edition: "imploding", short: true });
    expect(allowsShort("imploding", n)).toBe(true);
    expect(risks(short)).toEqual(risks(s));
    const d = s.internal as { pile: Card[] },
      sd = short.internal as { pile: Card[]; sidelined: Card[] };
    expect(sd.sidelined.length).toBe(
      Math.floor((d.pile.length - risks(s).length) / 3),
    );
    expect(sd.pile.length).toBe(d.pile.length - sd.sidelined.length);
  },
);

test("only a verified independent edition is exposed and only Imploding two-seat has the two-risk setup", () => {
  expect(isSiteEdition("streakImploding")).toBe(false);
  expect(isSiteEdition("barkingSwap2021")).toBe(false);
  expect(allowsSeats("imploding", 7)).toBe(false);
  expect(() => expanded.deal(7)).toThrow();
  expect(allowsDoubleRisk("original", 2)).toBe(false);
  expect(allowsDoubleRisk("imploding", 2)).toBe(true);
  expect(allowsDoubleRisk("imploding", 3)).toBe(false);
  const s = expanded.deal(2, { edition: "imploding", dualRisk: true });
  expect(risks(s)).toEqual(["hazard", "implodeDown"]);
  expect(selectedEditionRules().publicInfo!(s)).toMatchObject({
    edition: "imploding",
    dualRisk: true,
    visibleTop: null,
  });
});

test.each([2, 3, 4, 5])(
  "2023 Streaking adds one risk, total %i, with eight cards per seat",
  (n) => {
    const r = createThreshold({ ...streakingConfig, rng: (size) => size - 1 });
    const s = r.deal(n, { edition: "streaking" });
    expect(allowsSeats("streaking", n)).toBe(true);
    expect(allowsShort("streaking", n)).toBe(true);
    expect(risks(s)).toEqual(Array(n).fill("hazard"));
    expect(
      s.privateZones.every(
        (h) => h.cards.length === 8 && h.cards[0] === "recover",
      ),
    ).toBe(true);
    expect(allowsDoubleRisk("streaking", n)).toBe(false);
  },
);

test.each([2, 3, 4, 5])(
  "2023 Barking at %i seats preserves six secret stash cards and only n-1 hazards",
  (n) => {
    const r = createThreshold({ ...barkingConfig, rng: (size) => size - 1 });
    const s = r.deal(n, { edition: "barking" });
    const d = s.internal as { pile: Card[]; stash: Card[] };
    expect(d.stash).toHaveLength(6);
    expect(d.stash).not.toContain("tower");
    expect(d.stash).not.toContain("hazard");
    expect(
      d.pile.concat(d.stash, ...s.privateZones.map((h) => h.cards)),
    ).toHaveLength(72 + n - 1);
    expect(risks(s)).toEqual(Array(n - 1).fill("hazard"));
    expect(r.publicInfo!(s)).toMatchObject({ stashCount: 0 });
    expect(r.publicInfo!(s)).not.toHaveProperty("stash");
    const fast = r.deal(n, { edition: "barking", short: true });
    expect((fast.internal as { pile: Card[] }).pile).toContain("tower");
    expect(fast.privateZones.every((h) => !h.cards.includes("tower"))).toBe(
      true,
    );
    expect(risks(fast)).toHaveLength(n - 1);
    expect(allowsSeats("barking", n)).toBe(true);
    expect(allowsDoubleRisk("barking", n)).toBe(false);
  },
);

test("standalone 2025 revival is an independent site edition, not the smaller add-on or any cross-pack", () => {
  expect(isSiteEdition("zombie")).toBe(true);
  expect([1, 2, 3, 4, 5, 6].map((n) => allowsSeats("zombie", n))).toEqual([
    false,
    true,
    true,
    true,
    true,
    false,
  ]);
  expect(allowsShort("zombie", 2)).toBe(false);
  expect(allowsDoubleRisk("zombie", 2)).toBe(false);
  for (const k of [
    "fourthParty",
    "zombieCompanion",
    "apocalypse",
    "zombie-imploding",
  ])
    expect(isSiteEdition(k)).toBe(false);
  const r = selectedEditionRules();
  expect(() => r.deal(2, { edition: "zombie", short: true })).toThrow();
  expect(() => r.deal(2, { edition: "zombie", dualRisk: true })).toThrow();
  expect(() => r.deal(6, { edition: "zombie" })).toThrow();
});

test("standalone Good vs Evil never opens either unresolved revival combination", () => {
  expect(isSiteEdition("goodEvil")).toBe(true);
  expect([1, 2, 3, 4, 5, 6].map((n) => allowsSeats("goodEvil", n))).toEqual([
    false,
    true,
    true,
    true,
    true,
    false,
  ]);
  expect(allowsShort("goodEvil", 2)).toBe(true);
  expect(allowsShort("goodEvil", 3)).toBe(true);
  expect(allowsDoubleRisk("goodEvil", 2)).toBe(false);
  for (const bad of [
    "goodEvilFourth2024",
    "goodEvilFourth2026",
    "goodEvilApocalypse",
    "goodEvilZombie",
  ])
    expect(isSiteEdition(bad)).toBe(false);
});
