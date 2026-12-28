import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { apply, debt, frontier, LETTER, mapAmuletsLeft, open, passLead, quit, replaceNav, setup, tilesLeft, TILES, viewFor, waiting, wordError, shared, type Kind, type Mode, type State, type Team } from "../src/engine.ts";
import { addIslandAmulet, deal } from "../src/deal.ts";
import { HEXES, NEAR, TURNS } from "../src/hex.ts";
import { MAPS, SAMPLES } from "../src/maps.ts";
import { WORDS } from "../src/words.ts";

const routes = JSON.parse(readFileSync(new URL("./routes.json", import.meta.url), "utf8")) as { easy: number[][]; standard: number[][]; versus: Record<string, number[]>[]; sample_easy: number[][]; sample_standard: number[][] };
const abc = ["甲", "乙", "丙"], blankMap = "sss" + ".".repeat(34);
let id = 0;
const go = (s: State, cell: number) => { apply(s, s.navs[s.turn], { type: "CLUE", word: String.fromCodePoint(0x5000 + ++id) }); if (s.mode !== "versus") expect(s.water + s.stock + 1 + s.words.filter(Boolean).length).toBe(TILES); apply(s, s.leads[s.turn], { type: "PLACE", cell }); };
/** 不管地图，按给定的顺序翻出东西来 */
const run = (mode: Mode, list: string) => { const s = setup({ mode, map: blankMap, words: abc, teams: mode === "versus" ? [0, 0, 1, 1] : [0, 0], navs: mode === "versus" ? [0, 2] : [0], first: 0 });
  for (const k of list.split(",")) { expect(s.phase, list).not.toBe("over"); const c = frontier(s)[0]; s.cells[c] = k as Kind; go(s, c); } return s; };
const e = (n: number) => "empty,".repeat(n);

describe("神秘导语：地图", () => {
  it("37 格，十二种摆法都保持相邻关系", () => {
    expect(HEXES).toHaveLength(37); expect(new Set(TURNS.map(t => t.join())).size).toBe(12);
    for (const t of TURNS) { expect(new Set(t).size).toBe(37); NEAR.forEach((l, i) => { for (const n of l) expect(NEAR[t[i]]).toContain(t[n]); }); }
  });
  it("162 张的格子数量都对，三个起始格两两相邻", () => {
    const want = { easy: { ".": 19, c: 3, a: 1, g: 3, t: 4, w: 3, s: 3, x: 1 }, standard: { ".": 13, c: 5, a: 1, g: 4, t: 6, w: 4, s: 3, x: 1 }, versus: { ".": 17, c: 6, a: 1, g: 2, j: 4, b: 4, s: 3 } };
    for (const mode of ["easy", "standard", "versus"] as const) { expect(new Set(MAPS[mode]).size).toBe(54); for (const m of [...MAPS[mode], ...SAMPLES[mode]]) {
      const n: Record<string, number> = {}; for (const c of m) n[c] = (n[c] ?? 0) + 1; expect(n).toEqual(want[mode]);
      if (SAMPLES[mode].some(x => x === m)) continue; // 原版的三个起始格不一定挨在一起
      const st = Array.from(m).flatMap((c, i) => c === "s" ? [i] : []); for (const a of st) for (const b of st) if (a !== b) expect(NEAR[a]).toContain(b); } }
  });
  it("自制合作图的诅咒和宝藏混在一起，不比原版松（玩家反馈：诅咒没有跟宝藏混一起，太简单）", () => {
    const near = (m: string) => { const g = Array.from(m).flatMap((c, i) => c === "g" ? [i] : []); return g.filter(i => NEAR[i].some(n => m[n] === "c")).length / g.length; };
    const mean = (l: readonly string[]) => l.reduce((n, m) => n + near(m), 0) / l.length;
    for (const m of MAPS.easy) expect(near(m), m).toBeGreaterThan(.3); for (const m of MAPS.standard) expect(near(m), m).toBeGreaterThanOrEqual(.5);
    for (const mode of ["easy", "standard"] as const) expect(mean(MAPS[mode])).toBeGreaterThan(mean(SAMPLES[mode]) - .03);
  });
  it("自制对抗图：每个诅咒都守着宝藏，两队一样难（玩家反馈：对决模式也要让诅咒跟宝箱混一起）", () => {
    for (const m of MAPS.versus) {
      const at = (k: string) => Array.from(m).flatMap((c, i) => k.includes(c) ? [i] : []), hot = (k: string) => at(k).filter(i => NEAR[i].some(n => m[n] === "c")).length;
      for (const c of at("c")) expect(NEAR[c].some(n => "gjb".includes(m[n])), m).toBe(true);
      expect(hot("gjb"), m).toBeGreaterThanOrEqual(7); expect(Math.abs(hot("j") - hot("b")), m).toBeLessThanOrEqual(1);
    }
  });
  it("合作图照验证路线走，都能拿满宝藏离岛", () => {
    for (const mode of ["easy", "standard"] as const) [...routes[mode], ...routes[`sample_${mode}`]].forEach((path, i) => {
      const s = setup({ mode, map: [...MAPS[mode], ...SAMPLES[mode]][i], words: abc, teams: [0, 0, 0], navs: [1], first: 0 });
      for (const c of path) { expect(s.phase).toBe("write"); go(s, c); }
      expect([s.reason, s.winner, s.got[0].gold]).toEqual(["escape", 0, mode === "easy" ? 3 : 4]);
    });
  });
  it("54 张对抗图，先手后手、两种颜色都有赢法", () => {
    routes.versus.forEach((all, i) => { for (const [key, path] of Object.entries(all)) {
      const [win, , first] = key.split("-"), T = { green: 0, blue: 1 } as Record<string, Team>, s = setup({ mode: "versus", map: MAPS.versus[i], words: abc, teams: [0, 1, 0, 1], navs: [0, 1], first: T[first] });
      expect(s.got[1 - T[first]].amulet).toBe(1); for (const c of path) go(s, c);
      expect([s.reason, s.winner]).toEqual(["fourth", T[win]]); expect(tilesLeft(s)).toBeGreaterThanOrEqual(0);
    } });
  });
});
describe("神秘导语：双枚在岛自定义变体", () => {
  it("原版和自制所有对抗图、旋转翻转及空位都可加第二枚，且只改变一处空地", () => {
    for (const original of [...MAPS.versus, ...SAMPLES.versus]) for (const turn of TURNS) {
      const m = turn.map(i => original[i]).join(""), free = Array.from(m).flatMap((c, i) => c === "." ? [i] : []);
      for (const [pick, cell] of free.entries()) {
        const next = addIslandAmulet(m, n => { if (n !== free.length) throw Error("空地池有误"); return pick; });
        if (next.length !== 37 || Array.from(next).filter(c => c === "a").length !== 2 || next[cell] !== "a" || Array.from(m).some((c, i) => i !== cell && c !== next[i])) throw Error(`地图变体误改地形：${m} ${cell}`);
      }
    }
    expect(() => addIslandAmulet(blankMap, () => 0)).toThrow(/地图有误/);
  });
  it("发牌的默认地图和初始词不变；只在双队变体加一枚；两种先手都从零开始", () => {
    const rng = () => { let seed = 317; return (n: number) => (seed = seed * 48271 % 2147483647) % n; };
    for (const mode of ["easy", "standard", "versus"] as const) {
      const a = deal(mode, [], [], rng()), b = deal(mode, [], [], rng(), "double-on-island");
      expect([b.words, b.mapId]).toEqual([a.words, a.mapId]);
      if (mode !== "versus") { expect(b).toEqual(a); continue; }
      expect(Array.from(a.map).filter(c => c === "a")).toHaveLength(1); expect(Array.from(b.map).filter(c => c === "a")).toHaveLength(2);
      for (const first of [0, 1] as Team[]) {
        const args = { mode, words: abc, teams: [0, 1, 0, 1] as Team[], navs: [0, 1], first };
        const official = setup({ ...args, map: a.map }), variant = setup({ ...args, map: b.map, amuletMode: "double-on-island" });
        expect(official.got.map(g => g.amulet)).toEqual(first === 0 ? [0, 1] : [1, 0]); expect(mapAmuletsLeft(official)).toBe(1);
        expect(variant.got.map(g => g.amulet)).toEqual([0, 0]); expect(mapAmuletsLeft(variant)).toBe(2);
        expect(viewFor(variant, 2).cells.filter(Boolean)).toHaveLength(3);
        expect(viewFor(variant, 0).cells.filter(c => c === "amulet")).toHaveLength(2);
      }
    }
  });
  it("54张自制图的两队四种胜局验证路线在变体中仍然成立", () => {
    routes.versus.forEach((all, i) => {
      const map = addIslandAmulet(MAPS.versus[i], n => i % n);
      for (const [key, path] of Object.entries(all)) {
        const [win, , first] = key.split("-"), T = { green: 0, blue: 1 } as Record<string, Team>;
        const s = setup({ mode: "versus", map, words: abc, teams: [0, 1, 0, 1], navs: [0, 1], first: T[first], amuletMode: "double-on-island" });
        for (const c of path) go(s, c);
        expect([s.reason, s.winner]).toEqual(["fourth", T[win]]);
      }
    });
  });
  /** 先把测试路线和未翻出的两枚护身符真的摆进地图，再走引擎。 */
  const runVariant = (list: string) => {
    const m = Array.from(blankMap), words = m.map(c => c === "s" ? "已翻" : null as string | null), path: number[] = [];
    for (const kind of list.split(",")) {
      const c = frontier({ words })[0]; path.push(c); words[c] = "已翻";
      m[c] = Object.keys(LETTER).find(k => LETTER[k] === kind)!;
    }
    while (m.filter(c => c === "a").length < 2) m[m.findLastIndex((c, i) => c === "." && !path.includes(i))] = "a";
    const s = setup({ mode: "versus", map: m.join(""), words: abc, teams: [0, 1, 0, 1], navs: [0, 1], first: 0, amuletMode: "double-on-island" });
    for (const c of path) { expect(s.phase, list).not.toBe("over"); go(s, c); }
    expect(s.got.reduce((n, g) => n + g.amulet, 0) + mapAmuletsLeft(s)).toBe(2);
    expect(s.charm).toBe(mapAmuletsLeft(s) > 0);
    return s;
  };
  it("两枚可解两个诅咒；第三个没法解时才输", () => {
    const twice = runVariant("curse,empty,curse"); expect([twice.phase, debt(twice.got[0]), mapAmuletsLeft(twice)]).toEqual(["write", 2, 2]);
    const thrice = runVariant("curse,empty,curse,empty,curse"); expect([thrice.reason, thrice.winner]).toEqual(["doomed", 1]);
  });
  it("两枚分开拿，或者一队全拿，按剩余可解数量判死局", () => {
    const split = runVariant("curse,curse,amulet,amulet"); expect(split.phase).toBe("write"); expect(split.got.map(debt)).toEqual([0, 0]); expect(mapAmuletsLeft(split)).toBe(0);
    const first = runVariant("curse,empty,curse,amulet"); expect([first.reason, first.winner, mapAmuletsLeft(first)]).toEqual(["doomed", 1, 1]);
    const both = runVariant("amulet,curse,amulet"); expect([both.reason, both.winner, mapAmuletsLeft(both)]).toEqual(["doomed", 0, 0]);
    const safe = runVariant("amulet,empty,amulet,empty,curse,empty,curse"); expect([safe.phase, debt(safe.got[0]), mapAmuletsLeft(safe)]).toEqual(["write", 0, 0]);
  });
  it("拿第四份时有诅咒仍然输，不因剩余护身符改变", () => {
    const s = runVariant("curse,green,green,green,empty,green"); expect([s.reason, s.winner, mapAmuletsLeft(s)]).toEqual(["cursed-fourth", 1, 2]);
  });
  it("旧存档未带数字时按原有布尔字段恢复余量", () => {
    const s = setup({ mode: "versus", map: MAPS.versus[0], words: abc, teams: [0, 1, 0, 1], navs: [0, 1], first: 0 });
    delete s.amuletMode; delete s.charmLeft; expect(mapAmuletsLeft(s)).toBe(1);
    const cell = frontier(s)[0]; s.cells[cell] = "amulet"; go(s, cell);
    expect(mapAmuletsLeft(s)).toBe(0); expect(s.charm).toBe(false); expect(s.got.map(g => g.amulet)).toEqual([1, 1]);
    delete s.charmLeft; expect(mapAmuletsLeft(s)).toBe(0);
  });
});
describe("神秘导语：合作结算", () => {
  it.each<[string, string, (s: State) => boolean]>([
    ["最后一块找到水能续命", e(6) + "water", s => s.water === 7 && s.phase === "write"],
    ["最后一块走到出口照样算赢", "treasure," + e(5) + "exit", s => s.reason === "escape"],
    ["最后一块拿到宝藏，水也没了", e(6) + "treasure", s => s.got[0].gold === 1 && s.reason === "dry" && s.winner === null],
    ["空手到出口", "exit", s => s.reason === "empty-exit"],
    ["带着诅咒到出口", "treasure,curse,exit", s => s.reason === "cursed-exit"],
    ["先中咒后拿护身符", "curse,amulet,treasure,exit", s => s.winner === 0],
    ["先拿护身符后中咒", "amulet,curse,treasure,exit", s => s.winner === 0],
    ["第二个诅咒，有护身符也输", "curse,amulet,curse", s => s.reason === "curse2"],
    ["陷阱多扣一格，上限也少一格", "trap", s => s.water === 5 && s.cap === 6 && s.stock === 23],
    ["陷阱之后只能补到新上限", "trap,water", s => s.water === 6 && s.cap === 6],
    ["最后一块踩陷阱", e(6) + "trap", s => s.reason === "dry" && s.cap === 6],
    ["旁边的板子不够就补不满", e(5) + "water," + e(5) + "water," + e(5) + "water," + e(5) + "water", s => s.water === 5 && s.stock === 0],
    ["四份宝藏", "treasure,treasure,treasure,treasure,exit", s => s.winner === 0 && s.got[0].gold === 4],
  ])("%s", (_, list, ok) => { expect(ok(run("standard", list))).toBe(true); });
});
describe("神秘导语：对抗结算", () => {
  it.each<[string, string, (s: State) => boolean]>([
    ["对方颜色的宝藏归对方", "blue", s => s.got[0].gold === 0 && s.got[1].gold === 1],
    ["金色归翻到的队", "empty,treasure", s => s.got[1].gold === 1],
    ["地图护身符归翻到的队", "amulet", s => s.got[0].amulet === 1 && s.got[1].amulet === 1 && !s.charm],
    ["第一个诅咒先欠着", "curse", s => s.phase === "write" && debt(s.got[0]) === 1],
    ["对方拿走唯一的护身符", "curse,amulet", s => s.winner === 1 && s.reason === "doomed"],
    ["欠两个诅咒没救了", "curse,empty,curse", s => s.winner === 1],
    ["后手自带的护身符先挡一个", "empty,curse", s => s.phase === "write" && debt(s.got[1]) === 0],
    ["后手能扛两个", "empty,curse,empty,amulet,empty,curse", s => s.phase === "write" && debt(s.got[1]) === 0],
    ["两队都欠，先手拿走护身符", "curse,curse,empty,curse,amulet", s => s.winner === 0 && s.reason === "doomed"],
    ["自己翻出第四份", "green,empty,green,empty,green,empty,green", s => s.winner === 0],
    ["对方帮你翻出第四份", "green,green,green,green", s => s.winner === 0],
    ["带着诅咒拿到第四份就输", "curse,green,green,green,empty,green", s => s.winner === 1 && s.reason === "cursed-fourth"],
    ["带着诅咒翻到金色第四份也输", "curse,green,green,green,treasure", s => s.winner === 1],
    ["翻的人带诅咒，对方照样赢", "curse,blue,blue,blue,blue", s => s.winner === 1 && s.reason === "fourth"],
    ["解掉诅咒再拿第四份", "curse,green,amulet,green,green,green", s => s.winner === 0],
  ])("%s", (_, list, ok) => { expect(ok(run("versus", list))).toBe(true); });
});
describe("神秘导语：流程和保密", () => {
  const start = () => setup({ mode: "easy", map: MAPS.easy[0], words: ["雨伞", "钢琴", "沙滩"], teams: [0, 0, 0, 0], navs: [0], first: 0 });
  it("只有向导看得到没探过的格子，打完大家都能看", () => {
    const s = start(), peek = (i: number) => viewFor(s, i).cells.filter(Boolean).length;
    expect([peek(0), peek(1), peek(-1)]).toEqual([37, 3, 3]); expect(JSON.stringify(viewFor(s, 1))).not.toMatch(/trap|curse"[,\]]|exit/);
    quit(s); expect(peek(1)).toBe(37); expect(s.winner).toBeNull();
  });
  it("拍板的人轮流当，别人只能标记", () => {
    const s = start(), c = frontier(s)[0]; expect(waiting(s)).toEqual([0]);
    expect(() => apply(s, 1, { type: "CLUE", word: "淋湿" })).toThrow(/写词/); apply(s, 0, { type: "CLUE", word: "淋湿" }); expect(s.water).toBe(6);
    expect(() => apply(s, 0, { type: "MARK", cell: c })).toThrow(); expect(() => apply(s, 2, { type: "PLACE", cell: c })).toThrow(/拍板/);
    apply(s, 2, { type: "MARK", cell: c }); expect(s.marks[2]).toBe(c); passLead(s); expect(waiting(s)).toEqual([2]); s.cells[c] = "empty"; apply(s, 2, { type: "PLACE", cell: c }); expect(s.leads[0]).toBe(3);
    expect(() => apply(s, 3, { type: "PLACE", cell: c })).toThrow();
  });
  it("不能放远处，也不能放在旧词上", () => {
    const s = start(); apply(s, 0, { type: "CLUE", word: "淋湿" }); const far = s.words.findIndex((w, i) => !w && !open(s, i));
    for (const c of [far, s.words.findIndex(Boolean), -1, 37, 1.5]) expect(() => apply(s, 1, { type: "PLACE", cell: c })).toThrow(/挨着/);
  });
  it("说犯规：收回就退水重写，不收回就继续", () => {
    const s = start(); apply(s, 0, { type: "CLUE", word: "淋湿" }); apply(s, 2, { type: "OBJECT" }); expect(waiting(s)).toEqual([0]);
    expect(() => apply(s, 1, { type: "PLACE", cell: frontier(s)[0] })).toThrow(/答复/); apply(s, 0, { type: "ANSWER", redo: true }); expect([s.water, s.phase, s.clue]).toEqual([7, "write", null]);
    apply(s, 0, { type: "CLUE", word: "潮湿" }); apply(s, 1, { type: "OBJECT" }); apply(s, 0, { type: "ANSWER", redo: false }); expect(s.phase).toBe("place");
  });
  it("向导掉线，同伴接过地图，原来的向导只能看", () => {
    const s = start(); replaceNav(s, 1); expect(s.navs).toEqual([1]); expect(s.leads[0]).toBe(2); apply(s, 1, { type: "CLUE", word: "淋湿" }); expect(() => apply(s, 0, { type: "MARK", cell: frontier(s)[0] })).toThrow();
    expect(viewFor(s, 0).map).toBe(true); replaceNav(s, 2); expect(() => replaceNav(s, 3)).toThrow(/没人选/);
  });
  it("词：查重、包含、空格、太长、标点；同字只提醒", () => {
    const s = start(); for (const w of ["雨伞", " 雨伞 ", "雨伞架", "", "两 个", "梅雨", "钢铁", "太长太长太长啊", "什么？", "……"]) expect(wordError(s, w), w).not.toBe("");
    for (const w of ["淋湿", "NASA", "迈克尔·乔丹", "24小时"]) expect(wordError(s, w), w).toBe(""); expect(shared(s, "梅雨")).toEqual(["雨伞"]);
  });
  it("发牌：不重复最近的图和词，三个词没有相同的字", () => {
    expect(new Set(WORDS).size).toBe(WORDS.length); let n = 7; const rand = (k: number) => (n = n * 48271 % 2147483647) % k, maps: string[] = [], words: string[] = [];
    for (let i = 0; i < MAPS.standard.length + SAMPLES.standard.length; i++) { const d = deal("standard", maps, words, rand); expect(maps).not.toContain(d.mapId); maps.push(d.mapId); expect(shared({ words: [d.words[0], d.words[1]] }, d.words[2])).toEqual([]); for (const w of d.words) { expect(words).not.toContain(w); words.push(w); } }
    expect(maps).toContain(deal("standard", maps, words, rand).mapId);
  });
});
