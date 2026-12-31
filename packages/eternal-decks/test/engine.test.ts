import { describe, expect, it } from "vitest";
import { apply, canAct, familyOf, fieldWhy, fits, INFO, LEVELS, matchAt, PUZZLES, recipeFits, riverFits, setup, slots, STAGES, waiting, type Card, type Cell, type Cfg, type Eid, type FieldId, type Level, type Stage, type State } from "../src/engine.ts";
import { rank } from "../src/bot.ts";
import { framesFor, viewFor } from "../src/view.ts";

const rng = (seed: number) => (n: number) => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n); };
const COLORS = ["R", "B", "G", "Y"] as const; let uid = 9000;
const make = (stage: Stage = "A", level: Level = "beginner", n = 3, more: Partial<Cfg> = {}) => { const s = setup({ stage, level, n, colors: [...COLORS], ...more }, rng(7)); if (s.step === "first") apply(s, 0, { type: "FIRST" }, rng(1)); return s; };
/** R5 数字牌，r 稀有，a:C2 能力，Rs 骷髅，w 白骷髅 */
const card = (t: string): Card => t === "r" ? { id: ++uid, k: "r", o: "x" } : t === "w" ? { id: ++uid, k: "w", o: "p" } : t.startsWith("a:") ? { id: ++uid, k: "a", a: t.slice(2) as Eid, o: "x" } : t.endsWith("s") ? { id: ++uid, k: "s", c: t[0] as "R", o: "x" } : { id: ++uid, k: "n", c: t.slice(0, -1) as "R", n: Number(t.slice(-1)), o: "x" };
const cell = (t: string): Cell => t === "^" ? { card: null, camp: true, under: [] } : { card: card(t), under: [] };
const row = (s: State, r: number, field: FieldId, cards: string, lap = 1) => { const R = s.rows[r]; R.fields[0] = field; R.cells = cards ? cards.split(" ").map(cell) : []; R.lap = lap; R.camp = R.cells.findIndex(c => c.camp); };
const hand = (s: State, i: number, cards: string) => { s.seats[i].hand = cards.split(" ").map(card); return s.seats[i].hand; };
const ok = (s: State, r: number, t: string, flip = false) => fieldWhy(s, s.seat, card(t), r, { flip }) === null;
const curse = (s: State, ...l: Eid[]) => { s.awake.push(...l.map(e => ({ e }))); };

describe("永恒牌：放牌", () => {
  const s = make();
  it("通用规则：同色、同数字不能相邻，双色牌两头分开看", () => {
    row(s, 2, "CAMP", "R3"); expect(ok(s, 2, "R5")).toBe(false); expect(ok(s, 2, "B3")).toBe(false); expect(ok(s, 2, "B5")).toBe(true);
    expect(ok(s, 2, "RG5")).toBe(false); expect(ok(s, 2, "RG5", true)).toBe(true); expect(ok(s, 2, "r")).toBe(true); row(s, 2, "CAMP", "R3 r"); expect(ok(s, 2, "R3")).toBe(true);
  });
  it.each<[FieldId, string, string, string]>([
    ["MOUNTAIN", "R3", "B4 G9", "B2 G1"], ["MOUNTAIN", "R3 r", "B5", "B4"], ["CAVE", "R6 r", "G4", "G5"], ["FOREST", "R4", "B6 G2", "B5 G3"], ["GRASSLAND", "R4", "B8 B9", "B5 B7"],
    ["RIVERSIDE", "R3", "B9", "B8"], ["VALLEY", "R2", "B8", "B9"], ["DESERT", "R4", "B5 G3", "B6"], ["DESERT", "R4 r", "B4 G6", "G5"], ["LAKE", "R4 B2", "G9 P1", "Y9 R9"], ["LAKE", "Y4 r", "B9", "R9"], ["SWAMP", "R4", "B5", "B6 G5"],
    ["CASTLE", "R2", "R5 RG7", "B5 R1"], ["LOST", "R2", "R5 R9", "R4"], ["FOG", "R5", "B5", "B6 R5"], ["LABYRINTH", "R1 B2", "G2", "G3"], ["LABYRINTH", "R1 B2 G2", "Y1", "Y4"],
  ])("%s 接在 %s 后面：%s 可以，%s 不行", (f, now, yes, no) => { row(s, 2, f, now); for (const t of yes.split(" ")) expect(fieldWhy(s, 0, card(t), 2), t).toBeNull(); for (const t of no.split(" ")) expect(fieldWhy(s, 0, card(t), 2), t).not.toBeNull(); });
  it("营地以后只看通用规则", () => { row(s, 2, "MOUNTAIN", "R9 ^", 2); expect(ok(s, 2, "B1")).toBe(true); row(s, 2, "MOUNTAIN", "R9 ^ B1", 3); expect(ok(s, 2, "B3")).toBe(false); });
  it("诅咒管数字、颜色和稀有牌，收了宝石就解除", () => {
    const t = make(); row(t, 2, "CAMP", ""); curse(t, "B1", "C1", "B3"); for (const x of ["G5", "G7", "R1", "RG2", "r"]) expect(ok(t, 2, x), x).toBe(false); expect(ok(t, 2, "G2")).toBe(true); t.awake[1].jewel = "one"; expect(ok(t, 2, "R1")).toBe(true);
  });
  it("巴龙、九尾狐：同色、同数字最多两张相邻", () => { const t = make("D"); row(t, 2, "CAMP", "R1"); curse(t, "D2"); expect(ok(t, 2, "R4")).toBe(true); expect(ok(t, 2, "B1")).toBe(false); row(t, 2, "CAMP", "R1 R4"); expect(ok(t, 2, "R6")).toBe(false); row(t, 2, "CAMP", "R1"); curse(t, "D4"); expect(ok(t, 2, "B1")).toBe(true); });
});

describe("永恒牌：骷髅和守门人", () => {
  it("骷髅从左到右盖，同色才行；没盖完不能往后放", () => {
    const t = make("D"); row(t, 2, "CAMP", "Rs Gs"); expect(ok(t, 2, "G5")).toBe(false); expect(ok(t, 2, "R5")).toBe(true); expect(ok(t, 2, "r")).toBe(true); expect(ok(t, 2, "Bs")).toBe(true); expect(ok(t, 2, "Gs")).toBe(false); expect(ok(t, 2, "w")).toBe(true);
    const [c] = hand(t, t.seat, "R5 B1 B2"); apply(t, t.seat, { type: "PLAY", card: c.id, to: 2 }, rng(1)); expect(t.keys).toHaveLength(1); expect(t.rows[2].cells[0].under).toHaveLength(1);
  });
  it("每 5 点伤害得一把钥匙，多的不算，血回满", () => { const t = make("D"); row(t, 2, "CAMP", "Rs"); const [c] = hand(t, t.seat, "R9 B1 B2"); apply(t, t.seat, { type: "PLAY", card: c.id, to: 2 }, rng(1)); expect(t.keys).toHaveLength(1); expect(t.hp).toBe(20); expect(t.stats.over).toBe(4); });
  it("三个人时每四个回合守门人动一次", () => { const t = make("D"), n = t.gk!.length; for (let i = 0; i < 4; i++) { hand(t, t.seat, "B1 G2 Y3"); t.rows.forEach((_, r) => row(t, r, "CAMP", "")); t.river = []; const c = t.seats[t.seat].hand[0]; apply(t, t.seat, { type: "PLAY", card: c.id, to: "river" }, rng(1)); } expect(t.gk!.length).toBe(n - 1); });
});

describe("永恒牌：复苏、宝石、河", () => {
  it("放满一行就复苏，牌进自己牌库底，下一圈多一格", () => {
    const t = make(); row(t, 2, "CAMP", "R1 B2 G3"); const e = t.rows[2].sleep[0], n = t.seats[0].deck.length, [c] = hand(t, 0, "Y4 B1 B2"); apply(t, 0, { type: "PLAY", card: c.id, to: 2 }, rng(1));
    expect(t.ask).toMatchObject({ k: "revive", row: 2, seat: 0 }); expect(waiting(t)).toEqual([0]); apply(t, 0, { type: "ANSWER", e }, rng(1)); expect(t.awake).toEqual([{ e }]); expect(t.seats[0].deck).toHaveLength(n + 8 - 1); expect(t.rows[2]).toMatchObject({ lap: 2, cells: [] }); expect(slots(t, 2)).toBe(5); expect(t.seat).toBe(1);
  });
  it("一到三位、四到六位都有宝石各得一颗星", () => { const t = make(); t.awake = (["A1", "A2", "A3"] as Eid[]).map((e, i) => ({ e, ...(i ? { jewel: "one" as const } : {}) })); const [a] = hand(t, 0, "R9 B1 B2"); apply(t, 0, { type: "JEWEL", cards: [a.id], recipe: "one", target: "A1" }, rng(1)); expect(t.stars.map(x => x.src)).toEqual(["j1"]); expect(t.river).toHaveLength(1); expect(t.used).toContain("one"); expect(() => apply(t, 1, { type: "JEWEL", cards: hand(t, 1, "R9 B1 B2").slice(0, 1).map(c => c.id), recipe: "one", target: "A1" }, rng(1))).toThrow(); });
  it("宝石配方", () => { const f = (r: Parameters<typeof recipeFits>[0], t: string) => recipeFits(r, t.split(" ").map(card)); expect(f("same3", "R1 RG4 r")).toBe(true); expect(f("same3", "RG1 G4 R5")).toBe(false); expect(f("diff3", "RG1 G4 BY5")).toBe(true); expect(f("diff3", "RG1 G4 R5")).toBe(false); expect(f("r159", "R1 r B9")).toBe(true); expect(f("trio", "R3 r r")).toBe(true); expect(f("any2", "a:C1 r")).toBe(true); expect(f("pair", "a:C1 r")).toBe(false); expect(f("any3", "Rs r r")).toBe(false); });
  it("河满五张清空拿奖励牌；没有奖励就全败", () => {
    const t = make(); t.river = ["R1", "R2", "R3", "R4"].map(card); let [c] = hand(t, 0, "Y4 B1 B2"); apply(t, 0, { type: "PLAY", card: c.id, to: "river" }, rng(1)); expect(t.river).toHaveLength(0); expect(t.bonus).toHaveLength(2); expect(t.seats[0].hand.some(x => x.k === "r")).toBe(true);
    t.bonus = []; t.river = ["R1", "R2", "R3", "R4"].map(card); [c] = hand(t, 1, "Y4 B1 B2"); apply(t, 1, { type: "PLAY", card: c.id, to: "river" }, rng(1)); expect(t.result?.win).toBe(false);
  });
  it("第四圈奖励：上面一行给营地牌，中间回满爱心，下面给星星", () => {
    const t = make(); for (const r of t.rows) r.sleep = []; t.hearts = 0; row(t, 1, "CAVE", "R9 B8 G7 Y6 R5 B4", 4); let [c] = hand(t, 0, "G3 B1 B2"); apply(t, 0, { type: "PLAY", card: c.id, to: 1 }, rng(1)); expect(t.hearts).toBe(3); expect(t.rows[1].closed).toBe(true);
    row(t, 0, "MOUNTAIN", "R1 B2 G3 Y4 R5 B6", 4); [c] = hand(t, 1, "G7 B1 B2"); apply(t, 1, { type: "PLAY", card: c.id, to: 0 }, rng(1)); expect(t.rows[2].camp).toBe(0); expect(t.rows[2].cells).toHaveLength(1);
  });
  it("送牌花爱心；轮到的人手里没牌就全败，同一回合先算赢", () => {
    const t = make(); let [c] = hand(t, 0, "Y4 B1 B2"); apply(t, 0, { type: "GIVE", card: c.id, to: 1 }, rng(1)); expect(t.hearts).toBe(2); expect(t.seats[1].hand).toContainEqual(c); t.seats[2].hand = []; t.seats[2].deck = []; [c] = t.seats[1].hand; apply(t, 1, { type: "PLAY", card: t.seats[1].hand.find(x => x.k === "n")!.id, to: "river" }, rng(1)); expect(t.result?.win).toBe(false); void c;
  });
  it("能力牌：牛头人换场上的牌，木乃伊抽三张，海妖从河里拿两张", () => {
    const t = make(); row(t, 2, "CAMP", "R1 B9"); let [c] = hand(t, 0, "a:C2 B1 B2"); apply(t, 0, { type: "ABILITY", card: c.id, row: 2, i: 1 }, rng(1)); expect(t.rows[2].cells[1].card?.a).toBe("C2"); expect(t.seats[0].hand.some(x => x.n === 9 && x.c === "B")).toBe(true); expect(ok(t, 2, "B9")).toBe(true);
    [c] = hand(t, 1, "a:C4 B1 B2"); apply(t, 1, { type: "ABILITY", card: c.id }, rng(1)); for (const from of [2, 2, 0]) apply(t, 1, { type: "ANSWER", from }, rng(1)); expect(t.seats[1].hand).toHaveLength(5); expect(t.seat).toBe(2);
    t.river = ["R1", "R2", "R3"].map(card); [c] = hand(t, 2, "a:C3 B1 B2"); expect(() => apply(t, 2, { type: "ABILITY", card: c.id, cards: [t.river[0].id] }, rng(1))).toThrow("两张"); apply(t, 2, { type: "ABILITY", card: c.id, cards: t.river.slice(0, 2).map(x => x.id) }, rng(1)); expect(t.river).toHaveLength(1);
  });
});

describe("永恒牌：各关", () => {
  it("迷宫：图案要包含刚放的牌，稀有牌算百搭，进阶不算", () => { const t = make("C"); t.piles = [[0, 0, 0, 0], [1, 1, 1, 1]]; expect(PUZZLES[0][0]).toEqual(["R", "R", "R"]); row(t, 0, "CAMP", "R1"); row(t, 1, "CAMP", "r"); row(t, 2, "CAMP", ""); expect(matchAt(t, PUZZLES[0][0], 0, 0, true)).toBeNull(); const [c] = hand(t, t.seat, "R4 B1 B2"); apply(t, t.seat, { type: "PLAY", card: c.id, to: 2 }, rng(1)); expect(t.keys).toHaveLength(1); expect(t.level).toBe(1); });
  it("幽灵镇：新醒的 B 族把旧的挤回复苏区，旧的宝石收走", () => {
    const t = make("B"); const [a, b] = t.rows[0].sleep; t.town = { e: a, jewel: "four" }; t.rows[0].sleep = t.rows[0].sleep.filter(e => e !== a); row(t, 0, "CAMP", "R1 B2 G3 Y4", 2); const [c] = hand(t, 0, "R5 B1 B2"); apply(t, 0, { type: "PLAY", card: c.id, to: 0 }, rng(1)); apply(t, 0, { type: "ANSWER", e: b }, rng(1)); expect(t.town?.e).toBe(b); expect(t.awake).toEqual([{ e: a }]); expect(t.keys).toHaveLength(1);
  });
  it("静默：放一张 6 推进自己的钥匙", () => { const t = make("E"); t.seats[t.seat].tasks = [{ id: 1, k: "start" }, { id: 2, k: "n6" }]; row(t, 2, "CAMP", ""); const me = t.seat, [c] = hand(t, me, "R6 B1 B2"); apply(t, me, { type: "PLAY", card: c.id, to: 2 }, rng(1)); expect(t.keyc[t.seats[me].col]).toBe(1); expect(t.seats[me].tasks[1].done).toBe(true); });
  it("龙：河里凑够五张能换宝石、钥匙、星星、圆片", () => { const f = (r: Parameters<typeof riverFits>[1], t: string) => riverFits(t.split(" ").map(card), r); expect(f("v1", "R1 B2 G3 Y4 R5")).toBe(true); expect(f("v2", "R1 B2 G3 Y4 r")).toBe(true); expect(f("key", "R5 B7 r G5 Y7")).toBe(true); expect(f("star", "G3 G3 R8 B8 Y8")).toBe(true); expect(f("disc", "r Ps P1 P2 Y8")).toBe(true); expect(f("v3", "R1 B2 G3 Y4 R5")).toBe(false); });
  it("雪人让每人弃牌库顶一张，魔像抢走最左边的宝石", () => { const t = make("C"); t.awake = [{ e: "A1", jewel: "one" }, { e: "A3" }]; t.rows[2].sleep = ["E4"]; t.decks.E4 = []; row(t, 2, "CAMP", "R1 B2 G3"); const [c] = hand(t, 0, "Y4 B1 B2"); apply(t, 0, { type: "PLAY", card: c.id, to: 2 }, rng(1)); expect(t.awake.map(a => [a.e, a.jewel])).toEqual([["A1", undefined], ["A3", undefined], ["E4", "one"]]); });
});

describe("永恒牌：整局", () => {
  const all = (Object.keys(STAGES) as Stage[]).flatMap(st => STAGES[st].levels.flatMap(lv => [2, 3, 4].map(n => [STAGES[st].name, LEVELS[lv].name, n, st, lv] as const)));
  it.each(all)("%s %s %i 个人能从头打到尾，牌一张不多一张不少", (_a, _b, n, stage, level) => {
    expect(fits(stage, level)).toBe(true); const r = rng(n * 77 + stage.charCodeAt(0)), s = setup({ stage, level, n, colors: [...COLORS] }, r);
    const count = () => { const l = [...s.seats.flatMap(p => [...p.hand, ...p.deck]), ...s.rows.flatMap(x => x.cells.flatMap(c => [c.card, ...c.under])), ...Object.values(s.decks).flat(), ...s.river, ...s.bonus, ...s.discard, ...s.stock, ...(s.gk ?? []), ...s.random].filter(Boolean) as Card[]; expect(new Set(l.map(c => c.id)).size).toBe(l.length); return l.length; };
    const total = count(); let i = 0; for (; i < 900 && !s.result; i++) { const w = waiting(s)[0]; if (s.step === "turn") expect(canAct(s, w)).toBe(true); apply(s, w, rank(s, w)[0].move, r); expect(Math.max(s.hearts, 0)).toBeLessThanOrEqual(3); for (const [k, x] of s.rows.entries()) expect(x.cells.length).toBeLessThanOrEqual(slots(s, k)); } if (stage !== "P") expect(s.result).toBeTruthy(); if (stage !== "A" && stage !== "F" && stage !== "D") expect(count()).toBe(total);
  });
  it.each((Object.keys(STAGES) as Stage[]).map(st => [STAGES[st].name, st] as const))("单人 %s", (_n, stage) => { const r = rng(5), s = setup({ stage, level: STAGES[stage].levels[0], n: 3, colors: [...COLORS], solo: { main: 0 } }, r); for (let i = 0; i < 900 && !s.result; i++) { const w = waiting(s)[0], m = rank(s, w)[0]; if (!m) { const k = s.seats.findIndex(p => p.deck.length && p.discs); if (k < 0) break; apply(s, w, { type: "DRAW", seat: s.seat }, r); continue; } apply(s, w, m.move, r); } if (stage !== "P") expect(s.result).toBeTruthy(); });
  it("别人的手牌、牌库、魔物的牌都看不见；回放一格格拼起来和最后一样", () => {
    const s = make(), v = viewFor(s, 1), text = JSON.stringify({ ...v, seats: v.seats.filter((_, i) => i !== 1), cfg: 0, rows: 0, stock: 0 }); expect(v.seats[0].hand.every(c => c.k === "h")).toBe(true); expect(v.seats[1].hand.every(c => c.k !== "h")).toBe(true); expect(text).not.toContain('"n":'); expect(v.seats[1].deck.every(c => c.k === "h")).toBe(true);
    const f = framesFor([{ e: { n: 1, t: "x" }, s }], null, 1); expect(f[0].d.hearts).toBe(3); expect(Object.keys(INFO).every(e => familyOf(e as Eid) === e[0])).toBe(true);
  });
});
