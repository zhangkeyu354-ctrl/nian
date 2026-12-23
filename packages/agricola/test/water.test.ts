import { expect, it } from "vitest";
import type { Goods } from "../engine/index.mjs";
import { AgTable } from "../src/table.ts";

const start = (n = 2, seed = 5) => {
  const t = AgTable.start(seed, { playerCount: n, enableIrrigation: true }, true), me = (i: number) => t.core.state.players[i];
  const give = (i: number, x: Goods) => Object.assign(me(i).resources, { wood: 0, clay: 0, reed: 0, stone: 0, food: 0, grain: 0, vegetable: 0, fruit: 0, cider: 0 }, x);
  const ask = () => t.view(t.waiting()[0]).interaction, water = () => ask().request!.water!, yes = (i: number, payload: Record<string, unknown> = {}) => t.act(i, { t: "choice", value: "confirm", payload });
  const go = (i: number, id: string) => t.act(i, { t: "space", id }), choose = (i: number, part: string) => { const o = ask().request!.options!.find(x => (x.value + x.labelKey).includes(part)); if (!o) throw Error(JSON.stringify(ask().request)); return t.act(i, { t: "choice", value: o.value }); };
  return { t, me, give, ask, water, yes, go, choose };
};

it("开局多一瓶苹果酒，抽 4 座磨坊，多出灌溉的格子", () => {
  const { t, me } = start(), s = t.core.state;
  expect(me(0).resources.cider).toBe(1); expect(s.water!.mills).toHaveLength(4); expect(s.availableMajorImprovements).toHaveLength(16);
  const ids = s.actionSpaces.map(x => x.id); for (const id of ["side-job", "water-irrigation", "water-seeds", "water-fruit"]) expect(ids).toContain(id); expect(ids).not.toContain("water-trench");
  expect(me(0).minorHand).toHaveLength(0); expect(s.actionSpaces.find(x => x.id === "meeting-place")!.resources.food).toBe(1);
});

it("水渠每段 1 木材，要接着河或已有的水渠挖，还送 1 黏土", () => {
  const { me, give, go, water, yes } = start(); give(0, { wood: 2 }); go(0, "water-irrigation");
  expect(water()).toMatchObject({ kind: "canal", min: 1, max: 2, free: false });
  expect(() => yes(0, { edges: ["H-1-2"] })).toThrow(); expect(() => yes(0, { edges: ["H-1-4", "H-1-3", "H-1-2"] })).toThrow();
  yes(0, { edges: ["H-1-4", "H-1-3"] });
  expect(me(0).water!.canals).toEqual(["H-1-4", "H-1-3"]); expect([me(0).resources.wood, me(0).resources.clay]).toEqual([0, 1]);
});

it("水渠不能从房子中间过", () => {
  const { give, go, water } = start(); give(0, { wood: 3 }); go(0, "water-irrigation");
  const q = water(); if (q.kind !== "canal") throw Error(); expect(q.edges).not.toContain("H-2-0"); expect(q.edges).toContain("V-2-1");
});

it("没有水的田种不了；播种时每条水放 1 食物", () => {
  const { t, me, give, go, ask } = start(); give(0, { grain: 3 });
  me(0).fields.push({ row: 0, col: 1, stacks: [] }, { row: 0, col: 4, stacks: [] }); me(0).water!.canals.push("H-1-4");
  t.core.state.round = 14; go(0, "grain-utilization");
  if (!ask().request?.farm) t.act(0, { t: "choice", value: ask().request!.options!.find(o => o.labelKey.includes("sow"))!.value });
  const f = ask().request!.farm!; if (f.farmType !== "sow") throw Error(); expect(f.selectableFields.map(x => x.tile)).toEqual([{ row: 0, col: 4 }]);
  t.act(0, { t: "select", payload: { crops: [{ row: 0, col: 4, crop: "grain" }] } });
  expect(me(0).water!.food["0-4"]).toBe(2);
});

it("果树：第一棵随便种，后面的要挨着；没有灶不能酿酒", () => {
  const { me, give, go, water, yes } = start(); give(0, { fruit: 3 }); go(0, "water-fruit");
  expect(water()).toMatchObject({ kind: "fruit", fruit: 3, cider: false });
  expect(() => yes(0, { trees: [{ row: 0, col: 4 }, { row: 2, col: 4 }] })).toThrow(); expect(() => yes(0, { cider: 1 })).toThrow();
  yes(0, { trees: [{ row: 0, col: 4 }, { row: 1, col: 4 }] });
  expect(me(0).water!.trees).toEqual({ "0-4": 1, "1-4": 1 }); expect(me(0).resources.fruit).toBe(1);
});

it("有灶就能把水果酿成酒", () => {
  const { me, give, go, yes } = start(); give(0, { fruit: 3 }); me(0).improvements.push("Major_Fireplace1"); go(0, "water-fruit"); yes(0, { cider: 2 });
  expect([me(0).resources.fruit, me(0).resources.cider]).toEqual([1, 2]);
});

it("花苹果酒能去有人的格子，先按印着的数量补货", () => {
  const { t, me, give, go, yes } = start(); give(0, {}); give(1, { cider: 1 }); go(0, "forest"); yes(0);
  expect(me(0).resources.wood).toBe(3); expect(t.view(1).open).toContain("forest");
  go(1, "forest"); expect([me(1).resources.wood, me(1).resources.cider]).toEqual([3, 0]);
});

it("会面处和添丁不能靠苹果酒挤进去", () => {
  const { t, give, go, yes } = start(); give(1, { cider: 1 }); go(0, "meeting-place"); yes(0); expect(t.view(1).open).not.toContain("meeting-place");
});

it("收获时果树长一截，长过头结 1 水果；磨坊上的东西收下，水渠当场能挖", () => {
  const { t, me } = start(2, 3); t.core.state.round = 4;
  Object.assign(me(0).water!, { canals: ["H-1-4", "V-0-4"], trees: { "0-4": 2, "0-3": 1 }, mills: { "1-4": { id: "Major_Mill_Brine", goods: { food: 2, canal: 1 } } } });
  me(0).farmTerrain = [{ row: 0, col: 4, kind: "tree" }, { row: 0, col: 3, kind: "tree" }, { row: 1, col: 4, kind: "mill" }]; t.core.state.water!.mills[0] = { id: "Major_Mill_Brine", owner: me(0).id };
  let asked = false, guard = 0;
  while (t.core.state.round === 4 && guard++ < 200) { const w = t.waiting()[0], q = t.view(w).interaction.request?.water; if (q?.kind === "canal" && q.min === 1 && q.free) { asked = true; expect(me(0).water!.trees["0-4"]).toBe(4); expect(me(0).water!.trees["0-3"]).toBe(2); expect(me(0).resources.fruit).toBeGreaterThan(0); } t.auto(w, true); }
  expect(asked).toBe(true); expect(me(0).water!.canals.length).toBeGreaterThan(2);
});

it("退回去，酒和货都还原", () => {
  const { t, me, give, go, yes } = start(); give(0, {}); give(1, { cider: 1 }); go(0, "forest"); yes(0); go(1, "forest"); t.act(1, { t: "undo", whole: true });
  expect([me(1).resources.wood, me(1).resources.cider]).toEqual([0, 1]); expect(t.core.state.actionSpaces.find(x => x.id === "forest")!.resources.wood ?? 0).toBe(0);
  expect(t.view(1).open).toContain("forest");
});

it("磨坊：放在有水的空地，原来的格子变样，别人去了就有奖励", () => {
  const { t, me, give, go, yes, water } = start(2, 1), s = t.core.state; s.water!.mills = [{ id: "Major_Mill_Brine", owner: null }]; (s.availableMajorImprovements as string[]).push("Major_Mill_Brine");
  give(0, { wood: 5, reed: 5, clay: 5, stone: 5 }); s.round = 14; me(0).water!.canals.push("H-1-4", "H-2-4");
  go(0, "major-improvement"); t.act(0, { t: "choice", value: "Major_Mill_Brine" }); let guard = 0; while (!t.view(0).interaction.request?.water && guard++ < 3) t.act(0, { t: "choice", value: t.view(0).interaction.request!.options![0].value });
  expect(water()).toMatchObject({ kind: "mill" }); expect(() => yes(0, { tile: { row: 0, col: 1 } })).toThrow(); yes(0, { tile: { row: 1, col: 4 } });
  expect(me(0).water!.mills["1-4"]).toEqual({ id: "Major_Mill_Brine", goods: { food: 2, canal: 1 } }); expect(s.water!.mills[0].owner).toBe(me(0).id);
  me(0).water!.mills["1-4"].goods = {}; yes(0); go(1, "fishing"); expect(water()).toMatchObject({ kind: "canal", free: true, min: 0, max: 1 }); yes(1, { edges: ["H-1-4"] });
  expect(me(0).water!.mills["1-4"].goods).toEqual({ food: 2, canal: 1 }); expect(me(1).water!.canals).toEqual(["H-1-4"]);
});

it("终局多算水渠、果树、水果、磨坊四样", () => {
  const { t, me, give } = start(); give(0, { fruit: 5 }); Object.assign(me(0).water!, { canals: ["H-1-4", "H-1-3", "H-1-2"], trees: { "0-4": 4, "0-3": 1 } });
  const rows = t.core.getState().scores ?? []; void rows;
  while (!t.over) t.auto(t.waiting()[0], true); const end = t.core.getState().scores![0]; for (const k of ["canals", "trees", "fruits", "mills"]) expect(end.categories.map(c => c.key)).toContain(k);
}, 90_000);

it.each([[1, 3], [2, 11], [2, 12], [3, 13], [4, 14], [5, 15], [6, 16]])("%i 人灌溉能打完，中途存盘读回来不丢", (n, seed) => {
  let { t } = start(n, seed), steps = 0;
  while (!t.over) {
    const w = t.waiting()[0]; if (++steps > 6000 || !t.auto(w, seed % 2 === 0)) throw Error("卡住：" + JSON.stringify(t.core.getState().interaction).slice(0, 900));
    if (steps % 90 === 0) { const now = JSON.stringify(t.core.state.players.map(p => [p.water, p.resources])); t = AgTable.load(JSON.parse(JSON.stringify(t.save()))); expect(JSON.stringify(t.core.state.players.map(p => [p.water, p.resources]))).toBe(now); }
  }
  console.log(n, t.core.getState().scores!.map(s => s.total + "（" + s.categories.slice(-6).map(c => c.key + c.total).join(" ") + "）").join(" "));
}, 180_000);
