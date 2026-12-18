import { describe, expect, it } from "vitest";
import type { Score } from "../../../packages/shared/src/ca/types.ts";
import { settlementLedger } from "../src/ca/ca-settlement-ledger.ts";

const score: Score = {
  seatId: "cedar",
  wildlife: {bear:4, elk:3, salmon:2, hawk:5, fox:1},
  corridors: {mountain:4, forest:3, prairie:2, wetland:1, river:2},
  majorities: {mountain:2, forest:0, prairie:1, wetland:0, river:0},
  nature: 2,
  total: 32,
};

describe("Cascadia settlement field book", () => {
  it("uses the server's existing subtotals and doesn't add a landmark line in a base game", () => {
    const ledger = settlementLedger(score, false);
    expect(ledger.cells.map(c => [c.key, c.value])).toEqual([["wildlife", 15], ["habitat", 15], ["nature", 2]]);
    expect([ledger.physical, ledger.majority, ledger.virtual, ledger.difference]).toEqual([12, 3, 0, 0]);
  });

  it("counts virtual corridor credit inside the habitat line exactly once", () => {
    const ledger = settlementLedger({
      ...score,
      corridorBonuses: {mountain:2, forest:0, prairie:0, wetland:0, river:0},
      landmarks: [
        { cardId: "mountain-i", habitat: "mountain", points: 0, corridorBonus: {habitat:"mountain",points:2} },
        { cardId: "forest-a", habitat: "forest", points: 4 },
      ],
      total: 38,
    }, true);
    expect(ledger.cells.map(c => [c.key, c.value])).toEqual([
      ["wildlife", 15], ["habitat", 17], ["nature", 2], ["landmarks", 4],
    ]);
    expect([ledger.physical, ledger.majority, ledger.virtual, ledger.difference]).toEqual([12, 3, 2, 0]);
  });

  it("doesn't fabricate an explanation for a legacy remainder", () => {
    expect(settlementLedger({ ...score, total: 29 }, true).difference).toBe(-3);
  });
});
