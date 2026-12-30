import { describe, expect, it } from "vitest";
import { CARDS, deckOf, type Pack } from "../src/cards.ts";
import { answers, apply, beat, flippable, HIDE, playOf, setup, viewFor, waitingFor, type Move, type State } from "../src/engine.ts";
import { aim, safe, think } from "../src/bot.ts";
const rng = (x: number) => (n: number) => { x = (x * 1664525 + 1013904223) >>> 0; return Math.floor(x / 4294967296 * n); };
const id = (k: string) => CARDS.findIndex(c => c.id === k), PACKS: Pack[] = ["base", "party", "rainbow", "ks"].filter(p => CARDS.some(c => c.pack === p)) as Pack[], ALL = [...new Set(CARDS.map(c => c.pack))];
/** 牌一张不多一张不少：各处加起来正好是开局那一副 */
const count = (s: State) => { const flying = s.plays.filter(p => p.c >= 0 && s.q.some(o => o[0] === "end" && o[1] === p.id)).flatMap(p => [p.c, ...p.extra]), later = s.q.flatMap(o => o[0] === "spring" ? [o[1]] : []); return [...s.deck, ...s.heap, ...s.gone, ...s.hands.flat(), ...s.traps.flat().map(t => t.c), ...s.sticks.map(x => x.c), ...(s.bait ? [s.bait.c] : []), ...flying, ...later, ...(s.ask?.k === "admit" || s.ask?.k === "vote" ? s.ask.vow ? [] : [s.ask.c] : [])].sort((a, b) => a - b); };
const table = (n = 3, live = true) => { const s = setup(n, { packs: ALL, live }, rng(5), 0, 0); s.heap.push(...s.hands.flat()); s.hands = s.hands.map(() => []); return s; };
const deal = (s: State, w: number, ...k: string[]) => { for (const x of k) { const c = id(x); for (const l of [s.deck, s.heap, ...s.hands]) { const i = l.indexOf(c); if (i >= 0) l.splice(i, 1); } s.hands[w].push(c); } };
const junk = (s: State, w: number, n: number) => { const no = new Set(["BASE-088", "RAINBOW-022"].map(id)); for (let i = 0; i < n; i++) { const k = s.deck.findIndex(c => CARDS[c].kind === "trap" && !no.has(c)); s.hands[w].push(...s.deck.splice(k, 1)); } };
const play = (s: State, w: number, k: string, x: object = {}) => { apply(s, w, { type: "PLAY", c: id(k), ...x } as Move, rng(3)); };
const calm = (s: State) => { for (let i = 0; i < 40 && s.ask?.k === "window"; i++) { const w = s.ask.wait; if (w.length) apply(s, w[0], { type: "PASS" }, rng(3)); else beat(s, rng(3)); } };

describe("吸爆松饼 整局随机对打", () => {
  for (const n of [2, 3, 5, 8]) for (const live of [true, false]) it(`${n} 人，真人互动牌${live ? "开" : "关"}`, () => {
    const seen = new Set<number>(), len: number[] = [];
    for (let g = 0; g < 14; g++) {
      const r = rng(n * 1000 + g * 77 + +live), s = setup(n, { packs: ALL, live }, r), full = deckOf(s.opts).sort((a, b) => a - b); let k = 0;
      for (; k < 6000 && s.win === null; k++) {
        const x = JSON.parse(JSON.stringify(s)) as State; if (k % 50 === 0) expect(x).toEqual(s);
        // 真人才会做的事：抓人、贴头上、点破
        if (!s.ask && live && r(9) === 0) { const w = r(n), t = s.traps[w].find(t => (CARDS[t.c].live?.k === "say" || HIDE.includes(CARDS[t.c].id) || CARDS[t.c].id === "BASE-024") && flippable(s, w, t.c)); if (t) apply(s, w, { type: "FLIP", c: t.c, to: (w + 1 + r(n - 1)) % n }, r); else if (s.sticks[0]) apply(s, (s.sticks[0].by + 1) % n, { type: "POINT", who: s.sticks[0].by }, r); else if (s.vows[0]) apply(s, s.vows[0].by, { type: "CATCH", who: s.vows[0].who }, r); }
        else if (s.ask?.k === "window" && !s.ask.wait.length) { const c = Array.from({ length: n }, (_, i) => i).find(i => think(viewFor(s, i), i, r)?.type === "CALL"); if (c === undefined) beat(s, r); else apply(s, c, { type: "CALL" }, r); }
        else { const w = waitingFor(s), who = w[r(w.length)], v = viewFor(s, who), m = think(v, who, r) ?? safe(s, v, who); if (!m) throw Error(`没人能动：${JSON.stringify(s.ask)}`); try { apply(s, who, m, r); } catch (e) { throw Error(`${(e as Error).message}：${JSON.stringify(m)} ${"c" in m ? CARDS[m.c].id : ""} ${JSON.stringify(s.ask)}`); } }
        s.plays.forEach(p => p.c >= 0 && seen.add(p.c)); expect(count(s)).toEqual(full);
      }
      len.push(s.round); expect(s.win, `第 ${g} 局 ${k} 步没分胜负`).not.toBeNull();
    }
    console.log(n, live, "回合数", len.sort((a, b) => a - b).join(" ")); if (n === 5 && live) console.log("打出过", seen.size, "种；没打出过：", CARDS.map((c, i) => seen.has(i) ? "" : c.id).filter(Boolean).join(" "));
  }, 60000);
});
it("230 张牌每张都能单独结算完，不丢牌", () => {
  for (const [c, d] of CARDS.entries()) for (const n of [2, 4]) {
    if (d.kind !== "action") continue; const s = table(n); s.hands.forEach((_, i) => junk(s, i, 4)); deal(s, 0, d.id); if (d.need === "with") deal(s, 0, "BASE-033"); s.traps[1].push({ c: s.deck.splice(s.deck.findIndex(x => CARDS[x].kind === "trap"), 1)[0] }); const r = rng(c + n), all = count(s);
    const x = aim(viewFor(s, 0), 0, c, r); expect(x, d.id).not.toBeNull(); try { apply(s, 0, { type: "PLAY", c, ...x! }, r); for (let i = 0; i < 60 && (s.ask || s.q.length) && s.win === null; i++) { if (s.ask?.k === "window" && !s.ask.wait.length) { beat(s, r); continue; } const w = waitingFor(s)[0], v = viewFor(s, w); apply(s, w, safe(s, v, w)!, r); } } catch (e) { throw Error(d.id + " " + (e as Error).message); }
    expect(s.ask, d.id).toBeNull(); expect(count(s), d.id).toEqual(all);
  }
});
describe("规则细节", () => {
  it("「绑在一起」被改成对所有人生效时，出牌的人不会和自己平分，牌不多不少", () => {
    const s = table(3), r = rng(4); s.hands.forEach((_, i) => junk(s, i, 4)); deal(s, 0, "RAINBOW-033"); deal(s, 1, "BASE-100"); const all = count(s);
    apply(s, 0, { type: "PLAY", c: id("RAINBOW-033"), to: 1 }, r); apply(s, 1, { type: "PLAY", c: id("BASE-100") }, r); calm(s);
    expect(count(s)).toEqual(all); expect(s.ask).toBeNull();
  });
  it("开局 3 张；喊过、守到下一次轮到自己才赢；张数变了就作废", () => {
    const s = table(2); junk(s, 0, 9); junk(s, 1, 3); apply(s, 0, { type: "DRAW" }, rng(1)); while (s.hands[0].length !== 10) s.hands[0].length > 10 ? s.heap.push(s.hands[0].pop()!) : junk(s, 0, 1);
    expect(s.turn).toBe(1); apply(s, 0, { type: "CALL" }, rng(1)); calm(s); expect(s.win).toBeNull(); const t = structuredClone(s); apply(s, 1, { type: "DRAW" }, rng(1)); expect(s.win).toBe(0);
    t.hands[1] = []; deal(t, 1, "BASE-008"); play(t, 1, "BASE-008", { to: 0 }); calm(t); apply(t, 0, { type: "ANS", cs: t.hands[0].slice(0, 3) }, rng(1)); expect(t.called[0]).toBe(false); expect(t.win).toBeNull();
  });
  it("没喊就不算赢", () => { const s = table(2); junk(s, 0, 10); junk(s, 1, 3); s.turn = 1; apply(s, 1, { type: "DRAW" }, rng(1)); expect(s.win).toBeNull(); });
  it("今天不行挡掉行动，再被接住刀子挡回来", () => { const s = table(3); junk(s, 1, 4); deal(s, 0, "BASE-008", "BASE-060"); deal(s, 1, "BASE-013"); play(s, 0, "BASE-008", { to: 1 }); expect(s.ask).toMatchObject({ k: "window", wait: [1] }); play(s, 1, "BASE-013"); expect(answers(s, 0, playOf(s, (s.ask as { p: number }).p))).toContain(id("BASE-060")); play(s, 0, "BASE-060"); calm(s); expect(s.ask).toMatchObject({ k: "drop", need: { 1: 3 } }); });
  it("你才是：反过来抽对方", () => { const s = table(2); junk(s, 0, 5); junk(s, 1, 5); deal(s, 0, "BASE-033"); deal(s, 1, "BASE-036"); play(s, 0, "BASE-033", { to: 1 }); play(s, 1, "BASE-036"); calm(s); expect([s.hands[0].length, s.hands[1].length]).toEqual([3, 7]); });
  it("地雷龟：大家同时弃，拆弹小队能整张挡掉", () => { const s = table(3); s.hands.forEach((_, i) => junk(s, i, 5)); deal(s, 0, "BASE-042"); const t = structuredClone(s); play(s, 0, "BASE-042"); calm(s); expect(s.ask).toMatchObject({ k: "drop", need: { 0: 3, 1: 3, 2: 3 } }); deal(t, 2, "BASE-115"); play(t, 0, "BASE-042"); play(t, 2, "BASE-115"); calm(t); expect(t.hands.map(h => h.length)).toEqual([5, 5, 8]); });
  it("香蕉皮：摸到的人留下它，再弃 3 张", () => { const s = table(2); junk(s, 0, 2); junk(s, 1, 5); deal(s, 0, "BASE-088"); play(s, 0, "BASE-088"); calm(s); expect(s.peel).toBe(true); const c = id("BASE-088"); s.deck.splice(s.deck.indexOf(c), 1); s.deck.push(c); expect(s.turn).toBe(1); apply(s, 1, { type: "DRAW" }, rng(1)); expect(s.hands[1]).toContain(c); expect(s.ask).toMatchObject({ k: "drop", need: { 1: 3 } }); });
  it("我爱火车拿左边的，滑板拿右边的", () => { const s = table(3); s.hands.forEach((_, i) => junk(s, i, 2 + i)); const b = structuredClone(s.hands); deal(s, 0, "BASE-011"); play(s, 0, "BASE-011"); calm(s); expect(s.hands.map(h => h.length)).not.toEqual(b.map(h => h.length)); expect(s.hands.flat().length).toBe(9); });
  it("陷阱一回合 1 张、最多 3 张", () => { const s = table(2); junk(s, 0, 5); apply(s, 0, { type: "SET", c: s.hands[0][0] }, rng(1)); expect(() => apply(s, 0, { type: "SET", c: s.hands[0][0] }, rng(1))).toThrow("只能布 1 张"); });
  it("别人看不到手牌、盖着的陷阱和反击机会", () => { const s = table(3); s.hands.forEach((_, i) => junk(s, i, 3)); s.traps[1].push({ c: s.hands[1].pop()! }); deal(s, 0, "BASE-008"); deal(s, 1, "BASE-013"); play(s, 0, "BASE-008", { to: 1 }); const v = viewFor(s, 2); expect(v.hands[1]).toBeNull(); expect(v.traps[1]).toEqual([null]); expect(v.deck).toBeTypeOf("number"); expect(v.ask).toMatchObject({ wait: [], can: [] }); expect(viewFor(s, 1).ask).toMatchObject({ can: [id("BASE-013")] }); });
});
