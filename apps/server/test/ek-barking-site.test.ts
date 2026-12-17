import { expect, test } from "vitest";
import {
  createThreshold,
  barkingConfig,
  type Card,
} from "../../../packages/threshold/src/engine.ts";

const r = createThreshold({ ...barkingConfig, rng: (n) => n - 1 });
function table(
  hands: Card[][],
  pile: Card[] = ["scan", "cat4", "hazard", "mix"],
) {
  let s = r.deal(hands.length, { edition: "barking", starter: 0 });
  s.privateZones = hands.map((cards) => ({ cards, known: [] }));
  const d = s.internal as { pile: Card[]; stash: Card[] };
  d.pile = pile;
  d.stash = ["scan", "mix", "cat3", "cat1", "cat2", "recover"];
  return {
    act: (i: number, op: string, args: object = {}) => {
      s = r.apply(s, i, { op, ...args });
    },
    pub: () => r.publicInfo!(s),
    own: (i: number) => r.ownInfo!(s, i),
    snapshot: () => s,
  };
}
test("protecting the 2023 Bark threat doesn't reinsert anything, and both paid cats are discarded only after the actor's turn", () => {
  const t = table([
    ["bark", "bark", "mix"],
    ["recover", "block"],
  ]);
  t.act(0, "bark", { index: 0, target: 1 });
  expect(t.pub()).toMatchObject({
    threat: "bark",
    prompt: "danger",
    actionSeat: 1,
    remaining: 4,
  });
  expect(() => t.act(1, "block", { index: 1 })).toThrow();
  t.act(1, "protect", { index: 0 });
  expect(t.pub()).toMatchObject({ prompt: null, actionSeat: 0, remaining: 4 });
  const out = () => (t.snapshot().internal as { out: Card[] }).out;
  expect(out()).toEqual(["recover"]);
  t.act(0, "draw");
  expect(out()).toEqual(["recover", "bark", "bark"]);
  expect(t.pub()).toMatchObject({ remaining: 3, actionSeat: 1 });
});
test("off-turn NOW rearranges without taking the current turn; ordered sharing goes only to the next player", () => {
  const t = table([["share3"], ["now3"], ["cat2"]]);
  t.act(1, "play", { index: 0 });
  t.act(2, "pass");
  t.act(0, "pass");
  expect(t.pub()).toMatchObject({
    prompt: "arrange",
    actionSeat: 1,
    remaining: 4,
  });
  t.act(1, "arrange", { order: [1, 0, 2] });
  expect(t.snapshot().turn).toBe(0);
  expect(t.own(0).known).toEqual([]);
  expect(t.own(2).known).toEqual([]);
  t.act(0, "play", { index: 0 });
  t.act(1, "pass");
  t.act(2, "pass");
  t.act(0, "arrange", { order: [2, 0, 1] });
  expect(t.own(1).known).toEqual(["hazard", "cat4", "scan"]);
  expect(t.own(2).known).toEqual([]);
  expect(t.pub()).not.toHaveProperty("known");
});
test("potluck publicly specifies only the current contributor; unread cards are stacked in table order", () => {
  const t = table([["potluck", "cat1"], ["cat2"], ["cat3"]]);
  t.act(0, "play", { index: 0 });
  t.act(1, "pass");
  t.act(2, "pass");
  expect(t.pub()).toMatchObject({
    prompt: "garbage",
    contribution: "potluck",
    actionSeat: 0,
  });
  t.act(0, "contribute", { index: 0 });
  expect(t.pub()).toMatchObject({ actionSeat: 1 });
  t.act(1, "contribute", { index: 0 });
  expect(t.pub()).toMatchObject({ actionSeat: 2 });
  t.act(2, "contribute", { index: 0 });
  expect((t.snapshot().internal as { pile: Card[] }).pile.slice(0, 3)).toEqual([
    "cat3",
    "cat2",
    "cat1",
  ]);
  expect(t.pub()).not.toHaveProperty("pile");
});
