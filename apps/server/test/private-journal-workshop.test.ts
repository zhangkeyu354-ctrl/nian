import { expect, test } from "vitest";
import {
  selectedEditionRules,
  type Card,
} from "../../../packages/threshold/src/engine.ts";
import {
  journalWorkshop,
  type WorkshopOptions,
} from "../src/journal-workshop.ts";
import { PrivateTable, type TableData } from "../src/private-table.ts";
import type { Workshop } from "../../../packages/threshold/src/workshop.ts";

const rules = selectedEditionRules();
type Hand = ReturnType<typeof rules.deal>["privateZones"][number];
type Save = TableData<Hand>;
type Deck = { pile: Card[]; out: Card[]; sidelined: Card[]; removed: number[] };
const spec: WorkshopOptions = {
  ticket: "plain",
  powers: { 绘图: "lens", 划船: "harbor" },
  exhibits: [
    {
      needs: [],
      items: [
        { id: "绘图", effect: "badge" },
        { id: "划船", effect: "badge" },
        { id: "证章", effect: "badge" },
      ],
    },
    { needs: [0], items: [{ id: "写生", effect: "move" }] },
    { needs: [0], items: [{ id: "扎染", effect: "orbit" }] },
  ],
};
function setup(
  n: number,
  enabled = true,
  party = false,
  mark: Save["firstWin"] = "saved",
  mode = "journal",
  catalog = spec,
) {
  const limits = { min: 2, max: 5 },
    code = "HRV3";
  let last: Save;
  const persist = (d: Save) => {
    last = d;
  };
  const extension = enabled ? journalWorkshop(catalog) : undefined;
  const open = (prior?: Save) =>
    new PrivateTable<Hand>(
      code,
      party,
      limits,
      rules,
      persist,
      prior,
      extension,
    );
  let table = open();
  const seats = Array.from({ length: n }, (_, i) => table.claim("员" + i));
  const connect = (absent?: number) =>
    seats.forEach((seat, i) => {
      if (i !== absent) table.connect(seat.token);
    });
  const restore = (data: Save = last, absent?: number) => {
    table = open(JSON.parse(JSON.stringify(data)));
    last = structuredClone(data); // installation replaces the saved fixture as well
    connect(absent);
  };
  // Trusted waiting record only. Full claim flow is covered by the real
  // browser exercise, including a losing host and a winning non-host.
  restore({ ...last!, firstWin: mark });
  const dispatch = (i: number, action: unknown, v = table.version) =>
    table.dispatch(seats[i].token, v, action);
  const submit = (i: number, input: unknown, v = table.version) =>
    dispatch(i, { type: "SUPPLEMENT", input }, v);
  dispatch(0, { type: "START", options: { edition: mode, starter: 1 } });
  const snapshot = () => structuredClone(last);
  function rig(choice: "tail" | "head" = "head") {
    const d = snapshot();
    const deck = d.internal as Deck;
    const all = () =>
      [
        ...deck.pile,
        ...deck.sidelined,
        ...d.privateZones.flatMap((h) => h.cards),
      ].sort();
    const original = all();
    const pool: Card[] = original.filter((k) => k !== "hazard");
    const take = (type: Card) => {
      const idx = pool.indexOf(type);
      expect(idx).toBeGreaterThanOrEqual(0);
      return pool.splice(idx, 1)[0];
    };
    d.privateZones[1].cards = (
      ["recover", "plain", "plain", "scan"] as Card[]
    ).map(take);
    for (let i = 0; i < n; i++)
      if (i !== 1)
        d.privateZones[i].cards = [take("recover"), ...pool.splice(0, 3)];
    deck.sidelined = pool.splice(0, deck.sidelined.length);
    const risks = Array(n - 1).fill("hazard");
    deck.pile = choice === "head" ? [...risks, ...pool] : [...pool, ...risks];
    expect(all()).toEqual(original);
    restore(d);
  }
  const area = (i: number) =>
    table.view(seats[i]?.token).supplement as
      | {
          ticket?: number;
          own?: { available?: number; choices?: unknown[] };
          bottom?: Card;
          canDrawTail?: boolean;
          badges?: unknown[];
          completed?: number;
          waiting?: number | null;
          needsStamp?: boolean;
          reprints?: { index: number; choices: { id: string }[] };
          trimming?: { seat: number; count: number; cap: number };
        }
      | undefined;
  return {
    rig,
    submit,
    dispatch,
    restore,
    snapshot,
    area,
    table: () => table,
    seats,
  };
}
const raw = (d: Save) => (d.supplement as { round: Workshop }).round;
for (const party of [false, true])
  test.each([2, 3, 4, 5])(
    (party ? "party" : "ordinary") +
      " %i: admission consumes one real item, restores privately, and never runs twice",
    (n) => {
      const a = setup(n, true, party);
      a.rig();
      const before = a.snapshot(),
        old = before.version;
      expect(a.area(1)?.ticket).toBe(1);
      expect(a.area(0)?.ticket).toBe(-1);
      expect(a.area(-1)?.ticket).toBeUndefined();
      for (const wrong of [
        null,
        { redeem: 0 },
        { redeem: "1" },
        { redeem: 1, seat: 1 },
        { tail: true },
        { slot: 0 },
      ])
        expect(() => a.submit(1, wrong)).toThrow();
      expect(() => a.submit(0, { redeem: 1 })).toThrow();
      expect(() =>
        a.dispatch(1, {
          type: "SUPPLEMENT",
          input: { redeem: 1 },
          stage: "claim",
        }),
      ).toThrow();
      expect(a.snapshot()).toEqual(before);
      a.submit(1, { redeem: 1 });
      const paid = a.snapshot();
      expect(paid.privateZones[1].cards).toEqual(["recover", "plain", "scan"]);
      expect((paid.internal as Deck).out).toEqual(["plain"]);
      expect(() => a.submit(1, { redeem: 1 }, old)).toThrow();
      expect(() => a.submit(1, { redeem: 1 })).toThrow();
      expect(() =>
        a.dispatch(1, { type: "ACT", input: { op: "draw" } }),
      ).toThrow();
      a.restore();
      expect(a.area(1)?.own).toEqual({ available: 1 });
      a.submit(1, { slot: 0 });
      a.restore();
      expect(a.area(1)?.own?.choices).toHaveLength(3);
      expect(a.area(0)?.own).toBeNull();
      expect(a.area(-1)?.own).toBeUndefined();
      const target = a.seats[n - 1];
      if (party) a.table().syncPartyHost(target.playerId);
      else a.dispatch(0, { type: "TRANSFER", playerId: target.playerId });
      if (n > 2) expect(() => a.submit(n - 1, { choice: 0, to: 0 })).toThrow();
      a.submit(1, { choice: 0, to: 1 });
      expect(a.area(1)?.bottom).toBe((paid.internal as Deck).pile.at(-1));
      expect(a.area(0)?.bottom).toBeUndefined();
      expect(a.area(-1)?.bottom).toBeUndefined();
      expect(() => a.submit(1, { tail: true })).toThrow();
      expect(() => a.submit(1, { choice: 0, to: 1 })).toThrow();
      a.submit(1, { redeem: 1 });
      expect(a.area(1)?.own).toEqual({ available: 2 });
      const p = a.snapshot();
      expect(raw(p).prompt?.doors.toSorted()).toEqual([1, 2]);
      a.restore();
      expect(raw(a.snapshot()).prompt).toEqual(raw(p).prompt);
      a.submit(1, { slot: raw(p).prompt!.doors.indexOf(1) });
      a.submit(1, { choice: 0, badge: "绘图", to: 0 });
      expect(a.area(1)?.bottom).toBeUndefined();
      expect(a.area(0)?.bottom).toBe((paid.internal as Deck).pile.at(-1));
      expect((a.snapshot().internal as Deck).out).toEqual(["plain", "plain"]);
    },
  );

test("three seats: choosing bottom can trigger a genuine risk; yielding removes only that seat's badge", () => {
  const a = setup(3);
  a.rig("tail");
  a.submit(1, { redeem: 1 });
  a.submit(1, { slot: 0 });
  a.submit(1, { choice: 1, to: 1 });
  expect(a.area(1)?.canDrawTail).toBe(true);
  expect(a.area(1)?.bottom).toBeUndefined();
  a.submit(1, { tail: true });
  expect(a.table().view().info).toMatchObject({ prompt: "danger" });
  expect(a.area(1)?.canDrawTail).toBe(false);
  expect(() => a.submit(1, { redeem: 1 })).toThrow();
  expect(() => a.submit(1, { tail: true })).toThrow();
  a.dispatch(1, { type: "ACT", input: { op: "forfeit" } });
  expect(a.table().phase).toBe("playing");
  expect(raw(a.snapshot()).live).toEqual([true, false, true]);
  expect(a.area(1)?.badges).toEqual([]);
  expect(() => a.submit(1, { tail: true })).toThrow();
});

test("disabled, skipped first win and a different edition cannot enter by a forged command", () => {
  for (const a of [
    setup(2, false),
    setup(2, true, false, "expired"),
    setup(2, true, false, "saved", "relay"),
  ]) {
    const before = a.snapshot();
    expect(() => a.submit(1, { redeem: 1 })).toThrow();
    expect(a.snapshot()).toEqual(before);
    expect(a.snapshot().supplement).toBeUndefined();
    expect(a.area(1)?.ticket).toBeUndefined();
  }
});

test("an active save never falls back to a new catalogue or a different pay item", () => {
  const a = setup(3);
  a.rig();
  a.submit(1, { redeem: 1 });
  a.submit(1, { slot: 0 });
  const previous = a.snapshot();
  const corrupt = structuredClone(previous);
  raw(corrupt).prompt!.seat = 0;
  expect(() => a.restore(corrupt)).toThrow();
  expect(() => a.restore({ ...previous, firstWin: "expired" })).toThrow();
  for (const alternate of [
    undefined,
    journalWorkshop({ ...spec, ticket: "scan" }),
    journalWorkshop({ ...spec, powers: { 绘图: "harbor" } }),
    journalWorkshop({ ...spec, exhibits: spec.exhibits.slice(0, 1) }),
  ])
    expect(
      () =>
        new PrivateTable(
          previous.code,
          false,
          { min: 2, max: 5 },
          rules,
          () => {},
          previous,
          alternate,
        ),
    ).toThrow();
  expect(() =>
    journalWorkshop({ ...spec, powers: { 写生: "harbor" } }),
  ).toThrow();
  expect(() =>
    journalWorkshop({ ...spec, powers: { 空白: "lens" } }),
  ).toThrow();
});

test("only collection survives a mode switch and return; old credentials cannot be submitted as progress", () => {
  const a = setup(2);
  a.rig();
  a.submit(1, { redeem: 1 });
  a.submit(1, { slot: 0 });
  a.submit(1, { choice: 0, to: 1 });
  a.dispatch(1, { type: "ACT", input: { op: "draw" } });
  a.dispatch(1, { type: "ACT", input: { op: "forfeit" } });
  expect(a.snapshot().supplement).toMatchObject({ archive: { history: [0] } });
  expect(a.snapshot().supplement).not.toHaveProperty("round");
  a.dispatch(0, { type: "REMATCH" });
  expect(() =>
    a.dispatch(0, {
      type: "START",
      options: { edition: "journal", firstWin: "saved" },
    }),
  ).toThrow();
  a.dispatch(0, { type: "START", options: { edition: "relay", starter: 1 } });
  expect(a.area(1)).toBeUndefined();
  expect(() => a.submit(1, { redeem: 1 })).toThrow();
  a.rig();
  a.dispatch(1, { type: "ACT", input: { op: "draw" } });
  a.dispatch(1, { type: "ACT", input: { op: "forfeit" } });
  a.dispatch(0, { type: "REMATCH" });
  a.dispatch(0, { type: "START", options: { edition: "journal", starter: 1 } });
  expect(a.area(1)?.completed).toBe(1);
  expect(a.area(1)?.badges).toEqual([]);
  expect(a.area(1)?.bottom).toBeUndefined();
});

const atelier: WorkshopOptions = {
  ticket: "plain",
  revisit: true,
  powers: {
    小架: { cap: 2 },
    参与: "stamp",
    海边: "harbor",
    装框: { cap: 2 },
    书签: "lens",
  },
  exhibits: [
    {
      needs: [],
      items: [
        { id: "小架", effect: "badge" },
        { id: "参与", effect: "badge" },
        { id: "海边", effect: "badge" },
        { id: "书签", effect: "badge" },
      ],
    },
    {
      needs: [0],
      items: [
        { id: "装框", effect: "badge" },
        { id: "轮换", effect: "orbit" },
      ],
      retire: ["书签"],
    },
  ],
};
function fixture(n = 3, party = false) {
  const a = setup(n, true, party, "saved", "journal", atelier);
  a.rig("tail");
  const visit = (input: unknown) => {
    a.submit(1, { redeem: a.area(1)?.ticket });
    a.submit(1, { slot: 0 });
    a.submit(1, input);
  };
  const move = (seat: number, input: unknown) =>
    a.dispatch(seat, { type: "ACT", input });
  const savedStock = () => {
    const x = a.snapshot(),
      d = x.internal as Deck;
    return [
      ...x.privateZones.flatMap((h) => h.cards),
      ...d.pile,
      ...d.out,
      ...d.sidelined,
    ].sort();
  };
  return { ...a, visit, move, savedStock };
}

for (const party of [true, false])
  test.each([2, 3, 4, 5])(
    (party ? "party" : "ordinary") +
      " %i: capacity is enforced on the holder, even outside their own turn",
    (n) => {
      const a = fixture(n, party);
      const total = a.savedStock();
      a.visit({ choice: 0, to: 0 });
      const before = a.snapshot();
      for (const viewer of [-1, 0, 1, n - 1]) {
        expect(a.area(viewer)?.waiting).toBe(0);
        expect(a.area(viewer)?.trimming).toEqual({ seat: 0, count: 2, cap: 2 });
        if (viewer !== 0) expect(a.area(viewer)?.own).toBeFalsy();
      }
      expect(a.area(0)?.own).toEqual({ trim: 2 });
      expect(a.area(1)?.ticket).toBe(-1);
      expect(() => a.move(1, { op: "draw" })).toThrow();
      for (const picks of [
        [2],
        [2, 2],
        [0, 4],
        [-1, 2],
        [0, 1, 2],
        [4, 5],
        [1, "2"],
        null,
      ]) {
        expect(() => a.submit(0, { trim: picks })).toThrow();
      }
      expect(() => a.submit(1, { trim: [1, 2] })).toThrow();
      expect(() => a.submit(0, { trim: [1, 2], seat: 0 })).toThrow();
      expect(a.snapshot()).toEqual(before);
      a.restore(before, 0);
      expect(a.table().view().waitingForReconnect).toBe(true);
      expect(() => a.submit(0, { trim: [1, 3] })).toThrow();
      a.restore(before, 1);
      expect(a.table().view().waitingForReconnect).toBe(false);
      a.restore();
      a.submit(0, { trim: [1, 3] });
      expect(a.snapshot().privateZones[0].cards).toEqual([
        before.privateZones[0].cards[0],
        before.privateZones[0].cards[2],
      ]);
      expect(() => a.submit(0, { trim: [1, 3] }, before.version)).toThrow();
      expect(a.area(1)?.waiting).toBeNull();
      expect(a.savedStock()).toEqual(total);
      a.visit({ choice: 1, direction: -1 });
      expect(a.area(1)?.badges).toMatchObject([{ id: "小架", seat: n - 1 }]);
      if (n > 2) {
        expect(a.area(n - 1)?.waiting).toBe(n - 1);
        a.submit(n - 1, { trim: [0, 2] });
      }
      expect(a.area(1)?.waiting).toBeNull();
      expect(a.savedStock()).toEqual(total);
    },
  );

test("an extra hand resets payment even if the seat is unchanged; a forced trim is not a voluntary discard", () => {
  const a = fixture(2);
  const x = a.snapshot();
  Object.assign(x.internal as Deck, { credits: 2, pressure: true });
  a.restore(x);
  const total = a.savedStock();
  a.visit({ choice: 1, to: 1 });
  a.visit({ choice: 0, to: 1 });
  expect(a.area(1)?.needsStamp).toBeUndefined();
  a.move(1, { op: "draw" });
  expect(a.snapshot().turn).toBe(1);
  expect(a.area(1)?.trimming).toEqual({ seat: 1, count: 1, cap: 2 });
  a.submit(1, { trim: [2] });
  expect(a.area(1)?.needsStamp).toBe(true);
  const before = a.snapshot();
  for (const input of [
    { op: "play", index: 0 },
    { op: "combo", indices: [0, 0] },
    { op: "draw" },
    { op: "draw", stamp: 1 },
  ])
    expect(() => a.move(1, input)).toThrow();
  for (const input of [
    { stamp: 2 },
    { stamp: "0" },
    { stamp: -1 },
    { stamp: 1, to: 0 },
  ])
    expect(() => a.submit(1, input)).toThrow();
  expect(a.area(1)?.needsStamp).toBe(true);
  expect(a.snapshot()).toEqual(before);
  a.restore();
  a.submit(1, { stamp: 1 });
  expect(() => a.submit(1, { stamp: 0 })).toThrow();
  a.restore();
  expect(a.area(1)?.needsStamp).toBeUndefined();
  a.move(1, { op: "draw" });
  expect(a.snapshot().turn).toBe(0);
  expect(a.savedStock()).toEqual(total);
});

test("a card used this hand counts even if it is later canceled; other seats cannot pay or see the flag", () => {
  const a = fixture(3);
  a.visit({ choice: 1, to: 1 });
  const state = a.snapshot();
  delete (state.supplement as { paid?: number }).paid;
  state.privateZones[2].cards = ["block"];
  a.restore(state);
  expect(a.area(0)?.needsStamp).toBeUndefined();
  expect(a.area(-1)?.needsStamp).toBeUndefined();
  expect(() => a.submit(0, { stamp: 0 })).toThrow();
  a.move(1, { op: "play", index: 2 });
  a.move(2, { op: "block", index: 0 });
  a.move(0, { op: "pass" });
  a.move(1, { op: "pass" });
  expect(a.snapshot().privateZones[1].known).toEqual([]);
  expect(a.area(1)?.needsStamp).toBeUndefined();
  a.move(1, { op: "draw" });
  expect(a.snapshot().turn).toBe(2);
});

test("empty hands are not charged or assigned a fake action; first real draw is legal", () => {
  const a = fixture(2);
  a.visit({ choice: 1, to: 1 });
  const s = a.snapshot();
  delete (s.supplement as { paid?: number }).paid;
  (s.internal as Deck).sidelined.push(...s.privateZones[1].cards.splice(0));
  a.restore(s);
  expect(a.area(1)?.needsStamp).toBeUndefined();
  expect(() => a.submit(1, { stamp: 0 })).toThrow();
  a.move(1, { op: "draw" });
  expect(a.snapshot().privateZones[1].cards).toHaveLength(1);
  expect(a.snapshot().turn).toBe(0);
});

test("revisits require an older unlock, a fresh ticket, and a live recipient; retirement is effective immediately", () => {
  const a = fixture(2);
  a.rig();
  a.visit({ choice: 1, to: 1 });
  const revisit = (id: string, index = 1, to = 1) => ({
    revisit: { id, index, to },
  });
  expect(() => a.submit(1, revisit("书签"))).toThrow();
  a.move(1, { op: "draw" });
  a.move(1, { op: "forfeit" });
  a.dispatch(0, { type: "REMATCH" });
  a.dispatch(0, { type: "START", options: { edition: "journal", starter: 1 } });
  a.rig("tail");
  const total = a.savedStock();
  const ids = () => a.area(1)?.reprints?.choices.map((x) => x.id);
  expect(ids()).toEqual(["小架", "参与", "海边", "书签"]);
  expect(a.area(0)?.reprints).toBeUndefined();
  expect(a.area(-1)?.reprints).toBeUndefined();
  const before = a.snapshot();
  // A seat without a ticket must not learn whether an old work is available
  // by comparing an authorization error to an inventory error.
  const unticketed = a.snapshot();
  unticketed.privateZones[1].cards = ["recover", "scan"];
  a.restore(unticketed);
  expect(a.area(1)?.reprints).toBeUndefined();
  for (const id of ["书签", "轮换", "不存在"])
    expect(() => a.submit(1, revisit(id))).toThrow("手牌无效");
  expect(a.snapshot()).toEqual(unticketed);
  a.restore(before);
  for (const cmd of [
    revisit("轮换"),
    revisit("装框"),
    revisit("书签", 0),
    revisit("书签", 1, -1),
    { revisit: { id: "书签", index: 1, to: 1, free: true } },
  ])
    expect(() => a.submit(1, cmd)).toThrow();
  expect(a.snapshot()).toEqual(before);
  a.submit(1, revisit("书签"));
  a.restore();
  expect(ids()).toEqual(["小架", "参与", "海边"]);
  expect(a.area(1)?.bottom).toBe("hazard");
  expect(() => a.submit(1, revisit("书签"))).toThrow();
  a.visit({ choice: 0, to: 1 });
  expect(a.area(1)?.bottom).toBeUndefined();
  expect(a.area(1)?.badges).toMatchObject([{ id: "装框", seat: 1 }]);
  expect(a.savedStock()).toEqual(total);
  const corrupt = a.snapshot();
  raw(corrupt).revisited = ["书签", "书签"];
  expect(() => a.restore(corrupt)).toThrow();
  raw(corrupt).revisited = ["装框"];
  expect(() => a.restore(corrupt)).toThrow();
});

test("multiple capacities use the strictest limit; moving a pair may obligate several different seats in order", () => {
  const strict = {
    ...atelier,
    powers: { ...atelier.powers, 装框: { cap: 1 } },
  };
  const a = setup(3, true, false, "saved", "journal", strict);
  a.rig("tail");
  for (const badge of [0, 1]) {
    a.submit(1, { redeem: 1 });
    a.submit(1, { slot: 0 });
    a.submit(1, { choice: 0, to: 0 });
    expect(a.area(0)?.trimming?.cap).toBe(2 - badge);
    a.submit(0, { trim: badge === 0 ? [1, 3] : [1] });
  }
  expect(a.snapshot().privateZones[0].cards).toHaveLength(1);
  const changed = a.snapshot();
  raw(changed).badges[0].seat = 1;
  raw(changed).badges[1].seat = 2;
  changed.privateZones[1].cards.push("scan");
  a.restore(changed);
  expect(a.area(0)?.waiting).toBe(1);
  expect(() => a.submit(2, { trim: [1, 2, 3] })).toThrow();
  a.submit(1, { trim: [1] });
  expect(a.area(0)?.waiting).toBe(2);
  a.submit(2, { trim: [1, 2, 3] });
  expect(a.area(0)?.waiting).toBeNull();
});

test("invalid carrying limits and mismatched saved payment cannot be enabled", () => {
  for (const cap of [0, -1, 21, 1.5, NaN, Infinity]) {
    expect(() =>
      journalWorkshop({ ...atelier, powers: { 小架: { cap } } }),
    ).toThrow();
  }
  const a = fixture();
  const s = a.snapshot();
  (s.supplement as { paid: number }).paid = 0;
  expect(() => a.restore(s)).toThrow();
  expect(() =>
    journalWorkshop({ ...atelier, powers: { 轮换: "stamp" } }),
  ).toThrow();
});
