import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ANIMALS, BASE_OPTS, COPIES, isWild, kindOf, poolOf, type Opts } from "../src/data.ts";
import { apply, proofs, ready, setup, viewFor, type Move, type State } from "../src/engine.ts";
import { choose } from "../src/bot.ts";

const rand = (seed: number) => { let x = seed || 1; return (n: number) => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) % n; }; };
const id = (s: string) => { const i = ANIMALS.findIndex(a => a.id === (s === "hermit_crab" ? "hermit" : s)); if (i < 0) throw Error(s); return i; };
const [CROC, PARROT, CRAB, LION, MONKEY, HERMIT, OCTO, CHAM, PEACOCK, MANTIS] = ANIMALS.map((_, i) => i);
const read = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8"));
/** 每种牌从第 0 张起发，一张只用一次 */
const dealer = () => { const used = Array(10).fill(0); return (names: (string | number)[]) => names.map(x => { const k = typeof x === "number" ? x : id(x); return k * COPIES + used[k]++; }); };
/** 摆一个局面：只有写出来的这些牌 */
function scene(o: { rows: (string | number)[][]; a?: (string | number)[]; b?: (string | number)[]; opts?: Partial<Opts>; played?: [number, number]; held?: string; step?: State["step"]; active?: number }) {
  const c = dealer(), s = setup(o.rows.length, { ...BASE_OPTS, ...o.opts }, rand(7), o.active ?? 0); s.rows = o.rows.map(c); s.decks = [c(o.a ?? ["lion", "octopus", "lion"]), c(o.b ?? ["octopus", "lion", "octopus"])];
  if (o.held) s.held = c([o.held])[0]; if (o.played) { s.played = s.rows[o.played[0]][o.played[1]]; s.step = "power"; } if (o.step) s.step = o.step; return s;
}
const names = (a: number[]) => a.map(c => ANIMALS[kindOf(c)].id), kinds = (a: number[]) => a.map(kindOf), go = (s: State, m: Move, seat = s.active) => apply(s, seat, m), beats = (s: State) => s.log.map(x => x.b.t);
const every = (s: State) => [...s.decks.flat(), ...s.rows.flat(), ...(s.held === null ? [] : [s.held])].sort((a, b) => a - b);

describe("凑成的判断", () => {
  it.each(read("./win_fixtures.json") as { id: string; desc: string; row: string[]; expected: string[]; invalid_before_win?: boolean }[])("$id $desc", w => { if (w.invalid_before_win) return; expect(proofs(w.row.map(x => id(x) * COPIES)).map(p => p.way).sort()).toEqual([...w.expected].sort()); });
  it("和逐个代入的笨办法比 6000 列，证据也都站得住", () => {
    const r = rand(99); let hits = 0;
    for (let t = 0; t < 6000; t++) {
      const o = { peacock: !!(t & 1), mantis: !!(t & 2) }, pool = poolOf(o), wild = pool[7], row: number[] = [], len = r(12); while (row.length < len) { const k = t % 3 ? pool[r(8)] : row.length && r(3) ? row[row.length - 1] : pool[r(8)]; if (k === wild && row.filter(x => x === wild).length >= (o.mantis ? 2 : 1)) continue; row.push(k); }
      const at = row.flatMap((k, i) => k === wild ? [i] : []), found = new Set<string>(), go = (i: number, a: number[]) => {
        if (i < at.length) { for (const k of pool.slice(0, 7)) { a[at[i]] = k; go(i + 1, a); } return; }
        for (let j = 0; j + 4 <= a.length; j++) if (new Set(a.slice(j, j + 4)).size === 1) found.add("four"); if (row.includes(LION) && new Set(a).size === 7) found.add("lion");
        if (row.includes(OCTO)) { const p = a.flatMap((k, j) => j + 1 < a.length && k === a[j + 1] ? [j] : []); for (const x of p) for (const y of p) for (const z of p) if (y > x + 1 && z > y + 1 && new Set([a[x], a[y], a[z]]).size === 3) found.add("octopus"); }
      }; go(0, [...row]);
      const got = proofs(row.map(k => k * COPIES)); expect(got.map(p => p.way).sort(), row.join()).toEqual([...found].sort()); hits += got.length;
      for (const p of got) { expect(new Set(p.at).size).toBe(p.at.length); expect(p.at.length).toBe({ four: 4, lion: 7, octopus: 6 }[p.way]); }
    }
    expect(hits).toBeGreaterThan(800);
  });
});

describe("资料包的操作用例", () => {
  const X = Object.fromEntries((read("./action_fixtures.json").cases as { id: string; description: string; initial: any; action: any; expected: any }[]).map(c => [c.id, c]));
  const D = (x: string) => x === "A" ? 0 : 1;
  it("A01–A06 翻牌、放回、必须收下、只能放两端", () => {
    let s = scene({ rows: [[], []], a: X.A01.initial.deckA, b: X.A01.initial.deckB }); go(s, { type: "DRAW", deck: 0 }); expect(s.step).toBe("choose"); go(s, { type: "KEEP", side: "r" }); expect(names(s.rows[0])).toEqual(X.A01.expected.row); expect(names(s.decks[0])).toEqual(X.A01.expected.deckA);
    s = scene({ rows: [[], []], a: X.A02.initial.deckA, b: X.A02.initial.deckB }); go(s, { type: "DRAW", deck: 0 }); go(s, { type: "BACK", deck: 0 }); expect(names([s.held!])).toEqual(["monkey"]); expect(names(s.decks[0])).toEqual(X.A02.expected.deckA); expect(names(s.decks[1])).toEqual(X.A02.expected.deckB);
    s = scene({ rows: [[], []], a: X.A03.initial.deckA, b: X.A03.initial.deckB }); go(s, { type: "DRAW", deck: 0 }); go(s, { type: "BACK", deck: 1 }); expect(names([s.held!])).toEqual(["parrot"]); expect(s.decks[0]).toEqual([]); expect(names(s.decks[1])).toEqual(X.A03.expected.deckB);
    expect(() => go(s, { type: "BACK", deck: 0 })).toThrow("必须收下");
    s = scene({ rows: [[], []], a: ["chameleon", "crab"] }); go(s, { type: "DRAW", deck: 0 }); go(s, { type: "BACK", deck: 0 }); expect(s.step).toBe("place");
    s = scene({ rows: [["crab", "monkey"], []], held: "parrot", step: "choose" }); expect(() => go(s, { type: "KEEP", side: 1 as never })).toThrow(); go(s, { type: "KEEP", side: "l" }); expect(names(s.rows[0])).toEqual(["parrot", "crab", "monkey"]);
  });
  it.each(["A07", "A08"])("%s 鳄鱼叼走", k => {
    const { initial: i, action: a, expected: e } = X[k], seat = a.targetSeat ?? 0, s = scene({ rows: seat ? [i.own, i.other] : [i.row, []], a: i.deckA, b: i.deckB, played: [0, (seat ? i.own : i.row).length - 1] }), d = D(a.bottom); go(s, { type: "BITE", card: s.rows[seat][a.targetIndex], deck: d }); expect(names(s.rows[seat])).toEqual(e.row ?? e.other); expect(names(s.decks[d])).toEqual(e.deckA ?? e.deckB);
  });
  it("A09 A10 螃蟹只在同一列里挪", () => { const i = X.A09.initial.row, s = scene({ rows: [i, ["crab"]], played: [0, 4] }); expect(() => go(s, { type: "SHIFT", card: s.rows[1][0], to: 1 })).toThrow(); go(s, { type: "SHIFT", card: s.rows[0][1], to: 4 }); expect(names(s.rows[0])).toEqual(["crab", "crab", "parrot", "crab", "monkey"]); });
  it("A11 A12 猴子换位，换来的牌不发动", () => {
    let s = scene({ rows: [X.A11.initial.own, X.A11.initial.other], played: [0, 1] }); go(s, { type: "SWAP", card: s.rows[1][1] }); expect(names(s.rows[0])).toEqual(["crab", "parrot"]); expect(names(s.rows[1])).toEqual(["hermit", "monkey", "crab"]); expect(s.active).toBe(1);
    s = scene({ rows: [X.A12.initial.own, []], played: [0, 2] }); go(s, { type: "SWAP", card: s.rows[0][0] }); expect(names(s.rows[0])).toEqual(X.A12.expected.own); expect(s.step).toBe("draw");
  });
  it("A13–A16 鹦鹉猜中、猜错、连着猜、猜到变色龙", () => {
    let s = scene({ rows: [["parrot"], []], a: ["crab", "lion"], played: [0, 0] }); go(s, { type: "GUESS", kind: CRAB, deck: 0 }); expect(s.step).toBe("place"); expect(() => go(s, { type: "BACK", deck: 0 })).toThrow("必须收下"); go(s, { type: "KEEP", side: "l" }); expect(names(s.rows[0])).toEqual(["crab", "parrot"]); expect([s.step, kindOf(s.played!)]).toEqual(["power", CRAB]); expect(names(s.decks[0])).toEqual(["lion"]);
    s = scene({ rows: [["parrot"], []], a: ["crab", "lion"], b: ["monkey"], played: [0, 0] }); go(s, { type: "GUESS", kind: HERMIT, deck: 0 }); expect(s.step).toBe("put"); go(s, { type: "PUT", deck: 1 }); expect(names(s.rows[0])).toEqual(["parrot"]); expect(names(s.decks[0])).toEqual(["lion"]); expect(names(s.decks[1])).toEqual(["crab", "monkey"]); expect(s.active).toBe(1);
    s = scene({ rows: [["parrot"], []], a: ["parrot", "lion"], played: [0, 0] }); go(s, { type: "GUESS", kind: PARROT, deck: 0 }); go(s, { type: "KEEP", side: "r" }); expect([s.step, kindOf(s.played!), s.active]).toEqual(["power", PARROT, 0]);
    s = scene({ rows: [["parrot"], []], a: ["chameleon", "lion"], played: [0, 0] }); go(s, { type: "GUESS", kind: CRAB, deck: 0 }); go(s, { type: "KEEP", side: "r" }); expect(names(s.rows[0])).toEqual(["parrot", "chameleon"]); expect([s.step, s.active]).toEqual(["draw", 1]);
  });
  it("A17 A22 两只变色龙一起走，别人那列也算", () => {
    let s = scene({ rows: [["chameleon", "parrot"], []], a: ["chameleon", "lion"], b: ["crab"], played: [0, 1] }); go(s, { type: "GUESS", kind: PARROT, deck: 0 }); go(s, { type: "KEEP", side: "r" }); expect(s.step).toBe("pair"); expect(() => go(s, { type: "SKIP" })).toThrow(); go(s, { type: "PAIR", deck: 1 }); expect(names(s.rows[0])).toEqual(["parrot"]); expect(names(s.decks[1])).toEqual(X.A17.expected.deckB);
    s = scene({ rows: [["chameleon", "monkey"], ["chameleon", "crab"]], played: [0, 1] }); go(s, { type: "SWAP", card: s.rows[1][1] }); expect(s.step).toBe("draw");
    s = scene({ rows: [["chameleon", "monkey"], ["chameleon", "crab"]], played: [0, 1] }); go(s, { type: "SWAP", card: s.rows[1][0] }); expect(s.step).toBe("pair"); go(s, { type: "PAIR", deck: 0 }); expect(s.rows[0]).toEqual([]); expect(names(s.rows[1])).toEqual(["monkey", "crab"]); expect(s.active).toBe(1);
    s = scene({ rows: [["monkey", "crab"], ["chameleon", "chameleon"]], played: [0, 0] }); s.played = null; s.held = 60; s.step = "choose"; /* 60 是一只变色龙，放下以后先清别人的 */ go(s, { type: "KEEP", side: "r" }); expect(s.step).toBe("pair"); go(s, { type: "PAIR", deck: 0 }); expect(s.rows[1]).toEqual([]);
  });
  it("A18–A21 寄居蟹再来一回合", () => {
    let s = scene({ rows: [["hermit_crab"], []], held: "hermit_crab", step: "choose" }); go(s, { type: "KEEP", side: "r" }); expect(s.active).toBe(1);
    for (const w of ["crab", "chameleon"]) { s = scene({ rows: [[w, "hermit_crab"], []], played: [0, 1] }); go(s, { type: "AGAIN" }); expect([s.active, s.step, s.again]).toEqual([0, "draw", false]); }
    s = scene({ rows: [["crab", "hermit_crab"], []], a: ["hermit_crab", "lion"], played: [0, 1] }); go(s, { type: "AGAIN" }); go(s, { type: "DRAW", deck: 0 }); go(s, { type: "KEEP", side: "r" }); go(s, { type: "AGAIN" }); expect(s.active).toBe(0);
    s = scene({ rows: [["crab", "hermit_crab"], []], played: [0, 1] }); go(s, { type: "SKIP" }); expect(s.active).toBe(1);
  });
  it("A23 A24 A29 孔雀顶替同一格、可以不用、顶出来的不发动", () => {
    let s = scene({ rows: [["peacock"], X.A23.initial.other], b: X.A23.initial.deckB, opts: { peacock: true }, played: [0, 0] }); go(s, { type: "TRADE", card: s.rows[1][1], deck: 1 }); expect(names(s.rows[1])).toEqual(["crab", "lion", "hermit"]); expect(names(s.decks[1])).toEqual(["parrot", "monkey"]); expect([s.step, s.active]).toEqual(["draw", 1]);
    s = scene({ rows: [["peacock"], []], opts: { peacock: true }, played: [0, 0] }); go(s, { type: "SKIP" }); expect(names(s.rows[0])).toEqual(["peacock"]);
    s = scene({ rows: [["peacock"], ["crab"]], a: ["mantis", "parrot"], opts: { peacock: true, mantis: true }, played: [0, 0] }); go(s, { type: "TRADE", card: s.rows[1][0], deck: 0 }); expect(names(s.rows[1])).toEqual(["mantis"]); expect(names(s.decks[0])).toEqual(["parrot", "crab"]); expect([s.step, s.active]).toEqual(["draw", 1]);
  });
  it("A25–A28 A30 A31 螳螂必须拿掉一张", () => {
    const o = { mantis: true }; let s = scene({ rows: [["crab", "mantis"], ["lion"]], a: ["parrot"], opts: o, played: [0, 1] }); expect(() => go(s, { type: "SKIP" })).toThrow("必须"); expect(() => go(s, { type: "BITE", card: s.rows[1][0], deck: 0 })).toThrow("自己"); go(s, { type: "BITE", card: s.rows[0][0], deck: 0 }); expect(names(s.rows[0])).toEqual(["mantis"]); expect(names(s.decks[0])).toEqual(["parrot", "crab"]);
    s = scene({ rows: [["mantis"], []], b: ["parrot"], opts: o, played: [0, 0] }); go(s, { type: "BITE", card: s.rows[0][0], deck: 1 }); expect(s.rows[0]).toEqual([]); expect(names(s.decks[1])).toEqual(["parrot", "mantis"]);
    s = scene({ rows: [["crab", "mantis", "mantis"], []], opts: o, played: [0, 2] }); go(s, { type: "BITE", card: s.rows[0][0], deck: 0 }); expect(names(s.rows[0])).toEqual(["mantis", "mantis"]);
    s = scene({ rows: [["parrot"], []], b: ["mantis", "lion"], opts: o, played: [0, 0] }); go(s, { type: "GUESS", kind: CRAB, deck: 1 }); go(s, { type: "KEEP", side: "r" }); expect([s.step, kindOf(s.played!)]).toEqual(["power", MANTIS]);
    s = scene({ rows: [["mantis", "hermit_crab"], []], opts: o, played: [0, 1] }); go(s, { type: "AGAIN" }); expect(s.active).toBe(0);
  });
  it("A32–A36 补牌、最后一张、平局", () => {
    for (const k of ["A32", "A33"]) { const s = scene({ rows: [["crab"], ["lion"]], a: [], b: X[k].initial.deckB, held: "octopus", step: "choose" }); go(s, { type: "KEEP", side: "r" }); expect(names(s.decks[0])).toEqual(X[k].expected.deckA.map((x: string) => ANIMALS[id(x)].id)); expect(names(s.decks[1])).toEqual(X[k].expected.deckB); }
    let s = scene({ rows: [["lion"], []], a: [], b: ["octopus"] }); expect(() => go(s, { type: "DRAW", deck: 0 })).toThrow("没有牌"); go(s, { type: "DRAW", deck: 1 }); expect(() => go(s, { type: "BACK", deck: 1 })).toThrow("只能收下"); go(s, { type: "KEEP", side: "r" }); expect([s.step, s.last!.seat, s.pool]).toEqual(["round", null, 3]);
    ready(s, 0, rand(1)); ready(s, 1, rand(1)); expect([s.round, s.active, s.halves]).toEqual([2, 1, [0, 0]]);
    s = scene({ rows: [["lion", "lion", "lion"], []], a: [], b: [], held: "lion", step: "choose" }); go(s, { type: "KEEP", side: "r" }); expect(s.last!.seat).toBe(0); expect(s.halves).toEqual([1, 0]);
  });
  const settle = (o: { halves: number[]; pool: number; seat: number; team?: boolean }) => { const rows = o.halves.map((_, i) => i === o.seat ? ["lion", "lion", "lion"] : []), s = scene({ rows, held: "lion", step: "choose", active: o.seat, opts: { team: !!o.team } }); s.halves = [...o.halves]; s.pool = o.pool; go(s, { type: "KEEP", side: "l" }); return s; };
  it("A37–A41 半冠、整冠、两两一队", () => {
    let s = settle({ halves: [0, 0], pool: 3, seat: 1 }); expect([s.pool, s.halves, s.step]).toEqual([2, [0, 1], "round"]); ready(s, 1, rand(2)); ready(s, 0, rand(2)); expect(s.active).toBe(0);
    s = settle({ halves: [0, 1], pool: 2, seat: 1 }); expect([s.pool, s.halves, s.step, s.winners]).toEqual([1, [0, 2], "over", [1]]);
    s = settle({ halves: [1, 1, 1, 0], pool: 0, seat: 3 }); expect([s.full, s.step, s.winners]).toEqual([3, "over", [3]]);
    s = settle({ halves: [1, 0, 0, 0], pool: 2, seat: 2, team: true }); expect([s.halves, s.step]).toEqual([[1, 0, 1, 0], "round"]);
    s = settle({ halves: [1, 0, 0, 0], pool: 2, seat: 0, team: true }); expect([s.halves, s.step, s.winners]).toEqual([[2, 0, 0, 0], "over", [0, 2]]);
  });
  it("A42–A45 只看行动的人；几种赢法一起只拿一枚；下一轮全部洗回", () => {
    const F = ["lion", "lion", "lion"]; let s = scene({ rows: [F, ["crab", "crab", "crab", "crab"]], held: "lion", step: "choose" }); go(s, { type: "KEEP", side: "r" }); expect(s.last!.seat).toBe(0);
    s = scene({ rows: [["monkey"], ["crab", "crab", "crab", "crab"]], held: "octopus", step: "choose" }); go(s, { type: "KEEP", side: "r" }); expect([s.step, s.active]).toEqual(["draw", 1]);
    s = scene({ rows: [["octopus", "octopus", "octopus", "crab", "crab", "monkey", "monkey"], []], held: "octopus", step: "choose" }); go(s, { type: "KEEP", side: "l" }); expect(s.last!.proofs.map(p => p.way)).toEqual(["four", "octopus"]); expect(s.pool).toBe(2);
    ready(s, 0, rand(5)); ready(s, 1, rand(5)); expect(s.decks.map(d => d.length)).toEqual([32, 32]); expect(new Set(s.decks.flat()).size).toBe(64); expect(s.rows.flat()).toEqual([]);
  });
  it("A46 A47 存下来再读回接着打；看不到没翻开的牌", () => { const s = scene({ rows: [["parrot"], []], played: [0, 0] }), copy = JSON.parse(JSON.stringify(s)) as State; expect(copy).toEqual(s); go(copy, { type: "GUESS", kind: LION, deck: 0 }); expect(copy.step).toBe("place"); const v = viewFor(setup(3, BASE_OPTS, rand(4))); expect(v.decks).toEqual([32, 32]); expect(JSON.stringify(v)).not.toMatch(/\[\d+(,\d+){5,}\]/); });
});

describe("整局", () => {
  it("规则外的操作都挡住，不改动牌桌", () => {
    const s = scene({ rows: [["crocodile", "crab"], []], played: [0, 0] }), was = JSON.stringify(s); expect(() => go(s, { type: "BITE", card: s.rows[0][0], deck: 0 })).toThrow("自己"); expect(() => go(s, { type: "SWAP", card: s.rows[0][1] })).toThrow(); expect(() => go(s, { type: "AGAIN" })).toThrow(); expect(() => go(s, { type: "BITE", card: 79, deck: 0 })).toThrow(); expect(() => go(s, { type: "BITE", card: s.rows[0][1], deck: 2 })).toThrow(); expect(() => go(s, { type: "DRAW", deck: 0 }, 1)).toThrow("还没轮到你"); expect(JSON.stringify(s)).toBe(was);
    expect(() => setup(3, { ...BASE_OPTS, team: true }, rand(1))).toThrow();
  });
  it("四种牌组、2–5 人和组队，电脑各打完 6 局；牌一张不多一张不少", () => {
    const r = rand(2026);
    for (const n of [2, 3, 4, 5]) for (const team of n === 4 ? [false, true] : [false]) for (const [peacock, mantis] of [[false, false], [true, false], [false, true], [true, true]]) for (let g = 0; g < 6; g++) {
      const s = setup(n, { peacock, mantis, team }, r), full = poolOf(s.opts).flatMap(k => Array.from({ length: 8 }, (_, i) => k * 8 + i)).sort((a, b) => a - b); let i = 0;
      while (s.step !== "over" && i++ < 6000) { if (s.step === "round") { for (let k = 0; k < n && (s.step as string) === "round"; k++) ready(s, k, r); } else go(s, choose(viewFor(s), s.active, r)); expect(every(s)).toEqual(full); for (const row of s.rows) if (s.step === "draw") expect(row.filter(c => kindOf(c) === CHAM).length).toBeLessThan(2); }
      expect(s.step).toBe("over"); expect(s.winners).toHaveLength(team ? 2 : 1); expect(s.halves.reduce((a, b) => a + b, 0) + s.pool).toBe(3); expect(beats(s).at(-1)).toBe("win"); expect(s.full !== null || s.halves.some(h => h === 2)).toBe(true); expect(s.rows.flat().every(c => peacock ? kindOf(c) !== CROC : kindOf(c) !== PEACOCK) && isWild(CHAM)).toBe(true); expect(kinds(s.rows.flat()).includes(mantis ? CHAM : MANTIS)).toBe(false); expect(MONKEY).toBe(4);
    }
  }, 60_000);
});
