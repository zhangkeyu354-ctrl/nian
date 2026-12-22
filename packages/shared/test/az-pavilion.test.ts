import { describe, expect, it } from "vitest";
import { applyPavilion as apply, botPavilion, createPavilion, legalPavilion, pavBonus, pavCost, pavFixed, pavTiles, structures, viewPavilion, waitingPavilion, wildOf, wildOrder, type PavState } from "../src/az/pavilion.ts";
const ids = (n: number) => Array.from({ length: n }, (_, i) => "p" + i);
function play(n: number, c: object, seed: number, random = false, hard = false) {
  const s = createPavilion(ids(n), c, seed); let r = seed, k = 0;
  while (s.phase === "playing") {
    if (++k > 4000) throw Error("卡住了");
    const w = waitingPavilion(s)[0], l = legalPavilion(s, w); expect(l.length).toBeGreaterThan(0); r = (r * 1103515245 + 12345) >>> 0;
    apply(s, w, random ? l[r % l.length] : botPavilion(s, w, hard ? "hard" : "normal"));
    if (pavTiles(s) !== 132) throw Error("砖数不对 " + pavTiles(s));
  }
  expect(s.round).toBe(6); return s;
}
function clean(c = {}): PavState { const s = createPavilion(ids(2), c, 5); s.factories = s.factories.map(() => []); s.center = []; s.step = "place"; s.turn = 0; s.players.forEach(p => (p.hand = [0, 0, 0, 0, 0, 0])); return s; }
describe("花砖物语 夏日行宫", () => {
  it("版图：每颗星数字 1–6 各一；紫面中央全是 3；每座建筑的格子数", () => {
    for (let st = 0; st < 7; st++) expect([0, 1, 2, 3, 4, 5].map(c => pavCost("color", st, c)).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    for (let st = 0; st < 6; st++) expect([0, 1, 2, 3, 4, 5].map(c => pavCost("free", st, c)).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(pavCost("glazeP", 6, 2)).toBe(3); expect(pavFixed("glazeO", 6, 5)).toBe(5); expect(pavFixed("color", 0, 0)).toBe(2);
    expect(structures("color").map(x => x.cells.length).reduce((a, b) => a + b)).toBe(6 * 4 + 6 * 4 + 6 * 2); expect(structures("glazeO").length).toBe(24);
    for (const x of structures("glazeP")) expect(new Set(x.cells.map(String)).size).toBe(x.cells.length);
  });
  it("万能色顺序", () => { expect(wildOrder({ board: "color", wild: "std", goals: false })).toEqual([0, 1, 2, 3, 4, 5]); expect(wildOrder({ board: "color", wild: "mini", goals: false })).toEqual([3, 5, 1, 2, 0, 4]); expect(wildOrder({ board: "glazeP", wild: "std", goals: false })).toEqual([2, 5, 4, 3, 1, 0]); });
  it("拿砖：带走正好 1 块万能色；先拿中央按块数扣分", () => {
    const s = clean(); s.step = "take"; s.factories[0] = [1, 1, 0, 0]; s.factories[1] = [0, 0, 0, 0]; s.players[0].score = 5;
    expect(() => apply(structuredClone(s), 0, { t: "take", from: 0, color: 0 })).toThrow("万能色");
    apply(s, 0, { t: "take", from: 0, color: 1 }); expect(s.players[0].hand).toEqual([1, 2, 0, 0, 0, 0]); expect(s.center).toEqual([0]);
    apply(s, 1, { t: "take", from: 1, color: 0 }); expect(s.players[1].hand[0]).toBe(1); expect(s.center.length).toBe(4);
    apply(s, 0, { t: "take", from: -1, color: 0 }); expect(s.players[0].score).toBe(4); expect(s.nextFirst).toBe(0);
  });
  it("贴砖：万能砖代替但至少 1 块本色，按相连块数得分", () => {
    const s = clean(); const p = s.players[0]; p.hand = [3, 0, 1, 0, 0, 0];
    expect(() => apply(structuredClone(s), 0, { t: "place", star: 0, cell: 4, color: 2, wild: 4 })).toThrow();
    p.stars[0][3] = 2; p.stars[0][2] = 2;
    apply(s, 0, { t: "place", star: 0, cell: 4, color: 2, wild: 3 }); expect(p.score).toBe(5 + 3); expect(p.hand).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it("围住窗户从补给选 3 块，选完才换人", () => {
    const s = clean(); const p = s.players[0]; p.hand[2] = 6; p.stars[0][5] = 2;
    apply(s, 0, { t: "place", star: 0, cell: 0, color: 2, wild: 0 }); expect(s.picks).toBe(3); expect(s.turn).toBe(0);
    for (const i of [0, 1, 2]) apply(s, 0, { t: "pick", i }); expect(p.hand.reduce((a, b) => a + b)).toBe(3); expect(s.turn).toBe(1); expect(s.supply.every(t => t !== null)).toBe(true);
  });
  it("停手最多留 4 块，多的每块 −1", () => { const s = clean(); s.players[0].hand = [3, 3, 0, 0, 0, 0]; s.players[0].score = 9; expect(() => apply(structuredClone(s), 0, { t: "pass", keep: [3, 2, 0, 0, 0, 0] })).toThrow("最多留 4"); apply(s, 0, { t: "pass", keep: [2, 2, 0, 0, 0, 0] }); expect(s.players[0].score).toBe(7); });
  it("自由配色：第二块决定单色还是六色", () => {
    const s = clean({ board: "free" }); s.players[0].stars[0][3] = 1; s.players[0].stars[0][2] = 1; s.players[0].hand = [9, 9, 9, 9, 9, 9];
    expect(() => apply(structuredClone(s), 0, { t: "place", star: 0, cell: 1, color: 2, wild: 0 })).toThrow("单色"); apply(s, 0, { t: "place", star: 0, cell: 1, color: 1, wild: 0 });
  });
  it("终局计分：全部盖满（普通面、琉璃亭两面）", () => {
    const full = (b: "color" | "glazeO" | "glazeP") => { const c = (st: number, i: number) => pavFixed(b, st, i) ?? (st === 6 ? i : st); return [0, 1, 2, 3, 4, 5, 6].map(st => [0, 1, 2, 3, 4, 5].map(i => c(st, i))); };
    const t = (b: "color" | "glazeO" | "glazeP") => pavBonus(b, full(b)).reduce((a, x) => a + x.pts, 0);
    expect(t("color")).toBe(100 + 12 + 40); expect(t("glazeO")).toBe(100 + 15 + 40 + 6 * 15); expect(t("glazeP")).toBe(100 + 15 + 39 + 6 * 12);
  });
  it("目标奖励只给先完成的人，并立刻选 1 块", () => {
    const s = clean({ goals: true }); const p = s.players[0]; p.score = 39; p.hand[2] = 1; apply(s, 0, { t: "place", star: 0, cell: 1, color: 2, wild: 0 });
    expect(p.goals).toEqual([15]); expect(s.goals).not.toContain(15); expect(s.picks).toBe(1);
  });
  it("不泄露种子和袋子", () => { const v = viewPavilion(createPavilion(ids(2), {}, 3)) as object; expect(v).not.toHaveProperty("seed"); expect(v).not.toHaveProperty("bag"); });
  for (const c of [{}, { wild: "mini" }, { board: "free" }, { board: "glazeO", goals: true }, { board: "glazeP" }, { goals: true }]) it("整局 " + JSON.stringify(c), () => { for (const n of [2, 3, 4]) for (let i = 0; i < 8; i++) { play(n, c, i * 13 + n, false, i === 0); play(n, c, i * 17 + n, true); } }, 60000);
  it("困难档强于普通档", () => { let w = 0; for (let g = 0; g < 14; g++) { const s = createPavilion(ids(2), {}, g + 60); while (s.phase === "playing") { const x = waitingPavilion(s)[0]; apply(s, x, botPavilion(s, x, x === g % 2 ? "hard" : "normal")); } if (s.results!.find(r => r.seat === g % 2)!.rank === 1) w++; } expect(w).toBeGreaterThan(8); expect(wildOf({ config: { board: "color", wild: "std", goals: false }, round: 1 })).toBe(0); }, 60000);
});
