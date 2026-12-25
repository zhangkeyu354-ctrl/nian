import { describe, expect, it } from "vitest";
import { botMove } from "../src/bot.ts";
import { CARDS, cardsOf, DENS, face, packOf, SPECIES, sp, WINTERS, type Den, type Slot, type Sp } from "../src/data.ts";
import { apply, fits, setup, slotsOf, tally, viewFor, type Setup, type State, type Tree } from "../src/engine.ts";

const rng = (seed: number) => (n: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed >>> 8) % n; };
const used = new Set<number>(), fresh = () => used.clear();
const find = (id: Sp, slot?: Slot) => { for (const c of CARDS) for (let half = 0; half < c.faces.length; half++) { const f = c.faces[half]!; if (f.sp === id && !used.has(c.id) && (!slot || f.slot === slot)) { used.add(c.id); return { card: c.id, half }; } } throw Error("没有 " + id); };
/** 种一棵，住上几个；null 是树苗 */
const host = (id: Sp | null, ...live: Sp[]): Tree => { const t: Tree = { card: find(id ?? "birch").card, sapling: !id, slots: slotsOf() }; for (const x of live) { const has = (side: Slot) => CARDS.some(c => !used.has(c.id) && c.faces.some(f => f.sp === x && f.slot === side)), s = sp(x).side !== "side" ? undefined : !t.slots.left.length && has("left") ? "left" : "right", f = find(x, s); t.slots[face(f.card, f.half).slot!].push({ ...f, turn: 0 }); } return t; };
const of = (id: Sp | "cave", trees: Tree[], cave = 0, den?: Den) => tally([{ trees, cave: Array(cave).fill(0), den }, { trees: [], cave: [] }]).lines[0].find(l => l.sp === id)?.points;
function table(n = 2): State { fresh(); const s = setup(n, rng(5)); for (const p of s.players) p.hand = []; s.deck = CARDS.filter(c => c.kind === "tree" && c.id % 2 && c.id < 60).map(c => c.id); s.deck.forEach(c => used.add(c)); return s; }
/** 0 号打出一张；good 决定付的牌对不对颜色 */
const play = (s: State, id: Sp, tree: number | null, good = false, more: number[] = []) => {
  const f = find(id), sym = face(f.card, f.half).sym, pay = CARDS.filter(c => c.faces.length && !used.has(c.id) && c.faces.some(x => x.sym === sym) === good && c.faces.every(x => !["bat", "plant", "tree"].some(i => sp(x.sp).icons.includes(i as "bat")))).slice(0, sp(id).cost).map(c => c.id); pay.forEach(c => used.add(c));
  s.actor = 0; s.players[0].hand = [f.card, ...pay, ...more]; apply(s, 0, { type: "PLAY", ...f, tree, pay }, rng(3)); return { ...f, pay };
};
const test = (name: string, run: () => void) => it(name, () => { fresh(); run(); });

describe("扩展的牌", () => {
  it("高山 36、林缘 36、珍稀 15；基础版牌号不变；一张牌两半不重样", () => {
    const n = (p: string) => CARDS.filter(c => packOf(c.id) === p && c.kind !== "winter"), kinds = (p: string) => ["tree", "shrub", "tb", "lr"].map(k => n(p).filter(c => c.kind === k).length);
    expect(kinds("alpine")).toEqual([14, 0, 12, 10]); expect(kinds("edge")).toEqual([0, 12, 12, 12]); expect(kinds("rare")).toEqual([4, 0, 6, 5]); expect(cardsOf([])).toHaveLength(158); expect(WINTERS.every(w => CARDS[w].kind === "winter")).toBe(true);
    for (const id of Object.keys(SPECIES) as Sp[]) expect(CARDS.filter(c => packOf(c.id) === (sp(id).pack ?? null)).flatMap(c => [...c.faces]).filter(f => f.sp === id), id).toHaveLength(sp(id).count);
    for (const c of CARDS) if (c.faces.length === 2) { expect(c.faces[0].sp).not.toBe(c.faces[1].sp); expect(c.faces[0].sym).not.toBe(c.faces[1].sym); }
  });
  it("移出的张数照规则书", () => {
    const left = (n: number, o: Partial<Setup>) => { const s = setup(n, rng(n), 0, { packs: [], rare: "off", caves: false, ...o }); return s.deck.length + s.players.reduce((a, p) => a + p.hand.length, 0) - 3; };
    expect([2, 3, 4, 5].map(n => left(n, { packs: ["alpine"] }))).toEqual([139, 154, 169, 184]); expect([2, 3, 4, 5].map(n => left(n, { packs: ["alpine", "edge"] }))).toEqual([140, 170, 185, 200]); expect(left(2, { rare: "mix" })).toBe(128); expect(left(3, { rare: "deal" })).toBe(138 + 6); expect(setup(3, rng(1), 0, { packs: [], rare: "deal", caves: false }).players.every(p => p.hand.length === 8)).toBe(true);
  });
});
describe("扩展的能力", () => {
  it("灌木不翻牌、不算树；自己的奖励放下的花草马上触发自己", () => {
    const s = table(), berry = find("blackberry"); s.players[0].trees = [host("oak", "chanterelle")]; play(s, "elder", null, true, [berry.card]); expect(s.clearing).toHaveLength(2); expect(s.ask).toMatchObject({ k: "free", icon: "plant" });
    apply(s, 0, { type: "FREE", ...berry, tree: 1 }); expect(s.players[0].hand).toHaveLength(1); expect(of("moss", [host("elder", "moss")])).toBe(0); expect(of("ant", [host("elder", "ant")])).toBe(0); expect(of("marten", [host("hazel", "marten", "badger", "jay", "frog")])).toBe(0);
  });
  it("黑喇叭菌放下后，同一回合也管用，自己不触发自己", () => { const s = table(); s.players[0].trees = [host(null), host(null)]; play(s, "trumpet", 0); expect(s.players[0].hand).toHaveLength(0); play(s, "edelweiss", 1); expect(s.players[0].hand).toHaveLength(2); });
  it("落叶松的奖励能免费种高山树，照样翻一张", () => { const s = table(), pine = find("stonepine"); play(s, "larch", null, true, [pine.card]); const n = s.clearing.length; apply(s, 0, { type: "FREE", card: pine.card, half: 0, tree: null }); expect(s.players[0].trees).toHaveLength(2); expect(s.clearing).toHaveLength(n + 1); expect(s.players[0].hand).toHaveLength(0); });
  it("高山螈的奖励：高山牌一张，昆虫一张", () => { const s = table(), a = find("raven"), b = find("ant"); s.players[0].trees = [host(null), host(null)]; play(s, "newt", 0, true, [a.card, b.card]); expect(s.ask).toMatchObject({ icon: "alpine" }); apply(s, 0, { type: "FREE", ...a, tree: 0 }); expect(s.ask).toMatchObject({ icon: "insect" }); apply(s, 0, { type: "FREE", ...b, tree: 1 }); expect(s.actor).toBe(1); });
  it("胡兀鹫从空地挑两张进山洞；喜鹊先拿一张，奖励再藏两张", () => {
    let s = table(); s.clearing = [100, 101, 102]; s.players[0].trees = [host(null)]; play(s, "vulture", 0); expect(() => apply(structuredClone(s), 0, { type: "CAVE", cards: [100, 101, 102] })).toThrow(); apply(s, 0, { type: "CAVE", cards: [100, 102] }); expect(s.players[0].cave).toEqual([100, 102]);
    s = table(); s.clearing = [100, 101, 102]; s.players[0].trees = [host(null)]; const { pay } = play(s, "magpie", 0, true); apply(s, 0, { type: "PICK", card: pay[0] }); expect(s.players[0].hand).toEqual(pay); expect(s.ask).toEqual({ k: "stash" }); apply(s, 0, { type: "CAVE", cards: [100, 101] }); expect(s.clearing).toEqual([102]);
  });
  it("蜂群只搬花草、灌木和树；母野猪清掉整块空地，奖励只能放小野猪", () => {
    let s = table(); const oak = find("oak").card, elder = find("elder").card, moss = find("moss").card, plain = CARDS.find(c => c.kind === "lr" && c.id < 158 && !used.has(c.id))!.id; s.clearing = [oak, elder, moss, plain]; s.players[0].trees = [host(null)]; play(s, "bees", 0); expect(s.players[0].cave.sort()).toEqual([oak, elder, moss].sort()); expect(s.clearing).toContain(plain);
    s = table(); s.clearing = [100, 101]; s.players[0].trees = [host(null), host(null)]; const pig = find("squeaker"), boar = find("fallow"); play(s, "sow", 0, true, [pig.card, boar.card]); expect(s.clearing).toHaveLength(0); expect(s.box).toHaveLength(4); expect(() => apply(structuredClone(s), 0, { type: "FREE", ...boar, tree: 1 })).toThrow(); apply(s, 0, { type: "FREE", ...pig, tree: 1 }); expect(of("sow", s.players[0].trees)).toBe(10);
  });
  it("水田鼠：先全部种下，再逐棵翻牌，鸡油菌每棵摸一张", () => { const s = table(), hand = CARDS.filter(c => c.kind === "lr" && !used.has(c.id)).slice(40, 43).map(c => c.id); s.players[0].trees = [host(null, "chanterelle"), host(null)]; play(s, "vole", 1, false, hand); const n = s.clearing.length; apply(s, 0, { type: "VOLE", cards: hand }); expect(s.players[0].trees).toHaveLength(5); expect(s.clearing).toHaveLength(n + 3); expect(s.players[0].hand).toHaveLength(3); });
  it("荨麻让树顶停很多蝴蝶，但有鸟就不行；雪兔不和兔子挤；杜鹃要有鸟在", () => {
    const s = table(), cuckoo = find("cuckoo"), put = (id: Sp, tree: number) => play(s, id, tree); s.players[0].trees = [host(null, "nettle"), host(null, "nettle", "jay"), host(null, "hare")]; put("peacock", 0); put("mapfly", 0); put("peacock", 0); expect(() => put("emperor", 1)).toThrow("住户"); expect(() => put("robin", 0)).toThrow("住户"); expect(fits(s.players[0].trees[0], cuckoo.card, cuckoo.half)).toBe(false); used.delete(cuckoo.card); put("cuckoo", 1); expect(s.players[0].trees[1].slots.top).toHaveLength(2);
    const snow = find("snowhare", "left"); s.actor = 0; s.players[0].hand = [snow.card]; expect(() => apply(s, 0, { type: "PLAY", ...snow, tree: 2, pay: [] })).toThrow("住户");
  });
  it("仓鸮要有蝙蝠才再走一回合；大蚊的奖励把空地的蝙蝠都拿来", () => { for (const bat of [true, false]) { const s = table(); s.players[0].trees = bat ? [host(null, "savi")] : [host(null)]; play(s, "barnowl", 0); expect(s.actor).toBe(bat ? 0 : 1); } const s = table(), b = find("pipistrelle"); s.players[0].trees = [host(null)]; s.clearing = [b.card]; play(s, "cranefly", 0, true); expect(s.players[0].hand).toEqual([b.card]); });
  it("驼鹿再走一回合，那回合开头摸一张；巨魔抽走别家的牌；小熊猫把移出的牌放回牌堆顶", () => {
    let s = table(); s.players[0].trees = [host(null)]; play(s, "elk", 0, true); expect(s.actor).toBe(0); expect(s.players[0].hand).toHaveLength(1);
    s = table(3); s.players[0].trees = [host(null)]; s.players[1].hand = [100]; play(s, "troll", 0); expect(s.clearing).toContain(100); expect(s.players[1].hand).toHaveLength(0);
    s = table(); s.players[0].trees = [host(null)]; s.box = CARDS.slice(100, 112).map(c => c.id); const deck = s.deck.length; play(s, "redpanda", 0); expect(s.deck).toHaveLength(deck + 10); expect(s.box).toHaveLength(2);
  });
  it("槲寄生把宿主翻成树苗，再免费放一只鸟；灌木翻不了", () => { const s = table(), jay = find("jay"); s.players[0].trees = [host("oak"), host("elder")]; play(s, "mistletoe", 0, false, [jay.card]); expect(s.players[0].trees[0].sapling).toBe(true); apply(s, 0, { type: "FREE", ...jay, tree: 1 }); expect(s.actor).toBe(1); });
  it("圣诞冷杉：第三场雪洗回牌堆，只有一次；主人也能决定不用", () => {
    for (const use of [true, false]) { const s = table(); s.players[1].trees = [host("xmasfir")]; s.winter = 2; s.deck.push(WINTERS[2]); if (!use) apply(s, 1, { type: "FIR", use: false }); apply(s, 0, { type: "DRAW" }, rng(1)); expect(s.step === "over").toBe(!use); if (use) { expect(s.winter).toBe(2); expect(s.deck).toContain(WINTERS[2]); expect(s.players[1].fir).toBe("used"); s.deck = s.deck.filter(c => c !== WINTERS[2]); s.deck.push(WINTERS[2]); apply(s, 0, { type: "DRAW" }, rng(1)); expect(s.step).toBe("over"); } }
  });
});
describe("扩展的得分", () => {
  test("兔子一起算；同色牌、林缘牌、高山牌连树和灌木都数", () => {
    const hares = [host(null, "hare", "hare"), host(null, "hare", "hare"), host(null, "snowhare", "snowhare")]; expect((of("hare", hares) ?? 0) + of("snowhare", hares)!).toBe(36); fresh(); expect(of("stonepine", [host("stonepine", "raven"), host("larch")])).toBe(3); expect(of("wildcat", [host("elder", "wildcat", "magpie"), host("oak")])).toBe(3);
    fresh(); const b = find("bison"), s = face(b.card, b.half).slot!, t = host("oak"); t.slots[s].push({ ...b, turn: 0 }); expect(of("bison", [t, host("beech"), host("birch")])).toBe(6);
  });
  test("蝴蝶六种 35、八种 80；毛地黄看花草种类；沼委陵菜看树数", () => {
    const flies = ["camberwell", "tortoiseshell", "peacock", "emperor", "fritillary", "apollo", "mapfly", "brimstone"] as Sp[]; expect(of("camberwell", flies.slice(0, 6).map(x => host(null, x)))).toBe(35); fresh(); expect(of("camberwell", flies.map(x => host(null, x)))).toBe(80);
    fresh(); expect(of("digitalis", (["digitalis", "digitalis", "moss", "fern"] as Sp[]).map(x => host(null, x)))).toBe(12); expect(of("cinquefoil", [host(null, "cinquefoil"), host("elder"), ...[1, 2, 3, 4].map(() => host(null))])).toBe(15);
  });
  test("沼桦算白桦、土耳其栎算橡树、圣诞冷杉算冷杉，不多算树种；棕榈和高山树是新树种", () => { const seven = (["linden", "fir", "xmasfir", "birch", "moorbirch", "beech", "maple", "douglas", "oak", "turkeyoak"] as Sp[]).map(x => host(x)); expect(of("oak", seven)).toBe(0); expect(of("oak", [...seven, host("palm")])).toBe(10); });
  test("夜莺要停在灌木上；艾鼬要独住；两种萤火虫合算", () => { expect(of("nightingale", [host("hazel", "nightingale"), host("oak", "nightingale")])).toBe(5); expect(of("polecat", [host("oak", "polecat"), host("oak", "polecat", "jay")])).toBe(10); expect(of("fireflies", [host(null, "fireflies"), host(null, "sayfirefly"), host(null, "fireflies")])).toBe(15); });
  test("五个特殊山洞", () => { const bats = [host(null, "savi"), host(null, "savi")]; expect([of("cave", [], 4, "collector"), of("cave", bats, 4, "bat"), of("cave", [], 0, "lonely"), of("cave", [], 4, "lonely"), of("cave", [], 4, "supply")]).toEqual([8, 10, 5, 4, 4]); });
});
describe("特殊山洞怎么选、怎么用", () => {
  it("从最后一位倒着选，选完先手开始", () => { const s = setup(3, rng(2), 1, { packs: [], rare: "off", caves: true }); expect([s.step, s.actor]).toEqual(["den", 0]); apply(s, 0, { type: "DEN", den: "bat" }); expect(s.actor).toBe(2); expect(() => apply(s, 2, { type: "DEN", den: "bat" })).toThrow(); apply(s, 2, { type: "DEN", den: "supply" }); apply(s, 1, { type: "DEN", den: "lonely" }); expect([s.step, s.actor]).toEqual(["turn", 1]); expect(Object.keys(DENS)).toHaveLength(5); });
  it("补给洞每回合只摸一次；走私洞拿到奖励就从付的牌里藏一张", () => { let s = table(); s.players[0].den = "supply"; s.players[0].trees = [host(null)]; s.clearing = [100, 101]; play(s, "bear", 0); expect(s.players[0].hand).toHaveLength(1); s = table(); s.players[0].den = "smuggler"; const { pay } = play(s, "stonepine", null, true); expect(s.ask).toMatchObject({ k: "smuggle", from: pay }); apply(s, 0, { type: "CAVE", cards: [pay[1]] }); expect(s.players[0].cave).toEqual([pay[1]]); expect(s.players[0].hand).toHaveLength(2); });
});
it("全部扩展一起开，电脑都能打完，牌不重不漏", () => {
  const plays = new Set<string>(); for (let n = 2; n <= 5; n++) for (let g = 0; g < 6; g++) {
    const rnd = rng(n * 77 + g), s = setup(n, rnd, g % n, { packs: g % 3 ? ["alpine", "edge"] : [["alpine"], ["edge"]][g % 2] as ["alpine"], rare: (["mix", "deal", "off"] as const)[g % 3], caves: g % 2 === 0 }), count = () => { const all = [...s.deck, ...s.box, ...s.clearing, ...s.players.flatMap(p => [...p.hand, ...p.cave, ...p.trees.flatMap(t => [t.card, ...Object.values(t.slots).flat().map(d => d.card)])])]; if (new Set(all).size !== all.length) throw Error("有重复的牌"); return all.length + s.winter; }, total = count();
    for (let i = 0; s.step !== "over"; i++) { if (i > 4000) throw Error("打不完"); const m = botMove(viewFor(s, s.actor), rnd); plays.add(m.type); apply(s, s.actor, m, rnd); if (count() !== total || s.players.some(p => p.hand.length > 10)) throw Error("牌数不对 " + m.type); }
    if (process.env.WL_SIM) console.log(n, s.turn, s.result!.scores.join(" "));
  }
  expect([...plays]).toEqual(expect.arrayContaining(["CAVE", "DEN", "DRAW", "FREE", "GNAT", "PICK", "PLAY", "VOLE"]));
});
