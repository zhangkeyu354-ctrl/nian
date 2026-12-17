import { test, expect } from "vitest";
import {
  compileDeckCheck,
  deckCheckExample,
  deckCheckLayered,
} from "../src/deck-check.ts";
import { selectedEditionRules, type Card } from "../src/engine.ts";

test("configuration is canonical, bounded and fails closed on foreign mechanics", () => {
  const a = compileDeckCheck(deckCheckExample);
  const b = compileDeckCheck({
    copies: Object.fromEntries(
      Object.entries(deckCheckExample.copies).reverse(),
    ),
    spare: 1,
    opening: 4,
    maxSeats: 5,
    version: 1,
  });
  expect(a.summary.key).toBe(b.summary.key);
  expect(a.summary.key).not.toBe(
    compileDeckCheck({ ...deckCheckExample, spare: 2 }).summary.key,
  );
  const variants = [
    { ...deckCheckExample, crossId: "zombie-imploding" },
    { ...deckCheckExample, seed: 5 },
    { ...deckCheckExample, version: 2 },
    { ...deckCheckExample, opening: 0 },
    { ...deckCheckExample, opening: 1.1 },
    { ...deckCheckExample, spare: 9 },
    { ...deckCheckExample, maxSeats: "4" },
    { ...deckCheckExample, maxSeats: 11 },
    { ...deckCheckExample, copies: [] },
    { ...deckCheckExample, copies: {} },
    { ...deckCheckExample, copies: { ...deckCheckExample.copies, hazard: 5 } },
    { ...deckCheckExample, copies: { ...deckCheckExample.copies, god: 1 } },
    { ...deckCheckExample, copies: { ...deckCheckExample.copies, zombie: 1 } },
    { ...deckCheckExample, copies: { ...deckCheckExample.copies, scan: 17 } },
    {
      ...deckCheckExample,
      copies: { ...deckCheckExample.copies, advance: -1 },
    },
    {
      ...deckCheckExample,
      copies: { ...deckCheckExample.copies, plain: Infinity },
    },
    { ...deckCheckExample, copies: JSON.parse('{"__proto__":{"scan":5}}') },
    {
      ...deckCheckExample,
      copies: { ...deckCheckExample.copies, toString: 6 },
    },
    { ...deckCheckExample, copies: { ...deckCheckExample.copies, scan: "6" } },
    { ...deckCheckExample, copies: Object.create(deckCheckExample.copies) },
  ];
  for (const x of [undefined, null, 1, [deckCheckExample], ...variants])
    expect(() => compileDeckCheck(x)).toThrow();
  const curated = { ...deckCheckExample, maxSeats: 2, copies: { advance: 12 } };
  expect(compileDeckCheck(curated).summary.counts).toEqual({ advance: 12 });
});

test.each([2, 3, 4, 5, 6, 7, 8, 9, 10])(
  "real %i-player deal has exactly one protection per opener",
  (n) => {
    const { summary, rules, verify } = compileDeckCheck({
      ...deckCheckExample,
      maxSeats: 10,
    });
    const p = rules.deal(n, { starter: n - 1 });
    const raw = p.internal as {
      pile: Card[];
      out: Card[];
      sidelined: Card[];
      deckCheckKey: string;
    };
    const stock = [...raw.pile, ...p.privateZones.flatMap((h) => h.cards)];
    const row = summary.sizes.find((x) => x.seats === n)!;
    expect(row).toMatchObject({ starting: 5, hazards: n - 1, guards: n + 1 });
    expect(raw.pile).toHaveLength(row.drawPile);
    expect(stock).toHaveLength(summary.actionTotal + row.guards + row.hazards);
    const want = new Map<string, number>(
      Object.entries({ ...summary.counts, recover: n + 1, hazard: n - 1 }),
    );
    for (const card of stock) want.set(card, (want.get(card) ?? 0) - 1);
    expect([...want.values()]).toEqual(Array(want.size).fill(0));
    expect(raw.out).toEqual([]);
    expect(raw.sidelined).toEqual([]);
    const serialized = JSON.parse(JSON.stringify(p));
    for (const h of p.privateZones) {
      expect(h.cards).toHaveLength(5);
      expect(h.cards[0]).toBe("recover");
      expect(h.cards.filter((x) => x === "recover")).toHaveLength(1);
      expect(h.cards).not.toContain("hazard");
    }
    verify(serialized);
    const v = rules.publicInfo!(serialized);
    expect(v).toMatchObject({
      edition: "partyBend",
      actionSeat: n - 1,
      remaining: row.drawPile,
    });
    expect(JSON.stringify(v)).not.toMatch(
      /"(cards|pile|privateZones|internal|deckCheckKey)":/,
    );
    expect(rules.ownInfo!(serialized, n - 1)).toEqual(rules.ownInfo!(p, n - 1));
    const other = compileDeckCheck({ ...deckCheckExample, spare: 0 });
    expect(() => other.verify(serialized)).toThrow(/不是本验牌台/);
    expect(() => selectedEditionRules().publicInfo!(serialized)).toThrow(
      /必须用对应牌表/,
    );
    expect(() =>
      verify(selectedEditionRules().deal(n, { edition: "partyBend" })),
    ).toThrow(/不是本验牌台/);
  },
);

test("client may choose only a valid starting seat, not a play rule or stock", () => {
  const { rules } = compileDeckCheck(deckCheckExample);
  for (const data of [
    null,
    [],
    "",
    3,
    { count: 3 },
    { edition: "partyBend" },
    { short: true },
    { starter: 2, copies: { block: 30 } },
    { starter: -1 },
    { starter: 2.2 },
    { starter: 5 },
    { starter: "4" },
  ])
    expect(() => rules.deal(5, data)).toThrow();
  for (const n of [1, 6, 0, 1.1]) expect(() => rules.deal(n)).toThrow();
  expect(rules.deal(5).turn).toBe(0);
  expect(rules.deal(5, { starter: 4 }).turn).toBe(4);
});

test("double → skip → triple gives four credits; a first-draw defeat clears that seat's balance", () => {
  const { rules } = compileDeckCheck(deckCheckExample);
  let x = rules.deal(4);
  // Rearrange a real fixture's full stock, without creating new risk cards.
  const z = x.internal as { pile: Card[]; removed: number[]; out: Card[] };
  const planned: Card[][] = [
    ["recover", "targeted", "plain", "scan", "mix"],
    ["advance", "block", "plain", "scan", "mix"],
    ["recover", "advance", "targeted3", "plain", "arrange"],
    ["recover", "reverse", "plain", "scan", "mix"],
  ];
  const available = [...z.pile, ...x.privateZones.flatMap((p) => p.cards)];
  const before = available.toSorted();
  for (const k of ["hazard" as Card, ...planned.flat()]) {
    const i = available.indexOf(k);
    expect(i).toBeGreaterThanOrEqual(0);
    available.splice(i, 1);
  }
  x.privateZones.forEach((h, i) => {
    h.cards = planned[i];
  });
  z.pile = ["hazard", ...available];
  const info = () =>
    rules.publicInfo!(x) as {
      prompt: string | null;
      actionSeat: number;
      credits: number;
    };
  const act = (seat: number, command: unknown) => {
    x = rules.apply(x, seat, command);
  };
  const settle = () => {
    for (let i = 0; i < 4 && info().prompt === "response"; i++)
      act(info().actionSeat, { op: "pass" });
    expect(info().prompt).toBeNull();
  };
  act(0, { op: "play", index: 1, target: 2 });
  settle();
  expect(info()).toMatchObject({ actionSeat: 2, credits: 2 });
  act(2, { op: "play", index: 1 });
  settle();
  expect(info()).toMatchObject({ actionSeat: 2, credits: 1 });
  act(2, { op: "play", index: 1, target: 1 });
  settle();
  expect(info()).toMatchObject({ actionSeat: 1, credits: 4 });
  act(1, { op: "draw" });
  expect(info()).toMatchObject({ actionSeat: 2, credits: 1, prompt: null });
  const after = x.internal as typeof z;
  expect(after.removed).toEqual([1]);
  expect(after.out).toContain("hazard");
  expect(
    [
      ...after.out,
      ...after.pile,
      ...x.privateZones.flatMap((p) => p.cards),
    ].sort(),
  ).toEqual(before);
});

test.each([2, 3, 4, 5, 6, 7, 8, 9, 10])(
  "both layered fixtures deal the right physical partition analogue for %i seats",
  (n) => {
    const fold = compileDeckCheck(deckCheckLayered.fold);
    const line = compileDeckCheck(deckCheckLayered.line);
    const source = (shape: "fold" | "line", k: Card) => {
      const fixture = deckCheckLayered[shape] as {
        marked: Partial<Record<Card, number>>;
        unmarked: Partial<Record<Card, number>>;
      };
      return (
        (n <= 3 || n >= 8 ? (fixture.marked[k] ?? 0) : 0) +
        (n >= 4 ? (fixture.unmarked[k] ?? 0) : 0)
      );
    };
    for (const [turn, ctx] of [
      ["fold", fold],
      ["line", line],
    ] as const) {
      const row = ctx.summary.sizes[n - 2];
      const x = ctx.rules.deal(n, { starter: n - 1 });
      const { pile, sidelined, out } = x.internal as {
        pile: Card[];
        sidelined: Card[];
        out: Card[];
      };
      expect(row.band).toBe(
        n <= 3 ? "marked" : n <= 7 ? "unmarked" : "combined",
      );
      expect(row.drawPile).toBe(pile.length);
      expect(sidelined).toEqual([]);
      expect(out).toEqual([]);
      const all = [...pile, ...x.privateZones.flatMap((h) => h.cards)];
      const expected: Record<string, number> = {
        ...row.counts,
        recover: n + 1,
        hazard: n - 1,
      };
      const observed = Object.fromEntries(
        [...new Set(all)].map((k) => [k, all.filter((c) => c === k).length]),
      );
      expect(observed).toEqual(expected);
      for (const k of [
        "reverse",
        "arrange",
        "targeted3",
        "bottom",
        "wild",
        "cat1",
      ] as const)
        expect(observed[k] ?? 0).toBe(source(turn, k));
      expect(x.turn).toBe(n - 1);
      expect(
        x.privateZones.every(
          (h) =>
            h.cards.length === 5 &&
            h.cards.filter((k) => k === "recover").length === 1 &&
            !h.cards.includes("hazard"),
        ),
      ).toBe(true);
      expect(ctx.rules.publicInfo!(x)).toMatchObject({
        edition: ctx.summary.edition,
        remaining: pile.length,
      });
      expect(() => (turn === "fold" ? line : fold).verify(x)).toThrow(
        /存档不是/,
      );
    }
    const a = fold.summary.sizes[n - 2],
      b = line.summary.sizes[n - 2];
    expect(a.actionTotal).toBe(b.actionTotal);
    expect(a.drawPile).toBe(b.drawPile);
    const delta = Object.fromEntries(
      [...new Set([...Object.keys(a.counts), ...Object.keys(b.counts)])]
        .map((k) => [
          k,
          (b.counts[k as keyof typeof b.counts] ?? 0) -
            (a.counts[k as keyof typeof a.counts] ?? 0),
        ])
        .filter(([, num]) => num !== 0),
    );
    expect(delta).toEqual(
      n <= 3
        ? {}
        : { reverse: -4, arrange: 1, bottom: 1, targeted3: 1, wild: 1 },
    );
  },
);

test("layered declarations reject incompatible mechanic and a short size band; old fixture digest stays valid", () => {
  const legacy = compileDeckCheck(deckCheckExample);
  expect(legacy.summary.key).toBe(
    "1ba6d398ff2cae2e3cf0c666b5c0988ad436d0508b1eff12268f19fef3f10d6c",
  );
  const fold = deckCheckLayered.fold,
    line = deckCheckLayered.line;
  for (const spec of [
    { ...line, unmarked: { ...line.unmarked, reverse: 1 } },
    { ...line, marked: { ...line.marked, reverse: 1 } },
    { ...fold, marked: { ...fold.marked, reverse: 1 } },
  ])
    expect(() => compileDeckCheck(spec)).toThrow(/不得配置折返/);
  for (const spec of [
    { ...fold, marked: {} },
    { ...line, unmarked: { scan: 10 } },
    { ...line, unmarked: { ...line.unmarked, block: 99 } },
    { ...fold, unmarked: { ...fold.unmarked, hold: 1 } },
    { ...fold, turn: "anything" },
    { ...line, variant: "official" },
  ])
    expect(() => compileDeckCheck(spec)).toThrow();
  const a = compileDeckCheck(line);
  const b = compileDeckCheck({
    ...line,
    marked: Object.fromEntries(Object.entries(line.marked).reverse()),
  });
  expect(a.summary.key).toBe(b.summary.key);
});

test("same-key recovery rejects foreign stock and preserves a pending risk off pile", () => {
  const { rules, verify } = compileDeckCheck(deckCheckLayered.line);
  let x = rules.deal(4);
  const raw = x.internal as { pile: Card[]; direction: number };
  verify(x);
  const savedCounterfeit = structuredClone(x);
  const altered = savedCounterfeit.internal as typeof raw;
  altered.pile[0] = "reverse";
  expect(() => verify(savedCounterfeit)).toThrow(/牌量或方向/);
  altered.pile = raw.pile.slice();
  altered.direction = -1;
  expect(() => verify(savedCounterfeit)).toThrow(/牌量或方向/);
  const at = raw.pile.indexOf("hazard");
  raw.pile.unshift(raw.pile.splice(at, 1)[0]);
  x = rules.apply(x, 0, { op: "draw" });
  expect(rules.publicInfo!(x)).toMatchObject({ prompt: "danger" });
  verify(x);
  x = rules.apply(x, 0, { op: "protect", index: 0 });
  expect(rules.publicInfo!(x)).toMatchObject({ prompt: "recover" });
  verify(x);
  x = rules.apply(x, 0, { op: "insert", depth: 0 });
  verify(x);
  expect(x.turn).toBe(1);
});
