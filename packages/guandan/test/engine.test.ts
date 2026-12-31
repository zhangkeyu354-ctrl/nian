import { describe, expect, it } from "vitest";
import { beats, deckOf, plays, power, rank, read, type Play } from "../src/cards.ts";
import { apply, DEFAULT, giveable, ranking, setup, teamOf, viewFor, waiting, type Opts, type State } from "../src/engine.ts";
import { neat } from "../src/sort.ts";
import { think } from "../src/bot.ts";

const S = "SHCD", R: Record<string, number> = { J: 11, Q: 12, K: 13, A: 14 };
/** "7H 7S' 小 大'"：带 ' 的是第二副 */
const cards = (text: string) => text.split(" ").map(t => { const d = (t.match(/['"]/)?.[0] === "'" ? 1 : t.includes('"') ? 2 : 0) * 54, x = t.replace(/['"]/g, ""); return d + (x === "小" ? 52 : x === "大" ? 53 : ((R[x.slice(0, -1)] ?? Number(x.slice(0, -1))) - 2) * 4 + S.indexOf(x.at(-1)!)); });
const top = (text: string, lv = 2, d = 2) => read(cards(text), lv, d)[0] as Play | undefined, kind = (text: string, lv = 2) => { const p = top(text, lv); return p ? `${p.k}${p.key}` : null; };
const rng = (seed: number) => (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor(seed / 0x7fffffff * n) % n; };
const over = (a: string, b: string, lv = 2) => beats(top(a, lv)!, top(b, lv)!);

describe("牌型", () => {
  it("七种普通牌型", () => {
    expect(kind("7S")).toBe("one7"); expect(kind("7S 7D")).toBe("two7"); expect(kind("7S 7D 7C")).toBe("three7"); expect(kind("7S 7D 7C 3S 3D")).toBe("full7"); expect(kind("3S 4D 5C 6S 7D")).toBe("run7"); expect(kind("3S 3D 4S 4D 5S 5D")).toBe("tube5"); expect(kind("3S 3D 3C 4S 4D 4C")).toBe("plate4");
    for (const bad of ["7S 8S", "3S 4S 5S 6S", "3S 4D 5C 6S 7D 8S", "3S 3D 5S 5D 6S 6D", "7S 7D 7C 3S", "小 大", "3S 4D 5C 6S 小"]) expect(kind(bad), bad).toBeNull();
  });
  it("A 能当 1 也能当最大，不能转圈", () => { expect(kind("AS 2D 3C 4S 5D", 9)).toBe("run5"); expect(kind("10S JD QC KS AD", 9)).toBe("run14"); expect(kind("QS KD AC 2S 3D", 9)).toBeNull(); expect(kind("AS AD 2S 2D 3S 3D", 9)).toBe("tube3"); expect(kind("AS AD AC 2S 2D 2C", 9)).toBe("plate2"); expect(kind("KS KD KC AS AD AC", 9)).toBe("plate14"); });
  it("级牌单出比 A 大、比小王小，放进顺子照原来的点数", () => { expect(over("7S", "AS", 7)).toBe(true); expect(over("小", "7S", 7)).toBe(true); expect(kind("5S 6D 7C 8S 9D", 7)).toBe("run9"); expect(over("6S 7D 8C 9S 10D", "5S 6D 7C 8S 9D", 7)).toBe(true); expect(over("7S 7D 7C 3S 3D", "AS AD AC 4S 4D", 7)).toBe(true); });
  it("三带二只比三张，可以带一对王", () => { expect(over("8S 8D 8C 3S 3D", "7S 7D 7C AS AD")).toBe(true); expect(kind("8S 8D 8C 小 小'")).toBe("full8"); expect(kind("8S 8D 8C 小 大")).toBeNull(); });
  it("炸弹从小到大：四张、五张、同花顺、六张、四王", () => {
    const list = ["AS AD AC AH", "3S 3D 3C 3H 3S'", "4S 5S 6S 7S 8S", "3S 3D 3C 3H 3S' 3D'", "3S 3D 3C 3H 3S' 3D' 3C' 3H'", "小 小' 大 大'"]; for (let i = 1; i < list.length; i++) { expect(over(list[i], list[i - 1])).toBe(true); expect(over(list[i - 1], list[i])).toBe(false); }
    expect(over("4S 4D 4C 4H", "3S 3D 3C 3H")).toBe(true); expect(over("5S 6S 7S 8S 9S", "4H 5H 6H 7H 8H")).toBe(true); expect(over("5S 6S 7S 8S 9S", "5H 6H 7H 8H 9H")).toBe(false); expect(over("3S 3D 3C 3H", "10S JD QC KS AD")).toBe(true);
  });
  it("逢人配：配什么都行，就是不能当王", () => {
    expect(kind("7H 9S 9D 9C", 7)).toBe("bomb9"); expect(kind("4S 5S 6S 8S 7H", 7)).toBe("flush8"); expect(kind("4S 5D 6S 8S 7H", 7)).toBe("run8"); expect(kind("7H 小", 7)).toBeNull(); expect(kind("7H", 7)).toBe("one15"); expect(kind("7H 7H'", 7)).toBe("two15");
    const two = read(cards("3S 3D 4S 4D 7H"), 7); expect(two.map(p => p.key)).toEqual([4, 3]); expect(two[1].face.map(f => 2 + (f >> 2))).toEqual([3, 3, 3, 4, 4]); expect(read(cards("4S 5S 6S 8S 7H"), 7).map(p => p.k)).toEqual(["flush", "run"]); expect(read(cards("3S 4D 5C 7H 7H'"), 7).filter(p => p.k === "run").map(p => p.key)).toEqual([7, 6, 5]);
    expect(kind("9S 9D 9C 9H 9S' 9D' 9C' 9H' 7H 7H'", 7)).toBe("bomb9");
  });
  it("三副牌：四王夹在十张和十一张中间，六王最大", () => { const p = (t: string) => power(top(t, 2, 3)!, 3); expect(p("小 小' 大 大'")).toBe(10.5); expect(p("小 小' 小\" 大 大' 大\"")).toBe(100); });
  it("能出的牌一手不漏，也不会多", () => { const r = rng(5); for (let i = 0; i < 150; i++) { const d = i % 4 ? 2 : 3, lv = 2 + i % 13, h = deckOf(d).map(c => [r(1e6), c]).sort((a, b) => a[0] - b[0]).slice(0, 27).map(x => x[1]), all = plays(h, lv, null, d); for (const p of all) expect(read(p.cards, lv, d).some(q => q.k === p.k && q.key === p.key)).toBe(true); for (let j = 0; j < 40; j++) { const pick = [...h].sort(() => r(3) - 1).slice(0, 1 + j % 8); for (const q of read(pick, lv, d)) expect(all.some(p => p.k === q.k && p.key === q.key && p.cards.length === q.cards.length)).toBe(true); } } });
  it("理牌一张不多一张不少", () => { const r = rng(9); for (let i = 0; i < 120; i++) { const lv = 2 + i % 13, h = deckOf(2).map(c => [r(1e6), c]).sort((a, b) => a[0] - b[0]).slice(0, 27 - i % 20).map(x => x[1]); expect(neat(h, lv).sets.flatMap(p => p.cards).sort((a, b) => a - b)).toEqual([...h].sort((a, b) => a - b)); } });
});

const table = (opts: Partial<Opts> = {}, seed = 3) => setup({ ...DEFAULT, ...opts }, rng(seed));
/** 摆好四家的牌，从 turn 开始出 */
const fix = (hands: string[], turn = 0, more: Partial<State> = {}) => { const s = table(); s.hands = hands.map(h => h ? cards(h) : []); Object.assign(s, { turn, phase: "play", gifts: [], last: null, out: [], ...more }); return s; };
const play = (s: State, p: number, t: string) => apply(s, p, { type: "PLAY", cards: cards(t) }, rng(1)), pass = (s: State, ...ps: number[]) => ps.forEach(p => apply(s, p, { type: "PASS" }, rng(1)));
/** 直接打成某个名次 */
const finish = (s: State, order: number[]) => { s.hands = s.hands.map(() => []); const last = order.at(-1)!; for (const p of order) s.hands[p] = cards("3S"); s.hands[last] = cards("3S 4S"); s.phase = "play"; s.gifts = []; for (const p of order) { if (s.phase !== "play") break; s.turn = p; s.last = null; apply(s, p, { type: "PLAY", cards: cards("3S") }, rng(1)); } };

describe("出牌", () => {
  it("要压得住才能出；三家不要就重新领出", () => { const s = fix(["5S 9S 3D", "4S 8S 3C", "7S 6S 3H", "10S JS 4D"]); expect(() => pass(s, 0)).toThrow("你领出"); play(s, 0, "5S"); expect(() => play(s, 1, "4S")).toThrow("压不住"); expect(() => play(s, 2, "7S")).toThrow("还没轮到你"); play(s, 1, "8S"); pass(s, 2, 3, 0); expect(s.turn).toBe(1); expect(s.last).toBeNull(); expect(() => play(s, 1, "4S 3C")).toThrow("凑不成"); expect(() => play(s, 1, "AS")).toThrow("不在你手里"); });
  it("接风：走完的人没人压，他对家领出", () => { const s = fix(["AS", "4S 8S", "7S 6S", "10S JS"]); play(s, 0, "AS"); pass(s, 1, 2, 3); expect(s.turn).toBe(2); expect(s.last).toBeNull(); });
  it("走完的人被压过，照常往下轮", () => { const s = fix(["AS", "4S 小", "7S 6S", "10S JS"]); play(s, 0, "AS"); play(s, 1, "小"); pass(s, 2, 3); expect(s.turn).toBe(1); });
  it("别人的牌看不到，剩十张以内才报数", () => { const s = table(), v = viewFor(s, 0), text = JSON.stringify(v); expect(v.hand_).toHaveLength(27); expect(v.left).toEqual([27, null, null, null]); expect(text).not.toContain(JSON.stringify(s.hands[1])); s.hands[1] = s.hands[1].slice(0, 10); expect(viewFor(s, 0).left[1]).toBe(10); s.hands[0] = []; expect(viewFor(s, 0).mateHand[0]).toEqual({ who: 2, cards: s.hands[2] }); });
});
describe("升级和过 A", () => {
  it("一二游升 3 级，一三游 2 级，一四游 1 级；对手双下时直接结束", () => { for (const [order, up] of [[[0, 2, 1, 3], 3], [[0, 1, 2, 3], 2], [[0, 1, 3, 2], 1]] as [number[], number][]) { const s = table(); finish(s, order); expect(s.score!.up).toBe(up); expect(s.lv).toEqual([2 + up, 2]); expect(s.level).toBe(2 + up); expect(s.phase).toBe("score"); } const s = table({ big: 4 }); finish(s, [1, 3, 0, 2]); expect(s.lv).toEqual([2, 6]); });
  it("A 必打：升级最多到 A；过 A 要头游而且搭档不是末游", () => {
    const at = (lv: [number, number], host: number, order: number[], more: Partial<Opts> = {}, fails: [number, number] = [0, 0]) => { const s = table(more); Object.assign(s, { lv, host, level: lv[host], fails }); finish(s, order); return s; };
    expect(at([13, 2], 0, [0, 2, 1, 3]).lv[0]).toBe(14); let s = at([14, 5], 0, [0, 1, 2, 3]); expect(s.phase).toBe("over"); expect(s.winner).toBe(0); expect(ranking(s).slice(0, 2)).toEqual([0, 2]);
    s = at([14, 5], 0, [0, 1, 3, 2]); expect(s.phase).toBe("score"); expect(s.level).toBe(14); s = at([14, 5], 1, [0, 2, 1, 3]); expect(s.phase).toBe("score"); expect(s.level).toBe(14); // 打的是对方的级，不算过 A
    s = at([14, 5], 0, [1, 3, 0, 2], { back: true }, [2, 0]); expect(s.lv).toEqual([2, 8]); expect(s.score!.fell).toBe(0); expect(at([14, 5], 0, [1, 3, 0, 2], {}, [2, 0]).lv[0]).toBe(14);
  });
  it("六人局：按 5 4 3 3 1 0 算分差", () => { for (const [order, up] of [[[0, 2, 4, 1, 3, 5], 3], [[0, 2, 1, 4, 3, 5], 3], [[0, 1, 2, 3, 4, 5], 1], [[0, 1, 3, 5, 2, 4], 0], [[0, 2, 1, 3, 4, 5], 2]] as [number[], number][]) { const s = table({ mode: "six" }); finish(s, order); expect(s.score!.up, order.join()).toBe(up); } });
});
describe("进贡", () => {
  const next = (order: number[], seed = 1, more: Partial<Opts> = {}) => { for (let k = seed; k < seed + 60; k++) { const s = table(more, k); finish(s, order); for (const p of s.ring) apply(s, p, { type: "NEXT" }, rng(k)); if (!s.resist) return s; } throw Error("一直抗贡"); };
  it("单贡：下游给上游，还一张 10 以内的，下游先出", () => { const s = next([0, 1, 2, 3]); expect(s.gifts).toHaveLength(1); const g = s.gifts[0]; expect([g.from, g.to]).toEqual([3, 0]); expect(waiting(s)).toEqual([0]); expect(s.hands[0]).toHaveLength(28); const bad = s.hands[0].find(c => rank(c) > 10); expect(() => apply(s, 0, { type: "GIVE", card: bad! }, rng(1))).toThrow("只能还"); apply(s, 0, { type: "GIVE", card: giveable(s.hands[0], s.level)[0] }, rng(1)); expect(s.phase).toBe("play"); expect(s.turn).toBe(3); expect(s.hands.map(h => h.length)).toEqual([27, 27, 27, 27]); });
  it("双贡：大的给头游，给头游的人先出；还牌只有两边看得到", () => { const s = next([0, 2, 1, 3]); expect(s.gifts.map(g => g.to)).toEqual([0, 2]); const w = (c: number) => rank(c) === s.level ? 15 : rank(c); expect(w(s.gifts[0].card)).toBeGreaterThanOrEqual(w(s.gifts[1].card)); if (w(s.gifts[0].card) === w(s.gifts[1].card)) expect(s.gifts[0].from).toBe(1); expect(s.turn).toBe(s.gifts[0].from); const c = giveable(s.hands[0], s.level)[0]; apply(s, 0, { type: "GIVE", card: c }, rng(1)); expect(viewFor(s, 2).gifts[0].back).toBe(-1); expect(viewFor(s, s.gifts[0].from).gifts[0].back).toBe(c); });
  it("大王全在进贡方就抗贡，头游先出；关掉进贡也是头游先出", () => { let got = 0; for (let k = 1; k < 80 && !got; k++) { const s = table({}, k); finish(s, [0, 2, 1, 3]); for (const p of s.ring) apply(s, p, { type: "NEXT" }, rng(k)); if (s.resist) { got++; expect(s.phase).toBe("play"); expect(s.turn).toBe(0); expect([...s.hands[1], ...s.hands[3]].filter(c => rank(c) === 17)).toHaveLength(2); } } expect(got).toBe(1); const s = next([1, 0, 3, 2], 1, { tribute: false }); expect(s.gifts).toHaveLength(0); expect(s.turn).toBe(1); });
});
describe("整局", () => {
  it.each([["升级赛", {}], ["不洗牌", { shuffle: false }], ["A 不过退 2", { back: true, big: 4 }], ["四副", { hands: 4 }], ["团团转", { mode: "turn", hands: 4 }], ["六人", { mode: "six", start: 10 }]] as [string, Partial<Opts>][])("%s：电脑从头打到底，牌一张不少", (_, o) => {
    const r = rng(11), s = setup({ ...DEFAULT, start: 10, ...o }, r); let n = 0; while (s.phase !== "over") { expect(n++).toBeLessThan(9000); const p = waiting(s)[0]; apply(s, p, think(s, p, r)!, r); if (s.phase === "play" || s.phase === "gift") expect(s.hands.flat().length + s.pile.length).toBe(s.decks * 54); }
    if (o.mode === "turn") { expect(s.points.reduce((a, b) => a + b, 0)).toBe(4 * 12); expect(s.hand).toBe(4); expect(s.winner).toBeNull(); } else expect(s.winner).not.toBeNull();
  });
  it("团团转：抓到同一张明牌的两个人坐对家", () => { for (let k = 1; k < 30; k++) { const s = table({ mode: "turn", hands: 4 }, k); if (s.mate !== null) { expect(teamOf(s, s.mate)).toBe(teamOf(s, s.turn)); expect(s.hands[s.mate].some(c => c % 54 === s.flip! % 54)).toBe(true); } else expect(s.hands[s.turn].filter(c => c % 54 === s.flip! % 54)).toHaveLength(2); } });
});
