import { describe, expect, it } from "vitest";
import { applySintra as apply, botSintra, createSintra, legalSintra, sinFinal, sinTiles, STRIPS, viewSintra, waitingSintra, ANY, type SinState } from "../src/az/sintra.ts";
const ids = (n: number) => Array.from({ length: n }, (_, i) => "p" + i);
function play(n: number, c: object, seed: number, random = false, hard = false) {
  const s = createSintra(ids(n), c, seed); let r = seed, k = 0;
  while (s.phase === "playing") {
    if (++k > 3000) throw Error("卡住了");
    const w = waitingSintra(s)[0], l = legalSintra(s, w); expect(l.length).toBeGreaterThan(0); r = (r * 1103515245 + 12345) >>> 0;
    apply(s, w, random ? l[r % l.length] : botSintra(s, w, hard ? "hard" : "normal"));
    if (sinTiles(s) !== 100) throw Error("玻璃数不对 " + sinTiles(s));
  }
  return s;
}
const clean = (c = {}): SinState => { const s = createSintra(ids(2), c, 5); s.factories = s.factories.map(() => []); s.factories[4] = [0, 1, 2, 3]; s.center = []; s.turn = 0; return s; };
describe("花砖物语 彩绘玻璃", () => {
  it("花窗条：每人 8 条，恰有一条带两个万能格且在第 2、4 格，开局不朝上", () => {
    for (const set of STRIPS) { expect(set.length).toBe(8); const any = set.flat().filter(x => x.includes(ANY)); expect(any.length).toBe(1); expect(any[0].map((c, i) => c === ANY ? i : -1).filter(i => i >= 0)).toEqual([1, 3]); }
    for (let i = 0; i < 30; i++) for (const p of createSintra(ids(4), {}, i).players) for (const w of p.windows) expect(STRIPS[p.set][w.strip!][w.side]).not.toContain(ANY);
  });
  it("六轮指示色：第 2 到 6 轮五色各一", () => { for (let i = 0; i < 20; i++) expect([...createSintra(ids(3), {}, i).bonus.slice(1)].sort()).toEqual([0, 1, 2, 3, 4]); });
  it("不能往左放；有能放的就必须放；多出来的碎掉", () => {
    const s = clean(), p = s.players[0]; p.windows.forEach((w, i) => { w.strip = i < 5 ? i : null; w.side = 0; }); // WWWWW YYYYY OOOOO BBBBB PPPPP
    p.windows[2].fill = [0, 0, 0, null, null]; p.glazier = 1; s.center = [0, 0, 0, 4];
    expect(() => apply(structuredClone(s), 0, { t: "take", from: -1, color: 4, col: 0 })).toThrow("碎掉");
    expect(() => apply(structuredClone(s), 0, { t: "take", from: -1, color: 0, col: -1 })).toThrow("必须放");
    s.bonus[0] = 0; apply(s, 0, { t: "take", from: -1, color: 0, col: 2 });
    expect(p.broken).toBe(2); expect(p.score).toBe(5 + 3); expect(p.windows[2].panes).toEqual([0]); expect(p.windows[2].side).toBe(1); expect(p.glazier).toBe(2);
  });
  it("第二次完成后拿掉花窗条，右边每扇开过的窗都加分", () => {
    const s = clean(), p = s.players[0]; p.windows.forEach((w, i) => { w.strip = i < 5 ? i : null; w.side = 0; w.panes = []; }); p.windows[0].panes = [1]; p.windows[2].panes = [1]; p.windows[7].panes = [1];
    p.windows[0].fill = [4, 4, 4, 4, null]; s.factories[0] = [4, 1, 1, 1]; s.bonus[0] = 1; p.score = 0;
    apply(s, 0, { t: "take", from: 0, color: 4, col: 0 }); expect(p.score).toBe(4 + 3 + 2); expect(p.windows[0].strip).toBeNull(); expect(p.windows[0].panes).toEqual([1, 4]);
  });
  it("碎玻璃到 −18 立刻扣 18 并回顶", () => { const s = clean(), p = s.players[0]; p.windows.forEach(w => (w.strip = null)); p.broken = 7; p.score = 30; s.factories[0] = [0, 0, 0, 1]; apply(s, 0, { t: "take", from: 0, color: 0, col: -1 }); expect(p.score).toBe(12); expect(p.broken).toBe(1); expect(p.lost).toBe(18); });
  it("玻璃匠只能回最左边的花窗条", () => { const s = clean(), p = s.players[0]; expect(() => apply(structuredClone(s), 0, { t: "back" })).toThrow(); p.glazier = 5; p.windows[0].strip = null; apply(s, 0, { t: "back" }); expect(p.glazier).toBe(1); });
  it("终局 A、B 面计分", () => {
    const p = clean().players[0]; p.windows.forEach((w, i) => { w.panes = i < 4 ? [0, 0] : i === 7 ? [0, 1] : []; w.fill = [null, null, null, null, null]; }); p.windows[6].fill = [1, 1, 1, 1, null]; p.broken = 5;
    expect(sinFinal("A", p).parts.map(x => x.pts)).toEqual([1, -8, 10 + 10 + 3]); expect(sinFinal("B", p).parts.map(x => x.pts)).toEqual([1, -8, 9 * 5]);
  });
  it("B 面完成多色花窗条时自己选留哪块", () => { const s = clean({ side: "B" }), p = s.players[0]; p.windows[0] = { strip: 0, side: 1, fill: [4, 4, 3, 3, null], panes: [] }; s.factories[0] = [3, 1, 1, 1]; apply(s, 0, { t: "take", from: 0, color: 3, col: 0 }); expect(s.keep?.colors.sort()).toEqual([3, 4]); expect(s.turn).toBe(0); apply(s, 0, { t: "keep", color: 4 }); expect(p.windows[0].panes).toEqual([4]); expect(s.turn).toBe(1); });
  it("不泄露种子和袋子", () => { const v = viewSintra(createSintra(ids(2), {}, 3)) as object; expect(v).not.toHaveProperty("seed"); expect(v).not.toHaveProperty("bag"); });
  for (const side of ["A", "B"]) it("整局 " + side, () => { for (const n of [2, 3, 4]) for (let i = 0; i < 40; i++) { play(n, { side }, i * 7 + n, false, i % 2 === 0); play(n, { side }, i * 11 + n, true); } }, 60000);
  it("困难档强于普通档", () => { let w = 0; for (let g = 0; g < 80; g++) { const s = createSintra(ids(2), {}, g + 60); while (s.phase === "playing") { const x = waitingSintra(s)[0]; apply(s, x, botSintra(s, x, x === g % 2 ? "hard" : "normal")); } if (s.results!.find(r => r.seat === g % 2)!.rank === 1) w++; } expect(w).toBeGreaterThan(46); }, 60000);
});
