import { describe, expect, it } from "vitest";
import { keeps, kindOf, SPECIES, TOTAL, type Mode } from "../src/data.ts";
import { apply, nextRound, robinStep, setup, tally, trapped, viewFor, won, type State } from "../src/engine.ts";
import { choose } from "../src/bot.ts";

const rand = (seed: number) => { let x = seed || 1; return (n: number) => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) % n; }; };
const [FL, OWL, TOU, DUCK, PAR, MAG, , ROB] = SPECIES.map((_, i) => i);
/** 按鸟种拿牌，每张只拿一次 */
const dealer = () => { const used = Array(8).fill(0); return (...k: number[]) => k.map(x => SPECIES.slice(0, x).reduce((a, s) => a + s.count, 0) + used[x]++); };
const all = (s: State) => [...s.deck, ...s.discard, ...s.rows.flat(), ...s.hands.flat(), ...s.kept.flat()].sort((a, b) => a - b);
/** 摆一个指定的局面，剩下的牌都进牌堆 */
function scene(o: { rows: number[][]; hands: number[][]; kept?: number[][]; mode?: Mode; deckTop?: number[]; short?: number }) {
  const c = dealer(), s = setup(o.hands.length, { mode: o.mode ?? "standard", extra: 0 }, rand(3), 0); s.rows = o.rows.map(r => c(...r)); s.hands = o.hands.map(h => c(...h)); s.kept = (o.kept ?? o.hands.map(() => [])).map(k => c(...k));
  const top = c(...(o.deckTop ?? [])).reverse(), used = new Set([...s.rows.flat(), ...s.hands.flat(), ...s.kept.flat(), ...top]); s.deck = [...Array.from({ length: TOTAL }, (_, i) => i).filter(i => !used.has(i)), ...top]; s.discard = []; if (o.short !== undefined) s.deck = s.deck.slice(s.deck.length - o.short); return s;
}
const kinds = (a: number[]) => a.map(kindOf), REST = [[OWL, DUCK], [OWL, DUCK], [OWL, DUCK]], go = rand(9);

describe("方鸟规则", () => {
  it("110 张 8 种，开局四排各三种，发 8 张手牌", () => {
    expect(SPECIES.map(s => s.count)).toEqual([7, 10, 10, 13, 13, 17, 20, 20]);
    for (const [mode, p, deck] of [["standard", 2, 80], ["standard", 5, 53], ["expert", 4, 66], ["steal", 3, 71], ["robin", 1, 80]] as const) { const s = setup(p, { mode, extra: 0 }, rand(p)); expect(s.deck).toHaveLength(deck); expect(s.discard).toEqual([]); for (const r of s.rows) expect(new Set(kinds(r)).size).toBe(3); expect(s.hands.every(h => h.length === 8)).toBe(true); expect(all(s)).toEqual(Array.from({ length: TOTAL }, (_, i) => i)); }
    expect(setup(1, { mode: "robin", extra: 2 }, rand(1)).kept.map(k => k.length)).toEqual([1, 3]);
  });
  it("夹到最近的同种鸟为止，两头分别算", () => {
    const c = dealer(), row = c(OWL, OWL, PAR, PAR, DUCK);
    expect(kinds(trapped(row, PAR, "r"))).toEqual([DUCK]); expect(kinds(trapped(row, PAR, "l"))).toEqual([OWL, OWL]); expect(trapped(row, OWL, "l")).toEqual([]); expect(trapped(row, FL, "l")).toEqual([]);
  });
  it("规则书的例子：两只鹦鹉夹走火烈鸟和猫头鹰，只剩鹦鹉就补到两种", () => {
    const s = scene({ rows: [[FL, OWL, PAR], ...REST], hands: [[PAR, PAR, MAG], [ROB]], deckTop: [PAR, TOU] }); apply(s, 0, { type: "LAY", kind: PAR, row: 0, side: "l" }, go);
    expect(kinds(s.hands[0])).toEqual([MAG, FL, OWL]); expect(kinds(s.rows[0])).toEqual([PAR, PAR, PAR, PAR, TOU]); expect(s.step).toBe("flock"); expect(() => apply(s, 0, { type: "DRAW" }, go)).toThrow();
  });
  it("没夹到才能摸两张，也可以不摸", () => {
    const at = () => { const s = scene({ rows: [[FL, OWL, PAR], ...REST], hands: [[MAG, MAG, ROB], [ROB]] }); apply(s, 0, { type: "LAY", kind: MAG, row: 0, side: "r" }, go); expect(s.step).toBe("draw"); return s; };
    const a = at(); apply(a, 0, { type: "DRAW" }, go); expect(a.hands[0]).toHaveLength(3); expect(viewFor(a, 1).log.at(-1)!.b).toMatchObject({ t: "draw", hidden: null, n: 2 }); expect(viewFor(a, 1).hand).toHaveLength(1);
    const b = at(); apply(b, 0, { type: "PASS" }, go); apply(b, 0, { type: "PASS" }, go); expect(b.active).toBe(1);
  });
  it("成群：小群留一只，大群留两只，其余全弃，一回合一次", () => {
    expect([5, 6, 7, 8].map(n => keeps(MAG, n))).toEqual([1, 1, 2, 2]);
    for (const [n, keep] of [[5, 1], [7, 2], [8, 2]]) { const s = scene({ rows: [[FL, OWL, PAR], ...REST], hands: [[TOU, ROB, ...Array(n).fill(MAG)], [ROB]] }); apply(s, 0, { type: "LAY", kind: TOU, row: 0, side: "r" }, go); apply(s, 0, { type: "PASS" }, go); expect(() => apply(s, 0, { type: "FLOCK", kind: ROB }, go)).toThrow("张数"); apply(s, 0, { type: "FLOCK", kind: MAG }, go); expect(s.kept[0]).toHaveLength(keep); expect(s.discard).toHaveLength(n - keep); expect(s.active).toBe(1); }
  });
  it("最后一手夹到牌就不算出完；没夹到又不摸才换轮，换轮后由出完的人先手", () => {
    const s = scene({ rows: [[FL, OWL, PAR], ...REST], hands: [[PAR], [ROB, ROB]] }); apply(s, 0, { type: "LAY", kind: PAR, row: 0, side: "l" }, go); apply(s, 0, { type: "PASS" }, go); expect(s.step).toBe("lay"); expect(s.active).toBe(1);
    const t = scene({ rows: [[FL, OWL, PAR], ...REST], hands: [[MAG], [ROB, ROB]] }), rows = structuredClone(t.rows.slice(1)); apply(t, 0, { type: "LAY", kind: MAG, row: 0, side: "l" }, go); expect(t.step).toBe("draw"); apply(t, 0, { type: "PASS" }, go); apply(t, 0, { type: "PASS" }, go); expect(t.step).toBe("round"); expect(t.discard).toHaveLength(2); nextRound(t, go); expect(t.hands.map(h => h.length)).toEqual([8, 8]); expect(t.active).toBe(0); expect(t.round).toBe(2); expect(t.rows.slice(1)).toEqual(rows);
  });
  it("七种不同，或者两种各三只就赢，先看赢没赢再看手牌空没空", () => {
    const c = dealer(); expect(won(c(0, 1, 2, 3, 4, 5))).toBe(null); expect(won(c(0, 1, 2, 3, 4, 5, 6))).toBe("seven"); expect(won(c(1, 1, 1, 2, 2))).toBe(null); expect(won(c(1, 1, 1, 2, 2, 2))).toBe("pairs"); expect(won(c(7, 7, 7, 7, 7, 7))).toBe(null);
    const s = scene({ rows: [[FL, OWL, PAR], ...REST], hands: [[TOU, FL, FL], [ROB]], kept: [[1, 2, 3, 4, 5, 6], []] }); apply(s, 0, { type: "LAY", kind: TOU, row: 0, side: "r" }, go); apply(s, 0, { type: "PASS" }, go); apply(s, 0, { type: "FLOCK", kind: FL }, go); expect(s.step).toBe("over"); expect(s.winners).toEqual([0]); expect(s.round).toBe(1);
  });
  it("发不齐每人 8 张：比收藏张数，手里的不算，一样多一起赢", () => {
    const s = scene({ rows: [[FL, OWL, PAR], ...REST], hands: [[MAG], [ROB, ROB], []], kept: [[1], [2, 2], [3, 4]], short: 5 }); apply(s, 0, { type: "LAY", kind: MAG, row: 0, side: "l" }, go); apply(s, 0, { type: "PASS" }, go); apply(s, 0, { type: "PASS" }, go); nextRound(s, go); expect(s.winners).toEqual([1, 2]); expect(s.why).toBe("short");
  });
  it("牌堆空了先洗弃牌；都没有时不能摸，欠着的那排有牌再补", () => {
    const s = scene({ rows: [[FL, PAR], ...REST], hands: [[PAR, ROB, MAG, MAG, MAG, MAG, MAG], [ROB, TOU]], short: 0 }); apply(s, 0, { type: "LAY", kind: PAR, row: 0, side: "l" }, go); expect(kinds(s.rows[0])).toEqual([PAR, PAR]); expect(s.step).toBe("flock"); apply(s, 0, { type: "FLOCK", kind: MAG }, go); expect(new Set(kinds(s.rows[0])).size).toBe(2);
    apply(s, 1, { type: "LAY", kind: TOU, row: 1, side: "l" }, go); expect(s.step).toBe("draw"); s.deck = s.deck.slice(0, 1); s.discard = [s.discard[0] ?? 0]; apply(s, 1, { type: "DRAW" }, go); expect(s.hands[1]).toHaveLength(3);
  });
  it("抢收藏：只能从手牌最多的对手拿，抢完先看赢没赢", () => {
    const s = scene({ mode: "steal", rows: [[FL, OWL, PAR], ...REST], hands: [[MAG], [ROB, ROB], [DUCK, DUCK, DUCK], [TOU, TOU, TOU]], kept: [[0, 1, 2, 3, 4, 5], [OWL], [TOU], [ROB]] }); apply(s, 0, { type: "LAY", kind: MAG, row: 0, side: "l" }, go); apply(s, 0, { type: "PASS" }, go); apply(s, 0, { type: "PASS" }, go);
    expect(s.step).toBe("steal"); expect(() => apply(s, 0, { type: "STEAL", seat: 1, card: s.kept[1][0] }, go)).toThrow(); apply(s, 0, { type: "STEAL", seat: 3, card: s.kept[3][0] }, go); expect(s.winners).toEqual([0]);
    const none = scene({ mode: "steal", rows: [[FL, OWL, PAR], ...REST], hands: [[MAG], [ROB, ROB], [DUCK]], kept: [[0], [], [TOU]] }); for (const m of [{ type: "LAY", kind: MAG, row: 0, side: "l" }, { type: "PASS" }, { type: "PASS" }] as const) apply(none, 0, m, go); expect(none.step).toBe("round");
  });
  it("罗宾：四排各翻一张，夹得多的一头，一样多放右边，能成的群全成", () => {
    const s = scene({ mode: "robin", rows: [[FL, OWL, PAR, TOU], [MAG, OWL, DUCK, TOU], [OWL, DUCK], [OWL, DUCK]], hands: [[ROB], [FL, FL, OWL, OWL, OWL]], deckTop: [PAR, DUCK, ROB, ROB] }); s.active = 1; s.step = "robin";
    robinStep(s, go); expect(kinds(s.rows[0])[0]).toBe(PAR); robinStep(s, go); expect(kinds(s.rows[1])).toEqual([DUCK, DUCK, TOU]); robinStep(s, go); expect(kinds(s.rows[2]).at(-1)).toBe(ROB); robinStep(s, go); const before = s.kept[1].length; robinStep(s, go); robinStep(s, go); expect(s.kept[1].length - before).toBeGreaterThanOrEqual(3); expect(tally(s.hands[1])[FL]).toBe(0); expect(viewFor(s, 0).open).toEqual(s.hands[1]);
    while (s.step === "robin") robinStep(s, go); expect(s.active).toBe(0);
  });
  it("所有人数和玩法，电脑都能打到结束，牌一张不多一张不少", () => {
    const turns: Record<string, number[]> = {};
    for (const [mode, seats] of [["standard", [2, 3, 4, 5]], ["expert", [2, 5]], ["steal", [2, 4, 5]], ["robin", [1]]] as [Mode, number[]][]) for (const n of seats) for (let g = 0; g < 25; g++) {
      const rng = rand(g * 97 + n + 1), s = setup(n, { mode, extra: 0 }, rng); let k = 0;
      while (s.step !== "over") { expect(++k).toBeLessThan(4000); if (s.step === "round") nextRound(s, rng); else if (s.step === "robin") robinStep(s, rng); else apply(s, s.active, choose(viewFor(s, s.active), s.active, rng), rng); expect(all(s)).toHaveLength(TOTAL); }
      expect(new Set(all(s)).size).toBe(TOTAL); expect(s.winners.length).toBeGreaterThan(0); (turns[mode + n] ??= []).push(s.turn);
    }
    console.log(Object.entries(turns).map(([k, v]) => `${k} 平均 ${Math.round(v.reduce((a, b) => a + b, 0) / v.length)} 回合`).join("，"));
  });
});
