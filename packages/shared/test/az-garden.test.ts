import { describe, expect, it } from "vitest";
import { applyGarden as apply, around, botGarden, createGarden, defaultPicks, featuresOf, GARDEN_CARDS, gardenPlates, gardenTiles, groupsOf, hexBlock, legalGarden, payBlock, payPlans, roundScore, slotCells, SLOTS, spacesOf, takeOffer, viewGarden, waitingGarden, WHEEL, type GardenState } from "../src/az/garden.ts";
const ids = (n: number) => Array.from({ length: n }, (_, i) => "p" + i), h = (c: number, v: number) => c * 6 + v - 1;
function play(n: number, c: object, seed: number, random = false, hard = false) {
  const s = createGarden(ids(n), c, seed); let r = seed, k = 0;
  while (s.phase === "playing") {
    if (++k > 4000) throw Error("卡住了");
    const w = waitingGarden(s)[0], l = random ? legalGarden(s, w) : []; r = (r * 1103515245 + 12345) >>> 0;
    apply(s, w, random ? l[r % l.length] : botGarden(s, w, hard ? "hard" : "normal"));
    if (gardenTiles(s) !== 108) throw Error("砖数不对 " + gardenTiles(s)); if (gardenPlates(s) !== 36) throw Error("扩张板数不对 " + gardenPlates(s));
    for (const p of s.players) if (p.tiles.length + p.jokers > 12 || p.exps.length > 2 || p.score < 0) throw Error("仓库或分数越界");
  }
  return s;
}
const clean = (c = {}): GardenState => { const s = createGarden(ids(2), c, 4); s.turn = 0; return s; };
describe("花砖物语 女王花园", () => {
  it("几何：扩张板、喷泉板的格子互不重叠，长椅雕像四周都是能放砖的格子", () => {
    const p = clean().players[0]; p.plates = Array.from({ length: 6 }, () => ({ id: 0, rot: 0, up: true }));
    const sp = spacesOf(p), f = featuresOf(p).map(x => x.k); expect(sp.length).toBe(42); expect(new Set([...sp, ...f]).size).toBe(42 + 13);
    for (const k of f) expect(around(k).every(n => sp.includes(n))).toBe(true); expect(SLOTS.length).toBe(6);
  });
  it("开局：每轮扩张板 5／7／8，补给 16／8／4，15 分，3 块百搭", () => { for (const [n, a, b] of [[2, 5, 16], [3, 7, 8], [4, 8, 4]]) { const s = createGarden(ids(n), {}, 1); expect(s.stacks[1].length).toBe(a); expect(s.supply.length).toBe(b); expect(s.players[0].score).toBe(15); expect(s.players[0].jokers).toBe(3); expect(s.display[0].tiles.length).toBe(4); } });
  it("拿砖：同色不同图案全拿，一样的只拿 1 块；从堆顶拿了就补新的一块；拿空的翻面", () => {
    const s = clean(); s.display = [{ id: 10, tiles: [h(0, 1), h(0, 2), h(1, 3)], up: false }, { id: 11, tiles: [h(0, 1)], up: false }]; s.top = true;
    const o = takeOffer(s.display, "color", 0); expect(o[h(0, 1)]).toEqual([0, 1]);
    apply(s, 0, { t: "take", by: "color", v: 0, picks: { [h(0, 1)]: 1 } });
    expect(s.players[0].tiles.sort()).toEqual([h(0, 1), h(0, 2)]); expect(s.display.length).toBe(3); expect(s.display[0].tiles.length).toBe(4); expect(s.display.find(d => d.id === 11)!.up).toBe(true); expect(s.display.find(d => d.id === 10)!.tiles).toEqual([h(0, 1), h(1, 3)]);
  });
  it("仓库放不下就不能拿", () => { const s = clean(); s.players[0].tiles = [0, 1, 2, 3, 4, 5, 6, 7]; s.display = [{ id: 1, tiles: [h(5, 1), h(5, 2)], up: false }]; s.top = true; expect(() => apply(s, 0, { t: "take", by: "color", v: 5 })).toThrow("放不下"); });
  it("付法：同色不同图案或同图案不同色，百搭能顶，不能交一样的", () => {
    expect(payBlock(h(2, 3), { tiles: [h(2, 1), h(2, 5)], exps: [], jokers: 0 })).toBeNull(); expect(payBlock(h(2, 3), { tiles: [h(1, 3)], exps: [], jokers: 1 })).toBeNull();
    expect(payBlock(h(2, 3), { tiles: [h(2, 1), h(1, 3)], exps: [], jokers: 0 })).toContain("同色"); expect(payBlock(h(2, 3), { tiles: [h(2, 3)], exps: [], jokers: 1 })).toContain("一样"); expect(payBlock(h(2, 3), { tiles: [], exps: [], jokers: 1 })).toContain("3 块");
    const p = clean().players[0]; p.tiles = [h(2, 3), h(2, 1)]; expect(payPlans(p, h(2, 3), false)[0]).toEqual({ tiles: [h(2, 1)], exps: [], jokers: 1 });
  });
  it("放砖：邻接要同色或同图案，同一片不能有一样的（连起来的也算）", () => {
    expect(hexBlock({ "1,0": h(0, 1) }, "0,1", h(1, 2))).toContain("至少一块"); expect(hexBlock({ "1,0": h(0, 1) }, "0,1", h(0, 2))).toBeNull(); expect(hexBlock({ "1,0": h(0, 1) }, "0,1", h(0, 1))).toContain("一样");
    expect(hexBlock({ "1,0": h(0, 1), "2,0": h(0, 3), "3,0": h(0, 2) }, "0,1", h(0, 2))).toContain("一样"); expect(hexBlock({}, "0,1", h(0, 1))).toBeNull();
  });
  it("围住喷泉得 1 块百搭", () => { const s = clean(), p = s.players[0]; p.cells = { "1,0": h(0, 1), "0,1": h(0, 2), "-1,1": h(0, 3), "-1,0": h(0, 4), "0,-1": h(0, 5) }; p.tiles = [h(0, 6)]; p.jokers = 5; apply(s, 0, { t: "tile", tile: h(0, 6), cell: "1,-1", pay: { tiles: [], exps: [], jokers: 5 } }); expect(p.jokers).toBe(1); expect(groupsOf(p.cells, "std")[0]).toMatchObject({ pts: 21, bonus: 6 }); expect(groupsOf(p.cells, "alt")[0].bonus).toBe(7); });
  it("第一个停手拿先手并扣 1 分；丢砖按价值扣；6 分换背面扩张板", () => { const s = clean(); s.players[0].tiles = [h(0, 4)]; apply(s, 0, { t: "blank", slot: 2 }); expect(s.players[0].score).toBe(9); expect(spacesOf(s.players[0]).length).toBe(13); s.turn = 0; apply(s, 0, { t: "pass", tiles: [h(0, 4)] }); expect(s.players[0].score).toBe(4); expect(s.nextFirst).toBe(0); apply(s, 1, { t: "pass" }); expect(s.players[1].score).toBe(15); expect(s.round).toBe(2); expect(s.first).toBe(0); });
  it("转盘：颜色和图案都命中算两次，亭子每座 1 分", () => { const p = clean().players[0]; p.cells = { "1,0": h(0, 1), "0,1": h(2, 1) }; p.plates[0] = { id: 3, rot: 1, up: true }; expect(roundScore(p, WHEEL.std[0]).total).toBe(2 + 2 + 1); expect(WHEEL.alt.map(r => r.reduce((a, x) => a + x.pts, 0))).toEqual([8, 10, 5, 4]); });
  it("奖励牌：16 张、8 种图标各 2；兑换规则", () => {
    for (let i = 0; i < 8; i++) expect(GARDEN_CARDS.filter(c => c.icon === i).length).toBe(2);
    const s = clean({ cards: true }), p = s.players[0]; p.cards = [1, 5, 0]; apply(s, 0, { t: "trade", cards: [1, 5] }); expect(p.score).toBe(18); expect(p.jokers).toBe(4); apply(s, 0, { t: "trade", cards: [0] }); expect(p.score).toBe(19); expect(s.turn).toBe(0);
  });
  it("没翻面的扩张板不泄露", () => { const s = createGarden(ids(2), {}, 3), v = viewGarden(s) as Record<string, unknown>; for (const k of ["seed", "bag", "stacks", "supply"]) expect(v).not.toHaveProperty(k); expect(viewGarden(s).display[0].id).toBe(-1); expect(defaultPicks(s.display, takeOffer(s.display, "color", 0))).toBeDefined(); expect(slotCells(0).length).toBe(6); });
  for (const c of [{}, { wheel: "alt" }, { cards: true }]) it("整局 " + JSON.stringify(c), () => { for (const n of [2, 3, 4]) for (let i = 0; i < 6; i++) { play(n, c, i * 7 + n, false, i % 2 === 0); play(n, c, i * 11 + n, true); } }, 60000);
  it("困难档强于普通档，分数合理", () => { let w = 0, t = 0; for (let g = 0; g < 24; g++) { const s = createGarden(ids(2), {}, g + 60); while (s.phase === "playing") { const x = waitingGarden(s)[0]; apply(s, x, botGarden(s, x, x === g % 2 ? "hard" : "normal")); } t += s.results![0].total; if (s.results!.find(r => r.seat === g % 2)!.rank === 1) w++; } console.log("胜", w, "均分", t / 24); expect(w).toBeGreaterThan(14); }, 60000);
});
