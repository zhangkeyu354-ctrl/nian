import { describe, expect, it } from "vitest";
import {
  createThreshold,
  recipeConfig,
  selectedEditionRules,
  type Card,
} from "../src/engine.ts";
import {
  recipeMenu,
  recipePhysical,
  recipeSheet,
  siteRecipesForSeats,
  siteRecipeSave,
  siteRecipeStock,
} from "../src/site-recipes.ts";

const rules = selectedEditionRules();
const choices = [2, 3, 4, 5].flatMap((players) =>
  siteRecipesForSeats(players).map((id) => ({ id, players })),
);

it("the four RFD cat identities and every printed quantity sum to 121", () => {
  expect(Object.values(recipePhysical).reduce((a, b) => a + b, 0)).toBe(121);
  expect(recipePhysical).toMatchObject({
    super: 2,
    targeted: 4,
    arrange: 3,
    scan5: 3,
    garbage: 2,
    bottom: 3,
  });
  expect(siteRecipesForSeats(1)).toEqual([]);
  expect(siteRecipesForSeats(6)).toEqual([]);
  expect(new Set(choices.map((x) => x.id))).toEqual(
    new Set(Object.keys(recipeMenu)),
  );
});

describe("does not silently merge distinct physical/digital cases", () => {
  it("unattainable web Attack rows and custom recipes never enter the menu", () => {
    expect(recipeSheet("attack-of-the-attacks", 3)?.copies.super).toBe(4);
    expect(recipeSheet("attack-of-the-attacks", 5)?.copies.targeted).toBe(6);
    for (const n of [2, 3, 4, 5]) {
      expect(siteRecipeStock("attack-of-the-attacks", n)).toBeUndefined();
      expect(siteRecipeStock("custom", n)).toBeUndefined();
    }
    for (const n of [2, 3, 4]) {
      expect(siteRecipeStock("attack-2-to-4-printable", n)).toMatchObject({
        start: 7,
        protection: 1,
        hazards: n - 1,
        copies: { pressure: 6, targeted: 4, super: 2, recover: n + 1 },
      });
    }
    expect(siteRecipeStock("attack-2-to-4-printable", 5)).toBeUndefined();
  });

  it("Black Hole, Power Play, Sharing duo recipes have different composition", () => {
    expect(siteRecipeStock("black-hole", 2)).toBeUndefined();
    expect(siteRecipeStock("black-hole", 5)).toMatchObject({
      start: 7,
      protection: 0,
      hazards: 0,
      implodes: 4,
      copies: { share3: 4, reverse: 4 },
    });
    expect(siteRecipeStock("black-hole-duo-printable", 2)).toMatchObject({
      start: 7,
      protection: 0,
      hazards: 0,
      implodes: 1,
      copies: { advance: 3, wild: 4 },
    });
    expect(siteRecipeStock("black-hole-duo-printable", 3)).toBeUndefined();
    expect(siteRecipeStock("power-play", 2)).toBeUndefined();
    expect(siteRecipeStock("power-play-duo-printable", 2)).toMatchObject({
      start: 7,
      protection: 1,
      implodes: 1,
      hazards: 1,
      copies: { recover: 4, garbage: 1, scan5: 1 },
    });
    expect(siteRecipeStock("sharing-is-caring", 2)).toBeUndefined();
    expect(siteRecipeStock("sharing-duo-printable", 2)).toMatchObject({
      start: 7,
      protection: 1,
      hazards: 1,
      copies: { recover: 3, bark: 2, share3: 2 },
    });
  });

  it("five-person physical Sticky Fingers has five additional cards and its web release has seven", () => {
    const paper = siteRecipeStock("sticky-five-paper", 5)!;
    const web = siteRecipeStock("sticky-fingers", 5)!;
    expect(paper.start).toBe(5);
    expect(web.start).toBe(7);
    expect(paper.copies).toEqual(web.copies);
    expect(siteRecipeStock("sticky-five-paper", 4)).toBeUndefined();
    expect(siteRecipeStock("nope-sauce", 5)).toMatchObject({
      start: 7,
      protection: 1,
      hazards: 4,
      copies: { recover: 5 },
    });
  });
});

it.each(choices)(
  "physical and initial privacy for $id / $players seats",
  ({ id, players }) => {
    const p = siteRecipeStock(id, players)!;
    expect(p).toBeDefined();
    const s = rules.deal(players, { edition: "recipe", recipe: id });
    const stock = s.internal as { pile: Card[]; recipe: unknown };
    const all = [...stock.pile, ...s.privateZones.flatMap((h) => h.cards)];
    expect(stock.pile.filter((c) => c === "hazard")).toHaveLength(p.hazards);
    expect(stock.pile.filter((c) => c === "implodeDown")).toHaveLength(
      p.implodes,
    );
    expect(
      Object.entries(p.copies).every(
        ([k, v]) => all.filter((c) => c === k).length === v,
      ),
    ).toBe(true);
    expect(
      s.privateZones.every(
        (h) =>
          h.known.length === 0 &&
          h.cards.length === p.start + p.protection &&
          h.cards.slice(0, p.protection).every((c) => c === "recover") &&
          !h.cards.some((c) => c === "hazard" || c === "implodeDown"),
      ),
    ).toBe(true);
    expect(rules.publicInfo!(s)).toMatchObject({
      edition: "recipe",
      recipe: id,
    });
    expect(rules.publicInfo!(s)).not.toHaveProperty("pile");
    expect(siteRecipeSave(stock.recipe, players)).toBe(true);
    expect(
      siteRecipeSave(
        { id, profile: { ...p, protection: p.protection + 1 } },
        players,
      ),
    ).toBe(false);
    expect(
      siteRecipeSave(
        { id, profile: { ...p, copies: { ...p.copies, god: 1 } } },
        players,
      ),
    ).toBe(false);
  },
);

it("a printable Attack exposes the number of moved normal threats, not the remaining deck order", () => {
  const r = createThreshold({
    ...recipeConfig(3, "attack-2-to-4-printable"),
    rng: (n) => n - 1,
  });
  let s = r.deal(3);
  (s.internal as { pile: Card[] }).pile = [
    "hazard",
    "implodeUp",
    "scan",
    "hazard",
    "cat1",
  ];
  s.privateZones[0].cards = ["wipe", "block"];
  s = r.apply(s, 0, { op: "play", index: 0 });
  expect(r.canAct!(s, 0, { op: "block", index: 0 })).toBe(false);
  s = r.apply(s, 1, { op: "pass" });
  s = r.apply(s, 2, { op: "pass" });
  expect((s.internal as { pile: Card[] }).pile).toEqual([
    "hazard",
    "hazard",
    "implodeUp",
    "scan",
    "cat1",
  ]);
  expect(r.publicInfo!(s)).toMatchObject({
    event: "公开移到牌顶的普通炸弹猫：2 张",
    actionSeat: 1,
  });
  expect(r.publicInfo!(s)).not.toHaveProperty("pile");
});
