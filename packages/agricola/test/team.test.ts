import { expect, it } from "vitest";
import { AgTable } from "../src/table.ts";
import { teamScore } from "../src/team.ts";
import type { Goods } from "../engine/index.mjs";

const start = (more: object = {}) => {
  const t = AgTable.start(5, { playerCount: 4, enableTeamPlay: true, ...more }, true), me = (i: number) => t.core.state.players[i];
  const give = (i: number, x: Goods) => Object.assign(me(i).resources, { wood: 0, clay: 0, reed: 0, stone: 0, food: 0, grain: 0, vegetable: 0 }, x);
  const ask = () => t.view(t.waiting()[0]).interaction, end = (i: number) => t.act(i, { t: "choice", value: "confirm" });
  return { t, me, give, ask, end };
};

it("犁田可以犁在队友的农场上", () => {
  const { t, me, ask } = start(); t.act(0, { t: "space", id: "farmland" });
  expect(ask().request!.partner!.playerId).toBe(me(2).id);
  t.act(0, { t: "select", payload: { partner: true, tile: { row: 0, col: 4 } } });
  expect([me(0).fields.length, me(2).fields.length]).toEqual([0, 1]);
});

it("替队友建房每间 6 木材 3 芦苇，建畜栏每个 3 木材", () => {
  const { t, me, give, ask } = start(); give(0, { wood: 13, reed: 6 });
  t.act(0, { t: "space", id: "farm-expansion" }); t.act(0, { t: "choice", value: ask().request!.options!.find(o => o.labelKey.includes("construct"))!.value });
  expect(ask().request!.partner!.prices).toEqual([{ wood: 6, reed: 3 }, { wood: 12, reed: 6 }]);
  t.act(0, { t: "select", payload: { partner: true, rooms: [{ row: 0, col: 0 }] } });
  expect(me(2).rooms).toBe(3); expect([me(0).rooms, me(0).resources.wood, me(0).resources.reed]).toEqual([2, 7, 3]);
  t.act(0, { t: "choice", value: ask().request!.options!.find(o => o.labelKey.includes("stables"))!.value });
  t.act(0, { t: "select", payload: { partner: true, stables: [{ row: 0, col: 4 }, { row: 1, col: 4 }] } });
  expect(me(2).stableTiles).toHaveLength(2); expect(me(0).resources.wood).toBe(1);
});

it("替队友围栏用队友的围栏，每 3 段多付 1 木材", () => {
  const { t, me, give, ask } = start(); give(0, { wood: 6 });
  t.core.state.round = 14; t.act(0, { t: "space", id: "fencing" });
  const edges = ["H-0-4", "H-1-4", "V-0-4", "V-0-5"];
  expect(t.quote(0, ask().requestKey!, edges, true)).toMatchObject({ woodCost: 6, valid: true, affordable: true });
  t.act(0, { t: "select", payload: { partner: true, edges } });
  expect(me(2).pastures).toHaveLength(1); expect(me(0).fenceSegments).toHaveLength(0); expect(me(0).resources.wood).toBe(0);
});

it("队友打出的减费牌，自己盖房也算；替队友盖也算", () => {
  const { t, me, give, ask } = start(); me(2).occupationPlayed.push("B126_Carpenter"); give(0, { wood: 6, reed: 4 });
  t.act(0, { t: "space", id: "farm-expansion" }); t.act(0, { t: "choice", value: ask().request!.options!.find(o => o.labelKey.includes("construct"))!.value });
  expect(ask().request!.farm).toMatchObject({ farmType: "room", maxSelections: 13 }); expect(ask().request!.partner!.prices).toEqual([{ wood: 3, reed: 2 }, { wood: 6, reed: 4 }]);
  t.act(0, { t: "select", payload: { partner: true, rooms: [{ row: 0, col: 0 }] } });
  for (let n = 0; n < 3 && me(0).resources.wood === 6; n++) t.act(0, { t: "choice", value: ask().request!.options![0].value });
  expect([me(0).resources.wood, me(0).resources.reed, me(2).rooms]).toEqual([3, 2, 3]);
});

it("集市：动到的每种货物付 1 个，两边随便搬", () => {
  const { t, me, give, ask } = start(); give(0, { wood: 5, food: 0 }); give(2, { food: 4, clay: 2 });
  t.act(0, { t: "space", id: "team-market" }); expect(ask().request!.team!.playerId).toBe(me(2).id);
  expect(() => t.act(0, { t: "choice", value: "confirm", payload: { give: { wood: 5 } } })).toThrow();
  t.act(0, { t: "choice", value: "confirm", payload: { give: { wood: 4 }, take: { food: 3 } } });
  expect([me(0).resources.wood, me(0).resources.food, me(2).resources.wood, me(2).resources.food]).toEqual([0, 2, 4, 1]);
});

it("送牲口给队友，队友有地方就住下", () => {
  const { t, me } = start(); me(0).resources.sheep = 2;
  t.act(0, { t: "space", id: "team-market" }); t.act(0, { t: "choice", value: "confirm", payload: { give: { sheep: 1 } } });
  expect([me(0).resources.sheep, me(2).resources.sheep]).toEqual([0, 1]);
});

it("每一项取两人里低的，加起来是队分", () => {
  const s = (a: number, b: number) => ({ playerId: "", playerName: "", total: a + b, categories: [{ key: "fields", total: a }, { key: "beggings", total: b }] });
  expect(teamScore(s(4, -3), s(2, 0)).total).toBe(-1);
});

it("四个电脑两人一队能打完，中途存盘再读回来不丢", () => {
  let { t } = start({ enableFarmersOfTheMoor: true, enableThroughTheSeasons: true });
  for (let n = 0; n < 6000 && !t.over; n++) { const w = t.waiting()[0]; expect(t.auto(w, true)).toBeTruthy(); if (n === 200) t = AgTable.load(JSON.parse(JSON.stringify(t.save()))); }
  expect(t.over).toBe(true); const { totals } = t.totals(); expect(totals[0]).toBe(totals[2]); expect(totals[1]).toBe(totals[3]);
}, 90_000);
