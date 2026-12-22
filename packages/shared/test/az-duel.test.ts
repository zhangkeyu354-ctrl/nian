import { describe, expect, it } from "vitest";
import { applyDuel as apply, botDuel, chipPlan, createDuel, CHIPS, domeSpace, duelTiles, legalDuel, plateCells, PLATES, tabletScore, viewDuel, waitingDuel, BREAK, DJ, DS, type DuelState } from "../src/az/duel.ts";
const ids = ["a", "b"];
function play(c: object, seed: number, random = false, hard = false) {
  const s = createDuel(ids, c, seed); let r = seed, k = 0;
  while (s.phase === "playing") {
    if (++k > 3000) throw Error("卡住了");
    const w = waitingDuel(s)[0], l = legalDuel(s, w); if (!l.length) throw Error("没有走法 " + s.step); r = (r * 1103515245 + 12345) >>> 0;
    apply(s, w, random ? l[r % l.length] : botDuel(s, w, hard ? "hard" : "normal"));
    if (duelTiles(s) !== 65) throw Error("砖数不对 " + duelTiles(s));
    if (new Set([...s.deck, ...s.display.filter(x => x !== null), ...(s.drawn?.ids ?? []), ...s.players.flatMap(p => p.plates.flatMap(x => x ? [x.id] : []))]).size !== 18) throw Error("穹顶板数不对");
  }
  expect(s.players.every(p => p.plates.every(Boolean))).toBe(true); return s;
}
const clean = (c = {}): DuelState => { const s = createDuel(ids, c, 4); s.step = "take"; s.turn = 0; s.small.forEach(f => { f.sun = []; f.chip = null; }); s.big.sun = []; s.players.forEach(p => { p.tokens = 0; }); return s; };
describe("花砖物语 双人对决", () => {
  it("18 块板：9 块特殊、9 块多色；20 枚筹码 10 种各 2", () => { expect(PLATES.filter(p => p.includes(DS)).length).toBe(9); expect(PLATES.filter(p => p.includes(DJ)).length).toBe(9); expect(PLATES.every(p => new Set(p).size === 4)).toBe(true); expect(CHIPS.length).toBe(20); expect(new Set(CHIPS.map(String)).size).toBe(10); });
  it("旋转 4 次回到原位，不是镜像", () => { const [a, b, c, d] = PLATES[0]; expect(plateCells(0, 1)).toEqual([c, a, d, b]); expect(plateCells(0, 2)).toEqual([d, c, b, a]); });
  it("后手先选开局板，再到先手", () => { const s = createDuel(ids, {}, 9), f = s.first; expect(s.turn).toBe(1 - f); expect(() => apply(structuredClone(s), 1 - f, { t: "draw" })).toThrow(); apply(s, 1 - f, { t: "plate", i: 0, slot: 4, rot: 0 }); expect(s.turn).toBe(f); expect(s.display.every(x => x !== null)).toBe(true); apply(s, f, { t: "plate", i: 1, slot: 0, rot: 2 }); expect(s.step).toBe("take"); expect(s.turn).toBe(f); });
  it("太阳拿走后剩砖按顺序叠到月亮；月亮只拿最上面；拿空才翻筹码", () => {
    const s = clean(); s.small[0] = { sun: [1, 1, 2, 3], moon: [], chip: 5, up: false }; s.big.moon = [3, 3]; s.small[1] = { sun: [], moon: [3, 2], chip: 6, up: false };
    apply(s, 0, { t: "sun", f: 0, color: 1, line: 1, order: [2, 3] }); expect(s.small[0].moon).toEqual([2, 3]); expect(s.small[0].up).toBe(false);
    apply(s, 1, { t: "moon", color: 3, line: 2 }); expect(s.players[1].lines[2]).toEqual({ c: 3, n: 3 }); expect(s.players[1].first).toBe(true); expect(s.small[1].moon).toEqual([3, 2]);
    apply(s, 0, { t: "moon", color: 2, line: 3 }); expect(s.small[0].up).toBe(true); expect(viewDuel(s, 1).small[0].chip).toBe(5); expect(viewDuel(s, 1).small[1].chip).toBeNull(); expect(viewDuel(s, 1).small[1].hasChip).toBe(true);
  });
  it("摸板每张付 1 分；翻看前后别人都看不到正面", () => {
    const s = clean(); s.players[0].tokens = 1; s.small[0].sun = [1]; const n = s.deck.length;
    apply(s, 0, { t: "draw" }); apply(s, 0, { t: "draw" }); expect(s.players[0].score).toBe(3); expect(viewDuel(s, 0).drawn!.ids).toEqual([]);
    apply(s, 0, { t: "look" }); expect(viewDuel(s, 0).drawn!.ids.length).toBe(2); expect(viewDuel(s, 1).drawn!.ids).toEqual([]);
    apply(s, 0, { t: "plate", i: 1, slot: 8, rot: 0 }); expect(s.deck.length).toBe(n - 1); expect(s.players[0].tokens).toBe(0);
  });
  it("筹码：同色 2 枚或任意 3 枚顶 1 块", () => { const at = (t: string) => CHIPS.findIndex(c => c.join() === t); const b = at("0,-1"), y = at("1,-1"); expect(chipPlan([b, b + 1], 0, 1)?.length).toBe(2); expect(chipPlan([b, y], 0, 1)).toBeNull(); expect(chipPlan([b, y, y + 1], 0, 1)?.length).toBe(3); expect(chipPlan([b, b + 1, y, y + 1], 0, 2)).toBeNull(); });
  it("特殊砖按所在行得分；三块板放齐却没格子就碎掉；先手砖扣 2", () => {
    const s = clean(); s.small[0].sun = [4]; const p = s.players[0]; p.plates[0] = { id: 3, rot: 0 }; // 黄 深蓝 / 黑 特殊
    p.dome[0][0] = 1; p.dome[0][1] = 0; p.lines[1] = { c: 3, n: 2 }; p.first = true; p.score = 5; const q = s.players[1]; q.plates = [{ id: 0, rot: 0 }, { id: 0, rot: 0 }, { id: 0, rot: 0 }, null, null, null, null, null, null]; q.dome[0] = [0, 2, 0, 2, 0, 2]; q.lines[0] = { c: 1, n: 1 }; q.score = 5;
    expect(domeSpace(p, 1, 1)).toBe(DS); apply(s, 0, { t: "sun", f: 0, color: 4, line: 5 });
    expect(p.dome[1][1]).toBe(DS); expect(p.score).toBe(5 + 2 + 2 - 2); expect(q.score).toBe(4); expect(s.round).toBe(2); expect(s.first).toBe(0);
  });
  it("8 种计分板", () => {
    const p = clean().players[0]; p.plates = [3, 0, 1, 2, 4, 5, 9, 13, 14].map(id => ({ id, rot: 0 })); p.dome = Array.from({ length: 6 }, () => [0, 1, 2, 3, 4, 0]);
    expect([[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1], [3, 0], [3, 1]].map(t => tabletScore(p, t as [number, number]))).toEqual([18, 24, 42, 20, 20, 22, 16, 0]);
    p.dome[1][1] = null; expect(tabletScore(p, [3, 1])).toBe(-3); expect(tabletScore(p, [2, 1])).toBe(19);
  });
  it("碎砖最多 4 块", () => { const s = clean(); s.small[0].sun = [1, 1, 1, 1]; s.big.sun = [1, 1, 1, 1, 2]; apply(s, 0, { t: "sun", f: 0, color: 1, line: BREAK }); s.turn = 0; apply(s, 0, { t: "sun", f: 4, color: 1, line: BREAK }); expect(s.players[0].broken.length).toBe(4); expect(s.lid[1]).toBe(4); });
  it("不泄露种子、牌堆、没翻开的筹码", () => { const v = viewDuel(createDuel(ids, {}, 3), 0) as Record<string, unknown>; for (const k of ["seed", "bag", "deck", "chipPile"]) expect(v).not.toHaveProperty(k); expect(JSON.stringify(v.small)).not.toMatch(/"chip":\d/); });
  for (const c of [{}, { tablets: "random3" }, { tablets: "random4" }, { tablets: "custom", custom: [2, 2, 2, 2] }]) it("整局 " + JSON.stringify(c), () => { for (let i = 0; i < 60; i++) { play(c, i * 7, false, i % 2 === 0); play(c, i * 11, true); } }, 60000);
  it("困难档强于普通档", () => { let w = 0; for (let g = 0; g < 80; g++) { const s = createDuel(ids, {}, g + 60); while (s.phase === "playing") { const x = waitingDuel(s)[0]; apply(s, x, botDuel(s, x, x === g % 2 ? "hard" : "normal")); } if (s.results!.find(r => r.seat === g % 2)!.rank === 1) w++; } expect(w).toBeGreaterThan(48); }, 60000);
});
