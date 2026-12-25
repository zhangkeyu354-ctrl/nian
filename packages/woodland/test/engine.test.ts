import { describe, expect, it } from "vitest";
import { botMove, safeMove } from "../src/bot.ts";
import { CARDS, face, packOf, sp, SPECIES, WINTERS, type Slot, type Sp, type TreeId } from "../src/data.ts";
import { apply, setup, slotsOf, tally, viewFor, type State, type Tree } from "../src/engine.ts";

const rng = (seed: number) => (n: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed >>> 8) % n; };
const used = new Set<number>();
/** 找一张印着这种动植物的牌 */
const find = (id: Sp, want?: (c: number, half: number) => boolean) => { for (const c of CARDS) for (let h = 0; h < c.faces.length; h++) if (c.faces[h].sp === id && !used.has(c.id) && (!want || want(c.id, h))) { used.add(c.id); return { card: c.id, half: h }; } throw Error("没有 " + id); };
const tree = (id: TreeId | null, ...live: (Sp | [Sp, Slot])[]): Tree => {
  const t: Tree = { card: id ? find(id as Sp).card : find("birch").card, sapling: !id, slots: slotsOf() };
  for (const x of live) { const [name, slot] = Array.isArray(x) ? x : [x, null]; const f = find(name, (c, h) => { const s = face(c, h).slot!; return slot ? s === slot : !t.slots[s].length || name === "hare" || name === "toad"; }); t.slots[face(f.card, f.half).slot!].push({ ...f, turn: 0 }); } return t;
};
const points = (...trees: Tree[]) => tally([{ trees, cave: [] }, { trees: [], cave: [] }]).lines[0];
const of = (id: Sp, ...trees: Tree[]) => points(...trees).find(l => l.sp === id)?.points;
const fresh = () => used.clear();
function table(n = 2): State { fresh(); const s = setup(n, rng(5)); for (const p of s.players) p.hand = []; s.deck = CARDS.filter(c => c.kind === "tree").map(c => c.id).filter(c => c % 2).slice(0, 30); s.deck.forEach(c => used.add(c)); return s; }

describe("牌", () => {
  it("张数对：66 棵树、44 张左右、48 张上下、3 张冬天", () => {
    const base = CARDS.filter(c => packOf(c.id) === null), kinds = (Object.keys(SPECIES) as Sp[]).filter(id => !sp(id).pack), count = (k: string) => base.filter(c => c.kind === k).length; expect([count("tree"), count("lr"), count("tb"), count("winter")]).toEqual([66, 44, 48, 3]); expect(kinds).toHaveLength(57); expect(CARDS.every((c, i) => c.id === i)).toBe(true);
    for (const id of kinds) expect(base.flatMap(c => [...c.faces]).filter(f => f.sp === id), id).toHaveLength(sp(id).count);
    for (const c of CARDS) if (c.faces.length === 2) expect(c.faces[0].sp).not.toBe(c.faces[1].sp); expect(new Set(CARDS.flatMap(c => [...c.faces]).filter(f => f.sp === "roe").map(f => f.sym)).size).toBe(5);
  });
  it("两半的搭配和叶子颜色照原版实体牌，抽官方图例上的几张", () => {
    const deck = CARDS.map(c => c.faces.map(f => `${f.sp}.${f.sym}`).join("+")); for (const x of ["chaffinch.maple+parasol.fir", "woodpecker.linden+pennybun.douglas"]) expect(deck).toContain(x);
    const colors = (id: Sp) => [...new Set(CARDS.filter(c => packOf(c.id) === null).flatMap(c => [...c.faces]).filter(f => f.sp === id).map(f => f.sym))].sort(); expect(colors("carpenterbee")).toEqual(["douglas", "fir"]); expect(colors("gnat")).toEqual(["birch", "chestnut", "oak"]);
  });
  it("开局：2 人移出 30 张，每人 6 张，牌堆剩 119，三张冬天都在下面三分之一", () => {
    for (const [n, left] of [[2, 119], [3, 123], [4, 127], [5, 131]]) { const s = setup(n, rng(n)); expect(s.deck).toHaveLength(left); expect(s.players.every(p => p.hand.length === 6)).toBe(true); expect(Math.max(...WINTERS.map(w => s.deck.indexOf(w)))).toBeLessThan(Math.ceil((left + 6 * n - 3) / 3) + 3); }
  });
});
describe("出牌", () => {
  it("拿两张，手里 9 张就只拿一张，10 张不能再拿", () => { const s = table(); s.players[0].hand = CARDS.slice(70, 79).map(c => c.id); apply(s, 0, { type: "DRAW" }); expect(s.actor).toBe(1); s.actor = 0; expect(() => apply(s, 0, { type: "DRAW" })).toThrow("满 10 张"); });
  it("种树会翻一张到空地；白桦再摸一张", () => { const s = table(), b = find("birch"); s.players[0].hand = [b.card]; apply(s, 0, { type: "PLAY", ...b, tree: null, pay: [] }); expect(s.clearing).toHaveLength(1); expect(s.players[0].hand).toHaveLength(1); expect(s.actor).toBe(1); });
  it("付的牌每张都有同一种颜色才有奖励，左半右半都算", () => {
    for (const good of [true, false]) { const s = table(), r = find("roe"), sym = face(r.card, r.half).sym; s.players[0].trees = [tree(null)]; const a = CARDS.find(c => c.faces[0]?.sym === sym && c.faces.length === 2 && !used.has(c.id))!; used.add(a.id); const b = CARDS.find(c => c.faces.length === 2 && !used.has(c.id) && (good ? c.faces[1].sym === sym : c.faces.every(f => f.sym !== sym)))!; s.players[0].hand = [r.card, a.id, b.id]; apply(s, 0, { type: "PLAY", ...r, tree: 0, pay: [a.id, b.id] }); expect(s.players[0].hand).toHaveLength(good ? 1 : 0); }
  });
  it("棕熊先把空地全搬进山洞，付的三张也算，不会中途清空", () => { const s = table(), bear = find("bear"); s.players[0].trees = [tree(null)]; s.clearing = CARDS.slice(140, 149).map(c => c.id); const pay = CARDS.filter(c => c.faces.length && c.faces.every(f => f.sym !== face(bear.card, bear.half).sym) && !used.has(c.id) && c.id < 140).slice(0, 3).map(c => c.id); s.players[0].hand = [bear.card, ...pay]; apply(s, 0, { type: "PLAY", ...bear, tree: 0, pay }); expect(s.players[0].cave).toHaveLength(12); expect(s.clearing).toHaveLength(0); });
  it("回合结束时空地满 10 张才清空", () => { for (const [n, left] of [[8, 9], [9, 0]]) { const s = table(), x = CARDS.find(c => c.kind === "lr")!; s.clearing = CARDS.slice(140, 140 + n).map(c => c.id); s.players[0].hand = [x.id]; apply(s, 0, { type: "PLAY", card: x.id, half: 0, tree: null, pay: [], sapling: true }); expect(s.clearing).toHaveLength(left); } });
  it("第三张冬天马上结束，已经放下的牌照算", () => { const s = table(), b = find("birch"); s.winter = 2; s.deck.push(WINTERS[2]); s.players[0].hand = [b.card]; apply(s, 0, { type: "PLAY", ...b, tree: null, pay: [] }); expect(s.step).toBe("over"); expect(s.result!.scores[0]).toBe(1); expect(s.clearing).toHaveLength(0); });
  it("前两张冬天放一边，再补一张", () => { const s = table(); s.deck.push(WINTERS[0]); apply(s, 0, { type: "DRAW" }); expect(s.winter).toBe(1); expect(s.players[0].hand).toHaveLength(1); });
  it("蘑菇从下一个回合起管用，两朵叠加；自己不触发自己", () => {
    const s = table(), m = find("parasol"), pay = CARDS.filter(c => c.kind === "lr").slice(0, 2).map(c => c.id); s.players[0].trees = [tree(null), tree(null), tree(null)]; s.players[0].hand = [m.card, ...pay]; apply(s, 0, { type: "PLAY", ...m, tree: 0, pay }); expect(s.players[0].hand).toHaveLength(0);
    const again = find("parasol"), berry = find("blackberry"); s.players[0].trees[1].slots.bottom.push({ ...again, turn: 0 }); s.players[0].hand = [berry.card]; s.actor = 0; apply(s, 0, { type: "PLAY", ...berry, tree: 2, pay: [] }); expect(s.players[0].hand).toHaveLength(2);
  });
  it("免费放的牌没有效果和奖励，但会触发蘑菇；也可以不放", () => {
    for (const skip of [false, true]) { const s = table(), t = find("fir"), sym = "fir", pay = CARDS.filter(c => c.kind === "tree" && c.faces[0].sp === sym && !used.has(c.id)).slice(0, 2).map(c => c.id), marten = find("marten"); s.players[0].trees = [tree(null, "flyagaric")]; s.players[0].hand = [t.card, marten.card, ...pay]; apply(s, 0, { type: "PLAY", ...t, tree: null, pay }); expect(s.ask).toMatchObject({ k: "free", icon: "paw" }); apply(s, 0, skip ? { type: "SKIP" } : { type: "FREE", ...marten, tree: 0 }); expect(s.players[0].hand).toHaveLength(1); expect(s.actor).toBe(1); }
  });
  it("位置：一个位置一张；野兔随便挤，大蟾蜍最多两只", () => {
    const s = table(), put = (id: Sp, slot?: Slot) => { const f = find(id, (c, h) => !slot || face(c, h).slot === slot); s.actor = 0; s.players[0].hand = [f.card]; apply(s, 0, { type: "PLAY", ...f, tree: 0, pay: [] }); }; s.players[0].trees = [tree(null)];
    for (let i = 0; i < 3; i++) put("hare", "left"); expect(() => put("squeaker", "left")).toThrow("住户"); put("toad"); put("toad"); expect(() => put("toad")).toThrow("住户"); expect(tally(s.players).scores[0]).toBe(19);
  });
  it("浣熊藏几张补几张；蚊蚋能一次放好几只蝙蝠", () => {
    const s = table(), r = find("raccoon"), hand = CARDS.filter(c => c.kind === "tb" && !used.has(c.id)).slice(0, 5).map(c => c.id); s.players[0].trees = [tree(null), tree(null)]; s.players[0].hand = [r.card, ...hand]; apply(s, 0, { type: "PLAY", ...r, tree: 0, pay: [hand[0]] }); apply(s, 0, { type: "CAVE", cards: hand.slice(1, 4) }); expect(s.players[0].cave).toHaveLength(3); expect(s.players[0].hand).toHaveLength(4);
    const g = find("gnat"), slot = face(g.card, g.half).slot!, a = find("barbastelle"), other = find("horseshoe", (c, h) => face(c, h).slot !== face(a.card, a.half).slot || true); s.actor = 0; s.players[0].trees = [tree(null), tree(null), tree(null)]; s.players[0].hand = [g.card, a.card, other.card]; apply(s, 0, { type: "PLAY", ...g, tree: 0, pay: [] }); expect(slot).toBeTruthy(); apply(s, 0, { type: "GNAT", plays: [{ ...a, tree: 1 }, { ...other, tree: 2 }] }); expect(s.players[0].hand).toHaveLength(0);
  });
  it("鼹鼠一批放几张：先全付完放好，再按自己定的顺序结算；中途摸到的牌不能加进来；第二只鼹鼠另开一批", () => {
    const s = table(), m = find("mole"), m2 = find("mole"), birch = find("birch"), junk = CARDS.filter(c => c.kind === "lr" && !used.has(c.id)).slice(0, 5).map(c => c.id); s.players[0].trees = [tree(null)]; s.players[0].hand = [m.card, m2.card, birch.card, ...junk.slice(0, 4)]; apply(s, 0, { type: "PLAY", ...m, tree: 0, pay: junk.slice(0, 2) }); expect(s.ask).toEqual({ k: "mole" });
    expect(() => apply(structuredClone(s), 0, { type: "MOLE", plays: [{ ...birch, tree: null, pay: [junk[2]] }] })).toThrow("牌数"); apply(s, 0, { type: "MOLE", plays: [{ ...birch, tree: null, pay: [] }, { ...m2, tree: 1, pay: junk.slice(2, 4) }], order: [0, 1] }); expect(s.players[0].trees).toHaveLength(2); expect(s.ask).toEqual({ k: "mole" }); expect(s.players[0].hand).toHaveLength(1); apply(s, 0, { type: "SKIP" }); expect(s.actor).toBe(1);
  });
  it("再走一回合：先检查空地，再由同一个人行动", () => { const s = table(), j = find("jay"); s.players[0].trees = [tree(null)]; const pay = [CARDS.find(c => c.kind === "lr")!.id]; s.players[0].hand = [j.card, ...pay]; s.clearing = CARDS.slice(140, 149).map(c => c.id); apply(s, 0, { type: "PLAY", ...j, tree: 0, pay }); expect(s.actor).toBe(0); expect(s.step).toBe("turn"); expect(s.clearing).toHaveLength(0); });
});
describe("算分", () => {
  const t = (name: string, run: () => void) => it(name, () => { fresh(); run(); });
  t("银冷杉按住在上面的张数，挤着的也算", () => { expect(of("fir", tree("fir", "jay", "ant", ["hare", "left"], ["hare", "left"], ["hare", "left"], ["badger", "right"]))).toBe(12); });
  t("紫木蜂帮忙数树", () => { expect(of("beech", tree("beech", "carpenterbee"), tree("beech"), tree("beech"))).toBe(15); fresh(); expect(of("chestnut", tree("chestnut", "carpenterbee"), tree("chestnut", "carpenterbee"))).toBe(16); });
  t("8 种树齐了橡树才有分，木蜂不算", () => { const all = (["linden", "fir", "birch", "beech", "maple", "douglas", "chestnut", "oak", "oak", "oak"] as TreeId[]).map(x => tree(x)); expect(of("oak", ...all)).toBe(30); expect(of("oak", ...all.slice(1))).toBe(0); expect(of("maple", ...all)).toBe(10); });
  t("蝙蝠要三种", () => { expect(points(tree(null, "barbastelle"), tree(null, "bechstein"), tree(null, "horseshoe"), tree(null, "horseshoe")).reduce((a, l) => a + l.points, 0)).toBe(20); fresh(); expect(points(tree(null, "barbastelle"), tree(null, "bechstein"), tree(null, "bechstein")).reduce((a, l) => a + l.points, 0)).toBe(0); });
  t("蝴蝶分套：2、2、1、1、1 得 23", () => { expect(points(...(["camberwell", "camberwell", "peacock", "peacock", "emperor", "fritillary", "tortoiseshell"] as Sp[]).map(x => tree(null, x))).reduce((a, l) => a + l.points, 0)).toBe(23); });
  t("火蝾螈、萤火虫、小野猪和野猪", () => { expect(of("salamander", tree(null, "salamander"), tree(null, "salamander"))).toBe(15); expect(of("fireflies", ...[1, 2, 3, 4].map(() => tree(null, "fireflies")))).toBe(20); fresh(); expect(points(tree(null, "squeaker"), ...[1, 2, 3].map(() => tree(null, "boar"))).reduce((a, l) => a + l.points, 0)).toBe(31); });
  t("狍子数同色的牌，藏起来的那半不算", () => { const r = find("roe"), f = face(r.card, r.half), host = tree(f.sym); host.slots[f.slot!].push({ ...r, turn: 0 }); expect(of("roe", host)).toBe(6); });
  t("椴树和啄木鸟比全桌，并列也算", () => { const mine = [tree("linden", "woodpecker")]; const r = tally([{ trees: mine, cave: [] }, { trees: [tree("linden")], cave: [1, 2] }]); expect(r.scores).toEqual([13, 5]); const less = tally([{ trees: mine, cave: [] }, { trees: [tree("linden"), tree("linden")], cave: [] }]); expect(less.scores).toEqual([1, 6]); });
  t("石貂、睡鼠、马鹿、红林蚁", () => { const full = tree(null, "jay", "ant", ["marten", "left"], ["badger", "right"]); expect(of("marten", full)).toBe(5); expect(of("ant", full)).toBe(2); fresh(); const x = find("dormouse"), slot = face(x.card, x.half).slot!, home = tree(null, ["longeared", slot === "left" ? "right" : "left"]); home.slots[slot].push({ ...x, turn: 0 }); expect(of("dormouse", home)).toBe(15); expect(of("reddeer", tree(null, "reddeer", "moss"), tree(null))).toBe(3); });
});
describe("整局", () => {
  it("2 到 5 人，电脑都能打完；每张牌始终只在一处", () => {
    for (let n = 2; n <= 5; n++) for (let g = 0; g < 4; g++) {
      const rnd = rng(n * 100 + g), s = setup(n, rnd, g % n), total = [128 + 3, 138 + 3, 148 + 3, 158 + 3][n - 2]; let steps = 0;
      while (s.step !== "over") { if (++steps > 3000) throw Error("打不完"); apply(s, s.actor, botMove(viewFor(s, s.actor), rnd)); const all = [...s.deck, ...s.clearing, ...s.players.flatMap(p => [...p.hand, ...p.cave, ...p.trees.flatMap(t => [t.card, ...Object.values(t.slots).flat().map(d => d.card)])])]; if (new Set(all).size !== all.length || all.length > total || s.players.some(p => p.hand.length > 10)) throw Error("牌数不对"); }
      if (process.env.WL_SIM) console.log(n, steps, s.turn, s.result!.scores.join(" "));
    }
  });
  it("没人动，按稳妥的走也能打完", () => { const s = setup(3, rng(9)); for (let i = 0; s.step !== "over"; i++) { if (i > 3000) throw Error("打不完"); apply(s, s.actor, safeMove(viewFor(s, s.actor))); } expect(s.result).toBeTruthy(); });
  it("别人的手牌、摸到的牌和树苗底下的牌不外传", () => { const s = setup(2, rng(3)); apply(s, 0, { type: "PLAY", card: s.players[0].hand[0], half: 0, tree: null, pay: [], sapling: true }); apply(s, 1, { type: "DRAW" }); const v = viewFor(s, 1); expect(v.players[0].hand).toBeNull(); expect(v.players[0].trees[0].card).toBe(-1); expect(v.events.find(e => e.t === "place")!.card).toBeUndefined(); expect(viewFor(s, 0).events.at(-1)!.card).toBeUndefined(); expect("deck" in v && typeof v.deck).toBe("number"); });
});
