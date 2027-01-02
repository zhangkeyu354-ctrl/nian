import { describe, expect, it } from "vitest";
import { choose } from "../src/bot.ts";
import { BASE, CARDS, isDice, PACKS, SPELL_IDS, SPELLS, TYPES, typeOf, type Mode, type Opts, type SpellId } from "../src/data.ts";
import { isAt, seen, top } from "../src/board.ts";
import { aims, apply, more, routes, setup, viewFor, waiting, type Go, type Move, type State } from "../src/engine.ts";

const rand = (seed: number) => { let a = seed * 7919 + 13; return (n: number) => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) % n; }; };
const game = (n: number, o: Partial<Opts> = {}, seed = 1) => setup(n, { ...BASE, ...o }, rand(seed), 0);
const card = (t: number | "d", w: number | "d", k = 0, rolls?: number) => CARDS.map((_, i) => i).filter(i => typeOf(i).t === t && typeOf(i).w === w && (rolls === undefined || typeOf(i).rolls === rolls))[k];
/** 空棋盘摆局面：塔清空、巫师全放到 15 号格以外另说 */
function blank(n: number, o: Partial<Opts> = {}) { const s = game(n, o); s.board.towers.forEach(l => l.length = 0); s.board.wiz = s.board.wiz.map(() => "in"); s.board.keep = 0; return s; }
const put = (s: State, w: number, at: number, l = top(s.board, at)) => { s.board.wiz[w] = { s: at, l }; };
const give = (s: State, seat: number, ...c: number[]) => { s.hands[seat] = c; };
const W = (w: number): Go => ({ kind: "w", w }), T = (s: number, c = 0): Go => ({ kind: "t", s, c }), die = (...v: number[]) => () => v.shift()! - 1;
const evs = (s: State, k: string) => s.ev.filter(e => e.k === k);
const sound = (s: State) => {
  const b = s.board, all = b.towers.flat(); expect(new Set(all).size).toBe(all.length); expect(all.length).toBe(s.opts.magic && s.mode !== "solo" && s.mode !== "coop" ? 10 : 9);
  for (let i = 0; i < b.n; i++) { const by = new Map<number, number>(); for (const p of b.wiz) if (isAt(p) && p.s === i) { expect(p.l).toBeLessThanOrEqual(top(b, i)); by.set(p.l, (by.get(p.l) ?? 0) + 1); } for (const x of by.values()) expect(x).toBeLessThanOrEqual(6); expect(b.towers[i].slice(0, -1)).not.toContain(9); }
  expect(b.springs.filter(x => !b.webs.includes(x) && b.towers[x].length)).toEqual([]); expect(b.springs).not.toContain(b.keep); if (!s.spells.includes("expel")) expect(b.webs.some(x => b.wiz.some((_, w) => seen(b, w)?.s === x && !evs(s, "place").length))).toBe(false);
  const cards = [...s.hands.flat(), ...s.deck, ...s.discard]; expect(cards.length).toBe(90); expect(new Set(cards).size).toBe(90); for (const p of s.pots) expect(Math.min(p.empty, p.full, p.spent, p.hagEmpty, p.hagFull)).toBeGreaterThanOrEqual(0);
};
function play(s: State, seed: number, max = 4000) { const r = rand(seed); let k = 0; while (s.step !== "over") { expect(++k).toBeLessThan(max); const i = waiting(s)[0], m = choose(viewFor(s, i, true), i, r); apply(s, i, m, r); if (k % 7 === 0) sound(s); } sound(s); return k; }

describe("开局和牌", () => {
  it("23 型 90 张，字页 48 张、骰子 14 张、两样都有 8 张", () => { expect(TYPES.length).toBe(23); expect(CARDS.length).toBe(90); const a = CARDS.map((_, i) => typeOf(i)); expect(a.filter(t => t.page).length).toBe(48); expect(a.filter(t => t.rolls).length).toBe(14); expect(a.filter(t => t.rolls && t.page).length).toBe(8); });
  it.each([[2, 5, 6, 10], [3, 4, 5, 12], [4, 4, 5, 16], [5, 3, 4, 15], [6, 3, 4, 18]])("%i 人：每人 %i 个巫师、%i 瓶，共 %i 个", (n, w, p, all) => { const s = game(n); expect(s.board.own.filter(x => x === 0).length).toBe(w); expect(s.pots[0].empty).toBe(p); expect(s.board.wiz.length).toBe(all); const at = (i: number) => s.board.wiz.filter(q => isAt(q) && q.s === i).length; expect([at(1), at(2), at(3)]).toEqual([3, 3, 3].map((x, i) => Math.min(x, Math.max(0, all - i * 3)))); expect(s.hands.every(h => h.length === 3)).toBe(true); });
  it("喷泉插在第 1、2 片和第 3、4 片中间，塔跳过去放", () => { const s = game(2, { water: "fountain", magic: true, hag: true, raven: true }); expect(s.board.n).toBe(18); expect(s.board.springs).toEqual([4, 13]); expect(s.board.towers.map((l, i) => l.length ? i : -1).filter(i => i >= 0)).toEqual([1, 2, 3, 5, 6, 7, 8, 9, 10, 11]); expect(s.board.raven).toBe(12); });
});
describe("移动", () => {
  it("走到城堡正好进城，回合马上结束；走过头就继续走", () => { const s = blank(2); put(s, 0, 14); put(s, 1, 13); put(s, 5, 8); give(s, 0, card(0, 2), card(0, 3), card(1, 0)); const t = structuredClone(s); apply(s, 0, { type: "PLAY", card: card(0, 2), go: W(0) }, rand(1)); expect(s.board.wiz[0]).toBe("in"); expect(s.turn).toBe(1); expect(s.board.keep).toBe(4); expect(s.hands[0].length).toBe(3); apply(t, 0, { type: "PLAY", card: card(0, 3), go: W(0) }, rand(1)); expect(t.board.wiz[0]).toEqual({ s: 1, l: 0 }); expect(t.turn).toBe(0); });
  it("城堡只去露着的乌鸦盾，有人站着的跳过", () => { const s = blank(2); put(s, 0, 14); put(s, 1, 8); s.board.towers[4].push(1); s.board.towers[6].push(3); give(s, 0, card(0, 2)); apply(s, 0, { type: "PLAY", card: card(0, 2), go: W(0) }, rand(1)); expect(s.board.keep).toBe(12); });
  it("从中间一层切开，上面的一起走，底下的人露出来；一次只装一瓶", () => {
    const s = blank(2); s.board.towers[3].push(0, 1, 2); put(s, 0, 3, 0); put(s, 1, 3, 1); put(s, 2, 3, 3); put(s, 5, 5); put(s, 6, 5); put(s, 3, 5); give(s, 0, card(2, 0), card(1, 0), card(1, 0, 1));
    apply(s, 0, { type: "PLAY", card: card(2, 0), go: T(3, 1) }, rand(1)); expect(s.board.towers[3]).toEqual([0]); expect(s.board.towers[5]).toEqual([1, 2]); expect(s.board.wiz[1]).toEqual({ s: 3, l: 1 }); expect(s.board.wiz[2]).toEqual({ s: 5, l: 2 }); expect(s.pots[0]).toMatchObject({ empty: 5, full: 1 }); expect(viewFor(s, 1).board.wiz[5]).toBe(null); expect(viewFor(s, 1).board.wiz[1]).toEqual({ s: 3, l: 1 });
    apply(s, 0, { type: "PLAY", card: card(1, 0), go: T(5, 0) }, rand(1)); expect(s.pots[0].full).toBe(1); expect(s.turn).toBe(0); apply(s, 0, { type: "END" }, rand(1)); expect(s.turn).toBe(1);
  });
  it("塔不能停在城堡上，顶上满六个人不能再上", () => { const s = blank(3); s.board.towers[14].push(0); for (let i = 0; i < 6; i++) put(s, i, 2); put(s, 8, 1); give(s, 0, card(2, 0)); expect(routes(s, 0, card(2, 0))).toEqual([]); s.turn = 2; expect(routes(s, 2, card(0, 1))).toEqual([]); });
  it("重掷只能用最后一次；骰子二选一的牌掷完再选", () => { const s = blank(2); s.board.towers[3].push(0); put(s, 0, 5); put(s, 5, 9); give(s, 0, card("d", 0, 0, 2), card("d", "d"), card(1, 0)); apply(s, 0, { type: "PLAY", card: card("d", 0, 0, 2) }, die(6)); expect(s.cur!.roll).toBe(6); apply(s, 0, { type: "REROLL" }, die(2)); expect(() => apply(s, 0, { type: "REROLL" }, die(2))).toThrow("不能再掷"); apply(s, 0, { type: "GO", go: T(3) }, rand(1)); expect(s.board.towers[5]).toEqual([0]); });
  it("没出牌才能整手换，换完能推一座塔 1 步", () => { const s = game(2); apply(s, 0, { type: "DUMP" }, rand(3)); expect(s.step).toBe("nudge"); expect(s.hands[0].length).toBe(3); apply(s, 0, { type: "NUDGE", go: { s: 9, c: 0 } }, rand(3)); expect(s.turn).toBe(1); });
});
describe("结束", () => {
  const near = (o: Partial<Opts> = {}) => { const s = blank(2, o); s.pots = [{ empty: 0, full: 2, spent: 4, hagEmpty: 0, hagFull: 0 }, { empty: 0, full: 3, spent: 3, hagEmpty: 0, hagFull: 0 }]; put(s, 0, 15); put(s, 5, 3); give(s, 0, card(0, 1)); give(s, 1, card(0, 1, 1), card(0, 2), card(0, 3)); return s; };
  it("有人达成就打完这一轮，都达成比剩下的满瓶", () => { const s = near(); apply(s, 0, { type: "PLAY", card: card(0, 1), go: W(0) }, rand(1)); expect(s.last).toBe(true); expect(s.step).toBe("turn"); expect(s.board.keep).toBe(4); apply(s, 1, { type: "PLAY", card: card(0, 1, 1), go: W(5) }, rand(1)); expect(s.result).toMatchObject({ win: [1], why: "goal" }); });
  it("人都进城、瓶没装满：接着压别人补瓶；全场都进城就收尾", () => { const s = near(); s.pots[0].empty = 1; s.pots[1].empty = 1; put(s, 5, 15); give(s, 1, card(0, 5)); s.board.keep = 0; apply(s, 0, { type: "PLAY", card: card(0, 1), go: W(0) }, rand(1)); expect(s.last).toBe(false); expect(s.turn).toBe(1); s.board.wiz[5] = { s: 15, l: 0 }; s.board.keep = 4; apply(s, 1, { type: "PLAY", card: card(0, 5), go: W(5) }, rand(1)); expect(s.result).toMatchObject({ why: "stuck", win: [1] }); });
});
describe("法术", () => {
  const rich = (spells: SpellId[], o: Partial<Opts> = {}, n = 2) => { const s = blank(n, o); s.spells = spells; s.pots.forEach(p => { p.full = 4; p.empty = 2; p.spent = 0; }); give(s, 0, card(0, 5), card(0, 4), card(1, 0)); return s; };
  it("普通玩法一回合一次；猜错解救照样付钱", () => { const s = rich(["rescue", "stepTower"]); s.board.towers[3].push(0, 1); put(s, 0, 3, 1); put(s, 5, 8); apply(s, 0, { type: "CAST", spell: "rescue", args: { s: 3, c: 0 } }, rand(1)); expect(s.pots[0].full).toBe(3); expect(evs(s, "peek")[0]).toMatchObject({ hit: false }); expect(() => apply(s, 0, { type: "CAST", spell: "rescue", args: { s: 3, c: 1 } }, rand(1))).toThrow("已经施过法"); });
  it("城堡底下救出来直接进城", () => { const s = rich(["rescue"]); s.board.towers[3].push(0); s.board.keep = 3; put(s, 0, 3, 0); put(s, 1, 9); put(s, 5, 8); apply(s, 0, { type: "CAST", spell: "rescue", args: { s: 3, c: 0 } }, rand(1)); expect(s.board.wiz[0]).toBe("in"); expect(s.turn).toBe(1); });
  it("背人：自己两个一起进城，城堡只挪一次或挪两次", () => { for (const [duoKeep, to] of [["once", 4], ["each", 8]] as const) { const s = rich(["carry"], { duoKeep }); put(s, 0, 11); put(s, 1, 11); put(s, 5, 2); apply(s, 0, { type: "PLAY", card: card(0, 5), go: W(0), mod: "carry", rider: 1 }, rand(1)); expect(s.board.wiz.slice(0, 2)).toEqual(["in", "in"]); expect(s.board.keep).toBe(to); } });
  it("把别人的巫师送进城，回合结不结束看选项", () => { for (const [enter, turn] of [["any", 1], ["own", 0]] as const) { const s = rich(["stepWizard"], { enter }); put(s, 0, 9); put(s, 5, 15); apply(s, 0, { type: "CAST", spell: "stepWizard", args: { w: 5 } }, rand(1)); expect(s.board.wiz[5]).toBe("in"); expect(s.turn).toBe(turn); } });
  it("交换塔不算压住人", () => { const s = rich(["swapTops"]); s.board.towers[3].push(0); s.board.towers[6].push(1, 2); put(s, 0, 3); put(s, 5, 6, 1); put(s, 6, 6); apply(s, 0, { type: "CAST", spell: "swapTops", args: { s: 3, z: 6 } }, rand(1)); expect(s.board.towers[3]).toEqual([2]); expect(s.board.towers[6]).toEqual([1, 0]); expect(s.board.wiz[0]).toEqual({ s: 6, l: 2 }); expect(s.board.wiz[6]).toEqual({ s: 3, l: 1 }); expect(s.board.wiz[5]).toEqual({ s: 6, l: 1 }); expect(s.pots[0].full).toBe(2); });
  it("移动交换、双倍速度、额外投骰、塔人同走", () => {
    let s = rich(["trade"]); s.board.towers[3].push(0); put(s, 0, 9); put(s, 5, 1); give(s, 0, card(0, 5)); apply(s, 0, { type: "PLAY", card: card(0, 5), mod: "trade", go: T(3) }, rand(1)); expect(s.board.towers[8]).toEqual([0]);
    s = rich(["double"]); put(s, 0, 2); put(s, 5, 1); apply(s, 0, { type: "PLAY", card: card(0, 5), mod: "double", go: W(0) }, rand(1)); expect(s.board.wiz[0]).toEqual({ s: 12, l: 0 });
    s = rich(["dice"]); put(s, 0, 2); put(s, 5, 1); apply(s, 0, { type: "PLAY", card: card(0, 5), mod: "dice" }, die(2)); expect(s.step).toBe("dice"); apply(s, 0, { type: "GO", go: W(0) }, rand(1)); expect(s.board.wiz[0]).toEqual({ s: 4, l: 0 });
    for (const [bothStop, at] of [[false, 10], [true, 9]] as const) { s = rich(["both"], { bothStop }); s.board.towers[9].push(0); put(s, 0, 15); put(s, 1, 2); put(s, 5, 10); give(s, 0, card(1, 1)); apply(s, 0, { type: "PLAY", card: card(1, 1), mod: "both", go: W(0), also: T(9) }, rand(1)); expect(s.board.towers[at]).toEqual([0]); expect(s.turn).toBe(1); }
  });
  it("封城、跳过、驱逐、打碎、换手、装瓶", () => {
    const s = rich(["lock", "skip", "expel", "spill", "swapHands", "refill"]); put(s, 0, 11); put(s, 5, 3); apply(s, 0, { type: "CAST", spell: "lock", args: {} }, rand(1)); expect(routes(s, 0, card(0, 5))).toEqual([]); s.cast = false; s.pots[0].full = 9; expect(aims(s, 0, "expel").map(a => s.board.own[a.w!]).sort()).toEqual([0, 1]); apply(s, 0, { type: "CAST", spell: "expel", args: { w: 6 } }, rand(1)); expect(s.board.wiz[6]).toEqual({ s: 15, l: 0 });
    s.cast = false; apply(s, 0, { type: "CAST", spell: "spill", args: { seat: 1 } }, rand(1)); expect(s.pots[1]).toMatchObject({ full: 3, spent: 1 }); s.cast = false; const h = [...s.hands[1]]; apply(s, 0, { type: "CAST", spell: "swapHands", args: { seat: 1 } }, rand(1)); expect(s.hands[0]).toEqual(h); s.cast = false; apply(s, 0, { type: "CAST", spell: "refill", args: {} }, rand(1)); expect(s.pots[0].empty).toBe(1); s.cast = false; apply(s, 0, { type: "CAST", spell: "skip", args: { seat: 1 } }, rand(1)); s.acts = 0; apply(s, 0, { type: "END" }, rand(1)); expect(s.turn).toBe(0); expect(evs(s, "skipped").length).toBe(1); expect(s.board.shut).toBe(false);
  });
});
describe("大师玩法", () => {
  const rich = (n = 3) => { const s = blank(n, { cast: "master" }); s.spells = ["stepWizard", "carry", "stepTower"]; s.pots.forEach(p => { p.full = 4; p.empty = 1; }); give(s, 0, card(0, 2), card(0, 3), card(1, 0)); return s; };
  it("走之前别人能背上，走之后当前玩家优先；一次行动只放一个", () => {
    const s = rich(); put(s, 0, 5); put(s, 4, 5); put(s, 8, 9); s.board.towers[12].push(0); apply(s, 0, { type: "PLAY", card: card(0, 2), go: W(0) }, rand(1)); expect(s.ask).toMatchObject({ kind: "window", at: "before", who: [1, 2] });
    apply(s, 2, { type: "CAST", spell: "stepTower", args: { s: 12, c: 0 } }, rand(1)); expect(s.step).toBe("ask"); apply(s, 1, { type: "CAST", spell: "carry", args: { w: 4 } }, rand(1)); expect(s.board.wiz[4]).toEqual({ s: 7, l: 0 }); expect(s.board.towers[12]).toEqual([0]); expect(s.pots[1].full).toBe(2); expect(s.pots[2].full).toBe(4); expect(s.step).toBe("turn"); expect(s.turn).toBe(0);
  });
  it("插手让原来那步走不成，牌照样用掉；同一个法术能接着付钱", () => {
    const s = rich(); for (const w of [1, 2, 3, 5, 6]) put(s, w, 7); put(s, 0, 5); put(s, 4, 6); apply(s, 0, { type: "PLAY", card: card(0, 2), go: W(0) }, rand(1)); apply(s, 1, { type: "CAST", spell: "stepWizard", args: { w: 4 } }, rand(1)); expect(s.ask).toMatchObject({ kind: "again", who: [1] }); apply(s, 1, { type: "PASS" }, rand(1)); expect(evs(s, "fizz").length).toBe(1); expect(s.board.wiz[0]).toEqual({ s: 5, l: 0 }); expect(s.hands[0].length).toBe(2);
  });
});
describe("奇妙魔塔", () => {
  const base = (o: Partial<Opts>, n = 2) => { const s = blank(n, o); s.pots.forEach(p => { p.full = 2; p.empty = 4; }); return s; };
  it("喷泉装瓶，蛛网照走过的步数再走，黑网弹回", () => {
    let s = base({ water: "fountain" }); put(s, 0, 2); put(s, 5, 8); give(s, 0, card(0, 2), card(0, 1), card(1, 0)); apply(s, 0, { type: "PLAY", card: card(0, 2), go: W(0) }, rand(1)); expect(s.pots[0]).toMatchObject({ full: 3, empty: 3 }); s.board.towers[2].push(1); expect(routes(s, 0, card(2, 0))).toEqual([]);
    s = base({ water: "webs" }); put(s, 0, 2); put(s, 5, 8); give(s, 0, card(0, 2), card(0, 1), card(1, 0)); apply(s, 0, { type: "PLAY", card: card(0, 2), go: W(0) }, rand(1)); expect(s.board.wiz[0]).toEqual({ s: 6, l: 0 });
    s = base({ water: "webs" }); s.board.black = [4]; put(s, 0, 2); put(s, 5, 8); give(s, 0, card(0, 2), card(0, 1), card(1, 0)); apply(s, 0, { type: "PLAY", card: card(0, 2), go: W(0) }, rand(1)); expect(s.board.wiz[0]).toEqual({ s: 3, l: 0 });
    s = base({ water: "webs" }); s.spells = ["precise"]; put(s, 0, 2); put(s, 5, 8); give(s, 0, card(0, 2), card(0, 1), card(1, 0)); apply(s, 0, { type: "PLAY", card: card(0, 2), mod: "precise", go: { kind: "w", w: 0, web: 3 } }, rand(1)); expect(s.board.wiz[0]).toEqual({ s: 7, l: 0 });
  });
  it("女巫：字页牌先走她，翻空一瓶；没瓶子给空的女巫瓶，只能靠压住她装满", () => {
    const s = base({ hag: true }); s.board.hag = { s: 7, l: 0 }; put(s, 5, 8); put(s, 0, 2); s.pots[1] = { empty: 0, full: 0, spent: 6, hagEmpty: 0, hagFull: 0 }; s.board.towers[7].push(1); s.board.hag = { s: 7, l: 1 }; give(s, 0, card(0, 2), card(1, 0), card(0, 1)); apply(s, 0, { type: "PLAY", card: card(0, 2), go: W(0) }, rand(1)); expect(s.board.hag).toEqual({ s: 8, l: 0 }); expect(s.pots[1].hagEmpty).toBe(1);
    put(s, 0, 2); s.turn = 1; s.step = "turn"; s.acts = 2; s.board.keep = 1; give(s, 1, card(1, 1), card(0, 3), card(0, 1, 1)); apply(s, 1, { type: "PLAY", card: card(1, 1), go: T(7) }, rand(1)); expect(s.pots[1]).toMatchObject({ hagEmpty: 0, hagFull: 1 }); expect(viewFor(s, 0).board.hag).toBe("hid");
    expect(() => apply(s, 1, { type: "PLAY", card: card(0, 3), go: W(0) }, rand(1))).toThrow(); const t = s; t.hands[1] = [card(1, 0), card(1, 0, 1)]; apply(t, 1, { type: "PLAY", card: card(1, 0), go: T(8) }, rand(1)); expect(t.ask!.kind).toBe("guess"); apply(t, 1, { type: "GUESS", s: 8, c: 0 }, rand(1)); expect(evs(t, "peek").at(-1)).toMatchObject({ hit: true });
  });
  it("渡鸦：掷几步飞几步，给羽毛，被压时飞到塔顶；羽毛挡女巫", () => {
    const s = base({ raven: true, hag: true }); s.board.raven = 5; s.board.hag = { s: 9, l: 0 }; put(s, 5, 8); put(s, 0, 2); put(s, 1, 2); s.board.towers[6].push(1); give(s, 0, card("d", "d"), card(2, 0), card(1, 1)); apply(s, 0, { type: "PLAY", card: card("d", "d") }, die(3)); apply(s, 0, { type: "GO", go: T(6), bird: true }, rand(1)); expect(s.plumes[1]).toBe(1); expect(s.board.raven).toBe(8);
    s.board.hag = { s: 7, l: 0 }; s.board.towers[9].length = 0; s.board.wiz[5] = { s: 8, l: 0 }; s.board.raven = 8; s.hands[0] = [card(0, 1)]; apply(s, 0, { type: "PLAY", card: card(0, 1), go: W(0) }, rand(1)); expect(s.ask).toMatchObject({ kind: "ward", who: [1] }); apply(s, 1, { type: "WARD", yes: true }, rand(1)); expect(s.plumes[1]).toBe(0); expect(s.pots[1].full).toBe(2);
  });
  it("魔法塔：没有塔能停上去，自己的巫师上去免费施法", () => { const s = base({ magic: true }); s.spells = ["stepTower"]; s.board.towers[8].push(9); s.board.towers[6].push(0); s.board.towers[11].push(1); put(s, 0, 6); put(s, 1, 3); put(s, 5, 2); expect(routes(s, 0, card(2, 0))).not.toContainEqual(T(6)); give(s, 0, card(0, 2), card(1, 0), card(2, 0)); apply(s, 0, { type: "PLAY", card: card(0, 2), go: W(0) }, rand(1)); expect(s.ask).toMatchObject({ kind: "free", who: [0] }); apply(s, 0, { type: "CAST", spell: "stepTower", args: { s: 11, c: 0 } }, rand(1)); expect(s.cast).toBe(false); expect(s.step).toBe("turn"); });
});
describe("看得到什么", () => { it("别人的手牌、牌堆、被压住的人都不发给客户端", () => { const s = blank(2); s.board.towers[3].push(0); put(s, 0, 3, 0); put(s, 5, 8); const v = viewFor(s, 1), t = JSON.stringify(v); expect(v.board.wiz[0]).toBe(null); expect("deck" in v || "hands" in v || "queue" in v).toBe(false); expect(v.hand).toEqual(s.hands[1]); expect(t).not.toContain('"trapped":[{'); expect(viewFor(s, 0, true).trapped).toEqual([{ w: 0, s: 3, l: 0 }]); }); });
describe("整局", () => {
  it.each([2, 3, 4, 5, 6])("%i 个电脑打完基础局", n => { for (let i = 0; i < 6; i++) { const s = game(n, { spells: "random", count: 4 }, i + 1); play(s, i); } }, 30_000);
  it.each([["race", "normal"], ["race", "master"], ["team", "normal"], ["team", "master"]] as [Mode, Opts["cast"]][])("全部模块加 29 个法术：%s %s", (mode, cast) => { for (let i = 0; i < 8; i++) { const s = game(4, { mode, cast, spells: "random", count: 8, packs: PACKS.map(p => p[0]), water: (["fountain", "mixed", "webs"] as const)[i % 3], hag: true, raven: true, magic: true, enter: i % 2 ? "any" : "own", bothDice: i % 2 ? "one" : "two" }, i + 1); play(s, i); } }, 60_000);
  it("单人和合作：打完或牌用完", () => { const win: number[] = []; for (let i = 0; i < 10; i++) for (const [n, potions, coopHand] of [[1, true, "open"], [1, false, "open"], [3, true, "open"], [3, true, "own"]] as const) { const s = game(n, { mode: "coop", potions, coopHand, memo: true }, i + 1); play(s, i); expect(["goal", "cards"]).toContain(s.result!.why); if (s.result!.why === "goal") win.push(s.result!.used!); } expect(win.length).toBeGreaterThan(5); }, 30_000);
  it("法术说明齐全", () => { expect(SPELL_IDS.length).toBe(29); for (const id of SPELL_IDS) expect(SPELLS[id].text.length).toBeGreaterThan(5); expect(isDice(card("d", "d"))).toBe(true); expect(more).toBeTypeOf("function"); });
});
