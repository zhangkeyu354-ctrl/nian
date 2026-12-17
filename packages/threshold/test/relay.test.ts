import { expect, test } from "vitest";
import {
  createThreshold,
  neutralFixture,
  relayConfig,
  selectedEditionRules,
  type Card,
} from "../src/engine.ts";
const S = selectedEditionRules();
type X = ReturnType<typeof S.deal>;
type D = {
  pile: Card[];
  out: Card[];
  sidelined: Card[];
  removed: number[];
  direction: number;
  relaySeat: number;
  credits: number;
  pressure: boolean;
  pending: null | { type: string };
  interruptions?: unknown;
};
const d = (x: X) => x.internal as D;
const info = (x: X) =>
  S.publicInfo!(x) as {
    prompt: string | null;
    actionSeat: number;
    remaining: number;
    relaySeat: number;
  };
function game(hands: Card[][], top: Card[] = ["plain", "hazard"]) {
  const x = S.deal(hands.length, { edition: "relay" });
  hands.forEach((cards, i) => (x.privateZones[i].cards = cards.slice()));
  d(x).pile = top.slice();
  return x;
}
const act = (x: X, i: number, op: string, data: Record<string, unknown> = {}) =>
  S.apply(x, i, { op, ...data });
function finish(x: X) {
  let steps = 0;
  while (info(x).prompt === "response") {
    expect(++steps).toBeLessThanOrEqual(5);
    x = act(x, info(x).actionSeat, "pass");
  }
  return x;
}
function play(x: X, i = 0, target = 1, index = 0) {
  return finish(act(x, i, "play", { target, index }));
}
for (const n of [2, 3, 4, 5]) {
  test(
    "relay " +
      n +
      " uses the original site prototype, with no transfer of controls to other modes",
    () => {
      const cfg = relayConfig(n);
      expect(cfg.startCards).toBe(neutralFixture.startCards);
      const rules = createThreshold({ ...cfg, rng: (n) => n - 1 });
      for (let starter = 0; starter < n; starter++) {
        const x = rules.deal(n, { starter });
        expect(info(x)).toMatchObject({
          edition: "relay",
          short: n === 2,
          relaySeat: (starter + n - 1) % n,
          counts: Array(n).fill(4),
          remaining: [31, 44, 41, 38][n - 2],
        });
        expect(d(x).sidelined).toHaveLength(n === 2 ? 14 : 0);
        expect(d(x).pile.filter((c) => c === "hazard")).toHaveLength(n - 1);
        const all = [
          ...d(x).pile,
          ...d(x).sidelined,
          ...x.privateZones.flatMap((h) => h.cards),
        ];
        for (const [card, count] of Object.entries(cfg.copies))
          expect(all.filter((c) => c === card)).toHaveLength(
            count - (card === "recover" && n === 2 ? 2 : 0),
          );
        expect(
          x.privateZones.every(
            (h) => h.cards[0] === "recover" && !h.cards.includes("hazard"),
          ),
        ).toBe(true);
        expect(d(x).sidelined).not.toContain("hazard");
      }
    },
  );
}
test("no overlay, wrong count, shortened larger table, or foreign moves", () => {
  for (const n of [1, 6, 7, 2.5])
    expect(() => S.deal(n, { edition: "relay" })).toThrow();
  for (const extra of [
    { short: true },
    { short: "true" },
    { dualRisk: true },
    { recipe: "custom" },
    { crossId: "original-all3" },
    { progress: 1 },
    { copies: {} },
  ])
    expect(() => S.deal(3, { edition: "relay", ...extra })).toThrow();
  expect(
    S.publicInfo!(S.deal(2, { edition: "relay", short: false })),
  ).toMatchObject({ short: true });
  const x = S.deal(2, { edition: "original", starter: 1 });
  expect(() => act(x, 1, "relay", { target: 0 })).toThrow();
  expect(info(x).relaySeat).toBeUndefined();
  expect(info(S.deal(2, { edition: "burglar" })).relaySeat).toBeUndefined();
});
test("only holder on own turn, no counter, no empty target or repeat", () => {
  let x = game([["plain"], ["block"], []]);
  expect(() => act(x, 0, "relay", { target: 1 })).toThrow();
  expect(() => act(x, 2, "relay", { target: 1 })).toThrow();
  d(x).relaySeat = 0;
  for (const target of [-1, 0, 1.2, 2, "1", 3])
    expect(() => act(x, 0, "relay", { target })).toThrow();
  x = act(x, 0, "relay", { target: 1 });
  expect(info(x)).toMatchObject({ relaySeat: 1, actionSeat: 0, prompt: null });
  expect(x.privateZones[0].cards).toEqual(["plain", "block"]);
  expect(() => act(x, 0, "relay", { target: 1 })).toThrow();
  expect(() => act(x, 0, "block", { index: 1 })).toThrow();
});
test("death of holder passes clockwise even if the active turn order goes backwards", () => {
  let x = game([["plain"], [], ["advance"], ["block"]], ["hazard"]);
  Object.assign(d(x), { direction: -1, relaySeat: 0, removed: [1] });
  x = act(x, 0, "draw");
  expect(info(x)).toMatchObject({ relaySeat: 2, actionSeat: 3 });
});
test("ordinary draw and gift do not spring a concealed splinter", () => {
  let x = game([["recover"], ["request"]], ["splinter", "hazard"]);
  x = act(x, 0, "draw");
  expect(info(x)).toMatchObject({ actionSeat: 1, prompt: null });
  x = play(x, 1, 0);
  x = act(x, 0, "give", { index: 1 });
  expect(x.privateZones[1].cards).toEqual(["splinter"]);
  expect(info(x).prompt).toBeNull();
});
for (const way of ["relay", "sample", "toll", "pair", "trio"])
  test(
    "forced take: " +
      way +
      " removes exactly one trap, never reinserts a hazard or consumes a turn",
    () => {
      let x = game([["recover"], ["splinter"], ["block"]]);
      d(x).credits = 2;
      d(x).pressure = true;
      if (way === "relay") {
        d(x).relaySeat = 0;
        x = act(x, 0, "relay", { target: 1 });
      } else if (way === "pair" || way === "trio") {
        const indices = way === "pair" ? [1, 2] : [1, 2, 3];
        x.privateZones[0].cards.push(...indices.map(() => "plain" as const));
        x = finish(
          act(x, 0, "combo", { indices, target: 1, requested: "splinter" }),
        );
      } else {
        x.privateZones[0].cards.unshift(way as Card);
        x = play(x);
        if (way === "sample") {
          x = act(x, 1, "offer", { indices: [0] });
          x = act(x, 0, "take", { index: 0 });
        } else x = act(x, 1, "allow");
      }
      expect(info(x)).toMatchObject({
        actionSeat: 0,
        prompt: "danger",
        credits: 2,
      });
      expect(x.privateZones[1].cards).toEqual([]);
      expect(() => act(x, 0, "draw")).toThrow();
      const dead = act(x, 0, "forfeit");
      expect(d(dead).out.at(-1)).toBe("splinter");
      expect(d(dead).removed).toEqual([0]);
      x = act(x, 0, "protect", { index: 0 });
      expect(info(x)).toMatchObject({
        actionSeat: 0,
        prompt: null,
        credits: 2,
      });
      expect(d(x).out.slice(-2)).toEqual(["recover", "splinter"]);
      expect(d(x).pile).toEqual(["plain", "hazard"]);
    },
  );
test("private offer cannot be inspected before counter window, indexed outside the offers, or replayed", () => {
  let x = game([["sample"], ["plain", "mix", "recover"], ["block"]]);
  x = act(x, 0, "play", { target: 1, index: 0 });
  expect(() => act(x, 1, "offer", { indices: [0, 1] })).toThrow();
  expect(S.ownInfo!(x, 0).samples).toBeUndefined();
  const counter = act(x, 2, "block", { index: 0 });
  expect(info(finish(counter)).prompt).toBeNull();
  x = finish(x);
  for (const indices of [[1], [0, 0], [3, 1], [2, -1], [0, 1.5]])
    expect(() => act(x, 1, "offer", { indices })).toThrow();
  const indices = [2, 1];
  x = act(x, 1, "offer", { indices });
  indices[0] = 0;
  expect(S.ownInfo!(x, 0).samples).toEqual(["recover", "mix"]);
  expect(JSON.stringify(info(x))).not.toMatch(/"samples"|"indices"|"owner"/);
  expect(S.ownInfo!(x, 1).samples).toBeUndefined();
  expect(S.ownInfo!(x, 2).samples).toBeUndefined();
  expect(() => act(x, 0, "take", { index: 2 })).toThrow();
  expect(() => act(x, 2, "take", { index: 0 })).toThrow();
  x = act(x, 0, "take", { index: 1 });
  expect(x.privateZones[1].cards).toEqual(["plain", "recover"]);
  expect(x.privateZones[0].cards).toEqual(["mix"]);
  expect(S.ownInfo!(x, 0).samples).toBeUndefined();
  expect(() => act(x, 0, "take", { index: 1 })).toThrow();
});
test("two distinct payment cards suppress their usual effects, while a single card cannot pay the toll", () => {
  let x = play(game([["toll"], ["splinter", "pressure", "recover"]]));
  expect(() => act(x, 1, "pay", { indices: [0, 0] })).toThrow();
  x = act(x, 1, "pay", { indices: [0, 1] });
  expect(x.privateZones[1].cards).toEqual(["recover"]);
  expect(info(x)).toMatchObject({ actionSeat: 0, credits: 1, prompt: null });
  const y = play(game([["toll"], ["plain"]]));
  expect(() => act(y, 1, "pay", { indices: [0, 1] })).toThrow();
  expect(act(y, 1, "allow").privateZones[0].cards).toEqual(["plain"]);
});
test("reverse pressure accounts for partially discharged debt; off-turn reorder cannot jump the round queue", () => {
  let x = play(
    game([["pressure"], ["backdraft"], ["now3"]], ["plain", "scan", "hazard"]),
  );
  expect(info(x)).toMatchObject({ actionSeat: 1, credits: 2 });
  x = act(x, 1, "draw");
  x = play(x, 1);
  expect(info(x)).toMatchObject({ actionSeat: 0, credits: 3, direction: -1 });
  x = play(x, 2);
  expect(info(x)).toMatchObject({
    prompt: "arrange",
    actionSeat: 2,
    credits: 3,
  });
  expect(x.privateZones[2].known).toEqual(["scan", "hazard"]);
  x = act(x, 2, "arrange", { order: [1, 0] });
  expect(info(x)).toMatchObject({ actionSeat: 0, prompt: null, credits: 3 });
  expect(d(x).pile).toEqual(["hazard", "scan"]);
});
test("round walks physical left, suspends for shield and resumes once, ignores discard effects, then consumes exactly one turn", () => {
  let x = game(
    [["round", "advance"], ["recover"], ["now3", "splinter"]],
    ["hazard", "scan", "hazard"],
  );
  Object.assign(d(x), { direction: -1, pressure: true, credits: 2 });
  x = play(x);
  expect(info(x)).toMatchObject({ prompt: "round", actionSeat: 1 });
  expect(() => act(x, 2, "play", { index: 0 })).toThrow();
  x = act(x, 1, "draw");
  x = act(x, 1, "protect", { index: 0 });
  expect(info(x).prompt).toBe("recover");
  x = act(x, 1, "insert", { depth: 1 });
  expect(info(x)).toMatchObject({ prompt: "round", actionSeat: 2 });
  expect(d(x).interruptions).toBeUndefined();
  x = act(x, 2, "shed", { index: 1 });
  expect(info(x)).toMatchObject({ prompt: "round", actionSeat: 0 });
  x = act(x, 0, "shed", { index: 0 });
  expect(info(x)).toMatchObject({ prompt: null, actionSeat: 0, credits: 1 });
  expect(d(x).pile).toEqual(["scan", "hazard", "hazard"]);
});
test("round resumes after an off-turn elimination; last actor dying neither advances twice nor skips winner", () => {
  let x = play(
    game(
      [["round"], [], [], ["block"]],
      ["hazard", "plain", "hazard", "hazard"],
    ),
  );
  x = act(x, 1, "draw");
  expect(info(x)).toMatchObject({ prompt: "round", actionSeat: 2 });
  x = act(x, 2, "draw");
  x = act(x, 3, "shed", { index: 0 });
  x = act(x, 0, "draw");
  expect(info(x)).toMatchObject({
    prompt: null,
    actionSeat: 2,
    removed: [1, 0],
  });
  const end = act(x, 2, "draw");
  expect(end.ranking).toEqual([3, 2, 0, 1]);
  const two = play(game([["round"], []], ["hazard"]));
  const done = act(two, 1, "draw");
  expect(done.ranking).toEqual([0, 1]);
  expect(d(done).pending).toBeNull();
});
