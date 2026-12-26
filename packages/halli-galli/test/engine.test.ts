import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DECKS, MODES, type Card, type Fruit, type Mode } from "../src/data.ts";
import { flip, recycle, ring, setup, timeUp, total, verdict, viewFor, type State } from "../src/engine.ts";
import { judge } from "../src/judge.ts";

const seeded = (seed: number) => (n: number) => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (((t ^ (t >>> 14)) >>> 0) % n); };
const f = (fruit: Fruit, n: number): Card => ({ kind: "count", fruit, n }), c = (color: number, happy = true): Card => ({ kind: "clown", color, happy });
const m = (...fruits: Fruit[]): Card => ({ kind: "mix", fruits }), a = (animal: "monkey" | "elephant" | "pig"): Card => ({ kind: "animal", animal });
const b = (fruit: "banana" | "strawberry" | "lime", hue: "red" | "yellow" | "green", instrument: "guitar" | "saxophone" | "drums"): Card => ({ kind: "band", fruit, hue, instrument });
const ok = (mode: Mode, ...tops: (Card | null)[]) => judge(mode, tops).ok;

describe("牌库和 牌库.json 一致", () => {
  const J = JSON.parse(readFileSync(new URL("../../../docs/halli-galli/牌库.json", import.meta.url), "utf8")), count = (mode: Mode, test: (x: Card) => boolean) => DECKS[mode].filter(test).length;
  it("总数", () => { for (const k of Object.keys(MODES) as Mode[]) expect(DECKS[k].length).toBe(J[k].total); });
  it("经典", () => { for (const fruit of J.classic.fruits) for (const [n, k] of Object.entries(J.classic.copiesByCount)) expect(count("classic", x => x.kind === "count" && x.fruit === fruit && x.n === +n)).toBe(k); });
  it("小丑", () => { for (let i = 0; i < J.junior.colors; i++) { expect(count("junior", x => x.kind === "clown" && x.color === i && x.happy)).toBe(J.junior.happyPerColor); expect(count("junior", x => x.kind === "clown" && x.color === i && !x.happy)).toBe(J.junior.sadPerColor); } });
  it("极限", () => {
    for (const g of J.extreme.fruitGroups) expect(count("extreme", x => x.kind === "mix" && [...x.fruits].sort().join() === [...g.fruits].sort().join())).toBe(g.copies);
    for (const [k, n] of Object.entries(J.extreme.animals)) expect(count("extreme", x => x.kind === "animal" && x.animal === k)).toBe(n);
  });
  it("音乐派对", () => { for (const g of J.party.groups) expect(count("party", x => g.special ? x.kind === "singer" : x.kind === "band" && x.fruit === g.fruit && x.hue === g.color && x.instrument === g.instrument)).toBe(g.copies); });
});

describe("什么时候能按", () => {
  it("经典：正好 5 个", () => {
    expect(ok("classic", f("banana", 3), f("banana", 2))).toBe(true); expect(ok("classic", f("lime", 5), null)).toBe(true);
    expect(ok("classic", f("banana", 3), f("banana", 1))).toBe(false); expect(ok("classic", f("banana", 4), f("banana", 2))).toBe(false);
    expect(ok("classic", f("banana", 3), f("lime", 2))).toBe(false); expect(ok("classic", f("banana", 5), f("plum", 5))).toBe(true);
  });
  it("小丑：两张同色笑脸", () => {
    expect(ok("junior", c(1), c(1))).toBe(true); expect(ok("junior", c(1), c(1), c(1, false))).toBe(true);
    expect(ok("junior", c(1), c(1, false))).toBe(false); expect(ok("junior", c(1, false), c(1, false))).toBe(false); expect(ok("junior", c(1), c(2))).toBe(false);
  });
  it("极限：不爱吃的一出现就不能按", () => {
    expect(ok("extreme", a("elephant"), m("strawberry"))).toBe(false); expect(ok("extreme", a("monkey"), m("lime"), m("lime"))).toBe(false);
    expect(ok("extreme", a("elephant"), m("strawberry"), a("pig"))).toBe(false); expect(ok("extreme", a("elephant"), a("monkey"), m("strawberry"), m("lime"))).toBe(false);
  });
  it("极限：猪、两张一样、爱吃的", () => {
    expect(ok("extreme", a("pig"))).toBe(true); expect(ok("extreme", a("pig"), a("monkey"))).toBe(true);
    expect(ok("extreme", m("banana", "lime"), m("lime", "banana"))).toBe(true); expect(ok("extreme", m("banana"), m("banana", "lime"))).toBe(false);
    expect(ok("extreme", a("elephant"), m("lime"))).toBe(true); expect(ok("extreme", a("monkey"), m("strawberry", "plum"))).toBe(true);
    expect(ok("extreme", a("elephant"), a("monkey"), m("banana"))).toBe(true); expect(ok("extreme", a("elephant"), a("monkey"))).toBe(false);
  });
  it("音乐派对：至少两样相同，或唱歌的李子", () => {
    const x = b("banana", "red", "guitar");
    expect(ok("party", x, b("lime", "green", "guitar"))).toBe(false); expect(ok("party", x, b("lime", "red", "guitar"))).toBe(true); expect(ok("party", x, x)).toBe(true);
    expect(ok("party", x, { kind: "singer" })).toBe(true); expect(ok("party", x)).toBe(false);
  });
});

/** 摆一个局面：每个座位 [暗牌, 明牌]，牌写成在牌库里的条件 */
function table(mode: Mode, seats: [number, Card[]][], extra: Partial<State> = {}) {
  const s = setup(seats.length, { mode, ending: "last" }, seeded(1)), pool = DECKS[mode].map((_, i) => i), same = (x: Card) => JSON.stringify(x);
  const open = seats.map(([, cards]) => cards.map(x => pool.splice(pool.findIndex(i => same(DECKS[mode][i]) === same(x)), 1)[0]));
  s.seats = seats.map(([n], i) => ({ deck: pool.splice(0, n), open: open[i], out: false, wrong: 0 })); s.locked = false; s.turn = 0; s.board = 5; return Object.assign(s, extra);
}
const sizes = (s: State) => s.seats.map(p => [p.deck.length, p.open.length]);

describe("结算", () => {
  it("按对：拿走全桌，由他翻，铃先锁住", () => {
    const s = table("classic", [[5, [f("banana", 3)]], [5, [f("banana", 2)]], [5, [f("lime", 1)]]]); expect(ring(s, 1)).toBe(true);
    expect(sizes(s)).toEqual([[5, 0], [8, 0], [5, 0]]); expect(s.turn).toBe(1); expect(() => ring(s, 0)).toThrow("等下一张");
  });
  it("按错：一人赔一张，原本该翻的人继续", () => { const s = table("classic", [[5, []], [5, []], [5, []]], { turn: 2 }); expect(ring(s, 0)).toBe(false); expect(sizes(s)).toEqual([[3, 0], [6, 0], [6, 0]]); expect(s.turn).toBe(2); });
  it("不够赔：从左边起赔完为止，有明牌就不出局", () => { const s = table("classic", [[4, []], [1, [f("lime", 1)]], [4, []], [4, []]]); ring(s, 1); expect(sizes(s)).toEqual([[4, 0], [0, 1], [5, 0], [4, 0]]); expect(s.seats[1].out).toBe(false); });
  it("没有暗牌又按错：出局，明牌留在桌上还算数", () => {
    const s = table("classic", [[4, []], [0, [f("lime", 3)]], [4, [f("lime", 2)]], [4, [f("plum", 1)]]]); s.seats[2].open.pop(); ring(s, 1); expect(s.seats[1]).toMatchObject({ out: true, open: [expect.any(Number)] }); expect(verdict(s).why).toMatchObject({ counts: { lime: 3 } });
  });
  it("被盖掉一张从 6 变 5 也要按；按翻牌前的局面判也行", () => {
    const s = table("classic", [[3, [f("banana", 4)]], [3, [f("banana", 2)]], [3, []]]), one = DECKS.classic.findIndex(x => x.kind === "count" && x.fruit === "banana" && x.n === 3);
    for (const p of s.seats) p.deck = p.deck.filter(i => i !== one); s.seats[0].deck.unshift(one); expect(verdict(s).ok).toBe(false); flip(s, 0); expect(verdict(s).ok).toBe(true); expect(s.was?.ok).toBe(false); expect(ring(structuredClone(s), 2, true)).toBe(false); expect(ring(s, 2)).toBe(true);
  });
  it("剩两人：最后一次铃，按错的全给对手", () => {
    const s = table("classic", [[5, [f("banana", 5)]], [5, []], [0, [f("lime", 1)]]]); ring(s, 0); expect(s.last).toBe("rule"); expect(s.over).toBe(false); flip(s, 0); flip(s, 1);
    const wrong = structuredClone(s); wrong.seats[0].open = wrong.seats[0].open.slice(0, 1); const bad = verdict(s).ok; ring(s, 1); expect(s.over).toBe(true); expect(s.seats[bad ? 1 : 0].open.length).toBe(0);
  });
  it("小丑：第一个人出局后，要再有人按对才结束", () => {
    const s = table("junior", [[5, [c(0), c(1)]], [5, [c(1)]], [0, [c(2)]]]); ring(s, 0); expect(s).toMatchObject({ last: "rule", over: false });
    s.locked = false; s.seats[0].open = []; ring(s, 1); expect(s.over).toBe(false); s.locked = false; const two = [c(3), c(3)].map((_, k) => DECKS.junior.findIndex(x => x.kind === "clown" && x.color === 3) + k); s.seats[0].open = [two[0]]; s.seats[1].open = [two[1]]; ring(s, 1); expect(s.over).toBe(true);
  });
  it("极限：按错把自己的明牌压到铃下，左边翻；按对只收自己的和铃下的", () => {
    const s = table("extreme", [[5, [m("banana")]], [5, [m("lime")]], [5, [m("plum")]]]); ring(s, 0); expect(sizes(s)).toEqual([[5, 0], [5, 1], [5, 1]]); expect([s.bell.length, s.turn]).toEqual([1, 1]);
    s.locked = false; s.seats[2].open.push(DECKS.extreme.findIndex(x => x.kind === "animal" && x.animal === "pig")); ring(s, 0); expect(sizes(s)).toEqual([[6, 0], [5, 1], [5, 2]]);
  });
  it("极限：同一轮错两次出局，牌全压到铃下", () => { const s = table("extreme", [[5, [m("banana")]], [5, []], [5, []], [5, []]]); ring(s, 0); s.locked = false; ring(s, 0); expect(s.seats[0].out).toBe(true); expect(s.bell.length).toBe(6); });
  it("时间到：下一次铃按完就数牌，按错也结束", () => { const s = table("classic", [[5, []], [5, []], [5, []]]); timeUp(s); expect(s.locked).toBe(true); s.locked = false; ring(s, 0); expect(s.over).toBe(true); expect(s.winners).toEqual([1, 2]); });
  it("谁都翻不了：收回重翻，三次没人理就数牌", () => {
    const s = table("classic", [[1, []], [1, []], [1, []]]);
    for (let k = 0; k < 3; k++) { while (s.turn >= 0) flip(s, s.turn); recycle(s, seeded(k)); } expect(s.over).toBe(true); expect(s.winners).toEqual([0, 1, 2]);
  });
  it("两人局固定打到拿光", () => { expect(setup(2, { mode: "classic", ending: "last" }, seeded(1)).ending).toBe("all"); expect(() => setup(5, { mode: "party", ending: "last" }, seeded(1))).toThrow("音乐派对要 2 到 4 个人"); });
  it("发给玩家的内容里没有暗牌和赔的牌", () => { const s = table("classic", [[5, []], [5, []], [5, []]]); ring(s, 0); const v = viewFor(s); expect(v.seats[1]).toEqual({ deck: 6, open: 0, top: null, out: false, score: 6 }); expect(JSON.stringify(v)).not.toContain('"card"'); });
});

describe("随机打完整局：牌一张不多一张不少，不会卡住", () => {
  for (const mode of Object.keys(MODES) as Mode[]) for (let n = 2; n <= MODES[mode].max; n++) for (const ending of ["last", "all"] as const) it(`${MODES[mode].name} ${n} 人 ${ending}`, () => {
    for (let g = 0; g < 100; g++) {
      const rand = seeded(g * 97 + n), s = setup(n, { mode, ending }, rand); let steps = 0;
      while (!s.over) {
        if (++steps === 3000) timeUp(s); expect(steps).toBeLessThan(6000);
        const live = s.seats.flatMap((p, i) => (p.out ? [] : [i])), hit = !s.locked && verdict(s).ok;
        if (!s.locked && rand(1000) < (hit ? 900 : 25)) ring(s, live[rand(live.length)], !!s.was && rand(20) === 0); else if (s.turn >= 0) flip(s, s.turn); else recycle(s, rand);
        const all = [...s.bell.map(x => x.card), ...s.seats.flatMap(p => [...p.deck, ...p.open])]; if (total(s) !== DECKS[mode].length || new Set(all).size !== all.length) throw Error("牌数不对");
      }
      expect(s.winners.length).toBeGreaterThan(0);
    }
  });
});
