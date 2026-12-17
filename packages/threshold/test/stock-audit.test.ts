// Reference audit only. Runtime presets never import these counts. A matching
// total does not prove a pack's contents, timing or inter-card compatibility.
import { expect, test } from "vitest";
import {
  goodEvilConfig,
  revivalConfig,
  selectedEditionRules,
  turnKitConfig,
  zombieConfig,
  type Card,
} from "../src/engine.ts";

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

// LONS-202602-92, page 2: check all three two-copy entries independently.
// An earlier anonymous 9-bin array missed one and incorrectly totalled 52.
const openActions = {
  skip: 3,
  reorder: 1,
  shuffle: 4,
  drawBottom: 2,
  favor: 3,
  attack: 3,
  targeted: 2,
  peek: 2,
  seeThree: 4,
  cancel: 4,
};
const commonFlow = {
  immediateReorder: 4,
  groupChoice: 2,
  reveal: 4,
  decision: 4,
  cancel: 6,
  trap: 4,
  shuffle: 3,
  attack: 4,
  reverseAttack: 4,
};
const references = [
  {
    name: "flow core",
    leaf: 65,
    sealed: 0,
    actions: commonFlow,
    groupSize: 5,
    expected: [30, 39, 32, 25],
  },
  {
    name: "flow tabby (collector)",
    leaf: 65,
    sealed: 0,
    actions: commonFlow,
    groupSize: 5,
    expected: [30, 39, 32, 25],
  },
  {
    name: "flow red (collector)",
    leaf: 66,
    sealed: 0,
    actions: { ...commonFlow, finalCancel: 1 },
    groupSize: 5,
    expected: [31, 40, 33, 26],
  },
  {
    name: "journal",
    leaf: 67,
    sealed: 13,
    actions: openActions,
    groupSize: 4,
    expected: [23, 28, 21, 14],
  },
];
for (const box of references) {
  test(box.name + ": unsealed totals and opening conservation", () => {
    const risk = 4,
      guards = 6;
    const active =
      risk + guards + sum(Object.values(box.actions)) + 4 * box.groupSize;
    expect(active).toBe(box.leaf - box.sealed);
    for (const n of [2, 3, 4, 5]) {
      const spareGuards = n === 2 ? 2 : guards - n;
      const undealt = active - risk - guards + spareGuards - 7 * n;
      // The source says roughly a third. This is a local rounding convention.
      const trimmed = n === 2 ? Math.floor(undealt / 3) : 0;
      const pile = undealt - trimmed + n - 1;
      expect(pile).toBe(box.expected[n - 2]);
      expect(
        pile + trimmed + 8 * n + (risk - (n - 1)) + (guards - n - spareGuards),
      ).toBe(active);
    }
  });
}

test("journal: printed label counts do not equal physical copies", () => {
  expect(Object.values(openActions).filter((n) => n === 2)).toHaveLength(3);
  const ordinary = 4 + 6 + sum(Object.values(openActions)) + 4 * 4;
  expect(ordinary).toBe(54);
  const middleLabels = [4, 4, 1, 1];
  const beyondLabels = [4, 4, 1, 2];
  expect(sum(middleLabels)).toBe(10);
  expect(sum(beyondLabels) - 5 * 2).toBe(1);
  expect(ordinary + 1 + sum(beyondLabels) + 1).toBe(67);
  expect(3 + sum(middleLabels) + 1).toBe(14);
});

// Independent, category-only inventory check against one recorded sample,
// not a playable pack configuration, opening order or in-game implementation.
// Columns: beneficial / adverse / group transfer / single transfer / replacement.
type Counts = readonly [number, number, number, number, number];
const filmed: Counts[] = [
  [0, 1, 1, 0, 0], // 00:57
  [2, 0, 0, 0, 0], // 01:15
  [0, 2, 0, 0, 0], // 01:27
  [1, 0, 0, 1, 0], // 01:47, 01:56
  [1, 1, 0, 0, 0], // 02:00
];
const filmedLast: Counts = [0, 0, 0, 1, 1]; // 02:15
const countByColumn = (rows: Counts[]) =>
  filmedLast.map((_, i) => sum(rows.map((row) => row[i])));

test("journal: six double packets reconcile with the labelled inventory", () => {
  const rows = [...filmed, filmedLast];
  expect(rows.map((row) => sum([...row]))).toEqual([2, 2, 2, 2, 2, 2]);
  expect(countByColumn(filmed)).toEqual([4, 4, 1, 1, 0]);
  expect(countByColumn(rows)).toEqual([4, 4, 1, 2, 1]);
  const opening = 4 + 6 + sum(Object.values(openActions)) + 4 * 4;
  const physical = opening + 1 + sum(countByColumn(rows));
  expect(physical).toBe(67);
  expect(physical - 1).toBe(66); // replaced copy is set aside
});

test("journal: same-size samples can conceal a missing second transfer", () => {
  const wrong: Counts = [0, 0, 1, 0, 1];
  const actual = countByColumn([...filmed, filmedLast]);
  const mistaken = countByColumn([...filmed, wrong]);
  expect(sum(mistaken)).toBe(sum(actual));
  expect(mistaken).not.toEqual(actual);
  expect(countByColumn([...filmed].reverse())).toEqual(countByColumn(filmed));
});

test.each(["partyBend", "partyCall"] as const)(
  "%s: same total across two printings, distinct large-group fingerprints",
  (edition) => {
    // Creator and collector agree: PAW 44, BLANK 69, and 9 common hazards.
    const bend = edition === "partyBend";
    const paw = [3, 4, 3, 1, 3, 2, 2, 4, 0, 3, 2, 2, 15];
    const blank = bend
      ? [7, 6, 5, 1, 3, 3, 4, 6, 4, 3, 4, 3, 20]
      : [7, 6, 5, 2, 3, 4, 4, 6, 0, 4, 4, 4, 20];
    expect([sum(paw), sum(blank), sum(paw) + sum(blank) + 9]).toEqual([
      44, 69, 122,
    ]);
    const printPiles: number[] = [];
    for (let n = 2; n <= 10; n++) {
      const chosen =
        n <= 3 ? paw : n <= 7 ? blank : paw.map((v, i) => v + blank[i]);
      // Both printed sheets reserve nine common risks separately, insert
      // only n - 1, and deal eight cards total from the selected layers.
      printPiles.push(sum(chosen) + n - 1 - 8 * n);
      // The site's neutral opening is NOT the printed deck. Audit only the
      // directed-turn subset it actually uses.
      const k = turnKitConfig(edition, n).copies;
      expect([k.targeted, k.targeted3, k.reverse ?? 0]).toEqual([
        chosen[2],
        chosen[3],
        chosen[8],
      ]);
    }
    expect(printPiles).toEqual([29, 22, 40, 33, 26, 19, 56, 49, 42]);
  },
);

const regular = (counts: Partial<Record<Card, number>>) =>
  sum(
    Object.entries(counts)
      .filter(([key]) => !["recover", "zombie"].includes(key))
      .map(([, v]) => v),
  );
test("fourth expansion: arithmetic only; standard and short capacity differ", () => {
  const base = regular(goodEvilConfig.copies);
  expect(base).toBe(43);
  const remaining = [2, 3, 4, 5].map(
    (n) => base + 22 - 5 - (n === 2 ? 8 : 0) - 7 * n,
  );
  expect(remaining).toEqual([38, 39, 32, 25]);
  expect(remaining.map((cards, i) => cards >= 5 * (i + 3))).toEqual([
    true,
    true,
    true,
    false,
  ]);
  expect(revivalConfig("fourth", 5).revivalSetup?.trim).toBe("optional");
});

test("standalone revival: separate R4 capacity; do not infer wildcard removal", () => {
  const base = goodEvilConfig.copies;
  const fixed =
    regular(base) +
    regular(zombieConfig(5).copies) -
    sum([base.cat1!, base.cat2!, base.cat3!, base.cat4!]);
  // The two off-pile roles are listed separately, not part of 53.
  // Both source counts exclude all risks AND all protections before dealing.
  expect(regular(base)).toBe(53 - 4 - 6);
  expect(regular(zombieConfig(5).copies)).toBe(61 - 4 - 5);
  expect([fixed, fixed - base.wild!]).toEqual([79, 75]);
  const sizes = [2, 3, 4, 5, 6, 7, 8, 9];
  const keep = sizes.map((n) => fixed - 7 * n);
  const remove = keep.map((v) => v - base.wild!);
  expect(keep).toEqual([65, 58, 51, 44, 37, 30, 23, 16]);
  expect(remove).toEqual([61, 54, 47, 40, 33, 26, 19, 12]);
  const fits = (rows: number[]) =>
    sizes.filter((n, i) => rows[i] >= Math.min(35, 5 * n + 5));
  expect(fits(keep)).toEqual([2, 3, 4, 5, 6]);
  expect(fits(remove)).toEqual([2, 3, 4, 5]);
});

test.each(["good-fourth", "good-zombie", "good-apocalypse"])(
  "%s: no implicit entry just because one or both boxes fit",
  (crossId) => {
    for (const n of [2, 3, 4, 5, 6, 7, 8, 9]) {
      expect(() =>
        selectedEditionRules().deal(n, { edition: "cross", crossId }),
      ).toThrow(/组合尚未接入/);
    }
  },
);
