import { describe, expect, it } from "vitest";
import { apply, cash, counts, EDITIONS, GRAY, MOD_IDS, NEUTRAL, pay, places, ranked, ranking, setup, standing, TILE_IDS, total, viewFor, waiting, weigh, type Die, type Options, type Player, type State, type TileId } from "../src/engine.ts";
import { botMove, moves } from "../src/bot.ts";
import { beatMs } from "../src/show.ts";

const base: Options = { edition: "royale", tiles: 0, mods: [], neutral: false, slot: false, cards: false, open: false };
const seeded = (seed: number) => (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor(seed / 4294967296 * n); };
const zero = () => 0, make = (n = 2, o: Partial<Options> = {}, seed = 5) => setup(n, { ...base, ...o }, seeded(seed));
/** 指定下一次掷出来的点数。 */
const dice = (...f: number[]) => { let i = 0; return () => (f[i++ % f.length] ?? 1) - 1; };
const board = (s: State, at: number, ...l: [number, number][]) => { let id = 5000 + at * 50; s.casinos[at].dice = l.flatMap(([o, w]) => Array.from({ length: w }, (): Die => ({ id: id++, o, f: at + 1 }))); };
const only = (s: State, id: TileId, at = 0) => { s.tiles = [{ id, at }]; s.board.groups = [1, 1, 2, 2, 3]; s.board.slots = [2, 3, 4]; for (const c of s.casinos) c.dice = []; };
/** 总骰子数不会凭空多少：手里、赌场、酒吧、加注区、座位加起来。 */
function audit(s: State) {
  const all = [...s.players.flatMap(p => p.dice), ...s.casinos.flatMap(c => c.dice), ...s.board.bar, ...s.board.double, ...s.board.nice.filter((d): d is Die => !!d), ...(s.board.gold ? [s.board.gold] : [])];
  expect(new Set(all.map(d => d.id)).size).toBe(all.length);
  if (s.phase !== "rest" && s.phase !== "over") { const e = EDITIONS[s.opts.edition]; for (let i = 0; i < s.n; i++) expect(all.filter(d => d.o === i && !d.black).length).toBe(e.small + e.big); }
  s.casinos.forEach((c, at) => { if (at < 6) for (const d of c.dice) expect(d.f).toBe(at + 1); }); for (const p of s.players) { expect(p.chips).toBeGreaterThanOrEqual(0); expect(p.notes.every(v => v > 0)).toBe(true); }
}
function play(s: State, rnd: (n: number) => number, smart: boolean) {
  for (let i = 0; i < 4000; i++) { if (s.phase === "over") return i; const w = waiting(s); expect(w.length).toBeGreaterThan(0); const seat = w[rnd(w.length)], list = moves(s, seat); expect(list.length).toBeGreaterThan(0); const m = smart ? botMove(viewFor(s, seat), seat, rnd)! : list[rnd(list.length)]; apply(s, seat, m, rnd); audit(s); expect(beatMs(s.events)).toBeLessThanOrEqual(24000); }
  throw Error("打不完");
}

describe("拉斯维加斯规则", () => {
  it("豪华版开局：每家两张、合计从小到大，同额时高面额在后；每人 8 颗、2 筹码", () => {
    const s = make(5); const sums = s.casinos.map(c => c.notes[0] + c.notes[1]); expect(sums).toEqual([...sums].sort((a, b) => a - b)); for (let i = 1; i < 6; i++) if (sums[i] === sums[i - 1]) expect(s.casinos[i].notes[0]).toBeGreaterThanOrEqual(s.casinos[i - 1].notes[0]);
    expect(s.deck).toHaveLength(54); expect(s.pools.flat()).toHaveLength(24); expect(s.players.every(p => p.chips === 2 && weigh(p.dice) === 9 && p.dice.length === 8)).toBe(true);
  });
  it("经典版每家至少 5 万，新版每家两张；中立骰张数照规则", () => {
    for (const c of make(5, { edition: "classic" }).casinos) { expect(c.notes.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(5); }
    expect(make(6, { edition: "new" }).casinos.every(c => c.notes.length === 2)).toBe(true); expect(make(6, { edition: "new", slot: true }).casinos).toHaveLength(7);
    const n = (k: number, edition: Options["edition"]) => make(k, { edition, neutral: true }).players[0].dice.filter(d => d.o === NEUTRAL).length; expect([n(2, "classic"), n(3, "classic"), n(4, "classic"), n(5, "classic")]).toEqual([4, 2, 2, 0]); expect([n(2, "new"), n(3, "new"), n(4, "new")]).toEqual([3, 2, 1]);
    expect(make(3, { edition: "classic", neutral: true }).casinos.flatMap(c => c.dice)).toHaveLength(2); expect(weigh(make(2, { neutral: true }).casinos.flatMap(c => c.dice))).toBe(9);
  });
  it("掷出的同点骰必须全放，大骰算两颗", () => {
    const s = make(); s.players[0].dice = s.players[0].dice.filter(d => d.big || d.id < 4); apply(s, 0, { type: "ROLL" }, dice(3, 3, 5, 3)); expect(places(s).map(x => x.face)).toEqual([3, 5]); apply(s, 0, { type: "PLACE", face: 3, at: 2 }, zero); expect(counts(s.casinos[2].dice)).toEqual([{ o: 0, w: 4 }]); expect(s.players[0].dice).toHaveLength(1); expect(s.actor).toBe(1);
  });
  it("平手全部出局，不只是第一名平手", () => {
    const s = make(5), who = (...w: number[]) => { board(s, 0, ...w.map((x, i): [number, number] => [i, x])); return ranked(s, 0).order.map(x => x.w); }; expect(who(5, 3, 3, 1)).toEqual([5, 1]); expect(who(2, 2, 1, 1)).toEqual([]); expect(who(3, 3, 2, 1)).toEqual([2, 1]); expect(who(3, 3, 3)).toEqual([]);
    board(s, 1, [NEUTRAL, 2], [GRAY, 2], [0, 1]); expect(ranked(s, 1).order).toEqual([{ o: 0, w: 1 }]); s.casinos[1].notes = [9, 4]; expect(standing(s, 1).notes).toEqual([{ v: 9, o: 0 }, { v: 4, o: null }]);
  });
  it("花筹码跳过保留全部骰子；没筹码不行；只有豪华版能跳", () => {
    const s = make(); apply(s, 0, { type: "ROLL" }, dice(1, 2)); apply(s, 0, { type: "PASS" }, zero); expect(s.players[0].chips).toBe(1); expect(s.players[0].dice).toHaveLength(8); expect(s.actor).toBe(1); s.players[1].chips = 0; apply(s, 1, { type: "ROLL" }, dice(1, 2)); expect(() => apply(s, 1, { type: "PASS" }, zero)).toThrow("没有筹码"); const c = make(2, { edition: "classic" }); apply(c, 0, { type: "ROLL" }, dice(1)); expect(() => apply(c, 0, { type: "PASS" }, zero)).toThrow("不能跳过");
  });
  it("老虎机：每个点数只收一次，比颗数、总和、最大一颗", () => {
    const s = make(5, { edition: "new", slot: true }), put = (l: [number, number[]][]) => { let id = 7000; s.casinos[6].dice = l.flatMap(([o, f]) => f.map(x => ({ id: id++, o, f: x }))); return ranked(s, 6).order.map(x => x.o); };
    expect(put([[0, [3, 3, 3]], [1, [4, 4, 1]], [2, [6, 6]]])).toEqual([1, 0, 2]); expect(put([[0, [5, 1]], [1, [4, 2]]])).toEqual([0, 1]); s.casinos[6].dice = [{ id: 1, o: 1, f: 3 }]; s.players[0].dice.forEach(d => { d.f = 3; }); s.phase = "place"; expect(places(s)).toEqual([{ face: 3, at: 2 }]);
  });
  it("交罚款：凑整、找零、拿筹码补、不够全交", () => {
    const p = (notes: number[], chips = 0) => ({ notes, chips } as Player), t = (x: Player, n: number) => [pay(x, n), cash(x), x.chips]; expect(t(p([3, 2, 9]), 5)).toEqual([5, 9, 0]); expect(t(p([9]), 5)).toEqual([5, 4, 0]); expect(t(p([3], 4), 5)).toEqual([5, 0, 2]); expect(t(p([2], 1), 5)).toEqual([3, 0, 0]); expect(t(p([4, 4]), 5)).toEqual([5, 3, 0]);
  });
  it("豪华版下轮先手是最高编号赌场的头奖得主，中立不算", () => {
    const s = make(3); s.players.forEach(p => { p.dice = []; }); s.players[0].dice = [{ id: 1, o: 0 }]; for (const c of s.casinos) c.dice = []; board(s, 5, [NEUTRAL, 3], [1, 1]); board(s, 3, [2, 2]); apply(s, 0, { type: "ROLL" }, dice(1)); apply(s, 0, { type: "PLACE", face: 1, at: 0 }, zero); expect(s.phase).toBe("rest"); expect(s.start).toBe(2); expect(s.report.find(r => r.at === 5)!.wins[0].o).toBe(NEUTRAL); const mine = cash(s.players[1]); expect(mine).toBeGreaterThan(0);
    for (const i of [0, 1, 2]) apply(s, i, { type: "READY" }, zero); expect(s.round).toBe(2); expect(s.actor).toBe(2); expect(cash(s.players[1])).toBe(mine); expect(s.players[0].chips).toBe(4);
  });
  it("终局：筹码每个 1 万，同分比张数，再同分并列", () => {
    const s = make(3); s.players[0].notes = [5]; s.players[0].chips = 1; s.players[1].notes = [3, 2]; s.players[1].chips = 1; s.players[2].notes = [6]; s.players[2].chips = 0; expect(ranking(s)).toEqual([1, 0, 2]); expect(total(s, s.players[0])).toBe(6);
  });
  it("别人的钱、牌堆、藏的拳印都不外传；打完才亮", () => {
    const s = make(2, { cards: true }); s.players[1].notes = [9, 9]; const v = viewFor(s, 0); expect(v.deck).toEqual([]); expect(v.pools).toEqual([]); expect(v.players[1].notes).toEqual([]); expect(v.players[1].hid).toBe(2); expect(v.players[1].card === null || v.players[1].card === -1).toBe(true); s.ask = { k: "guess", seat: 1, by: 0, hid: 3 }; expect(JSON.stringify(viewFor(s, 1).ask)).not.toContain("hid");
  });
});

/** 让 0 号把 n 颗放进第一家，停在触发之后。 */
function trigger(id: TileId, n = 2, rnd: (n: number) => number = zero, more?: (s: State) => void) { const s = make(3, { tiles: 1 }); only(s, id); more?.(s); s.players[0].dice.forEach((d, i) => { d.f = i < n ? 1 : 2 + i % 5; }); s.phase = "place"; apply(s, 0, { type: "PLACE", face: 1, at: 0 }, rnd); return s; }
describe("豪华版 16 种玩法", () => {
  it("猜拳头：猜中没有奖，猜错按数量拿", () => { const s = trigger("A1"); apply(s, 0, { type: "PUNCH", n: 3 }, zero); expect(waiting(s)).toEqual([1]); apply(s, 1, { type: "GUESS", n: 2 }, zero); expect(cash(s.players[0])).toBe(4); const t = trigger("A1"); apply(t, 0, { type: "PUNCH", n: 1 }, zero); apply(t, 1, { type: "GUESS", n: 1 }, zero); expect(t.players[0].chips).toBe(2); });
  it("幸运彩池：7 或对子中奖并复位，不中涨 1 万封顶 8 万", () => { expect(cash(trigger("A2", 2, dice(3, 4)).players[0])).toBe(3); expect(trigger("A2", 2, dice(1, 2)).board.pot).toBe(1); const s = trigger("A2", 2, dice(1, 2), x => { x.board.pot = 5; }); expect(s.board.pot).toBe(5); const w = trigger("A2", 2, dice(2, 2), x => { x.board.pot = 5; }); expect(cash(w.players[0])).toBe(8); expect(w.board.pot).toBe(0); });
  it("猜大小：起点没奖，一样算输，猜到底拿 6 万", () => { const s = trigger("B2", 2, dice(1, 2)); expect(s.ask).toMatchObject({ k: "fifty", sum: 3, pos: 0 }); for (const d of [[2, 2], [2, 3], [3, 3], [4, 3]]) apply(s, 0, { type: "FIFTY", go: "high" }, dice(...d)); expect(cash(s.players[0])).toBe(6); const t = trigger("B2", 2, dice(3, 3)); apply(t, 0, { type: "FIFTY", go: "high" }, dice(4, 2)); expect(cash(t.players[0]) + t.players[0].chips).toBe(2); expect(t.ask).toBeNull(); });
  it("先到五：第一个到 5 颗的拿，别人再到不算", () => { const s = trigger("C1", 5); expect(s.board.five).toBe(0); expect(trigger("C1", 4).board.five).toBeNull(); expect(trigger("C1", 5, zero, x => { x.board.five = 2; }).board.five).toBe(2); });
  it("连锁分红：按有自己骰子的家数", () => { expect(trigger("D1").players[0].chips).toBe(3); expect(cash(trigger("D1", 2, zero, s => { board(s, 1, [0, 1]); board(s, 2, [0, 1]); }).players[0])).toBe(3); });
  it("包场：独占最多才拿，每回合能挑一颗放，被追平就还", () => { const s = trigger("D2"); expect(s.board.power).toBe(0); s.actor = 0; const d = s.players[0].dice[0]; apply(s, 0, { type: "MANUAL", die: d.id, at: 4 }, zero); expect(s.casinos[4].dice.some(x => x.id === d.id)).toBe(true); expect(s.board.power).toBe(0); s.actor = 1; s.phase = "place"; s.players[1].dice.forEach((x, i) => { x.f = i < 2 ? 1 : 3; }); apply(s, 1, { type: "PLACE", face: 1, at: 0 }, zero); expect(s.board.power).toBeNull(); });
  it("禁止入内：先拿 2 筹码，再挪没有；挂牌的那家不能放，全放不了就免费跳过", () => { const s = trigger("E1"); apply(s, 0, { type: "SIGN", at: 3 }, zero); expect(s.players[0].chips).toBe(4); expect(s.board.sign).toEqual({ at: 3, pos: 1 }); s.phase = "place"; s.players[1].dice.forEach(d => { d.f = 4; }); expect(places(s)).toEqual([]); apply(s, 1, { type: "PASS" }, zero); expect(s.players[1].chips).toBe(2); const t = trigger("E1", 2, zero, x => { x.board.sign = { at: 3, pos: 2 }; }); expect(() => apply(t, 0, { type: "SIGN", at: 0 }, zero)).toThrow(); apply(t, 0, { type: "SIGN", at: 3 }, zero); expect(t.board.sign.pos).toBe(2); expect(cash(t.players[0])).toBe(0); });
  it("关进酒吧：对手每人扣一颗，自己的全拿回", () => { const s = trigger("E2", 2, zero, x => { x.board.bar = [{ id: 8001, o: 0 }]; }); expect(s.board.bar.map(d => d.o)).toEqual([1, 2]); expect(s.players[0].dice.some(d => d.id === 8001)).toBe(true); });
  it("搅局：整组灰骰放一家，每组用一次", () => { const s = trigger("F1"); apply(s, 0, { type: "BLOCK", group: 4, at: 3 }, zero); expect(s.casinos[3].dice.filter(d => d.o === GRAY)).toHaveLength(3); expect(s.board.groups).toEqual([1, 1, 2, 2, 0]); });
  it("搬灰骰：拿奖，或多放一颗不触发", () => { const g = (x: State) => board(x, 4, [GRAY, 2]), s = trigger("F2", 2, zero, g); apply(s, 0, { type: "GRAY", from: 4, slot: 1 }, zero); expect(cash(s.players[0])).toBe(3); expect(s.board.slots).toEqual([2, 2, 4]); expect(s.casinos[4].dice).toHaveLength(1); const t = trigger("F2", 2, zero, g), d = t.players[0].dice[0]; apply(t, 0, { type: "GRAY", from: 4, slot: 2, one: { add: { die: d.id, at: 4 } } }, zero); expect(counts(t.casinos[4].dice).find(x => x.o === 0)?.w).toBe(1); });
  it("占座：后来的把旧骰挤到对应赌场；那家关门就还给主人", () => { const s = trigger("H1", 2, zero, x => { x.board.nice[2] = { id: 8002, o: 1, f: 3 }; }), d = s.players[0].dice.find(x => x.f === 3)!; apply(s, 0, { type: "NICE", die: d.id }, zero); expect(s.board.nice[2]!.o).toBe(0); expect(s.casinos[2].dice.map(x => x.id)).toEqual([8002]); });
  it("黑骰任选：筹码、金座换人退骰", () => { const s = trigger("H2", 2, dice(2, 6), x => { x.board.gold = { id: 8003, o: 2, f: 6 }; }); expect(() => apply(structuredClone(s), 0, { type: "CHOICE", pick: 1, die: 8003 }, zero)).toThrow(); apply(s, 0, { type: "CHOICE", pick: 1, die: s.players[0].dice[0].id }, zero); expect(s.board.gold!.o).toBe(0); expect(s.players[2].dice.some(d => d.id === 8003)).toBe(true); });
  const last = (id: TileId, set: (s: State) => void) => { const s = make(3, { tiles: 1 }); only(s, id); s.players.forEach(p => { p.dice = []; }); s.players[0].dice = [{ id: 1, o: 0 }]; set(s); apply(s, 0, { type: "ROLL" }, dice(6)); apply(s, 0, { type: "PLACE", face: 6, at: 5 }, dice(3, 4)); return s; };
  it("倒霉鬼：最少的都交 5 万，派完奖才收", () => { const s = last("C2", x => { x.casinos[5].notes = [9, 4]; board(x, 0, [2, 1]); x.players[1].notes = [8]; }); expect(cash(s.players[0])).toBe(4); expect(cash(s.players[1])).toBe(3); });
  it("加倍下注：单独开奖，平手出局", () => { const s = last("G2", x => { x.board.double = [{ id: 1, o: 1 }, { id: 2, o: 1 }, { id: 3, o: 2 }, { id: 4, o: 0 }]; }); expect(cash(s.players[1])).toBe(6); expect(cash(s.players[2])).toBe(0); });
  it("黄金时段：头奖得主放黑骰，名次重算", () => { const s = last("B1", x => { board(x, 0, [1, 2]); board(x, 2, [2, 1]); x.casinos[2].notes = [8, 4]; }); expect(s.ask).toMatchObject({ k: "prime", seat: 1, dice: [3, 4] }); apply(s, 1, { type: "PRIME", use: [true, false] }, zero); expect(s.report.find(r => r.at === 2)!.ties.sort()).toEqual([1, 2]); });
  it("黑盒：下家分堆，得主挑，2 万换 2 筹码", () => { const s = last("G1", x => { board(x, 0, [1, 2]); x.casinos.forEach(c => { c.notes = [5, 4]; }); }); expect(s.ask).toMatchObject({ k: "split", seat: 2, by: 1 }); apply(s, 2, { type: "SPLIT", a: [2] }, zero); expect(JSON.stringify(viewFor(s, 1).ask)).toBe('{"k":"box","seat":1,"sizes":[5,1]}'); apply(s, 1, { type: "BOX", pick: 1 }, zero); expect(s.players[1].chips).toBe(4); });
});

describe("林荫大道和行动牌", () => {
  const act = (card: number, o: Partial<Options> = { edition: "classic", mods: ["action"] }) => { const s = make(3, o); s.players.forEach(p => { p.card = null; }); s.players[0].card = card; for (const c of s.casinos) c.dice = []; return s; }, rolled = (s: State, seat: number, ...f: number[]) => { s.actor = seat; s.phase = "place"; s.players[seat].dice.forEach((d, i) => { d.f = f[i % f.length]; }); };
  it("两家都去：对手有别的点数就得再放一家，轮回来就停", () => { const s = act(2); rolled(s, 0, 1, 2); apply(s, 0, { type: "PLACE", face: 1, at: 0 }, zero); apply(s, 0, { type: "TWO" }, zero); rolled(s, 1, 3, 4); apply(s, 1, { type: "PLACE", face: 3, at: 2 }, zero); expect(s.actor).toBe(1); expect(places(s)).toEqual([{ face: 4, at: 3 }]); apply(s, 1, { type: "PLACE", face: 4, at: 3 }, zero); expect(s.actor).toBe(2); expect(s.two).toBe(0); s.players[2].dice.splice(1); rolled(s, 2, 5); apply(s, 2, { type: "PLACE", face: 5, at: 4 }, zero); expect(s.actor).toBe(0); expect(s.two).toBeNull(); });
  it("加码、收回、对子、再掷一次", () => { let s = act(9); rolled(s, 0, 1, 2); apply(s, 0, { type: "PLACE", face: 1, at: 0 }, zero); const ids = s.players[0].dice.slice(0, 2).map(d => d.id); apply(s, 0, { type: "MORE", dice: ids }, zero); expect(s.casinos[0].dice).toHaveLength(6); s = act(7); s.players[0].dice = s.players[0].dice.slice(0, 5); rolled(s, 0, 1, 1, 2, 2, 2); expect(() => apply(structuredClone(s), 0, { type: "PAIR", face: 2, at: 5 }, zero)).toThrow("刚好两颗"); apply(s, 0, { type: "PAIR", face: 1, at: 5 }, zero); expect(s.casinos[5].dice.map(d => d.f)).toEqual([6, 6]); s = act(5); rolled(s, 0, 1); apply(s, 0, { type: "REROLL" }, dice(2)); expect(places(s)[0].face).toBe(2); expect(() => apply(s, 0, { type: "REROLL" }, zero)).toThrow("不能再重掷"); });
  it("提前开奖：下次行动结束才问，发掉的钞票不会再发", () => { const s = act(10); rolled(s, 0, 1, 2); s.casinos[0].notes = [7, 3]; apply(s, 0, { type: "PLACE", face: 1, at: 0 }, zero); apply(s, 0, { type: "EARLY", at: 0 }, zero); expect(s.ask).toBeNull(); s.players[1].dice = []; s.players[2].dice = []; rolled(s, 0, 3, 4); apply(s, 0, { type: "PLACE", face: 3, at: 2 }, zero); expect(s.ask).toMatchObject({ k: "early", at: 0 }); s.players[1].dice = [{ id: 7777, o: 1 }]; apply(s, 0, { type: "YES" }, zero); expect(cash(s.players[0])).toBe(7); expect(s.casinos[0].notes).toEqual([3]); });
  it("踢人骰把骰子踢回主人手里；目标钞票升格；彩虹钞换真钞", () => { const s = make(2, { edition: "classic", mods: ["kick", "bonus", "notes"] }); for (const c of s.casinos) c.dice = []; board(s, 0, [1, 2]); s.players[1].dice = []; const k = s.players[0].dice.find(d => d.kick)!; s.players[0].dice = [k]; k.f = 1; s.phase = "place"; s.casinos[0].notes = [0, 5]; s.players[0].bonus = null; apply(s, 0, { type: "PLACE", face: 1, at: 0 }, zero); expect(s.ask?.k).toBe("kick"); apply(s, 0, { type: "KICK", die: s.casinos[0].dice.find(d => d.o === 1)!.id }, zero); expect(s.players[1].dice).toHaveLength(1); expect(s.actor).toBe(1); s.casinos.forEach(c => { c.notes = c.notes.map(v => v || 0); }); s.players[1].bonus = 8; s.casinos[2].notes = [8]; apply(s, 1, { type: "ROLL" }, dice(3)); apply(s, 1, { type: "PLACE", face: 3, at: 2 }, zero); expect(s.players[1].mark).toBe(2); expect(s.report.flatMap(r => [...r.wins.map(w => w.v), ...r.left]).includes(0)).toBe(false); });
});

describe("打完整局", () => {
  for (const n of [2, 3, 4, 5]) it(`豪华版 ${n} 人，随便走也不会卡`, () => { const seen = new Set<string>(); for (let k = 0; k < 40; k++) { const rnd = seeded(k * 97 + n), s = setup(n, { ...base, tiles: k % 7, neutral: k % 2 > 0, cards: k % 7 === 0 }, rnd, k % n); s.tiles.forEach(t => seen.add(t.id)); play(s, rnd, false); expect(s.round).toBe(3); expect(s.winners.length).toBeGreaterThan(0); } expect(seen.size).toBeGreaterThan(12); }, 40_000);
  it("经典版和扩展 2–8 人、新版 2–6 人", () => { for (let n = 2; n <= 8; n++) for (let k = 0; k < 14; k++) { const rnd = seeded(k * 31 + n), s = setup(n, { ...base, edition: "classic", neutral: k % 2 > 0, mods: MOD_IDS.filter((_, i) => k === 0 ? false : k === 1 || rnd(2)) }, rnd); play(s, rnd, false); expect(s.round).toBe(4); if (n <= 6) { const t = setup(n, { ...base, edition: "new", neutral: k % 2 > 0, slot: k % 3 > 0 }, rnd); play(t, rnd, false); } } }, 60_000);
  it("电脑会玩：各版本打完，比乱走的赢得多", () => {
    let win = 0; for (let k = 0; k < 24; k++) { const rnd = seeded(k + 1), s = setup(3, { ...base, tiles: 3 }, rnd, k % 3); for (let i = 0; i < 3000 && s.phase !== "over"; i++) { const seat = waiting(s)[0], l = moves(s, seat); apply(s, seat, seat === 0 ? botMove(viewFor(s, seat), seat, rnd)! : l[rnd(l.length)], rnd); } expect(s.phase).toBe("over"); if (s.winners.includes(0)) win++; } expect(win).toBeGreaterThan(14);
    for (let k = 0; k < 6; k++) { const rnd = seeded(k + 50); play(setup(4, { ...base, edition: "classic", mods: [...MOD_IDS] }, rnd), rnd, true); play(setup(4, { ...base, tiles: 6 }, rnd), rnd, true); }
  }, 60_000);
  it("名单齐全", () => { expect(TILE_IDS).toHaveLength(16); expect(Object.values(EDITIONS.royale.notes).reduce((a, b) => a + b, 0)).toBe(90); expect(Object.values(EDITIONS.classic.notes).reduce((a, b) => a + b, 0)).toBe(54); expect(Object.values(EDITIONS.new.notes).reduce((a, b) => a + b, 0)).toBe(48); });
});
