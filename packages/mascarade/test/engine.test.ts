import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CARDS, DEFAULT, ROLES, SETS, deck, problem, type Role, type Settings } from "../src/data.ts";
import { advance, setup, viewFor, type Move, type State } from "../src/engine.ts";
import { game, rng } from "./play.ts";

const zero = () => 0;
/** 摆一个正在第 5 回合的局面 */
function at(roles: Role[], coins: number[], turn = 0, court = 0): State {
  const n = coins.length, s = setup(DEFAULT, 4, zero, turn);
  return { ...s, n, roles: [...roles], masks: [...roles], who: coins.map((_, i) => i), coins: [...coins], court, bank: 200 - court - coins.reduce((a, b) => a + b, 0), phase: "act", turn, count: 4, ready: coins.map(() => true) };
}
const run = (s: State, p: number, m: Move | null) => advance(s, p, m, zero);
/** 自称，deny 里的人质疑，一直走到要选人或者换下一位 */
function claim(s: State, role: Role, deny: number[] = []) {
  const count = s.count; s = run(s, s.who[s.turn], { type: "CLAIM", role });
  while (["claim", "poll", "said", "reveal", "fx", "told", "fine", "show", "swap"].includes(s.phase) && s.count === count) s = s.phase === "poll" ? run(s, viewFor(s).waiting[0], { type: "SAY", deny: deny.includes(viewFor(s).claim!.asking!) }) : run(s, -1, null);
  return s;
}
const flow = (s: State) => { const c = s.count; while (["fx", "told", "fine", "show", "swap"].includes(s.phase) && s.count === c) s = run(s, -1, null); return s; };

describe("化妆舞会 2021 版", () => {
  const fixtures = JSON.parse(readFileSync("docs/mq/资料包/fixtures.json", "utf8")) as { id: string; mode: string; op: string; role?: Role; roles?: Role[]; coins: number[]; actor?: number; target?: number; correct?: boolean; hidden?: number; guess?: number; true_claimants?: number[]; challengers?: number[]; court?: number; expect: number[]; expect_court?: number; winner?: number[] }[];
  const role: Record<string, Role> = { top_up: "widow", collect_court: "judge", steal_richest: "trickster", quiz_identity: "guru", swap_wealth: "sorceress", steal_neighbors: "thief", patron: "patron", beggar: "beggar", peasant: "peasant", instant_win: "cheater", guess_coins: "gamer" };
  // 2014 版里和 2021 版一样的几条也拿来算
  for (const f of fixtures.filter(x => x.op !== "manual_integration" && (x.mode === "2021" || ["patron", "beggar", "guess_coins"].includes(x.op)))) it("资料包 " + f.id, () => {
    const r = f.role ?? role[f.op], me = f.actor ?? 0, base: Role[] = f.roles ?? (f.op === "peasant" ? ["peasant", "judge", "peasant", "king"] : f.coins.map((_, i) => i === me ? r : (["fool", "spy", "princess", "king", "empress", "widow"] as Role[]).filter(x => x !== r)[i]));
    let s = at(base, f.coins, me, f.court ?? 0); if (!s.roles.includes(r)) s.roles.push(r);
    s = claim(s, r, f.challengers ?? (f.true_claimants ?? []).filter(x => x !== me));
    if (s.phase === "pick") s = flow(run(s, me, { type: "PICK", at: [f.target!], ...(f.op === "guess_coins" ? { hide: f.hidden } : {}) }));
    if (s.phase === "guess") s = flow(run(s, f.target!, f.op === "guess_coins" ? { type: "GUESS", n: f.guess } : { type: "GUESS", role: f.correct ? s.masks[f.target!] : r }));
    expect(s.coins).toEqual(f.expect); if (f.expect_court !== undefined) expect(s.court).toBe(f.expect_court);
    if (f.winner) expect(s.over?.winners ?? []).toEqual(f.winner);
  });
  it("前四个回合只能换，第五个回合起才能看和自称", () => {
    let s = setup(DEFAULT, 5, rng(1), 2); for (let i = 0; i < 5; i++) s = run(s, i, { type: "READY" });
    for (let i = 0; i < 4; i++) { const p = (2 + i) % 5; expect(() => run(s, p, { type: "LOOK" })).toThrow(); expect(() => run(s, p, { type: "CLAIM", role: "king" })).toThrow(); s = run(run(s, p, { type: "SWAP", at: 5, real: true }), -1, null); }
    expect(run(s, 1, { type: "LOOK" }).phase).toBe("look");
  });
  it("上一回合亮过面具不能自称，可以看和换；再过一轮就恢复", () => {
    let s = claim(at(["king", "judge", "thief", "widow"], [6, 6, 6, 6]), "king", [1]);
    expect(s.turn).toBe(1); expect(() => run(s, 1, { type: "CLAIM", role: "king" })).toThrow();
    expect(run(s, 1, { type: "SWAP", at: 2, real: false }).phase).toBe("swap"); s = run(s, 1, { type: "LOOK" }); s = run(s, 1, { type: "DONE" });
    expect(s.barred).toEqual([]);
  });
  it("没人说对：都罚 1 枚，能力不发动", () => { const s = claim(at(["judge", "thief", "widow", "fool"], [6, 6, 6, 6]).roles.length ? { ...at(["judge", "thief", "widow", "fool"], [6, 6, 6, 6]), roles: ["judge", "thief", "widow", "fool", "king"] as Role[] } : null!, "king", [2]); expect(s.coins).toEqual([5, 6, 5, 6]); expect(s.court).toBe(2); });
  it("质疑者才是真的：由质疑者选人、用能力", () => {
    let s = claim(at(["king", "sorceress", "judge", "widow"], [9, 3, 6, 6]), "sorceress", [1]); expect(s.pick?.by).toBe(1);
    s = flow(run(s, 1, { type: "PICK", at: [0] })); expect(s.coins).toEqual([2, 9, 6, 6]); expect(s.court).toBe(1);
  });
  it("女巫可以不换；弄臣先拿钱再换别人两张；间谍看完再决定", () => {
    let s = claim(at(["sorceress", "king", "judge", "widow"], [6, 6, 6, 6]), "sorceress"); s = flow(run(s, 0, { type: "SKIP" })); expect([s.coins, s.turn]).toEqual([[6, 6, 6, 6], 1]);
    s = claim(at(["fool", "king", "judge", "widow"], [6, 6, 6, 6]), "fool"); expect(() => run(s, 0, { type: "PICK", at: [0, 1], real: true })).toThrow(); s = run(s, 0, { type: "PICK", at: [1, 3], real: true }); expect(s.phase).toBe("swap"); s = flow(s); expect(s.masks).toEqual(["fool", "widow", "judge", "king"]); expect([s.coins[0], s.turn]).toEqual([7, 1]);
    s = claim(at(["spy", "king", "judge", "widow"], [6, 6, 6, 6]), "spy"); s = run(s, 0, { type: "PICK", at: [2] }); expect(viewFor(s, 0).faces).toEqual(["spy", null, "judge", null]); expect(viewFor(s, 2).faces).toEqual([null, null, null, null]); s = flow(run(s, 0, { type: "PEEK", real: true })); expect(s.masks[0]).toBe("judge"); expect(s.turn).toBe(1);
  });
  it("公主：除了本人都看得到，本人下一回合不能自称", () => {
    let s = claim(at(["princess", "king", "judge", "widow"], [6, 6, 6, 6]), "princess"); s = run(s, 0, { type: "PICK", at: [1] });
    expect(viewFor(s, 2).faces[1]).toBe("king"); expect(viewFor(s).faces[1]).toBe("king"); expect(viewFor(s, 1).faces[1]).toBe(null); expect(JSON.stringify(viewFor(s, 1).fx) + JSON.stringify(viewFor(s, 1).log)).not.toContain('"king"'); s = flow(s); expect(() => run(s, 1, { type: "CLAIM", role: "king" })).toThrow();
  });
  it("操偶师：人换位，面具和钱留在原位，下一位按座位接着走", () => {
    let s = claim(at(["puppeteer", "king", "judge", "widow"], [6, 7, 8, 9]), "puppeteer"); s = flow(run(s, 0, { type: "PICK", at: [1, 3] }));
    expect([s.who, s.coins, s.masks, s.turn]).toEqual([[0, 3, 2, 1], [8, 6, 8, 8], ["puppeteer", "king", "judge", "widow"], 1]); expect(viewFor(s).waiting).toEqual([3]);
  });
  it("正好 13 枚立刻结束，后面的罚款不再收；用能力途中到 13 也算", () => {
    let s = claim(at(["king", "judge", "thief", "widow"], [11, 6, 6, 6]), "king", [2]); expect(s.over?.winners).toEqual([0]); expect(s.court).toBe(0);
    s = claim(at(["fool", "king", "judge", "widow"], [12, 6, 6, 6]), "fool"); expect(s.phase).toBe("over");
  });
  it("提前表态：轮到时自动用上，别人看不到", () => {
    let s = run(at(["king", "judge", "thief", "widow"], [6, 6, 6, 6]), 0, { type: "CLAIM", role: "king" }); const before = JSON.stringify(viewFor(s, 2));
    s = run(s, 3, { type: "PRE", deny: true }); expect(JSON.stringify(viewFor(s, 2))).toBe(before); expect(viewFor(s, 3).pre).toBe(true);
    s = run(run(s, -1, null), 1, { type: "SAY", deny: false }); s = run(run(s, -1, null), 2, { type: "SAY", deny: false }); s = run(s, -1, null); expect(s.claim?.said[3]).toBe(true); expect(() => run(s, 3, { type: "PRE", deny: null })).toThrow();
  });
  it("到时间：回合算假换左邻，表态算让过", () => { let s = run(at(["king", "judge", "thief", "widow"], [6, 6, 6, 6]), -1, null); expect([s.phase, s.masks]).toEqual(["swap", ["king", "judge", "thief", "widow"]]); s = run(run(at(["king", "judge", "thief", "widow"], [6, 6, 6, 6]), 0, { type: "CLAIM", role: "king" }), -1, null); expect(run(s, -1, null).claim?.said[1]).toBe(false); });
  it("官方配置都能开；自选的限制", () => {
    for (const n of Object.keys(SETS).map(Number)) for (const set of ["A", "B"] as const) { expect(deck({ ...DEFAULT, set }, n).length).toBe(Math.max(6, n)); expect(problem({ ...DEFAULT, set: "custom", custom: [...new Set(SETS[n][set])] }, n)).toBe(n === 8 && set === "A" ? "带星的面具至少要 3 张，现在 2 张" : ""); }
    const c = (custom: Role[], n: number) => problem({ ...DEFAULT, set: "custom", custom }, n);
    expect(c(["king", "empress", "widow", "thief", "cheater", "fool"], 4)).toContain("法官"); expect(c(["judge", "trickster", "sorceress", "thief", "cheater", "king"], 4)).toContain("带星"); expect(c(["judge", "spy", "king", "widow", "thief", "fool"], 4)).toContain("间谍"); expect(c(["judge", "king"], 4)).toContain("还差");
  });
  it("真换和假换：别人收到的一个字都不差", () => { const s = at(["king", "judge", "thief", "widow"], [6, 6, 6, 6]); for (const p of [-1, 0, 1, 2, 3]) expect(viewFor(run(s, 0, { type: "SWAP", at: 2, real: true }), p)).toEqual(viewFor(run(s, 0, { type: "SWAP", at: 2, real: false }), p)); });
  const secret = (s: State) => { for (let p = -1; p < s.n; p++) { const v = viewFor(s, p), pos = s.who.indexOf(p); v.faces.forEach((r, i) => { if (r === null) return; const ok = ["memo", "over"].includes(s.phase) || s.open.includes(i) || s.phase === "look" && i === pos && pos === s.turn || s.phase === "peek" && s.who[s.claim!.order.length ? (s.fx as { by: number }).by : 0] === p || s.phase === "show" && i === s.shown && i !== pos; if (!ok) throw Error("露出了面具 " + s.phase); }); if (JSON.stringify(v).includes("masks") || JSON.stringify(v).includes("hidden")) throw Error("多发了"); } };
  for (let n = 4; n <= 12; n++) for (const set of ["A", "B"] as const) it(`${n} 人 ${set}：100 局都打得完，钱和面具对得上，没有外泄`, () => { for (let i = 0; i < 100; i++) game({ ...DEFAULT, set }, n, i * 991 + n, i < 6 ? secret : undefined); }, 180_000);
  it("自选 500 局，每个角色都用到", () => {
    const rand = rng(5), used = new Set<Role>();
    for (let i = 0; i < 500; i++) { const n = 4 + i % 9; let s: Settings; do s = { ...DEFAULT, set: "custom", limit: i % 2 > 0, note: i % 3 > 0, custom: ROLES.filter(r => r === "judge" || rand() < .6) }; while (problem(s, n)); game(s, n, i, x => { if (x.fx?.k === "power" && x.fx.note !== "skip" && ["fx", "peek", "show"].includes(x.phase)) used.add(x.fx.role); if (x.phase === "guess") used.add(x.claim!.role); if (x.phase === "peek") used.add("spy"); }); }
    expect([...used].sort()).toEqual(ROLES.filter(r => CARDS[r]).sort());
  }, 180_000);
});
