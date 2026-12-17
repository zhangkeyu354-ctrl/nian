import { expect, test } from "vitest";
import { PrivateTable } from "../src/private-table.ts";
import {
  createThreshold,
  originalConfig,
  selectedEditionRules,
  responseAuthor,
  type Card,
} from "../../../packages/threshold/src/engine.ts";

type Guards = { pile: Card[]; out: Card[]; sidelined: Card[] };
const rule = createThreshold({ ...originalConfig, rng: (size) => size - 1 });

function scenario(cards: Card[][], pile: Card[], edition = "original") {
  const selected = edition === "original" ? rule : selectedEditionRules();
  const dealt = selected.deal(cards.length, { starter: 0, edition });
  dealt.privateZones = cards.map((hand) => ({ cards: hand, known: [] }));
  (dealt.internal as Guards).pile = [...pile];
  const seats = cards.map((_, i) => ({
    id: "fixture-player-" + i,
    name: "场内测试者" + i,
    token: "fixture-local-token-" + i,
  }));
  const r = new PrivateTable(
    "VFY2",
    false,
    { min: 2, max: 10 },
    selected,
    () => {},
    {
      ...dealt,
      code: "VFY2",
      party: false,
      version: 1,
      match: 1,
      seats,
      hostId: seats[0].id,
      phase: "playing",
    },
  );
  for (const seat of seats) r.connect(seat.token);
  return {
    room: r,
    act: (i: number, op: string, args: object = {}) =>
      r.dispatch(seats[i].token, r.version, {
        type: "ACT",
        input: { op, ...args },
      }),
    private: (seat: number) => r.view(seats[seat].token).privateZone,
    views: () => [r.view(), ...seats.map((seat) => r.view(seat.token))],
  };
}

test.each([2, 3, 4, 5])(
  "A4: %i seats can receive spare protection in the seven-card deal, not only when drawing later",
  (seats) => {
    const extra = Math.min(6 - seats, 2);
    // Only the second shuffle (plain 46 plus returned spare Defuses) places a
    // spare at position zero. A wrongly post-deal spare cannot enter this hand.
    const r = createThreshold({
      ...originalConfig,
      rng: (size) => (size === 46 + extra ? 0 : size - 1),
    });
    const state = r.deal(seats, { starter: seats - 1 });
    const { pile } = state.internal as Guards;
    expect(state.privateZones[0].cards.slice(0, 2)).toEqual([
      "recover",
      "recover",
    ]);
    expect(pile.filter((k) => k === "recover")).toHaveLength(extra - 1);
    expect(state.privateZones.every((hand) => hand.cards.length === 8)).toBe(
      true,
    );
    expect(state.turn).toBe(seats - 1);
  },
);

test("B2/B3: an empty hand draws normally; an artificial empty deck gives a recoverable rejection without making cards", () => {
  const normally = scenario([[], ["recover"]], ["scan", "hazard"]);
  normally.act(0, "draw");
  expect(normally.private(0)?.cards).toEqual(["scan"]);
  expect(normally.room.view().turn).toBe(1);
  const damaged = scenario([[], ["recover"]], []);
  const before = damaged.room.view();
  expect(() => damaged.act(0, "draw")).toThrow(/没有可抽/);
  expect(damaged.room.view()).toEqual(before);
});
test("B5/B7/B8/E4: protection and blind insertion cannot be interrupted and use only one owed action", () => {
  const run = (depth: number) => {
    const x = scenario(
      [["pressure", "block"], ["recover", "advance"], ["request"]],
      ["hazard", "scan", "hazard", "mix"],
    );
    x.act(0, "play", { index: 0 });
    x.act(1, "pass");
    x.act(2, "pass");
    x.act(1, "draw");
    expect(x.room.view().info).toMatchObject({ prompt: "danger", credits: 2 });
    expect(() => x.act(1, "play", { index: 1 })).toThrow();
    expect(() => x.act(0, "block", { index: 0 })).toThrow();
    x.act(1, "protect", { index: 0 });
    expect(x.room.view().info).toMatchObject({ prompt: "recover", credits: 2 });
    expect(() => x.act(0, "block", { index: 0 })).toThrow();
    x.act(1, "insert", { depth });
    expect(x.room.view().info).toMatchObject({
      prompt: null,
      credits: 1,
      actionSeat: 1,
      remaining: 4,
    });
    expect(x.room.view().privateZone).toBeNull();
    expect(x.private(1)?.cards).toEqual(["advance"]);
    return x.views().map(({ privateZone, ...common }) => common);
  };
  expect(run(0)).toEqual(run(3));
});

test("C11/C12: each public and other-seat projection is identical whether an eligible responder has Nope or not", () => {
  const make = (extra: Card) =>
    scenario(
      [["scan", "block"], ["block"], [extra]],
      ["mix", "hazard", "cat1"],
    );
  const have = make("block");
  const none = make("cat2");
  function observe(actionSeat: number, blocked: boolean) {
    const a = have.views(),
      b = none.views();
    expect(a.slice(0, 3)).toEqual(b.slice(0, 3));
    const { privateZone: privateA, ...observerA } = a[3];
    const { privateZone: privateB, ...observerB } = b[3];
    expect(privateA?.cards).toEqual(["block"]);
    expect(privateB?.cards).toEqual(["cat2"]);
    expect(observerA).toEqual(observerB);
    const response = observerA.info as { prompt: string; actionSeat: number };
    expect(response).toMatchObject({ prompt: "response", actionSeat });
    expect(a[0].privateZone).toBeNull();
    expect(have.private(0)?.known).toEqual([]);
    expect(none.private(0)?.known).toEqual([]);
    expect(a[0].info).not.toHaveProperty("hasNope");
    if (blocked) {
      expect(have.room.view().info).toMatchObject({ discard: "block" });
    }
  }
  for (const x of [have, none]) x.act(0, "play", { index: 0 });
  observe(1, false);
  for (const x of [have, none]) x.act(1, "block", { index: 0 });
  observe(2, true);
  for (const x of [have, none]) x.act(2, "pass");
  observe(0, true);
  for (const x of [have, none]) x.act(0, "block", { index: 0 });
  observe(1, false);
  for (const x of [have, none]) {
    x.act(1, "pass");
    x.act(2, "pass");
    expect(x.private(0)?.known).toEqual(["mix", "hazard", "cat1"]);
    expect(x.private(1)?.known).toEqual([]);
    expect(x.private(2)?.known).toEqual([]);
    expect(x.room.view().info).not.toHaveProperty("known");
  }
});
test("C5/C6/D6: a legal empty target currently results in no transfer; no house deadline or random card is invented", () => {
  const x = scenario(
    [["request", "advance", "advance"], ["recover", "mix"], []],
    ["scan", "hazard"],
  );
  x.act(0, "play", { index: 0, target: 1 });
  x.act(1, "pass");
  x.act(2, "pass");
  expect(x.room.view().info).toMatchObject({ prompt: "give", actionSeat: 1 });
  expect(() => x.act(0, "give", { index: 0 })).toThrow();
  x.act(1, "give", { index: 1 });
  expect(x.private(0)?.cards).toEqual(["advance", "advance", "mix"]);
  expect(x.private(1)?.cards).toEqual(["recover"]);
  const y = scenario(
    [["request", "advance", "advance"], [], []],
    ["scan", "hazard"],
  );
  y.act(0, "play", { index: 0, target: 1 });
  y.act(1, "pass");
  y.act(2, "pass");
  expect(y.room.view().info).not.toMatchObject({ prompt: "give" });
  y.act(0, "combo", { indices: [0, 1], target: 2 });
  y.act(1, "pass");
  y.act(2, "pass");
  expect(y.private(0)?.cards).toEqual([]);
  expect(y.room.view().turn).toBe(0);
});

test("D1/D3/D4/D5/D7: only two or three matching ordinary cards form a combo and a pair ignores printed turn effects", () => {
  const x = scenario(
    [
      [
        "pressure",
        "pressure",
        "pressure",
        "pressure",
        "advance",
        "mix",
        "scan",
        "request",
      ],
      ["recover"],
      ["cat2"],
    ],
    ["scan", "hazard"],
  );
  const initial = x.room.version;
  expect(() =>
    x.act(0, "combo", { indices: [0, 1, 2, 3], target: 1 }),
  ).toThrow();
  expect(() =>
    x.act(0, "combo", { indices: [0, 4, 5, 6, 7], target: 1 }),
  ).toThrow();
  expect(x.room.version).toBe(initial);
  x.act(0, "combo", { indices: [0, 1], target: 1 });
  x.act(1, "pass");
  x.act(2, "pass");
  expect(x.private(0)?.cards).toContain("recover");
  expect(x.private(1)?.cards).toEqual([]);
  expect(x.private(2)?.cards).toEqual(["cat2"]);
  expect(x.room.view().info).toMatchObject({
    credits: 1,
    actionSeat: 0,
    remaining: 2,
  });
  expect(x.room.view().info).not.toHaveProperty("stolen");
  expect(x.room.view().privateZone).toBeNull();
});

test("C2: consecutively passed-on attack credits grow from 2 to 4 to 6 without touching the draw pile", () => {
  const x = scenario(
    [["pressure"], ["pressure"], ["pressure"]],
    ["scan", "hazard", "hazard"],
  );
  for (const [actor, after] of [
    [0, 2],
    [1, 4],
    [2, 6],
  ]) {
    x.act(actor, "play", { index: 0 });
    x.act((actor + 1) % 3, "pass");
    x.act((actor + 2) % 3, "pass");
    expect(x.room.view().info).toMatchObject({
      actionSeat: (actor + 1) % 3,
      credits: after,
      remaining: 3,
    });
  }
});

test.each([1, 2, 3])(
  "C4/C12: %i No-pe cards are discarded; odd blocks and even keeps the in-flight attack",
  (count) => {
    const x = scenario(
      [["pressure", "block"], ["block"], ["block"]],
      ["scan", "hazard", "hazard"],
    );
    x.act(0, "play", { index: 0 });
    for (let actor = 1; actor <= count; actor++)
      x.act(actor % 3, "block", { index: 0 });
    const latest = count % 3;
    x.act((latest + 1) % 3, "pass");
    x.act((latest + 2) % 3, "pass");
    expect(x.room.view().info).toMatchObject({
      prompt: null,
      actionSeat: count % 2 ? 0 : 1,
      credits: count % 2 ? 1 : 2,
      remaining: 3,
      discard: "block",
    });
  },
);

test("B9/B10: an unprotected hazard ends the player; private defeated cards stay out of the stock", () => {
  const x = scenario([["cat1"], ["recover"]], ["hazard", "scan"]);
  x.act(0, "draw");
  expect(x.room.view()).toMatchObject({
    phase: "finished",
    ranking: [1, 0],
    info: { remaining: 1, removed: [0], discard: "hazard" },
  });
  expect(x.private(0)?.cards).toHaveLength(0);
  expect(x.private(1)?.cards).toEqual(["recover"]);
  expect(x.room.view().privateZone).toBeNull();
});

test.each(["original", "duel", "party120"])(
  "C10: %s does not allow Noping the last card you played, but may counter another player's Nope",
  (edition) => {
    const t = scenario(
      [
        ["pressure", "block", "block"],
        ["block", "block"],
      ],
      ["scan", "hazard"],
      edition,
    );
    t.act(0, "play", { index: 0 });
    const before = t.room.view();
    expect(() => t.act(0, "block", { index: 0 })).toThrow();
    expect(t.room.view()).toEqual(before);
    t.act(1, "block", { index: 0 });
    expect(() => t.act(1, "block", { index: 0 })).toThrow();
    t.act(0, "block", { index: 0 });
    expect(() => t.act(0, "block", { index: 0 })).toThrow();
    t.act(1, "pass");
    expect(t.room.view().info).toMatchObject({
      prompt: null,
      actionSeat: 1,
      credits: 2,
    });
  },
);

test("saved response windows can derive the last public author without storing hidden data or a schema change", () => {
  let state = rule.deal(3, { starter: 0 });
  state.privateZones = [
    { cards: ["pressure", "block"], known: [] },
    { cards: ["block"], known: [] },
    { cards: ["mix"], known: [] },
  ];
  expect(responseAuthor(state)).toBeNull();
  state = rule.apply(state, 0, { op: "play", index: 0 });
  expect(responseAuthor(state)).toBe(0);
  state = rule.apply(state, 1, { op: "block", index: 0 });
  expect(responseAuthor(JSON.parse(JSON.stringify(state)))).toBe(1);
  state = rule.apply(state, 2, { op: "pass" });
  expect(responseAuthor(state)).toBe(1);
  state = rule.apply(state, 0, { op: "block", index: 0 });
  expect(responseAuthor(state)).toBe(0);
});
