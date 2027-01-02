import { describe, expect, it } from "vitest";
import { alienCount, CELLS, DEFAULT, GOALS, ITEMS, WORDS, type Settings } from "../src/data.ts";
import { actors, advance, collected, right, setup, viewFor, type Move, type State, type View } from "../src/engine.ts";
import { botMove, newMind, note } from "../src/bot.ts";
import { TONGUES } from "../src/tongues.ts";

const rng = (seed: number) => () => { seed = seed * 1664525 + 1013904223 >>> 0; return seed / 2 ** 32; };
const begin = (n: number, set: Partial<Settings> = {}, seed = 1) => { let s = setup({ ...DEFAULT, zero: false, ...set }, n, rng(seed)); s = advance(s, -1, null); return s; };
const t = (s: State) => advance(s, -1, null), all = (s: State, c: string) => [...s.goal].flatMap((x, i) => x === c && !s.taken[i] ? [i] : []);
/** 走到送礼物 */
function toGive(s: State) { while (s.phase !== "say") s = t(s); return advance(s, actors(s)[0], { type: "SAY", words: [{ word: 0 }] }); }
function give(s: State, ...cells: number[]) { s = toGive(s); s.humans.forEach((h, i) => { s = advance(s, h, { type: "GIVE", cell: cells[i] ?? cells[0] }); }); return s; }

describe("资料", () => {
  it("需求图张数和颜色数对得上，语言表一字不重", () => {
    expect(GOALS.A.length).toBe(12); expect(GOALS.B.length).toBe(10); const n = (m: string) => ["R", "B", "G", "K"].map(c => m.split(c).length - 1).join();
    for (const m of GOALS.A) expect(n(m)).toBe("4,5,6,10"); for (const m of GOALS.B) expect(n(m)).toBe("6,7,8,4"); expect(new Set([...GOALS.A, ...GOALS.B]).size).toBe(22);
    for (const x of TONGUES) expect(new Set(x).size).toBe(25); for (const x of ITEMS) { expect(x.words).not.toContain(-1); expect(x.words.length).toBeGreaterThan(0); } expect(ITEMS.length).toBeGreaterThanOrEqual(CELLS);
  });
  it("人数：2 到 3 人一个外星人，地球人不超过 4 个", () => { expect([2, 3, 4, 5, 6, 7].map(n => alienCount(DEFAULT, n))).toEqual([1, 1, 2, 2, 3, 3]); for (let n = 4; n <= 7; n++) for (const a of [1, 2, 3] as const) { const k = alienCount({ ...DEFAULT, aliens: a }, n); expect(n - k).toBeLessThanOrEqual(4); expect(n - k).toBeGreaterThan(0); } });
  it("想当哪边尽量照办", () => { for (let i = 0; i < 20; i++) expect(setup(DEFAULT, 5, rng(i), ["human", "alien", null, "human", "human"]).roles.map(r => r.side)).toEqual(["human", "alien", "alien", "human", "human"]); });
});
describe("对抗局", () => {
  it("两个地球人送同一件：各得 1 分，外星人只收 1 件；别的外星人要的不算", () => {
    let s = begin(4); const red = all(s, "R")[0]; s = give(s, red); expect(s.phase).toBe("reveal"); expect(s.humans.map(h => s.points[h])).toEqual([1, 1]); expect(collected(s, "r")).toBe(1);
    s = t(s); expect(s.phase).toBe("say"); expect(s.turn).toBe(1); s = give(s, all(s, "R")[0], all(s, "B")[0]); expect(s.humans.map(h => s.points[h])).toEqual([1, 2]); expect(collected(s, "r")).toBe(1); expect(collected(s, "b")).toBe(1);
  });
  it("各送对不同的一件：两件都收；收齐 3 件当场结束，不等后面的外星人", () => {
    let s = begin(4, { tie: "share" }); s = give(s, ...all(s, "R")); expect(collected(s, "r")).toBe(2); s = t(s); s = t(s); while (s.phase !== "say") s = t(s); s = give(s, all(s, "R")[0], all(s, "K")[0]); expect(collected(s, "r")).toBe(3); s = t(s); expect(s.phase).toBe("over"); expect(s.over!.aliens).toEqual([s.aliens[0]]); expect(s.over!.humans).toEqual([s.humans[0]]);
  });
  it("送过的不能再送，默认还能拿来提问；关掉就不能", () => { let s = begin(4); const c = all(s, "R")[0]; s = t(give(s, c)); s = toGive(s); expect(() => advance(s, s.humans[0], { type: "GIVE", cell: c })).toThrow(); while (s.phase !== "teach") s = t(s); expect(advance(s, s.humans[0], { type: "TEACH", cells: [c] }).phase).toBe("reply"); s.rules.reuse = false; expect(() => advance(s, s.humans[0], { type: "TEACH", cells: [c] })).toThrow(); });
  it("外星人意见不同就各说各的，一样就合成一个；回答时不能用“不是”", () => {
    let s = advance(begin(6), begin(6).humans[0], { type: "TEACH", cells: [1, 2] }); const [a, b, c] = s.aliens; expect(() => advance(s, a, { type: "REPLY", word: 1, not: true })).toThrow(); s = advance(s, a, { type: "REPLY", word: 1 }); s = advance(s, b, { type: "REPLY", word: 2 }); s = advance(s, a, { type: "REPLY", word: 2 }); s = advance(s, c, { type: "REPLY", word: 3 }); const e = s.log.at(-1)!; expect(e.kind === "teach" && e.replies.map(r => r.aliens.length)).toEqual([2, 1]);
  });
  it("最高分一样就比笔记：写了两个的词不算，整理时只能划掉", () => {
    let s = begin(4), [h, k] = s.humans; s = advance(s, h, { type: "NOTE", word: 0, glyph: s.tongue[0], on: true }); s = advance(s, h, { type: "NOTE", word: 0, glyph: s.tongue[1], on: true }); expect(right(s, s.notes[h])).toBe(0); s.taken = s.taken.map((_, i) => all(s, "R").slice(0, 2).includes(i) ? "r" : null); s = t(give(s, all(s, "R")[0])); expect(s.phase).toBe("tidy"); expect(() => advance(s, k, { type: "NOTE", word: 0, glyph: 3, on: true })).toThrow();
    s = advance(s, h, { type: "NOTE", word: 0, glyph: s.tongue[1], on: false }); s = advance(s, h, { type: "READY" }); expect(() => advance(s, h, { type: "NOTE", word: 0, glyph: s.tongue[0], on: false })).toThrow(); s = advance(s, k, { type: "READY" }); expect(s.over!.humans).toEqual([h]);
  });
});
describe("两三个人", () => {
  const rounds = (s: State) => { let n = 0; while (s.phase !== "over") { if (s.phase === "say") n++; s = t(s); } return [n, s.over!.why]; };
  it("九枚红筹正好九轮，先交后交都一样；早期版十轮", () => { expect(rounds(begin(2))).toEqual([9, "chips"]); expect(rounds(begin(2, { pay: "end" }))).toEqual([9, "chips"]); expect(rounds(begin(3, { coop: "five" }))).toEqual([10, "chips"]); });
  it("两人局：送错才有第二次，线索不变；送对就停", () => { let s = begin(2); s = t(give(s, all(s, "R")[0])); expect(s.phase).toBe("give"); expect(s.signs.length).toBe(1); s = advance(s, s.humans[0], { type: "GIVE", cell: all(s, "G")[0] }); s = t(s); expect(s.phase).toBe("teach"); s = t(give(s, all(s, "G")[0])); expect(s.phase).toBe("teach"); s.rules.second = "always"; expect(t(give(s, all(s, "G")[0])).phase).toBe("give"); });
  it("没人要的：同一件同一轮只扣一次，三种扣法各算各的", () => {
    const paid = (black: Settings["black"], same: boolean) => { const s = begin(3, { black }), k = all(s, "K"); return 8 - give(s, k[0], same ? k[0] : k[1]).chips; };
    expect([paid("cell", true), paid("cell", false), paid("once", true), paid("once", false), paid("vote", true), paid("vote", false)]).toEqual([1, 2, 1, 1, 2, 2]);
  });
  it("集齐八件的同时红筹不够：按开关算成败，东西照收", () => {
    for (const clash of ["fail", "win"] as const) { let s = begin(3, { clash, tie: "share" }); while (s.phase !== "say") s = t(s); const g = all(s, "G"); s.taken = s.taken.map((_, i) => g.slice(1).includes(i) ? "g" : null); s.chips = 0; s = give(s, g[0], all(s, "K")[0]); expect(collected(s, "g")).toBe(8); expect(t(s).over!.why).toBe(clash === "fail" ? "chips" : "goal"); }
  });
  it("三人局没收齐：谁送对得多照样比，都没送对就没有人赢", () => {
    const s = begin(3, { tie: "share" }); let z = structuredClone(s); while (!z.over) z = t(z); expect(z.over!.winners).toEqual([]); expect(z.phase).toBe("over");
    let q = structuredClone(s); q.points[q.humans[1]] = 2; while (!q.over) q = t(q); expect(q.over!.aliens).toEqual([]); expect(q.over!.winners).toEqual([q.humans[1]]);
  });
  it("最后一枚交出去，这一轮还能送", () => { let s = begin(2); s.chips = 1; s = toGive(s); expect(s.chips).toBe(0); expect(s.phase).toBe("give"); });
});
/** 电脑打完一局，顺便查每个人每一步收到的东西 */
function play(n: number, set: Partial<Settings>, seed: number, look: (s: State, v: View, i: number) => void = () => {}) {
  const r = rng(seed); let s = setup({ ...DEFAULT, ...set }, n, r); const minds = s.roles.map(newMind);
  for (let k = 0; k < 6000 && s.phase !== "over"; k++) {
    for (let i = 0; i < n; i++) { look(s, viewFor(s, i), i); for (;;) { const x = note(viewFor(s, i), minds[i], r); minds[i] = x.mind; if (!x.move) break; s = advance(s, i, x.move); } } look(s, viewFor(s, -1), -1);
    const who = actors(s); if (!who.length) { s = t(s); continue; } const i = who[Math.floor(r() * who.length)], x = botMove(viewFor(s, i), minds[i], r); minds[i] = x.mind; s = x.move ? advance(s, i, x.move) : t(s);
  }
  return s;
}
it("保密：地球人和旁观的收不到需求图、语言表、别人的笔记、没揭晓的礼物和外星人正在选的字", () => {
  let n = 0; for (const size of [2, 5, 7]) play(size, {}, size, (s, v, i) => {
    if (s.phase === "over") return; n++; const raw = JSON.stringify(v), human = s.roles[i]?.side !== "alien"; expect(v.notes).toBe(null); expect(v.over).toBe(null); expect(Object.keys(v)).not.toContain("votes"); expect(raw).not.toContain("blackSeen");
    if (human) { expect(v.goal).toBe(null); expect(v.tongue).toBe(null); expect(v.picks).toBe(null); expect(raw).not.toContain(s.goal); expect(raw).not.toContain(JSON.stringify(s.tongue)); } else expect(v.mine).toBe(null); if (i < 0) { expect(v.mine).toBe(null); expect(v.vote).toBe(null); }
  }); expect(n).toBeGreaterThan(200);
});
describe("电脑打完整局", () => {
  for (const n of [2, 3, 4, 5, 6, 7]) it(`${n} 人，各种选项`, () => { for (let seed = 1; seed <= 8; seed++) { const s = play(n, { hard: seed % 2 === 0, coop: seed % 3 ? "eight" : "five", span: seed % 4 ? "1-5" : "2-4", black: (["cell", "once", "vote"] as const)[seed % 3], pay: seed % 2 ? "start" : "end", tidy: seed % 2 ? "erase" : "edit", zero: seed % 5 > 0, reuse: seed % 3 > 0 }, seed * 7 + n); expect(s.phase).toBe("over"); expect(s.chips).toBeGreaterThanOrEqual(0); if (n > 3) { expect(s.over!.aliens.length).toBe(1); expect(s.over!.humans.length).toBeGreaterThan(0); expect(s.round).toBeLessThan(60); } } });
});
describe("真相字幕", () => {
  it("打完才看得到外星人原本想要什么、每个人当时听成什么，记的是说话那时候的笔记", () => {
    let s = setup({ ...DEFAULT, zero: false }, 4, rng(5)), minds = s.roles.map(newMind); const rand = rng(9); let checked = 0;
    for (let i = 0; i < 4000 && s.phase !== "over"; i++) {
      for (const p of s.humans) for (;;) { const k = note(viewFor(s, p), minds[p], rand); minds[p] = k.mind; if (!k.move) break; s = advance(s, p, k.move, rand); }
      for (let p = -1; p < 4; p++) { const v = viewFor(s, p); expect("aim" in v).toBe(false); for (const e of v.log) if (e.kind === "gift") { checked++; expect(e.aim).toBe(undefined); expect(e.heard).toBe(undefined); } }
      const w = actors(s)[0]; if (w === undefined) { s = advance(s, -1, null, rand); continue; } const r = botMove(viewFor(s, w), minds[w], rand); minds[w] = r.mind; s = advance(s, w, r.move, rand);
    }
    expect(s.phase).toBe("over"); expect(checked).toBeGreaterThan(10); const gifts = viewFor(s, s.humans[0]).log.flatMap(e => e.kind === "gift" ? [e] : []);
    for (const e of gifts) { expect(typeof e.aim).toBe("number"); for (const h of s.humans) expect(e.heard![h].length).toBe(e.signs.length); }
  });
});
