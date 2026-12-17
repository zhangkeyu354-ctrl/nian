import { expect, test } from "vitest";
import { PrivateTable } from "../src/private-table.ts";
import {
  createThreshold,
  streakingConfig,
  type Card,
} from "../../../packages/threshold/src/engine.ts";

const rules = createThreshold({ ...streakingConfig, rng: (n) => n - 1 });
function fixture(
  cards: { cards: Card[]; blind?: boolean; marked?: number[] }[],
  start = 0,
  pile: Card[] = ["scan", "hazard", "hazard"],
) {
  const dealt = rules.deal(cards.length, { starter: start });
  dealt.privateZones = cards.map((h) => ({ ...h, known: [] }));
  (dealt.internal as { pile: Card[] }).pile = pile;
  const seats = cards.map((_, i) => ({
    id: "ek-verify-" + i,
    name: "规则测试" + i,
    token: "fixture-ek-" + i,
  }));
  const r = new PrivateTable(
    "STR2",
    false,
    { min: 2, max: 5 },
    rules,
    () => {},
    {
      ...dealt,
      code: "STR2",
      party: false,
      phase: "playing",
      seats,
      hostId: seats[0].id,
      version: 1,
      match: 1,
    },
  );
  seats.forEach((a) => r.connect(a.token));
  const act = (i: number, op: string, args: object = {}) =>
    r.dispatch(seats[i].token, r.version, {
      type: "ACT",
      input: { op, ...args },
    });
  const view = (i?: number) =>
    r.view(i === undefined ? undefined : seats[i].token);
  return { act, view };
}

test("a blind marked player does not receive the name; both another seat and the observer read the public face", () => {
  const { act, view } = fixture([
    { cards: ["mark", "blind"] },
    { cards: ["request", "recover"] },
    { cards: ["mix"] },
  ]);
  act(0, "play", { index: 0, target: 1 });
  act(1, "pass");
  act(2, "pass");
  expect(view(1).info).toMatchObject({ marked: [[], ["recover"], []] });
  act(0, "play", { index: 0, target: 1 });
  act(1, "pass");
  act(2, "pass");
  expect(view(0).info).toMatchObject({ marked: [[], ["recover"], []] });
  expect(view(2).info).toMatchObject({ marked: [[], ["recover"], []] });
  expect(view().info).toMatchObject({ marked: [[], ["recover"], []] });
  expect(view(1).info).toMatchObject({ marked: [[], ["hidden"], []] });
  expect(view(1).privateZone).toMatchObject({
    cards: ["hidden", "hidden"],
    marked: [1],
  });
  expect(view().privateZone).toBeNull();
});

test("a revealed blind Favor chooses its real target before response and only the recipient sees the received card", () => {
  const { act, view } = fixture([
    { cards: ["request", "recover"], blind: true, marked: [1] },
    { cards: ["cat1"] },
    { cards: ["cat2", "cat3"] },
  ]);
  act(0, "play", { index: 0 });
  expect(view().info).toMatchObject({
    prompt: "blindTarget",
    actionSeat: 0,
    discard: "request",
  });
  expect(() => act(1, "chooseBlindTarget", { target: 2 })).toThrow();
  expect(() => act(0, "chooseBlindTarget", { target: 0 })).toThrow();
  act(0, "chooseBlindTarget", { target: 2 });
  act(1, "pass");
  act(2, "pass");
  expect(view().info).toMatchObject({ prompt: "give", actionSeat: 2 });
  act(2, "give", { index: 1 });
  expect(view(0).privateZone).toMatchObject({
    cards: ["hidden", "hidden"],
    seenBlind: { kind: "favor", card: "cat3" },
  });
  expect(view(1).privateZone).not.toHaveProperty("seenBlind");
  expect(view().info).not.toHaveProperty("seenBlind");
  expect(view(2).privateZone?.cards).toEqual(["cat2"]);
  act(0, "draw");
  expect(view(0).privateZone?.cards).toEqual(["recover", "cat3", "scan"]);
  expect(view().turn).toBe(1);
});

test("a blind contributor receives a private view of that one card, not the other hand or resulting deck", () => {
  const { act, view } = fixture([
    { cards: ["garbage", "mix"] },
    { cards: ["cat2", "recover"], blind: true },
    { cards: ["cat3", "cat4"] },
  ]);
  act(0, "play", { index: 0 });
  act(1, "pass");
  act(2, "pass");
  act(0, "contribute", { index: 0 });
  act(1, "contribute", { index: 0 });
  expect(view(1).privateZone).toMatchObject({
    cards: ["hidden"],
    seenBlind: { kind: "contribution", card: "cat2" },
  });
  expect(view(0).privateZone).not.toHaveProperty("seenBlind");
  expect(view(2).privateZone).not.toHaveProperty("seenBlind");
  expect(view().info).not.toHaveProperty("seenBlind");
  act(2, "contribute", { index: 1 });
  expect(view().info).toMatchObject({ prompt: null, remaining: 6 });
});
