import { describe, expect, it } from "vitest";
import { apply, cardId, DECK, face, limits, matched, next, parse, pass, popular, setup, SLOTS, taken, viewFor, waiting, worth, type State } from "../src/engine.ts";
import { botMove, choose } from "../src/bot.ts";
import { patterns, reasons } from "../src/pattern.ts";

const rng = (seed: number) => (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
const LINE = ["cat-yellow-2", "cat-blue-3", "bird-red-3", null, "bird-blue-4", "dog-yellow-4"].map(x => x === null ? null : parse(x));
const versus = (n: number, seed = 1) => setup(n, { mode: "versus", rounds: 5 }, rng(seed)), coop = (n: number, rounds = n, seed = 1, start = 0) => setup(n, { mode: "coop", rounds }, rng(seed), start);
/** 指定某一轮和题面，照资料包的样例交牌 */
const score = (round: number, answers: string[]) => { const s = versus(Math.max(3, answers.length)); s.round = round; s.line = LINE; answers.forEach((a, i) => { s.picks[i] = parse(a); }); return matched(s.picks, s.line).map(ok => ok ? worth(s) : 0); };

describe("动物礼仪师规则", () => {
  it("45 张各一张，编号来回不变", () => { const all = Array.from({ length: DECK }, (_, i) => i); expect(new Set(all.map(i => { const f = face(i); return `${f.animal}-${f.hat}-${f.num}`; })).size).toBe(45); all.forEach(i => { const f = face(i); expect(cardId(f.a, f.h, f.num)).toBe(i); }); });
  it("每轮五张加一个问号，问号六格都会出现；一局内题牌不重复", () => {
    const at = new Set<number>(); for (let k = 0; k < 200; k++) { const s = coop(4, 9, k + 1), seen: number[] = []; for (let r = 1; r <= 9; r++) { expect(s.line).toHaveLength(SLOTS); at.add(s.line.indexOf(null)); const five = s.line.filter(x => x !== null); expect(five).toHaveLength(5); seen.push(...five); pass(s, s.lead!, rng(k)); s.phase = "team"; s.pen = 0; pass(s, 0, rng(k)); next(s, rng(k)); } expect(new Set(seen).size).toBe(45); expect(s.phase).toBe("over"); } expect([...at].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it("资料包的六个对战样例", () => {
    expect(score(1, ["dog-red-2", "dog-red-2", "bird-yellow-4", "bird-yellow-4", "cat-blue-5"])).toEqual([1, 1, 1, 1, 0]);
    expect(score(5, ["dog-red-2", "dog-red-2", "dog-red-2", "bird-yellow-4"])).toEqual([2, 2, 2, 0]);
    expect(score(3, ["dog-red-2", "bird-yellow-4", "cat-blue-5"])).toEqual([0, 0, 0]);
    expect(score(4, Array(6).fill("dog-yellow-5"))).toEqual([2, 2, 2, 2, 2, 2]);
    expect(score(2, ["cat-yellow-2", "cat-yellow-2", "dog-red-2"])).toEqual([0, 0, 0]);
    expect(score(1, ["dog-red-2", "dog-red-1", "bird-yellow-4"])).toEqual([0, 0, 0]);
  });
  it("题面上已有的不能选，其余 40 张都能选；以前用过的可以选", () => { expect(Array.from({ length: DECK }, (_, i) => i).filter(c => !taken(LINE, c))).toHaveLength(40); const s = versus(3); expect(() => apply(s, 0, { type: "PICK", card: s.line.find(x => x !== null)! }, rng(1))).toThrow("已经挂在墙上"); const old = s.line.find(x => x !== null)!; for (const i of [0, 1, 2]) pass(s, i, rng(1)); for (const i of [0, 1, 2]) apply(s, i, { type: "NEXT" }, rng(1)); expect(s.round).toBe(2); apply(s, 0, { type: "PICK", card: old }, rng(1)); expect(s.picks[0]).toBe(old); });
  it("全部交齐才亮；亮之前能收回，别人只看得到交没交", () => { const s = versus(3), r = rng(3), c = choose(s.line, r); apply(s, 1, { type: "PICK", card: c }, r); const v = viewFor(s, 0); expect(v.picks[1]).toBeNull(); expect(v.done[1]).toBe(true); expect(JSON.stringify(v)).not.toContain("deck"); expect(viewFor(s, 1).picks[1]).toBe(c); apply(s, 1, { type: "UNDO" }, r); expect(waiting(s)).toEqual([0, 1, 2]); for (const i of [0, 1, 2]) apply(s, i, { type: "PICK", card: c }, r); expect(s.phase).toBe("show"); expect(viewFor(s, 0).picks).toEqual([c, c, c]); expect(s.score).toEqual([1, 1, 1]); expect(() => apply(s, 0, { type: "UNDO" }, r)).toThrow(); });
  it("五轮 1、1、1、2、2 分，满分 7；最高的都算赢", () => { const s = versus(6), r = rng(5); while (s.phase !== "over") { const c = choose(s.line, r); for (let i = 0; i < 6; i++) if (s.phase === "think") apply(s, i, { type: "PICK", card: c }, r); for (let i = 0; i < 6; i++) if (s.phase === "show") apply(s, i, { type: "NEXT" }, r); } expect(s.score).toEqual(Array(6).fill(7)); expect(s.winners).toHaveLength(6); expect(s.log).toHaveLength(5); });
  it("全程没人交，0 分并列，不卡住", () => { const s = versus(3), r = rng(2); for (let k = 0; k < 40 && s.phase !== "over"; k++) pass(s, waiting(s)[0], r); expect(s.phase).toBe("over"); expect(s.winners).toEqual([0, 1, 2]); });
  it("人数：各选各的 3–6，一起猜 2–6", () => { expect(() => versus(2)).toThrow("一起猜"); expect(() => versus(7)).toThrow(); expect(() => coop(1)).toThrow(); expect(limits("coop")).toEqual({ min: 2, max: 6 }); });
  it("一起猜：主答先选，别人看不到；只交一张，三样全对才算", () => {
    for (const [lead, team, hit] of [["dog-red-2", "dog-red-2", true], ["dog-red-2", "dog-red-1", false], ["bird-yellow-4", "dog-red-2", false]] as const) {
      const s = coop(3), r = rng(1); s.line = [...LINE]; expect(() => apply(s, 1, { type: "PICK", card: parse(team) }, r)).toThrow("主答"); apply(s, 0, { type: "PICK", card: parse(lead) }, r); expect(s.phase).toBe("team"); expect(viewFor(s, 1).picks).toEqual([null, null, null]); expect(() => apply(s, 0, { type: "IDEA", card: parse(team) }, r)).toThrow("不能提示"); expect(() => apply(s, 2, { type: "PICK", card: parse(team) }, r)).toThrow("拿笔");
      apply(s, 2, { type: "IDEA", card: parse(team) }, r); expect(viewFor(s, 0).ideas[2]).toBe(parse(team)); apply(s, 1, { type: "PEN", seat: 2 }, r); apply(s, 2, { type: "PICK", card: parse(team) }, r); expect(s.log[0].hit).toBe(hit); expect(s.score[0]).toBe(hit ? 1 : 0); for (const i of [0, 1, 2]) apply(s, i, { type: "NEXT" }, r); expect(s.lead).toBe(1); expect(s.phase).toBe("lead");
    }
  });
  it("一起猜：错一轮接着打，全对才算完美", () => { const go = (miss: boolean) => { const s = coop(2, 4), r = rng(8); while (s.phase !== "over") { const c = choose(s.line, r); if (s.phase === "lead") apply(s, s.lead!, { type: "PICK", card: c }, r); else if (s.phase === "team") { if (miss && s.round === 1) pass(s, s.pen!, r); else apply(s, s.pen!, { type: "PICK", card: s.picks[s.lead!]! }, r); } else for (const i of [0, 1]) if (s.phase === "show") apply(s, i, { type: "NEXT" }, r); } return s; }; expect(go(false).winners).toEqual([0, 1]); expect(go(true)).toMatchObject({ winners: [], score: [3, 3] }); });
  it("主答的人不在就换下一个；大家没交就用建议最多的", () => { const s = coop(4), r = rng(1), a = choose(s.line, rng(1)); pass(s, 0, r); expect(s.lead).toBe(1); apply(s, 1, { type: "PICK", card: a }, r); const other = Array.from({ length: 45 }, (_, i) => i).find(c => !taken(s.line, c) && c !== a)!; apply(s, 2, { type: "IDEA", card: other }, r); expect(popular(s)).toBe(other); apply(s, 3, { type: "IDEA", card: a }, r); apply(s, 0, { type: "IDEA", card: a }, r); pass(s, s.pen!, r); expect(s.team).toBe(a); expect(s.log[0].hit).toBe(true); });
  it("说理由：亮牌以后才能说，太长截断", () => { const s = versus(3), r = rng(1); expect(() => apply(s, 0, { type: "SAY", text: "因为" }, r)).toThrow(); for (const i of [0, 1, 2]) pass(s, i, r); apply(s, 0, { type: "SAY", text: "好".repeat(50) }, r); expect(s.says[0]).toHaveLength(24); expect(() => apply(s, 0, { type: "SAY", text: "  " }, r)).toThrow(); });
  it("看得出的规律：对照规则书的两个例子", () => { expect(reasons(LINE, parse("dog-red-2"))).toContain("每一样都是两两成对"); expect(patterns(LINE, parse("bird-yellow-4")).map(p => p.text)).toContain("每一样都是一、二、三"); });
  it("电脑打完各种人数，偶尔对得上", () => { let hits = 0, all = 0; const run = (s: State, seed: number) => { const r = rng(seed); for (let k = 0; k < 900 && s.phase !== "over"; k++) { let moved = false; for (let i = 0; i < s.n; i++) { const m = botMove(viewFor(s, i), i, r); if (m) { apply(s, i, m, r); moved = true; break; } } expect(moved).toBe(true); } expect(s.phase).toBe("over"); s.log.forEach(x => { all++; if (x.hit) hits++; }); }; for (let k = 1; k < 25; k++) { for (const n of [3, 4, 5, 6]) run(versus(n, k), k); for (const n of [2, 3, 6]) run(coop(n, n, k), k * 7); } expect(hits / all).toBeGreaterThan(.25); expect(hits / all).toBeLessThan(.95); });
});
