import { expect, test } from "vitest";
import {
  createThreshold,
  goodEvilConfig,
  originalConfig,
  selectedEditionRules,
  type Card,
} from "../src/engine.ts";

const rules = selectedEditionRules();
const examples = [
  { edition: "goodEvil", n: 2, full: 32, fast: 22, aside: 10 },
  { edition: "goodEvil", n: 3, full: 26, fast: 18, aside: 8 },
  { edition: "nsfwRules", n: 2, full: 35, fast: 24, aside: 11 },
  { edition: "nsfwRules", n: 3, full: 29, fast: 20, aside: 9 },
] as const;

test.each(examples)(
  "$edition / $n: only the undealt, shuffled stock is eligible for shortening",
  ({ edition, n, full, fast, aside }) => {
    const model = edition === "goodEvil" ? goodEvilConfig : originalConfig;
    const ordered = createThreshold({
      ...model,
      edition,
      rng: (limit) => limit - 1,
    });
    const baseline = ordered.deal(n);
    const rapid = ordered.deal(n, { short: true });
    const deck = (p: typeof rapid) =>
      p.internal as { pile: Card[]; sidelined: Card[] };
    // Identical random choices must produce identical hands in both modes.
    expect(rapid.privateZones).toEqual(baseline.privateZones);
    expect(deck(rapid).sidelined).toEqual(deck(baseline).pile.slice(0, aside));

    const expected = Object.entries(model.copies)
      .flatMap(([k, count]) => Array(k === "recover" ? n + 2 : count).fill(k))
      .concat(Array(n - 1).fill("hazard"))
      .sort();
    for (const short of [false, true]) {
      // Also exercise the real mode selector and crypto shuffle.
      const game = rules.deal(n, { edition, short, starter: n - 1 });
      const { pile, sidelined } = deck(game);
      expect(game.turn).toBe(n - 1);
      expect(pile).toHaveLength(short ? fast : full);
      expect(sidelined).toHaveLength(short ? aside : 0);
      expect(pile.filter((c) => c === "hazard")).toHaveLength(n - 1);
      for (const hand of game.privateZones) {
        expect(hand.cards).toHaveLength(8);
        expect(hand.cards).toContain("recover");
        expect(hand.known).toEqual([]);
      }
      const all = [
        ...pile,
        ...sidelined,
        ...game.privateZones.flatMap((h) => h.cards),
      ];
      expect(all.sort()).toEqual(expected);
      expect(all).not.toContain("god");
      expect(all).not.toContain("devil");
      if (edition === "goodEvil")
        expect(all.filter((k) => k === "armageddon")).toHaveLength(3);
      const info = rules.publicInfo!(game);
      expect(info).toMatchObject({
        edition,
        short,
        remaining: short ? fast : full,
      });
      expect(info).not.toHaveProperty("sidelined");
      expect(info).not.toHaveProperty("pile");
    }
  },
);

test.each(["goodEvil", "nsfwRules"])(
  "%s: default stays full, bad flags and unsupported sizes cannot start short",
  (edition) => {
    for (const n of [4, 5]) {
      expect(() => rules.deal(n, { edition, short: true })).toThrow(/缩短/);
      const game = rules.deal(n, { edition });
      expect(rules.publicInfo!(game)).toMatchObject({ edition, short: false });
      expect((game.internal as { sidelined: Card[] }).sidelined).toEqual([]);
    }
    for (const short of ["true", 1, null, {}, []]) {
      expect(() => rules.deal(2, { edition, short })).toThrow(/缩短/);
    }
  },
);

test("a rapid duel uses the separate pair, never reveals the secret order or inserts a phantom hazard", () => {
  const r = createThreshold({ ...goodEvilConfig, rng: (limit) => limit - 1 });
  let s = r.deal(2, { starter: 1, short: true });
  const stock = () => s.internal as { pile: Card[]; sidelined: Card[] };
  const before = structuredClone(stock().pile);
  // Two ordinary trigger cards happen to be set aside, one is playable.
  expect(stock().sidelined.filter((k) => k === "armageddon")).toHaveLength(2);
  const index = s.privateZones[1].cards.indexOf("armageddon");
  expect(index).toBeGreaterThanOrEqual(0);
  s = r.apply(s, 1, { op: "play", index, target: 0 });
  s = r.apply(s, 0, { op: "pass" });
  expect(r.ownInfo!(s, 1).duelOrder).toBe(false);
  expect(r.ownInfo!(s, 0).duelOrder).toBeUndefined();
  expect(r.publicInfo!(s)).not.toHaveProperty("firstGod");
  s = r.apply(s, 1, { op: "assign", swap: true });
  expect(r.ownInfo!(s, 0).duelOrder).toBeUndefined();
  expect(r.publicInfo!(s)).not.toHaveProperty("attackerGod");
  s = r.apply(s, 0, { op: "choose", swap: false });
  expect(r.publicInfo!(s)).toMatchObject({
    godOwner: 1,
    prompt: "danger",
    actionSeat: 0,
  });
  s = r.apply(s, 0, { op: "protect", index: 0 });
  expect(r.publicInfo!(s)).toMatchObject({
    short: true,
    prompt: null,
    remaining: 22,
  });
  expect(stock().pile).toEqual(before);
});

test.each(["god", "devil"])(
  "the off-deck special %s cannot be accidentally included in a configured stock",
  (special) => {
    expect(() =>
      createThreshold({
        ...goodEvilConfig,
        copies: { ...goodEvilConfig.copies, [special]: 1 },
      }),
    ).toThrow(/对决/);
  },
);
