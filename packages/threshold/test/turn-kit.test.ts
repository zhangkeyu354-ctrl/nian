import { test, expect } from "vitest";
import {
  selectedEditionRules,
  turnKitConfig,
  type Card,
} from "../src/engine.ts";
type Variant = "partyCall" | "partyBend";
const rules = selectedEditionRules();
const modes: Variant[] = ["partyCall", "partyBend"];
for (const edition of modes) {
  test.each([2, 3, 4, 5, 6, 7, 8, 9, 10])(
    edition + " / %i: an isolated action palette and a neutral opening",
    (n) => {
      const x = rules.deal(n, { edition, starter: n - 1 });
      const b = edition === "partyBend";
      const actions =
        n <= 3
          ? [3, 1, 0]
          : n <= 7
            ? b
              ? [5, 1, 4]
              : [5, 2, 0]
            : b
              ? [8, 2, 4]
              : [8, 3, 0];
      const { pile, sidelined } = x.internal as {
        pile: Card[];
        sidelined: Card[];
      };
      const stock = [...pile, ...x.privateZones.flatMap((h) => h.cards)];
      const count = (id: Card) => stock.filter((k) => k === id).length;
      expect(x.turn).toBe(n - 1);
      expect([count("targeted"), count("targeted3"), count("reverse")]).toEqual(
        actions,
      );
      expect(count("pressure")).toBe(0);
      expect(count("recover")).toBe(n + 2);
      expect(count("hazard")).toBe(n - 1);
      expect(count("plain")).toBe(n <= 3 ? 5 : n <= 7 ? 10 : 15);
      expect(sidelined).toEqual([]);
      expect(pile).toHaveLength(
        (n <= 3 ? 33 : n <= 7 ? (b ? 68 : 65) : b ? 101 : 98) + 1 - 2 * n,
      );
      for (const h of x.privateZones) {
        expect(h.cards).toHaveLength(4);
        expect(h.cards[0]).toBe("recover");
        expect(h.cards).not.toContain("hazard");
      }
      const restored = JSON.parse(JSON.stringify(x));
      expect(rules.publicInfo!(restored)).toEqual(rules.publicInfo!(x));
      expect(rules.publicInfo!(x)).toMatchObject({
        edition,
        short: false,
        credits: 1,
        direction: 1,
        discard: null,
      });
      const publicInfo = rules.publicInfo!(x) as { titles: Card[] };
      expect(publicInfo.titles.sort()).toEqual(
        [...new Set(stock.filter((k) => k !== "hazard"))].sort(),
      );
      expect(JSON.stringify(publicInfo)).not.toMatch(
        /"(pile|sidelined|cards|privateZones|internal|out|reclaimChoices)":/,
      );
      expect(turnKitConfig(edition, n)).toMatchObject({
        edition,
        startCards: 3,
        minSeats: n,
        maxSeats: n,
      });
    },
  );
  test(
    edition +
      ": no remote deck overrides, seat overflows or cross-mode substitutions",
    () => {
      for (const n of [-1, 0, 1, 2.5, 11, NaN, Infinity])
        expect(() => rules.deal(n, { edition })).toThrow();
      for (const options of [
        { copies: {} },
        { editionAlias: "party122Slap" },
        { short: true },
        { dualRisk: true },
        { starter: 4 },
        { starter: -1 },
        { recipe: {} },
        { crossId: "original-all3" },
      ])
        expect(() => rules.deal(4, { edition, ...options })).toThrow();
      const other = rules.deal(3, { edition });
      (other.internal as { edition: string }).edition = "party122Slap";
      expect(() => rules.publicInfo!(other)).toThrow(/CHECK_REQUIRED/);
    },
  );
}
// Use only action fragments here. Inventory conservation is checked separately
// against the real deal above and against a full offline browser fixture.
function fixture(edition: Variant, hands: Card[][]) {
  let x = rules.deal(hands.length, { edition });
  x.privateZones = hands.map((cards) => ({ cards, known: [] }));
  const act = (i: number, op: string, more: Record<string, unknown> = {}) => {
    x = rules.apply(JSON.parse(JSON.stringify(x)), i, { op, ...more });
  };
  const info = () =>
    rules.publicInfo!(x) as {
      prompt: string | null;
      actionSeat: number;
      credits: number;
      direction: number;
    };
  const pass = () => {
    let count = 0;
    while (info().prompt === "response") {
      if (++count > hands.length) throw Error("unbounded response");
      act(info().actionSeat, "pass");
    }
  };
  return { act, pass, info, own: (i: number) => rules.ownInfo!(x, i) };
}
for (const edition of modes) {
  test(
    edition +
      ": response restart, one turn spent, then only unpaid turns follow the next target",
    () => {
      const { act, info, pass, own } = fixture(edition, [
        ["targeted3"],
        ["block"],
        [edition === "partyBend" ? "reverse" : "advance", "targeted"],
        ["block"],
      ]);
      for (const target of [undefined, 0, 4, -1, "1", 2.5]) {
        expect(() => act(0, "play", { index: 0, target })).toThrow();
        expect(own(0).cards).toEqual(["targeted3"]);
      }
      act(0, "play", { index: 0, target: 2 });
      act(1, "block", { index: 0 });
      expect(info()).toMatchObject({
        actionSeat: 2,
        reply: { actor: 0, kind: "targeted3", target: 2, blocked: true },
      });
      act(3, "block", { index: 0 });
      expect(info()).toMatchObject({
        actionSeat: 0,
        reply: { blocked: false },
      });
      pass();
      expect(info()).toMatchObject({ actionSeat: 2, credits: 3, direction: 1 });
      act(2, "play", { index: 0 });
      pass();
      expect(info()).toMatchObject({
        actionSeat: 2,
        credits: 2,
        direction: edition === "partyBend" ? -1 : 1,
      });
      act(2, "play", { index: 0, target: 1 });
      pass();
      expect(info()).toMatchObject({ actionSeat: 1, credits: 4 });
    },
  );
  test(
    edition +
      ": five distinct public costs have a private return only after replies close",
    () => {
      const { act, info, pass, own } = fixture(edition, [
        ["targeted", "targeted3", "scan", "advance", "plain"],
        ["block"],
        [],
        [],
      ]);
      act(0, "combo", { indices: [0, 1, 2, 3, 4] });
      expect(own(0).reclaimChoices).toBeUndefined();
      expect(() => act(0, "reclaim", { requested: "targeted3" })).toThrow();
      pass();
      expect(info()).toMatchObject({
        prompt: "reclaim",
        actionSeat: 0,
        discard: null,
      });
      expect(own(0).reclaimChoices).toContain("targeted3");
      for (const i of [1, 2, 3]) expect(own(i).reclaimChoices).toBeUndefined();
      expect(() => act(2, "reclaim", { requested: "targeted3" })).toThrow();
      act(0, "reclaim", { requested: "targeted3" });
      expect(own(0).cards).toEqual(["targeted3"]);
      expect(info()).toMatchObject({
        prompt: null,
        actionSeat: 0,
        discard: null,
      });
    },
  );
}
