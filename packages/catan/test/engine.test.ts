import { describe, expect, it } from "vitest";
import { makeBoard, starts, topo, YIELD } from "../src/board.ts";
import { answer, think } from "../src/bot.ts";
import { apply, harvest, longest, score, setup, sum, viewFor, waiting, zero, type State } from "../src/engine.ts";
const dice = (seed: number) => (n: number) => { seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((seed ^ seed >>> 13) >>> 0) % n; };
/** 摆完开局、正在主阶段的一桌，手里先清空 */
function ready(n = 4, seed = 7): State { const r = dice(seed), s = setup(n, { random: false, goal: 10 }, r); while (s.phase === "setup") apply(s, waiting(s)[0], think(s, waiting(s)[0], r)!, r); s.phase = "main"; for (const p of s.players) { p.res.forEach((k, i) => { s.bank[i] += k; }); p.res = zero(); } return s; }
const total = (s: State) => [0, 1, 2, 3, 4].map(i => s.bank[i] + sum(s.players.map(p => p.res[i])));
describe("卡坦岛规则", () => {
  it("两种棋盘的格子、路口、边和港口都对", () => {
    for (const [size, h, v, e] of [["small", 19, 54, 72], ["big", 30, 80, 109]] as const) for (let k = 0; k < 20; k++) { const b = makeBoard(size, true, dice(k)), t = topo(b.hexes); expect([b.hexes.length, t.verts.length, t.edges.length]).toEqual([h, v, e]); expect(b.ports.length).toBe(size === "small" ? 9 : 11); for (const p of b.ports) expect(t.verts[t.edges[p.e].a].hs.filter(x => t.verts[t.edges[p.e].b].hs.includes(x))).toHaveLength(1); }
  });
  it.each([3, 4, 5, 6])("%i 个电脑从头打到底：资源一张不多一张不少", n => { for (let g = 0; g < 6; g++) { const r = dice(g * 97 + n), s = setup(n, { random: g % 2 === 0, goal: 10 }, r), c = n > 4 ? 24 : 19; let k = 0; while (s.win === null) { expect(++k).toBeLessThan(6000); if (s.offer) for (let p = 0; p < n; p++) if (p !== s.offer.by && s.offer.ans[p] === null) { apply(s, p, answer(s, p)!, r); if (!s.offer) break; } const p = waiting(s)[0]; apply(s, p, think(s, p, r)!, r); expect(total(s)).toEqual([c, c, c, c, c]); } expect(score(s, s.win)).toBeGreaterThanOrEqual(10); expect(viewFor(s, 0).end!.score[s.win]).toBe(score(s, s.win)); } });
  it("固定图照规则书：地块、起始村庄周围的资源、路都对得上", () => {
    const b = makeBoard("small", false, dice(1)), want = { small: ["木羊麦", "砖麦矿", "砖羊麦", "砖砖麦"], big: ["羊麦矿", "砖羊矿", "羊麦矿", "木麦矿", "木麦矿", "木砖羊"] }, name = "木砖羊麦矿";
    expect(b.hexes.slice(0, 3).map(h => h.t + h.n).join(" ")).toBe("D0 F8 P11"); expect(b.hexes.slice(7, 12).map(h => h.t).join("")).toBe("WFHWP");
    for (const size of ["small", "big"] as const) { const m = makeBoard(size, false, dice(1)), t = topo(m.hexes), all = starts(size); expect(all.map(q => t.verts[q[1].v].hs.map(h => YIELD[m.hexes[h].t]!).sort().map(r => name[r]).join(""))).toEqual(want[size]); const vs = all.flat().map(q => q.v); for (const q of all.flat()) { expect([t.edges[q.e].a, t.edges[q.e].b]).toContain(q.v); expect(t.verts[q.v].vs.some(x => vs.includes(x))).toBe(false); } expect(new Set(all.flat().map(q => q.e)).size).toBe(all.length * 2); }
    const s = setup(5, { random: false, goal: 10 }, dice(3)); expect([s.phase, s.builds.length, Object.keys(s.roads).length]).toEqual(["roll", 12, 10]); expect(s.players.map(p => sum(p.res))).toEqual([3, 3, 3, 3, 3]); expect(setup(3, { random: false, goal: 10 }, dice(3)).builds).toHaveLength(6);
  });
  it("银行不够分：几个人要就都不给，只有一个人要就给剩下的", () => {
    const s = ready(), t = topo(s.board.hexes), h = s.board.hexes.findIndex((x, i) => x.n && i !== s.board.robber && YIELD[x.t] !== null), r = YIELD[s.board.hexes[h].t]!, vs = t.hv[h]; s.board.hexes.forEach((x, i) => { if (i !== h) x.n = 0; });
    s.builds = [{ v: vs[0], by: 0, city: true }, { v: vs[2], by: 1, city: false }]; s.bank[r] = 2; expect(harvest(s, s.board.hexes[h].n)).toEqual({ list: [], short: [r] }); s.builds[1].by = 0; expect(sum(harvest(s, s.board.hexes[h].n).list.map(x => x.n))).toBe(2);
  });
  it("最长的路：别人的村庄会切断，平手时原来的人留着", () => {
    const s = ready(), t = topo(s.board.hexes), ring = t.hv[9], edge = (a: number, b: number) => t.edges.findIndex(e => e.a === a && e.b === b || e.a === b && e.b === a); s.builds = []; s.roads = {}; for (let i = 0; i < 5; i++) s.roads[edge(ring[i], ring[i + 1])] = 0; expect(longest(s, 0)).toHaveLength(5); s.builds = [{ v: ring[2], by: 1, city: false }]; expect(longest(s, 0)).toHaveLength(3); s.builds[0].by = 0; expect(longest(s, 0)).toHaveLength(5);
  });
  it("刚买的发展牌这回合不能用，一回合只能用一张", () => {
    const s = ready(), p = s.turn, me = s.players[p]; s.deck.push("mono"); me.res = [0, 0, 1, 1, 1]; apply(s, p, { type: "BUY" }, dice(1)); expect(() => apply(s, p, { type: "MONO", r: 0 }, dice(1))).toThrow(/下回合/); me.dev.forEach(d => { d.t = -1; }); me.dev.push({ k: "plenty", t: -1 }); apply(s, p, { type: "MONO", r: 0 }, dice(1)); expect(() => apply(s, p, { type: "PLENTY", r: [0, 1] }, dice(1))).toThrow(/一张/);
  });
  it("掷出 7：超过 7 张的弃一半，强盗必须换地方", () => { const s = ready(), p = s.turn, q = (p + 1) % 4; s.phase = "roll"; s.players[q].res = [9, 0, 0, 0, 0]; s.players[p].res = [7, 0, 0, 0, 0]; let k = 0; apply(s, p, { type: "ROLL" }, () => [2, 3][k++ % 2]); expect(s.discard).toEqual([q]); expect(() => apply(s, q, { type: "DISCARD", cs: [3, 0, 0, 0, 0] }, dice(1))).toThrow(/一半/); apply(s, q, { type: "DISCARD", cs: [4, 0, 0, 0, 0] }, dice(1)); expect(s.phase).toBe("robber"); expect(() => apply(s, p, { type: "ROBBER", h: s.board.robber }, dice(1))).toThrow(/换个地方/); });
  it("6 人：每回合后隔两位的人可以顺便建造，不能和别人交易", () => { const s = ready(6), p = s.turn; apply(s, p, { type: "END" }, dice(1)); expect(s.pair).toBe((p + 3) % 6); s.players[s.pair!].res = [2, 0, 0, 0, 0]; expect(() => apply(s, s.pair!, { type: "OFFER", give: [1, 0, 0, 0, 0], want: [0, 1, 0, 0, 0] }, dice(1))).toThrow(/银行/); apply(s, s.pair!, { type: "END" }, dice(1)); expect([s.turn, s.pair, s.phase]).toEqual([(p + 1) % 6, null, "roll"]); });
  it("别人的手牌、发展牌和偷到什么都不外传", () => { const s = ready(), p = s.turn; s.players[p].res = [0, 0, 1, 1, 1]; apply(s, p, { type: "BUY" }, dice(1)); const v = viewFor(s, (p + 1) % 4), buy = v.news.find(x => x.k === "buy") as { card?: string }; expect(buy.card).toBeUndefined(); expect(JSON.stringify(v)).not.toMatch(/"(knight|mono|plenty|roads)"[,}]/); expect(v.deck).toBe(24); });
});
