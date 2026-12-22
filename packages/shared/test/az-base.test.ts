import { describe, expect, it } from "vitest";
import { applyBase, baseConflict, botBase, colOf, createBase, legalBase, normalizeBase, scoreAt, totalTiles, viewBase, wallColor, waitingBase, bonusOf, FIRST, FLOOR, type BaseConfig, type BaseState } from "../src/az/base.ts";

const ids = (n: number) => Array.from({ length: n }, (_, i) => "p" + i);
const cfg = (c: Partial<BaseConfig> = {}) => ({ wall: "color", factory: "none", joker: false, double: false, ...c });
function play(n: number, c: object, seed: number, random = false, hard = false) {
  const s = createBase(ids(n), c, seed), size = totalTiles(s);
  let steps = 0, r = seed;
  while (s.phase === "playing") {
    if (++steps > 3000) throw Error("卡住了");
    const seat = waitingBase(s)[0], legal = legalBase(s, seat);
    expect(legal.length).toBeGreaterThan(0);
    r = (r * 1103515245 + 12345) >>> 0;
    applyBase(s, seat, random ? legal[r % legal.length] : botBase(s, seat, hard && steps % 3 === 0 ? "hard" : "normal"));
    if (totalTiles(s) !== size) throw Error(`砖数不对 ${totalTiles(s)} ≠ ${size}`);
    if (s.players.some(p => p.score < 0)) throw Error("分数小于 0");
  }
  return s;
}
function clean(n = 2, c = {}): BaseState {
  const s = createBase(ids(n), cfg(c), 7);
  s.turn = 0; s.factories.forEach(f => (f.tiles = [])); s.center = [];
  return s;
}
describe("花砖物语 基础版", () => {
  it("彩色墙面排布和规则书一致", () => {
    expect([0, 1, 2, 3, 4].map(r => [0, 1, 2, 3, 4].map(c => wallColor(r, c)))).toEqual([[0, 1, 2, 3, 4], [4, 0, 1, 2, 3], [3, 4, 0, 1, 2], [2, 3, 4, 0, 1], [1, 2, 3, 4, 0]]);
    for (let r = 0; r < 5; r++) for (let k = 0; k < 5; k++) expect(wallColor(r, colOf(r, k))).toBe(k);
  });
  it("开局工厂数和砖数", () => {
    for (const [n, f] of [[2, 5], [3, 7], [4, 9]]) { const s = createBase(ids(n), cfg(), 1); expect(s.factories.length).toBe(f); expect(s.factories.every(x => x.tiles.length === 4)).toBe(true); expect(totalTiles(s)).toBe(100); }
  });
  it("贴墙计分：孤立 1 分，横竖都连就相加", () => {
    const w = Array.from({ length: 5 }, () => Array(5).fill(null)) as (number | null)[][];
    w[2][2] = 0; expect(scoreAt(w, 2, 2).pts).toBe(1);
    w[2][1] = 1; w[2][0] = 1; expect(scoreAt(w, 2, 2).pts).toBe(3);
    w[1][2] = 1; expect(scoreAt(w, 2, 2).pts).toBe(5);
  });
  it("从中央先拿的人得先手标记，标记占地板格并扣分；放不下的掉地板，超过 7 格进盒盖", () => {
    const s = clean(); s.center = [0, 0, 0, 1]; s.factories[0].tiles = [2, 2, 3, 3];
    applyBase(s, 0, { t: "take", from: -1, color: 0, line: 0 });
    expect(s.players[0].floor).toEqual([FIRST, 0, 0]); expect(s.nextFirst).toBe(0); expect(s.players[0].lines[0]).toEqual({ c: 0, n: 1, j: 0 });
    applyBase(s, 1, { t: "take", from: 0, color: 2, line: 1 }); expect(s.center).toEqual([1, 3, 3]);
    s.players[0].floor = [FIRST, 0, 0, 0, 0, 0];
    applyBase(s, 0, { t: "take", from: -1, color: 3, line: FLOOR }); expect(s.players[0].floor.length).toBe(7); expect(s.lid[3]).toBe(1);
  });
  it("同一行不能混色，墙上有的颜色不能再放", () => {
    const s = clean(); s.center = [0, 1, 2]; s.players[0].lines[2] = { c: 1, n: 1, j: 0 }; s.players[0].wall[1][colOf(1, 0)] = 0;
    expect(() => applyBase(s, 0, { t: "take", from: -1, color: 0, line: 2 })).toThrow("别的颜色");
    expect(() => applyBase(s, 0, { t: "take", from: -1, color: 0, line: 1 })).toThrow("已经有");
    expect(() => applyBase(s, 1, { t: "take", from: -1, color: 0, line: 0 })).toThrow("还没轮到");
  });
  it("地板扣分不会让总分低于 0", () => {
    const s = clean(); s.center = [0, 0, 0, 0]; applyBase(s, 0, { t: "take", from: -1, color: 0, line: FLOOR });
    expect(s.players[0].score).toBe(0); expect(s.round).toBe(2); expect(s.first).toBe(0);
  });
  it("终局奖励：横 2 竖 7 同色 10；水晶第二面 3／10／12", () => {
    const w = [0, 1, 2, 3, 4].map(r => [0, 1, 2, 3, 4].map(c => wallColor(r, c)));
    expect(bonusOf(cfg() as BaseConfig, w).pts).toBe(10 + 35 + 50); expect(bonusOf(cfg({ wall: "crystal2" }) as BaseConfig, w).pts).toBe(15 + 50 + 60);
  });
  it("有人连满横行就在那一轮结束后终局，平分看横行数", () => {
    const s = clean(); s.center = [4];
    for (let c = 0; c < 4; c++) s.players[1].wall[0][c] = c;
    s.players[1].lines[0] = { c: 4, n: 1, j: 0 }; s.players[1].score = 0; s.players[0].score = 9;
    applyBase(s, 0, { t: "take", from: -1, color: 4, line: 4 });
    expect(s.phase).toBe("ended"); // 0 号：9-1=8；1 号：5+2=7
    expect(s.results!.map(r => [r.seat, r.total, r.rank])).toEqual([[0, 8, 1], [1, 7, 2]]);
  });
  it("灰面：没有合法位置时整行掉地板", () => {
    const s = clean(2, { wall: "gray" }); s.center = [4]; const p = s.players[1];
    p.wall[0] = [null, 1, 2, 3, null]; p.wall[1][0] = 0; p.wall[2][4] = 0; p.lines[0] = { c: 0, n: 1, j: 0 }; p.score = 5;
    applyBase(s, 0, { t: "take", from: -1, color: 4, line: 4 });
    expect(p.score).toBe(4); expect(p.wall[0][0]).toBeNull();
  });
  it("水晶印色格翻倍，地板扣分用新表", () => {
    const s = clean(2, { wall: "crystal" }); s.center = [4]; const p = s.players[1];
    p.lines[1] = { c: 4, n: 2, j: 0 }; p.score = 10; p.floor = [0, 0, 0];
    applyBase(s, 0, { t: "take", from: -1, color: 4, line: 4 });
    expect(waitingBase(s)).toContain(1); applyBase(s, 1, { t: "lay", col: 0 }); expect(p.score).toBe(10 + 2 - 2);
  });
  it("特殊工厂：剩砖留下、分左右、挡砖、大工厂限制、彩虹各拿一块", () => {
    let s = clean(); s.factories[0] = { id: 0, kind: "stay", tiles: [0, 1, 1, 2] };
    applyBase(s, 0, { t: "take", from: 0, color: 1, line: 1 }); expect(s.factories[0].tiles).toEqual([0, 2]); expect(s.center).toEqual([]);
    s = clean(); s.factories[1] = { id: 1, kind: "split", tiles: [0, 1, 1, 2] };
    expect(() => applyBase(structuredClone(s), 0, { t: "take", from: 1, color: 1, line: 1 })).toThrow("左边或右边");
    applyBase(s, 0, { t: "take", from: 1, color: 1, line: 1, split: { 0: "L", 2: "R" } }); expect(s.factories[0].tiles).toEqual([0]); expect(s.factories[2].tiles).toEqual([2]);
    s = clean(); s.factories[0] = { id: 0, kind: "guard", tiles: [1, 1, 1, 2] };
    applyBase(s, 0, { t: "take", from: 0, color: 1, line: 0 }); expect(s.players[0].guard).toBe(1); expect(s.players[0].floor).toEqual([1]);
    s = clean(); s.factories[0] = { id: 0, kind: "big", tiles: [0, 0, 1, 1, 2, 2] }; s.factories[1].tiles = [3]; s.center = [4];
    expect(() => applyBase(structuredClone(s), 0, { t: "take", from: 0, color: 0, line: 1 })).toThrow("大工厂");
    applyBase(s, 0, { t: "take", from: 1, color: 3, line: 0 }); applyBase(s, 1, { t: "take", from: 0, color: 0, line: 1 });
    s = clean(); s.factories[0] = { id: 0, kind: "rainbow", tiles: [0, 0, 1, 2] };
    applyBase(s, 0, { t: "rainbow", from: 0, lines: { 0: 0, 1: 1, 2: FLOOR } }); expect(s.center).toEqual([0]); expect(s.players[0].floor).toEqual([2]);
  });
  it("百搭：满线贴百搭，占住那个颜色的位置，同色奖励不算它", () => {
    const s = clean(2, { joker: true }); s.center = [4]; const p = s.players[1]; p.lines[2] = { c: 0, n: 2, j: 1 };
    applyBase(s, 0, { t: "take", from: -1, color: 4, line: 4 });
    expect(p.wall[2][colOf(2, 0)]).toBe(5); s.turn = 1; s.center = [0]; s.factories.forEach(f => (f.tiles = []));
    expect(() => applyBase(s, 1, { t: "take", from: -1, color: 0, line: 2 })).toThrow("已经贴了");
  });
  it("翻倍色标：每人一次，用掉就没了", () => {
    const s = clean(2, { double: true }); s.center = [4]; s.players[0].lines[0] = { c: 0, n: 1, j: 0 }; s.players[0].lines[1] = { c: 0, n: 2, j: 0 };
    applyBase(s, 0, { t: "take", from: -1, color: 4, line: 4 });
    applyBase(s, 0, { t: "lay", col: 0, x2: true }); expect(s.doubles[0]).toBe(false); expect(s.players[0].usedDouble).toBe(true);
    expect(s.players[0].score).toBe(2 + 1 - 1);
  });
  it("模块冲突说明原因；默认设置照常", () => {
    expect(baseConflict(cfg({ joker: true, wall: "gray" }) as BaseConfig)).toBeTruthy(); expect(() => normalizeBase(cfg({ joker: true, factory: "choc" }))).toThrow();
    expect(normalizeBase(undefined)).toEqual(cfg());
  });
  it("玩家看到的数据里没有种子和袋子明细", () => { const v = viewBase(createBase(ids(2), cfg(), 3)) as object; expect(v).not.toHaveProperty("seed"); expect(v).not.toHaveProperty("bag"); expect(v).not.toHaveProperty("lid"); });
  const configs: Partial<BaseConfig>[] = [{}, { wall: "gray" }, { wall: "crystal" }, { wall: "crystal2" }, { factory: "choc" }, { wall: "gray", factory: "choc" }, { factory: "gift18" }, { factory: "rainbow" }, { factory: "big" }, { wall: "crystal", factory: "big" }, { joker: true }, { double: true }, { double: true, wall: "gray", factory: "gift18" }];
  for (const c of configs) it("人机和乱走整局不出错 " + JSON.stringify(c), () => { for (const n of [2, 3, 4]) for (let i = 0; i < 12; i++) { play(n, cfg(c), i * 97 + n, false, i === 0); play(n, cfg(c), i * 31 + n, true); } }, 60000);
  it("困难档明显强于普通档", () => {
    let win = 0; const N = 24;
    for (let g = 0; g < N; g++) { const s = createBase(ids(2), cfg(), g + 500); while (s.phase === "playing") { const seat = waitingBase(s)[0]; applyBase(s, seat, botBase(s, seat, seat === g % 2 ? "hard" : "normal")); } if (s.results!.find(r => r.seat === g % 2)!.rank === 1) win++; }
    expect(win / N).toBeGreaterThan(.55);
  }, 60000);
});
