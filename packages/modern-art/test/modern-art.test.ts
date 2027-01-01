import { describe, expect, it } from "vitest";
import { choose, timeout } from "../src/bot.ts";
import { BASE, CARDS, CHOICES, cleanOpts, type Opts, type Type } from "../src/data.ts";
import { advance, apply, auto, finals, payment, rankOf, ready, setup, viewFor, waiting, worth, type State } from "../src/engine.ts";

const seeded = (seed: number) => { let x = seed * 2654435761 >>> 0 || 1; return (n: number) => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % n; }; };
const rng = seeded(7), card = (a: number, t: Type, k = 0) => CARDS.filter(c => c.a === a && c.t === t)[k].id;
/** 摆好手牌，从 0 号开始卖 */
function table(hands: number[][], opts: Partial<Opts> = {}, set: Partial<State> = {}) { const s = setup(hands.length, { ...BASE, ...opts }, rng, 0); s.hands = hands.map(h => [...h]); Object.assign(s, set); return s; }
const go = (s: State) => { let k = 0; while (auto(s) && auto(s) !== "hammer") { if (++k > 40) throw Error("停不下来"); advance(s, rng); if (s.step === "sold" || s.step === "stop") break; } };
const play = (s: State, p: number, c: number) => { apply(s, p, { type: "PLAY", card: c }); advance(s, rng); };
const F = [card(4, "open"), card(4, "open", 1), card(4, "sealed")];

describe("牌和发牌", () => {
  it("70 张，五位画家 12 到 16 张，双拍 12 张", () => { expect(CARDS).toHaveLength(70); expect([0, 1, 2, 3, 4].map(a => CARDS.filter(c => c.a === a).length)).toEqual([12, 13, 14, 15, 16]); expect(CARDS.filter(c => c.t === "double")).toHaveLength(12); });
  it.each([[2, 9, 34], [3, 10, 40], [4, 9, 34], [5, 8, 30]])("%i 人第一季每人 %i 张，牌堆剩 %i", (n, h, d) => { const s = setup(n, BASE, rng); expect(s.hands.every(x => x.length === h)).toBe(true); expect(s.deck).toHaveLength(d); expect(s.cash).toEqual(Array(n).fill(100)); });
  it("三人加空席：按四份发", () => { const s = setup(3, { ...BASE, ghost: true }, rng); expect([...s.hands, ...s.ghosts].map(h => h.length)).toEqual([9, 9, 9, 9]); });
});
describe("排名和价钱", () => {
  it("C01–C04", () => { expect(rankOf([5, 3, 3, 0, 1])).toEqual([0, 1, 2]); expect(worth([5, 3, 3, 0, 1], [0, 0, 0, 0, 0])).toEqual([30, 20, 10, 0, 0]); expect(worth([0, 0, 0, 0, 5], [30, 20, 10, 0, 0])).toEqual([0, 0, 0, 0, 30]); expect(worth([3, 5, 0, 1, 0], [30, 20, 10, 0, 0])).toEqual([50, 50, 0, 10, 0]); expect(worth([2, 0, 0, 1, 0], [0, 0, 0, 0, 0])).toEqual([30, 0, 0, 20, 0]); });
  it("B06–B09 双拍分钱", () => {
    expect(payment(31, [0, 1], 2, "second")).toEqual([{ to: 1, n: 31 }]); expect(payment(31, [0, 1], 2, "even")).toEqual([{ to: 0, n: 15 }, { to: 1, n: 16 }]);
    expect(payment(31, [0, 1], 0, "second")).toEqual([{ to: 1, n: 31 }]); expect(payment(31, [0, 1], 0, "even")).toEqual([{ to: -1, n: 15 }, { to: 1, n: 16 }]);
    expect(payment(31, [0, 1], 1, "second")).toEqual([{ to: -1, n: 31 }]); expect(payment(31, [0, 1], 1, "even")).toEqual([{ to: 0, n: 15 }, { to: -1, n: 16 }]);
    for (const k of CHOICES.split) { expect(payment(31, [0, 0], 0, k)).toEqual([{ to: -1, n: 31 }]); expect(payment(31, [0, 0], 1, k)).toEqual([{ to: 0, n: 31 }]); }
  });
});
describe("五种卖法", () => {
  it("A01 公开没人要，卖家白拿", () => { const s = table([[card(0, "open"), F[0]], [F[1]], [F[2]]]); play(s, 0, card(0, "open")); for (const p of [0, 1, 2]) apply(s, p, { type: "PASS" }); expect(auto(s)).toBe("hammer"); advance(s, rng); expect(s.lot!.result).toMatchObject({ winner: 0, price: 0 }); expect(s.cash).toEqual([100, 100, 100]); expect(s.own[0]).toHaveLength(1); });
  it("A02 A03 同价、负数、小数、超额都不收，卖家也能出价，不跟了还能再出", () => {
    const s = table([[card(0, "open"), F[0]], [F[1]], [F[2]]]); play(s, 0, card(0, "open")); apply(s, 1, { type: "BID", n: 20 }); const before = structuredClone(s);
    for (const n of [20, 19, -1, 20.5, 101, NaN, "30" as unknown as number]) expect(() => apply(s, 2, { type: "BID", n })).toThrow(); expect(() => apply(s, 1, { type: "BID", n: 30 })).toThrow("最高价就是你的"); expect(s).toEqual(before);
    apply(s, 2, { type: "PASS" }); apply(s, 0, { type: "BID", n: 21 }); apply(s, 1, { type: "PASS" }); expect(auto(s)).toBe("hammer"); apply(s, 2, { type: "BID", n: 25 }); expect(auto(s)).toBe(null); advance(s, rng); expect(s.cash).toEqual([125, 100, 75]);
  });
  it("A04 一轮：左边先，卖家最后，每人一次；自买付银行", () => {
    const s = table([[card(0, "once"), F[0]], [F[1]], [F[2]]]); play(s, 0, card(0, "once")); expect(waiting(s)).toEqual([1]); expect(() => apply(s, 0, { type: "BID", n: 5 })).toThrow(); apply(s, 1, { type: "BID", n: 10 }); apply(s, 2, { type: "PASS" }); expect(waiting(s)).toEqual([0]); apply(s, 0, { type: "BID", n: 11 }); expect(s.lot!.result).toEqual({ winner: 0, price: 11, pays: [{ to: -1, n: 11 }] }); expect(s.cash).toEqual([89, 100, 100]);
  });
  it("一轮里钱不够的人自动跳过", () => { const s = table([[card(0, "once"), F[0]], [F[1]], [F[2]]], {}, { cash: [100, 50, 8] }); play(s, 0, card(0, "once")); apply(s, 1, { type: "BID", n: 10 }); expect(auto(s)).toBe("pass"); advance(s, rng); expect(waiting(s)).toEqual([0]); });
  it("A05 A06 暗标同价：卖家优先，再从左边数", () => {
    const run = (b: number[]) => { const s = table([[card(0, "sealed"), F[0]], [F[1]], [F[2]]]); play(s, 0, card(0, "sealed")); [2, 0, 1].forEach(p => apply(s, p, { type: "BID", n: b[p] })); return s; };
    const a = run([31, 31, 31]); expect(a.lot!.result).toEqual({ winner: 0, price: 31, pays: [{ to: -1, n: 31 }] }); const b = run([30, 31, 31]); expect(b.lot!.result!.winner).toBe(1); expect(b.cash).toEqual([131, 69, 100]); const c = run([0, 0, 0]); expect(c.lot!.result).toMatchObject({ winner: 0, price: 0 });
  });
  it("A07 N01 暗标没收齐，看不到别人写的数", () => { const s = table([[card(0, "sealed"), F[0]], [F[1]], [F[2]]]); play(s, 0, card(0, "sealed")); apply(s, 1, { type: "BID", n: 77 }); const v = viewFor(s, 2); expect(JSON.stringify(v)).not.toContain("77"); expect(v.lot!.done).toEqual([1]); expect(viewFor(s, 1).lot!.bids![1]).toBe(77); expect(() => apply(s, 1, { type: "BID", n: 5 })).toThrow(); });
  it("A09 A10 定价", () => {
    const run = () => { const s = table([[card(0, "fixed"), F[0]], [F[1]], [F[2]]]); play(s, 0, card(0, "fixed")); for (const n of [0, 101, -3, 1.5]) expect(() => apply(s, 0, { type: "PRICE", n })).toThrow(); apply(s, 0, { type: "PRICE", n: 25 }); return s; };
    const a = run(); apply(a, 1, { type: "PASS" }); apply(a, 2, { type: "PASS" }); expect(a.cash).toEqual([75, 100, 100]); expect(a.own[0]).toHaveLength(1); const b = run(); apply(b, 1, { type: "BID", n: 25 }); expect(b.cash).toEqual([125, 75, 100]); expect(() => apply(b, 2, { type: "BID", n: 25 })).toThrow();
  });
  it("A11 只剩 0 万又要定价，两种开关", () => {
    const s = table([[card(0, "fixed"), F[0]], [F[1]], [F[2]]], {}, { cash: [0, 50, 50] }); play(s, 0, card(0, "fixed")); expect(() => apply(s, 0, { type: "PRICE", n: 1 })).toThrow(); apply(s, 0, { type: "PRICE", n: 0 }); apply(s, 1, { type: "BID", n: 0 }); expect(s.own[1]).toHaveLength(1); expect(s.cash).toEqual([0, 50, 50]);
    const k = table([[card(0, "fixed"), F[0]], [F[1]], [F[2]]], { zero: "keep" }, { cash: [0, 50, 50] }); play(k, 0, card(0, "fixed")); expect(k.lot!.result).toMatchObject({ winner: 0, price: 0 });
  });
});
describe("双拍", () => {
  const d = card(1, "double"), o = card(1, "open"), f = card(1, "fixed");
  it("B01 别人配上：卖法跟第二张，第二位主持，从他左边继续", () => {
    const s = table([[d, F[0]], [o, F[1]], [f, F[2]]]); play(s, 0, d); expect(s.step).toBe("pair"); expect(waiting(s)).toEqual([1, 2]); apply(s, 2, { type: "PAIR", card: f }); apply(s, 1, { type: "PAIR", card: o }); advance(s, rng); advance(s, rng); expect(s.lot).toMatchObject({ cards: [d, o], sellers: [0, 1], type: "open" }); expect(s.hands[2]).toContain(f); expect(s.counts[1]).toBe(2);
    apply(s, 2, { type: "BID", n: 40 }); advance(s, rng); expect(s.cash).toEqual([100, 140, 60]); expect(s.own[2]).toEqual([d, o]); advance(s, rng); expect(s.ask).toBe(2);
  });
  it("谁有画可配、谁交了，别人看不出来", () => { const s = table([[d, F[0]], [o, F[1]], [f, F[2]]]); play(s, 0, d); apply(s, 1, { type: "PAIR", card: o }); const a = viewFor(s, 0); expect(a.waiting).toEqual([]); expect(a.auto).toBe(null); expect(JSON.stringify(a.lot)).not.toContain("pairs"); expect(viewFor(s, 2).waiting).toEqual([2]); expect(viewFor(s, 1).lot!.mine).toBe(o); });
  it("B02 不同画家、也是双拍的不能配", () => { const s = table([[d, card(1, "double", 1), F[0], o], [F[1]], [F[2]]]); play(s, 0, d); for (const c of [card(1, "double", 1), F[0], 999]) expect(() => apply(s, 0, { type: "PAIR", card: c })).toThrow(); });
  it("B03 没人配：白拿，从第一位左边继续", () => { const s = table([[d, F[0]], [o, F[1]], [F[2]]]); play(s, 0, d); apply(s, 1, { type: "SKIP" }); advance(s, rng); expect(s.lot!.result).toMatchObject({ winner: 0, price: 0, lone: true }); advance(s, rng); expect(s.ask).toBe(1); });
  it("B04 B05 第五张", () => {
    const a = table([[d, F[0]], [o, F[1]], [F[2]]], {}, { counts: [0, 4, 0, 0, 0] }); play(a, 0, d); expect(a.step).toBe("stop"); expect(a.lot!.unsold).toBe(true); expect(a.counts[1]).toBe(5); advance(a, rng); expect(a.seasons[0].earn).toEqual([0, 0, 0]);
    const b = table([[d, F[0]], [o, F[1]], [F[2]]], {}, { counts: [0, 3, 0, 0, 0] }); play(b, 0, d); apply(b, 1, { type: "PAIR", card: o }); advance(b, rng); advance(b, rng); expect(b.step).toBe("stop"); expect(b.counts[1]).toBe(5); expect(b.own.flat()).toEqual([]); expect(b.cash).toEqual([100, 100, 100]); advance(b, rng); expect(b.start).toBe(2);
  });
  it("两个人时只能自己配", () => { const s = table([[d, F[0]], [o, F[1]]]); expect(() => apply(s, 0, { type: "PLAY", card: d })).toThrow("能配的"); s.hands[0] = [d]; apply(s, 0, { type: "PLAY", card: d }); advance(s, rng); expect(waiting(s)).toEqual([]); advance(s, rng); expect(s.own[0]).toEqual([d]); });
});
describe("收场", () => {
  it("普通第五张不卖；手牌留着，下一季从左边开始", () => { const s = table([[card(0, "open"), F[0]], [F[1]], [F[2]]], {}, { counts: [4, 1, 0, 0, 0], own: [[card(1, "open")], [card(0, "fixed")], []] }); play(s, 0, card(0, "open")); expect(s.step).toBe("stop"); advance(s, rng); expect(s.cash).toEqual([120, 130, 100]); for (const p of [0, 1, 2]) ready(s, p); advance(s, rng); expect(s.season).toBe(1); expect(s.ask).toBe(1); expect(s.hands.map(h => h.length)).toEqual([7, 7, 7]); expect(s.own.flat()).toEqual([]); });
  const last = { season: 3, deck: [] as number[] };
  it("C07 最后一张：不拍，或照常拍", () => {
    const a = table([[card(0, "open")], [], []], {}, last); play(a, 0, card(0, "open")); expect([a.step, a.why]).toEqual(["stop", "last"]); expect(a.counts[0]).toBe(1); advance(a, rng); advance(a, rng); expect(a.step).toBe("over");
    const b = table([[card(0, "open")], [], []], { last: "sell" }, last); play(b, 0, card(0, "open")); apply(b, 1, { type: "BID", n: 9 }); advance(b, rng); advance(b, rng); expect([b.step, b.why]).toEqual(["stop", "empty"]); advance(b, rng); expect(b.cash).toEqual([109, 121, 100]);
  });
  it("C08 最后一张牵扯双拍", () => {
    const d = card(1, "double"), o = card(1, "open");
    const a = table([[d], [], []], {}, last); play(a, 0, d); expect(a.step).toBe("stop");
    const b = table([[d], [o], []], {}, last); play(b, 0, d); apply(b, 1, { type: "PAIR", card: o }); advance(b, rng); advance(b, rng); expect(b.why).toBe("last"); expect(b.own.flat()).toEqual([]); expect(b.counts[1]).toBe(2);
    const c = table([[d], [], []], { last: "sell" }, last); play(c, 0, d); advance(c, rng); expect(c.own[0]).toEqual([d]); advance(c, rng); expect(c.step).toBe("stop");
    const e = table([[d], [o], []], { last: "sell" }, last); play(e, 0, d); apply(e, 1, { type: "PAIR", card: o }); advance(e, rng); advance(e, rng); expect(e.step).toBe("bid");
    const f = table([[d], [o], []], { last: "sell" }, { ...last, counts: [0, 3, 0, 0, 0] }); play(f, 0, d); apply(f, 1, { type: "PAIR", card: o }); advance(f, rng); advance(f, rng); expect(f.why).toBe("fifth");
  });
  it("C06 手牌空的人跳过，仍能出价", () => { const s = table([[card(0, "open"), F[0]], [], [F[2]]]); play(s, 0, card(0, "open")); apply(s, 1, { type: "BID", n: 3 }); advance(s, rng); advance(s, rng); expect(s.ask).toBe(2); });
});
describe("三人空席", () => {
  const set = { ghosts: [[card(2, "double"), card(2, "open")]] };
  const sell = (opts: Partial<Opts>, buyer: number | null) => { const s = table([[card(0, "open"), F[0]], [F[1]], [F[2]]], { ghost: true, ...opts }, structuredClone(set)); play(s, 0, card(0, "open")); if (buyer !== null) apply(s, buyer, { type: "BID", n: 5 }); advance(s, rng); advance(s, rng); return s; };
  it("G01 由卖家或得标者决定；翻出来只算张数", () => { expect(sell({}, 2).ask).toBe(0); const s = sell({ ghostBy: "winner" }, 2); expect([s.step, s.ask]).toEqual(["ghost", 2]); apply(s, 2, { type: "FLIP" }); expect(s.counts[2]).toBe(1); advance(s, rng); expect([s.step, s.ask]).toEqual(["play", 1]); expect(s.own[2]).toHaveLength(1); });
  it("G02 翻出双拍不找配，第五张收场", () => { const s = sell({}, 2); s.ghosts = [[card(2, "double")]]; apply(s, 0, { type: "FLIP" }); advance(s, rng); expect(s.step).toBe("play"); const t = sell({}, 2); t.counts[2] = 4; apply(t, 0, { type: "FLIP" }); advance(t, rng); expect([t.step, t.why]).toEqual(["stop", "fifth"]); });
  it("G03 翻光了就不问；G06 白拿以后翻不翻看开关", () => { const s = sell({}, null); expect(s.step).toBe("ghost"); expect(sell({ ghostFree: false }, null).step).toBe("play"); apply(s, 0, { type: "SKIP" }); expect(s.step).toBe("play");
    for (const on of [false, true]) { const d = table([[card(1, "double"), F[0]], [F[1]], [F[2]]], { ghost: true, ghostLone: on }, structuredClone(set)); play(d, 0, card(1, "double")); advance(d, rng); advance(d, rng); expect(d.step).toBe(on ? "ghost" : "play"); } });
});
it("两个人：真人和没人的席位轮着来", () => { const s = table([[card(0, "open"), F[0]], [F[1]]], {}, { ghosts: [[card(2, "open")], [card(3, "open")]] }); play(s, 0, card(0, "open")); advance(s, rng); advance(s, rng); expect(s.lot!.ghost).toBe(true); expect(s.counts[2]).toBe(1); advance(s, rng); expect([s.step, s.ask]).toEqual(["play", 1]); });
it("选项只收认得的", () => { expect(() => cleanOpts({ split: "x" as never })).toThrow(); expect(cleanOpts({ ghost: true }).ghost).toBe(true); });

/** 每一步都核对：牌不多不少，钱只进出银行 */
function full(n: number, opts: Opts, seed: number, who: typeof choose) {
  const r = seeded(seed), s = setup(n, opts, r); let steps = 0, bank = 0;
  const check = () => { const all = [...s.deck, ...s.hands.flat(), ...s.ghosts.flat(), ...s.log.flatMap(e => e.cards), ...(s.lot && !s.lot.result && !s.lot.unsold && !(s.lot.ghost && s.step !== "show") ? s.lot.cards : [])]; expect(new Set(all).size).toBe(all.length); expect(all).toHaveLength(70); expect(s.cash.every(c => Number.isInteger(c) && c >= 0)).toBe(true); };
  while (s.step !== "over") {
    if (++steps > 6000) throw Error("打不完"); const was = s.cash.reduce((a, b) => a + b, 0);
    if (auto(s)) advance(s, r); else if (s.step === "season") { for (let i = 0; i < n; i++) ready(s, i); advance(s, r); } else { const w = waiting(s), p = w[r(w.length)]; apply(s, p, who(viewFor(s, p), p, r)); }
    bank += s.cash.reduce((a, b) => a + b, 0) - was; check();
  }
  const earned = s.seasons.flatMap(x => x.earn).reduce((a, b) => a + b, 0), paid = s.log.flatMap(e => e.pays).filter(p => p.to < 0).reduce((a, p) => a + p.n, 0); expect(bank).toBe(earned - paid); return s;
}
describe("从头打到底", () => {
  const packs: Partial<Opts>[] = [{}, { split: "even", last: "sell", zero: "keep", ghost: true, ghostBy: "winner", ghostLone: true, cash: "open" }, { ghost: true, ghostFree: false }];
  it.each([2, 3, 4, 5])("%i 人，电脑对打和全程超时", n => { packs.forEach((o, k) => { for (let i = 1; i <= 6; i++) { const s = full(n, { ...BASE, ...o }, n * 1000 + k * 100 + i, choose); expect(s.seasons.length).toBeGreaterThan(2); expect(finals(s).winners.length).toBeGreaterThan(0); } full(n, { ...BASE, ...o }, k + 9, timeout); }); });
});
