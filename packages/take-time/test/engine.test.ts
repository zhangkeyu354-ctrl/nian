import { describe, expect, it } from "vitest";
import { apply, birdPath, BASE, CHAPTERS, CLOCK, CLOCKS, DECK, dialAt, doomed, eyes, judge, MIRAGE, rankOf, setup, suitOf, TOKEN_IDS, tokenFits, viewFor, waiting, whyNotAt, whyNotCard, type Move, type Placed, type State, type TokenId } from "../src/engine.ts";
import { botMove, distance } from "../src/bot.ts";
import { cleanBook, emptyBook, frontier, mergeBook, nextClock, tokenOpen, unlocked } from "../src/protocol.ts";
import { AIMS } from "../src/aims.ts";

const rng = (a: number) => (n: number) => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n); };
/** 摆一副牌：每个时段写成 "S1 M3 S7"；放的先后默认按时段，也可以给一个顺序（牌名） */
function lay(clock: string, piles: string[], o: { tokens?: TokenId[]; start?: number; order?: string[]; crossed?: number } = {}) {
  const all = piles.flatMap((p, at) => p.split(" ").filter(Boolean).map(card => ({ card, at }))), list = o.order ? o.order.map(c => all.find(x => x.card === c)!) : all;
  const placed: Placed[] = list.map((x, i) => ({ ...x, n: i + 1, by: 0, up: false })); return judge({ clock, tokens: o.tokens ?? [], rot: 0, crossed: o.crossed ?? 0 }, placed, o.start ?? 0);
}
const failed = (r: ReturnType<typeof judge>) => r.checks.filter(x => !x.ok).map(x => x.k);
const RISE = ["S3", "M8", "S11", "S1 M3 S7", "M9 S6 S5", "M12 S8 M4"];
/** 把手牌换成指定的，大家都看过牌 */
function table(clock: string, hands: string[][], o: { tokens?: TokenId[]; bonus?: number } = {}): State { const s = setup(hands.length, clock, o.tokens ?? [], o.bonus ?? 0, rng(3)); s.hands = hands.map(h => [...h]); s.reserve = hands.map(() => []); for (let i = 0; i < s.n; i++) apply(s, i, { type: "LOOK" }); return s; }

describe("钟面资料", () => {
  it("本体十章四十关，幻影四关；每面六个时段；参考目标对得上指针", () => {
    expect(BASE).toHaveLength(40); expect(MIRAGE).toHaveLength(4); expect(CHAPTERS).toHaveLength(11); expect(new Set(CLOCKS.map(c => c.id)).size).toBe(44);
    for (const c of CLOCKS) { expect(c.rules).toHaveLength(6); expect(AIMS[c.id]).toHaveLength(c.printed ? 1 : 6); expect(AIMS[c.id][c.hint ?? 0], c.id).toBeTruthy(); }
  });
  it("第一章前三关没有 24 的上限，其他都有；2-4 全程暗放", () => { expect(CLOCKS.filter(c => c.uncapped).map(c => c.id)).toEqual(["1-1", "1-2", "1-3"]); expect(CLOCKS.filter(c => c.dark).map(c => c.id)).toEqual(["2-4"]); });
});
describe("判定", () => {
  it("规则书的例子过得了 1-1；并列也算不变小", () => { const r = lay("1-1", RISE); expect(r.values).toEqual([3, 8, 11, 11, 20, 24]); expect(r.pass).toBe(true); });
  it("变小、空着、超过 24 各自说得清是哪里", () => {
    expect(lay("1-1", ["S3", "S11", "M8", "S1 M3 S7", "M9 S6 S5", "M12 S8 M4"]).checks.find(x => x.k === "rise")).toMatchObject({ ok: false, at: [2] });
    expect(failed(lay("1-1", ["S3", "", "S11", "M8 S1 M3 S7", "M9 S6 S5", "M12 S8 M4"]))).toContain("fill");
    expect(failed(lay("1-4", ["S6", "M7", "S8", "S1 M10", "M9 S3 S4", "M12 S5 M4 S11"]))).toEqual(["cap"]);
  });
  it("张数和日月张数", () => { expect(failed(lay("1-1", ["M3", ...RISE.slice(1)]))).toEqual(["mix"]); expect(failed(lay("1-1", ["S3", "M8", "S11", "S1 M3 S7", "M9 S6 S5 M2", "M12 M11"]))).toEqual(["n"]); });
  it("最靠近某个数：并列也算", () => { expect(failed(lay("1-4", ["S5", "M7", "S8", "S1 M9", "M2 S3 S6", "M12 S4 M3"]))).toEqual([]); expect(failed(lay("1-4", ["S3", "M6", "S8", "S1 M9", "M2 S5 S4", "M12 S7 M4"]))).toEqual(["near"]); });
  it("不许有的点数；用了归零，两张以上时按归零后的点数看", () => {
    const p = ["S4", "S5", "M6", "S7", "M9 S1", "M12 S2 S3"]; expect(failed(lay("2-1", p))).toEqual([]); expect(failed(lay("2-1", ["S4 M1", ...p.slice(1)]))).toEqual(["ban"]);
    expect(lay("2-1", ["M11", "S5 S6", "M4 M7", "S12 S9", "M9 S3", "M12 S10 S8 S7"], { tokens: ["wrap"] }).values).toEqual([11, 11, 11, 11, 12, 17]); expect(failed(lay("2-1", ["M11 S4", "S5", "M6", "S7", "M9 S1", "S2 S3 S8"], { tokens: ["wrap"] }))).toEqual(["ban"]);
  });
  it("最大最小只看真打出来的牌；3-2 的两个最小要分在两处", () => {
    expect(failed(lay("3-2", ["S2", "M7", "S8", "M3 S9", "S4 S11", "M12 S6"], { order: ["S2", "S8", "M3", "S9", "S4", "S11", "M12", "S6", "M7"] }))).toEqual([]);
    expect(failed(lay("3-2", ["S2 M3", "M7", "S8", "S5 S9", "S4 S11", "M12 S6"], { order: ["S2", "S8", "M3", "S5", "S9", "S4", "S11", "M12", "S6", "M7"] }))).toEqual(["ext"]);
  });
  it("第几张放哪：1-3 的第一、二张，3-2 的最后一张", () => { const p = ["S3", "M5", "S6", "M4 S7", "M9 S8", "M12 S10"]; expect(failed(lay("1-3", p, { order: ["S6", "M5", "S3", "M4", "S7", "M9", "S8", "M12", "S10"] }))).toEqual([]); expect(failed(lay("1-3", p, { order: ["M5", "S6", "S3", "M4", "S7", "M9", "S8", "M12", "S10"] }))).toEqual(["nth", "nth"]); });
  it("第六章比的是差；24 的上限仍按加起来算", () => { const r = lay("6-2", ["S4 M4", "S5 M6", "S7 M9", "S8 M11", "S12 M7", "S10 M4"]); expect(r.values).toEqual([0, 1, 2, 3, 5, 6]); expect(failed(r)).toEqual([]); expect(failed(lay("5-1", ["S1 M2", "S3 M4", "S5 M6", "S7 M8 M1", "S9 M10", "S11 M12"]))).toEqual(["two"]); });
  it("第九章：差 6 以上、相邻差 2 以上、两两一样、最大最小差 4 以内", () => {
    expect(failed(lay("9-1", ["S2", "M12", "S12 M1", "S8 M6", "S9 M7", "S10 M8"]))).toEqual([]); expect(failed(lay("9-1", ["S8", "M12", "S12 M1", "S8 M6", "S9 M7", "S10 M8"]))).toEqual(["gap"]);
    expect(failed(lay("9-2", ["S2", "M4", "S5 M1", "S8 M2", "S9 M4", "S10 M6"]))).toEqual([]); expect(failed(lay("9-2", ["S2", "M3", "S5 M1", "S8 M2", "S9 M4", "S10 M6"]))).toEqual(["step"]);
    expect(failed(lay("9-3", ["S1 M7", "M8", "S9", "S2 M10", "M12", "S11 M4"]))).toEqual([]); expect(failed(lay("9-3", ["S3 M5", "M8", "S2 M7", "S1 M11", "M12", "S11 M4"]))).toEqual(["ext"]); expect(failed(lay("9-4", ["S9 M1", "M10", "S11", "M12", "S12 M1", "S8 M7"]))).toEqual(["spread"]);
  });
  it("第十章：先放的那张也要再数一遍", () => { const p = ["S1", "S2 M3", "S4 M5", "S6 M6", "S7 M8", "S9 M12"]; expect(failed(lay("10-3", p, { order: ["S2", "S1", "M3", "S4", "M5", "S7", "M8", "S9", "M12", "S6", "M6"] }))).toContain("second"); expect(lay("10-2", ["S5", "S6 M1", "S7 M2", "S8 M4", "S3 M9", "M10 S4"], { order: ["S3", "M9", "S4", "M10", "S5", "S6", "M1", "S7", "M2", "S8", "M4"] }).checks.find(x => x.k === "second")!.ok).toBe(true); });
  it("收拢标记：最大最小不超过 12", () => { expect(failed(lay("1-1", RISE, { tokens: ["span"] }))).toEqual(["span"]); });
  it("给电脑用的估分：0 正好等于真的过关", () => {
    const r = rng(11); let hit = 0; for (const c of CLOCKS) for (let g = 0; g < 60; g++) {
      const cards = [...DECK].sort(() => r(3) - 1).slice(0, 12), aim = AIMS[c.id][c.hint ?? 0]!, room = [...aim], placed: Placed[] = cards.sort((a, b) => rankOf(b) - rankOf(a)).map((card, i) => { const at = r(6) ? room.indexOf(Math.max(...room)) : r(6); room[at] -= rankOf(card); return { card, at, n: i + 1, by: 0, up: false }; });
      const first = [0, 1, 2, 3, 4, 5].map(a => { const x = placed.find(p => p.at === a); return x ? rankOf(x.card) : -1; }), d = distance(c, false, false, placed.map(p => rankOf(p.card)), placed.map(p => p.at), placed.map(p => suitOf(p.card) === "S"), first, c.hint ?? 0, 0);
      const skip = ["nth", "bird-never", "bird-last"], j = judge({ clock: c.id, tokens: [], rot: 0, crossed: 0 }, placed, c.hint ?? 0), ok = j.checks.every(x => x.ok || skip.includes(x.k)); if (ok) hit++; if (d === 0) expect(ok, c.id).toBe(true); if (ok) expect(d, c.id).toBe(0);
    } expect(hit).toBeGreaterThan(5);
  });
});
describe("打牌", () => {
  it("12 张牌；两个人先拿 4 张，各放过 2 张才拿另外 2 张", () => {
    const s = setup(2, "1-1", [], 0, rng(1)); expect(s.hands.map(h => h.length)).toEqual([4, 4]); expect(viewFor(s, 0).spare[0]).toHaveLength(2); s.looked = [true, true]; s.step = "place";
    for (let i = 0; i < 4; i++) { expect(s.reserve[0]).toHaveLength(2); apply(s, i % 2, { type: "PLAY", card: s.hands[i % 2][0], at: i, up: false }); } expect(s.reserve).toEqual([[], []]); expect(s.hands.map(h => h.length)).toEqual([4, 4]);
    for (const n of [3, 4]) expect(setup(n, "1-1", [], 0, rng(1)).hands.flat()).toHaveLength(12);
  });
  it("看不到不该看的：没看牌的自己也不知道点数，别人暗放的只有日月", () => {
    const s = setup(3, "1-1", [], 0, rng(4)); expect(viewFor(s, 0).hand).toBeNull(); apply(s, 0, { type: "LOOK" }); expect(viewFor(s, 0).hand).toHaveLength(4); expect(viewFor(s, 1).hand).toBeNull(); apply(s, 1, { type: "LOOK" }); apply(s, 2, { type: "LOOK" });
    const card = s.hands[0][0]; apply(s, 0, { type: "PLAY", card, at: 0, up: false }); expect(viewFor(s, 1).placed[0]).toMatchObject({ suit: suitOf(card), v: null }); expect(viewFor(s, 0).placed[0].v).toBe(rankOf(card)); expect(viewFor(s, -1).hand).toBeNull(); expect(JSON.stringify(viewFor(s, 1).events)).not.toContain('"v"'); expect(JSON.stringify(viewFor(s, 1))).not.toMatch(/"deck":\[/);
  });
  it("看过牌就不能再改目标、挪指针；印死的指针不能挪", () => { const s = setup(2, "3-1", [], 0, rng(2)); apply(s, 0, { type: "POINT", at: 2 }); apply(s, 0, { type: "PLAN", at: 1, v: 9 }); expect([s.pointer, s.plan[1]]).toEqual([2, 9]); apply(s, 0, { type: "LOOK" }); expect(() => apply(s, 0, { type: "PLAN", at: 1, v: 8 })).toThrow("看过牌"); expect(() => apply(s, 1, { type: "PLAN", at: 1, v: 99 })).toThrow(); expect(() => apply(setup(2, "1-1", [], 0, rng(2)), 0, { type: "POINT", at: 2 })).toThrow("印死"); });
  it("第一张谁都能放，之后按顺序；没牌的人跳过；明放次数等于人数，加上没过的补偿", () => {
    const s = table("1-4", [["S1", "S2"], ["S3"], ["S4", "S5"]], { bonus: 1 }); expect(waiting(s)).toEqual([0, 1, 2]); expect(eyes(s)).toBe(4); apply(s, 2, { type: "PLAY", card: "S4", at: 0, up: true }); expect(s.turn).toBe(0); expect(() => apply(s, 1, { type: "PLAY", card: "S3", at: 1, up: false })).toThrow("没轮到"); apply(s, 0, { type: "PLAY", card: "S1", at: 1, up: true }); apply(s, 1, { type: "PLAY", card: "S3", at: 1, up: true }); apply(s, 2, { type: "PLAY", card: "S5", at: 1, up: true }); expect(s.turn).toBe(0); expect(() => apply(s, 0, { type: "PLAY", card: "S2", at: 1, up: true })).toThrow("用完了"); apply(s, 0, { type: "PLAY", card: "S2", at: 1, up: false }); expect(s.step).toBe("over");
  });
  it("第四章出牌受限；先日标记；全暗的关不能明放", () => { expect(whyNotCard({ clock: "4-1", tokens: [] }, ["S3", "M9"], "S3")).toContain("最大"); expect(whyNotCard({ clock: "4-2", tokens: [] }, ["S3", "M9"], "M9")).toContain("最小"); expect(whyNotCard({ clock: "4-3", tokens: [] }, ["S3", "M9"], "M9")).toContain("最左"); expect(whyNotCard({ clock: "1-1", tokens: ["sun"] }, ["S3", "M9"], "M9")).toContain("日牌"); expect(() => apply(table("2-4", [["S1"], ["S2"]]), 0, { type: "PLAY", card: "S1", at: 0, up: true })).toThrow("不能明放"); });
  it("补牌：放到带记号的时段就从牌堆补一张", () => { const s = table("7-1", [["S1"], ["S2"]]), top = s.deck[0]; apply(s, 0, { type: "PLAY", card: "S1", at: 0, up: false }); expect(s.hands[0]).toEqual([top]); expect(viewFor(s, 1).events.at(-1)).toMatchObject({ t: "draw", suit: suitOf(top) }); });
  it("转盘：表盘转，桌上的牌不动；不能放的时段跟着转走", () => { const s = table("8-1", [["S1", "S3"], ["S2"]]); expect(whyNotAt(s, 2)).toBeTruthy(); apply(s, 0, { type: "PLAY", card: "S1", at: 0, up: false }); expect(s.rot).toBe(1); expect(s.placed[0].at).toBe(0); expect(dialAt(0, s.rot)).toBe(5); expect(whyNotAt(s, 2)).toBeNull(); expect(whyNotAt(s, 3)).toBeTruthy(); expect(s.pointer).toBe(0); const p = table("8-4", [["S1", "S3"], ["S2"]]); apply(p, 0, { type: "PLAY", card: "S1", at: 0, up: false }); expect(p.pointer).toBe(1); });
  it("红针：指着的一对不能放，每放一张走一格", () => { const s = table("10-4", [["S1", "S3"], ["S2"]]); expect([0, 1, 2, 3, 4, 5].filter(a => whyNotAt(s, a))).toEqual([2, 5]); apply(s, 0, { type: "PLAY", card: "S1", at: 0, up: false }); expect([0, 1, 2, 3, 4, 5].filter(a => whyNotAt(s, a))).toEqual([0, 3]); });
  it("沙影雀：走几格、多走一格、越过指针就断", () => {
    expect(birdPath(4, 3, 0)).toEqual({ path: [5, 0, 1], cross: true }); expect(birdPath(1, -1, 0).cross).toBe(false); expect(birdPath(0, -1, 0).cross).toBe(true);
    const s = table("M-1", [["S1", "S3", "S5"], ["S2", "S4"]]); apply(s, 0, { type: "PLAY", card: "S1", at: 0, up: false }); expect(s.bird).toBe(2); apply(s, 1, { type: "PLAY", card: "S2", at: 2, up: false }); expect(s.bird).toBe(3); s.bird = 5; apply(s, 0, { type: "PLAY", card: "S3", at: 1, up: false }); expect(s.result).toMatchObject({ pass: false, early: true });
  });
  it("托付：交给左手边的人放，点数不让他知道", () => { const s = table("1-1", [["S1", "S3"], ["S2"]], { tokens: ["pass"] }); expect(() => apply(s, 0, { type: "PLAY", card: "S1", at: 0, up: false })).toThrow("左手边"); apply(s, 0, { type: "GIVE", card: "S1", up: false }); expect(waiting(s)).toEqual([1]); expect(viewFor(s, 1).held).toMatchObject({ suit: "S", v: null }); expect(viewFor(s, 0).held!.v).toBe(1); expect(() => apply(s, 0, { type: "DROP", at: 0 })).toThrow(); apply(s, 1, { type: "DROP", at: 3 }); expect(s.placed[0]).toMatchObject({ by: 0, at: 3 }); expect(s.turn).toBe(1); });
  it("活动指针翻开后换个起点能过也算；昼夜标记不行", () => {
    const run = (tokens: TokenId[]) => { const s = table("9-2", [[], []], { tokens }), all = ["S3 M2", "M4 S5", "S7 M5", "S8 M8", "M9 M12", "S2"].flatMap((p, at) => p.split(" ").map(card => ({ card, at }))); s.hands = [all.map(x => x.card), []]; s.pointer = 0; for (const x of all) apply(s, 0, { type: "PLAY", ...x, up: false }); return s; };
    const s = run([]); expect(s.result).toMatchObject({ pass: true, start: 5, from: 0 }); expect(s.pointer).toBe(5); const b = setup(2, "9-2", ["bird"], 0, rng(1)); expect(b.bird).toBe(b.pointer);
  });
  it("提醒只用自己看得到的：多一张、超过 24、放错第几张", () => { const s = table("1-4", [["S12", "S1"], ["M12"], ["M1"]]); apply(s, 0, { type: "PLAY", card: "S12", at: 5, up: true }); expect(doomed(viewFor(s, 1), "M12", 5)).toEqual([]); apply(s, 1, { type: "PLAY", card: "M12", at: 5, up: false }); expect(doomed(viewFor(s, 2), "M1", 5)).toEqual([]); apply(s, 2, { type: "PLAY", card: "M1", at: 3, up: false }); expect(doomed(viewFor(s, 0), "S1", 5)).toEqual([]); const q = table("1-3", [["S1", "S2"], ["S3"]]); expect(doomed(viewFor(q, 0), "S1", 0).length).toBeGreaterThan(0); expect(doomed(viewFor(q, 0), "S1", 2)).toEqual([]); });
  it("乱来的请求都被拒", () => { const s = table("1-1", [["S1"], ["S2"]]); for (const m of [{ type: "PLAY", card: "S9", at: 0, up: false }, { type: "PLAY", card: "S1", at: 6, up: false }, { type: "PLAY", card: "S1", at: "0", up: false }, { type: "DROP", at: 0 }, { type: "GIVE", card: "S1", up: false }, { type: "LOOK" }, { type: "X" }]) expect(() => apply(s, 0, m as Move)).toThrow(); });
});
describe("电脑和进度", () => {
  it("四十四面钟，2 到 4 个电脑都能打到底，不卡、不犯规", () => { const r = rng(21); for (const c of CLOCKS) { const n = 2 + r(3), s = setup(n, c.id, [], r(4), r); for (let i = 0; s.step !== "over"; i++) { expect(i, c.id).toBeLessThan(60); const w = waiting(s)[0]; apply(s, w, botMove(viewFor(s, w), w, r, 3, 60)!.move); } expect(s.result!.checks.length).toBeGreaterThan(1); } });
  it("每枚标记单独和叠在一起也都能打到底", () => { const r = rng(5); for (const t of [...TOKEN_IDS.map(x => [x]), ["pass", "sun", "wrap", "axis", "bird", "span", "blind"] as TokenId[]]) for (const id of ["1-1", "3-4", "7-4", "9-2", "10-2", "M-1"]) { const s = setup(3, id, t, 0, r); expect(s.tokens.every(x => tokenFits(x, CLOCK[id]))).toBe(true); for (let i = 0; s.step !== "over"; i++) { expect(i, id + t).toBeLessThan(90); const w = waiting(s)[0]; apply(s, w, botMove(viewFor(s, w), w, r, 3, 60)!.move); } } });
  it("解锁：打过一关就开下一关；幻影在第一章以后；标记要全打过", () => {
    const b = emptyBook(); expect(unlocked(b, false, "1-2")).toBe(false); expect(unlocked(b, true, "10-4")).toBe(true); b.tried["1-1"] = 1; expect(unlocked(b, false, "1-2")).toBe(true); expect(frontier(b)).toBe("1-1"); b.done["1-1"] = { n: 2, tokens: [] }; expect(frontier(b)).toBe("1-2"); expect(unlocked(b, false, "M-1")).toBe(false); b.tried["1-4"] = 1; expect(unlocked(b, false, "M-1")).toBe(true); expect(nextClock("10-4")).toBeNull(); expect(nextClock("M-4")).toBeNull(); expect(nextClock("1-4")).toBe("2-1");
    expect(tokenOpen(b, false, "span")).toBe(false); for (const x of BASE) b.tried[x] = 1; expect(tokenOpen(b, false, "span")).toBe(true); expect(tokenOpen(b, false, "bird")).toBe(false);
  });
  it("带进来的进度只留认得的，两份合起来取多的", () => { const x = cleanBook({ tried: { "1-1": 3, "9-9": 1, "1-2": -1 }, done: { "2-1": { n: 3, tokens: ["span", "hack"] }, "2-2": { n: 9, tokens: [] } } }, TOKEN_IDS); expect(x).toEqual({ tried: { "1-1": 3, "2-1": 1 }, done: { "2-1": { n: 3, tokens: ["span"] } } }); expect(mergeBook(x, { tried: { "1-1": 5 }, done: {} }).tried["1-1"]).toBe(5); expect(cleanBook("x", TOKEN_IDS)).toEqual(emptyBook()); });
});
