import { describe, expect, it } from "vitest";
import { ALT, BLACK, SCENARIOS, TOKEN, WIND, alarmSet, apply, blue, danger, noGear, options, orange, perksFor, reach, scenario, setup, spotsOf, stops, waiting, why, windNow, type Kind, type Move, type Perk, type Seat, type State } from "../src/engine.ts";
import { decide, PERK_ORDER } from "../src/bot.ts";
import { think } from "../src/think.ts";
import { framesFor, viewFor } from "../src/view.ts";

const rng = (seed: number) => (n: number) => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n); };
const R = rng(3), zero = () => 0;
/** 摆一个局面：两人手里的骰子写成一串数字 */
const make = (id = "YUL-green", hands = ["1234", "1234"], more: Partial<State> = {}, perks?: Perk[]) => {
  const S = scenario(id), s = setup({ id, perks: perks ?? PERK_ORDER.filter(p => perksFor(S).includes(p)).slice(0, S.pick) }, rng(5)); s.step = "turn"; s.planes = s.planes.map(() => 0); s.hands = hands.map((h, p) => [...h].map((v, i) => ({ id: p * 4 + i, v: Number(v) }))) as State["hands"]; s.aside = [0, 0]; Object.assign(s, more); return s;
};
/** 不管轮到谁，直接放一颗 */
const put = (s: State, p: Seat, at: string, v: number, r = R, from = v) => { s.turn = p; const id = s.hands[p].find(d => d.v === from)?.id ?? (() => { s.hands[p].push({ id: 50 + p * 10 + s.hands[p].length, v: from }); return s.hands[p].at(-1)!.id; })(); return apply(s, p, { type: "PLACE", die: id, at, v }, r); };
const engines = (s: State, a: number, b: number) => { put(s, 0, "engine0", a); return put(s, 1, "engine1", b); };

describe("天合小队：59 条航线", () => {
  it("数量、编号、能力张数都对，每条都能开局", () => {
    expect(SCENARIOS.length).toBe(59); expect(new Set(SCENARIOS.map(s => s.id)).size).toBe(59); expect(SCENARIOS.filter(s => s.box === "base").length).toBe(21);
    for (const S of SCENARIOS) { const s = make(S.id); expect(s.start).toBe(S.feet === 5000 ? 1 : 0); expect(perksFor(S).length).toBeGreaterThanOrEqual(S.pick); expect(S.track.length).toBeGreaterThanOrEqual(5); for (const c of S.track) if (c[2]) expect(c[2].every(a => Math.abs(a) <= 2)).toBe(true); }
  });
  it("蒙特利尔：开局飞机照航线摆，6000 有一枚重掷标记，机长先手", () => { const s = setup({ id: "YUL-green" }, R); expect(s.planes).toEqual([0, 0, 1, 2, 1, 3, 2]); expect([s.rerolls, s.turn, s.step]).toEqual([1, 0, "talk"]); });
  it("羽田红用修正后的版本：燃油加实习生，机场只有 1 架；重飞布拉格不重复加飞机", () => { const S = scenario("HND-red"); expect(S.mods).toEqual(["kerosene", "intern"]); expect(S.pick).toBe(1); expect(S.track.at(-1)![0]).toBe(1); expect(setup({ id: "PRG-red-rtp", perks: ["antic"] }, zero).planes.length).toBe(8); });
  it("从 5000 起步：跳过 6000 和那枚重掷标记，副机长先手", () => { const s = setup({ id: "SXM-red-turb" }, R); expect([s.alt, s.rerolls, s.turn]).toEqual([1, 0, 1]); });
});
describe("轴线、引擎和航线", () => {
  it("点数相同不动，差几点就往大的那边偏几格，到 3 马上失败", () => {
    const s = make("YUL-green", ["3", "3"], { axis: 1 }); put(s, 0, "axis0", 3); expect(s.axis).toBe(1); put(s, 1, "axis1", 3); expect(s.axis).toBe(1);
    const t = make("YUL-green", ["2222", "4444"], { axis: 1 }); put(t, 0, "axis0", 2); put(t, 1, "axis1", 4); expect(t.result?.why).toBe("spin");
  });
  it.each([[2, 2, 0], [2, 3, 1], [4, 4, 1], [4, 5, 2]])("起始仪表上引擎 %i+%i 前进 %i 格", (a, b, n) => { const s = make(); s.hands = [[{ id: 0, v: a }, { id: 1, v: 1 }], [{ id: 4, v: b }, { id: 5, v: 1 }]]; engines(s, a, b); expect(s.pos).toBe(n); });
  it("起落架推蓝针，襟翼推橙针；绿灯的格子还能放，只是没用", () => {
    const s = make("YUL-green", ["1111", "1245"]); put(s, 0, "gear0", 1); expect(blue(s)).toBe(5); put(s, 1, "flap0", 1); put(s, 1, "flap1", 2); put(s, 1, "flap2", 4); put(s, 1, "flap3", 5); expect(orange(s)).toBe(12);
    s.spots = {}; expect(why(s, 0, "gear0", 2, "die")).toBeNull(); const u = make("YUL-green", ["1111", "1111"], { gear: [true, false, false] }); expect(put(u, 0, "gear0", 1).some(e => e.t === "idle")).toBe(true); expect(blue(u)).toBe(5);
  });
  it("襟翼、刹车要按顺序；起落架不用", () => { const s = make(); expect(why(s, 1, "flap1", 2, "die")).toMatch("依次"); expect(why(s, 0, "brake1", 4, "die")).toMatch("依次"); expect(why(s, 0, "gear2", 5, "die")).toBeNull(); expect(why(s, 0, "gear2", 4, "die")).toMatch("5 或 6"); expect(why(s, 1, "gear2", 5, "die")).toMatch("机长"); });
  it("离开有飞机的格才会撞；飞两格时中间那格也查", () => {
    const s = make("YUL-green", ["5555", "5555"], { planes: [0, 1, 0, 0, 0, 0, 0] }); engines(s, 5, 5); expect([s.pos, s.result?.why]).toEqual([1, "crash"]);
    const t = make("YUL-green", ["1111", "1111"], { planes: [1, 0, 0, 0, 0, 0, 0] }); engines(t, 1, 1); expect(t.result).toBeNull();
    const u = make("YUL-green", ["3333", "3333"], { planes: [0, 1, 0, 0, 0, 0, 0] }); engines(u, 3, 3); expect([u.pos, u.result]).toEqual([1, null]);
  });
  it("转弯：每离开一格都要合姿态，不动不查", () => {
    const s = make("HND-green", ["5555", "5555"], { pos: 3, axis: 1 }); engines(s, 5, 5); expect([s.pos, s.result?.why]).toEqual([4, "turn"]);
    const t = make("HND-green", ["1111", "1111"], { pos: 4, axis: 1 }); engines(t, 1, 1); expect(t.result).toBeNull();
  });
  it("到了机场还往前飞就飞过头", () => { const s = make("YUL-green", ["3333", "3333"], { pos: 6, alt: 4 }); engines(s, 3, 3); expect(s.result?.why).toBe("overshoot"); });
  it("无线电从眼前这格数起，一次只请走一架，空格也能放", () => { const s = make("YUL-green", ["1256", "2222"], { planes: [2, 0, 0, 0, 0, 0, 1] }); put(s, 0, "radio0", 1); expect(s.planes[0]).toBe(1); put(s, 1, "radio1", 2); expect(s.planes[0]).toBe(1); expect(why(s, 1, "radio0", 2, "die")).not.toBeNull(); });
  it("交通骰：从眼前这格数，超出航线放机场，飞机用完就不放", () => {
    const s = make("LHR-green", ["1", "1"], { alt: 1, pos: 4 }); s.spots = { axis0: { v: 1, seat: 0, kind: "die" }, axis1: { v: 1, seat: 1, kind: "die" }, engine0: { v: 1, seat: 0, kind: "die" } }; s.hands = [[], [{ id: 4, v: 1 }]]; put(s, 1, "engine1", 1, () => 5); expect(s.planes[5]).toBe(1); expect(s.alt).toBe(2);
    const t = make("LHR-green", ["1", "1"], { alt: 1, pos: 4, planes: [0, 0, 0, 0, 6, 6] }); t.spots = { axis0: { v: 1, seat: 0, kind: "die" }, axis1: { v: 1, seat: 1, kind: "die" }, engine0: { v: 1, seat: 0, kind: "die" } }; t.hands = [[], [{ id: 4, v: 1 }]]; put(t, 1, "engine1", 1, () => 5); expect(t.planes.reduce((a, b) => a + b)).toBe(12);
  });
});
describe("咖啡、重掷和降落", () => {
  it("咖啡一杯调一点，不能从 1 绕到 6，最多存三杯", () => {
    const s = make("YUL-green", ["1355", "1234"], { coffee: 2 }); expect(reach(s, { v: 3, kind: "die" })).toEqual([1, 2, 3, 4, 5]); expect(reach(s, { v: 1, kind: "die" })).toEqual([1, 2, 3]); put(s, 0, "gear2", 5, R, 3); expect(s.coffee).toBe(0); expect(() => put(s, 0, "gear1", 3, R, 5)).toThrow("咖啡不够");
    const t = make("YUL-green", ["1234", "1234"], { coffee: 3 }); put(t, 0, "focus0", 1); expect(t.coffee).toBe(3);
  });
  it("重掷：两个人各自挑，选好才换点数", () => { const s = make("YUL-green", ["1111", "2222"]); apply(s, 1, { type: "REROLL" }, R); expect(waiting(s)).toEqual([0, 1]); apply(s, 1, { type: "PICK", dice: [] }, R); expect(s.hands[1].map(d => d.v)).toEqual([2, 2, 2, 2]); apply(s, 0, { type: "PICK", dice: [0, 1] }, () => 5); expect(s.hands[0].map(d => d.v)).toEqual([6, 6, 1, 1]); expect([s.step, s.rerolls]).toEqual(["turn", 0]); expect(() => apply(s, 0, { type: "REROLL" }, R)).toThrow(); });
  const last = (more: Partial<State>, a: number, b: number, id = "YUL-green") => { const s = make(id, [`${a}`, `${b}`], { alt: 6, pos: scenario(id).track.length - 1, gear: [true, true, true], flaps: [true, true, true, true], brake: 2, ...more }); s.spots = { axis0: { v: 1, seat: 0, kind: "die" }, axis1: { v: 1, seat: 1, kind: "die" }, ...more.spots }; engines(s, a, b); return s; };
  it("最后一轮：速度不超过刹车就安全落地", () => { expect(last({}, 2, 2).result?.win).toBe(true); expect(last({}, 2, 3).result?.why).toBe("speed"); expect(last({ brake: 0 }, 1, 1).result?.why).toBe("speed"); expect(last({ brake: 3 }, 3, 3).result?.win).toBe(true); });
  it("速度在第二颗引擎骰落下时就定了，后来再放刹车救不回来", () => { const s = make("YUL-green", ["26", "3"], { alt: 6, pos: 6, brake: 2, gear: [true, true, true], flaps: [true, true, true, true] }); engines(s, 2, 3); expect(s.result?.why).toBe("speed"); });
  it("其他条件缺一样就算没落好，写清楚缺什么", () => { const s = last({ axis: 1, gear: [true, true, false], planes: [0, 0, 0, 0, 0, 0, 1] }, 1, 1); expect(s.result).toMatchObject({ win: false, why: "landing" }); expect(s.result!.checks!.filter(c => !c.ok).map(c => c.k)).toEqual(["clear", "switches", "level"]); });
  it("高度到底还没到机场就坠毁；必放的位置空着也输", () => {
    const s = make("YUL-green", ["1", "1"], { alt: 5, pos: 3 }); s.spots = { axis0: { v: 1, seat: 0, kind: "die" }, axis1: { v: 1, seat: 1, kind: "die" } }; engines(s, 1, 1); expect(s.result?.why).toBe("short");
    const t = make("YUL-green", ["1", ""]); put(t, 0, "focus0", 1); expect(t.result).toMatchObject({ why: "empty", miss: ["axis0", "engine0", "axis1", "engine1"] });
  });
});
describe("各种变化", () => {
  const filled = (...l: string[]) => Object.fromEntries(l.map(k => [k, { v: 1, seat: Number(k.slice(-1)) as Seat, kind: "die" as Kind }]));
  it("燃油：放几点减几点，不放减 6，刚好到 0 还能飞，再少就输", () => {
    const s = make("OSL-green", ["6", ""], { fuel: 7, spots: filled("axis0", "axis1", "engine0", "engine1") }); put(s, 0, "focus0", 6); expect(s.fuel).toBe(1);
    const t = make("OSL-green", ["61", "11"], { fuel: 6 }); put(t, 0, "fuel", 6); expect([t.fuel, t.result]).toEqual([0, null]); const u = make("OSL-green", ["61", "11"], { fuel: 5 }); put(u, 0, "fuel", 6); expect(u.result?.why).toBe("fuel");
  });
  it("漏油：两颗引擎骰差几点再加 1，没有燃油格也不再减 6", () => { const s = make("ATL-yellow", ["2", "5"], { spots: filled("axis0", "axis1") }); expect(spotsOf("ATL-yellow").some(x => x.id === "fuel")).toBe(false); engines(s, 2, 5); expect(s.fuel).toBe(16); });
  it("风：轴线结算后照偏的格数转，没动也转；算速度用当时的风", () => {
    const s = make("GIG-yellow", ["3344", "3334"], { axis: 1 }); expect(windNow(s)).toBe(3); put(s, 0, "engine0", 4); put(s, 1, "engine1", 3); expect(s.speed).toMatchObject({ sum: 10, go: 2 }); put(s, 0, "axis0", 3); put(s, 1, "axis1", 3); expect(s.wind).toBe(1); s.axis = 0;
    const t = make("GIG-yellow", ["3344", "3334"], { axis: -2 }); put(t, 0, "axis0", 3); put(t, 1, "axis1", 3); expect(t.wind).toBe(18); expect(WIND[18]).toBe(2); const n = make("NZIR-red-promo"); expect(windNow(n)).toBe(-3);
  });
  it("冰面刹车：同一轮上下两颗同点才往前，剩半对不留到下一轮", () => {
    const s = make("KEF-yellow", ["2223", "2333"]); put(s, 0, "iceA0", 2); expect(s.brake).toBe(0); expect(why(s, 0, "iceA1", 3, "die")).toMatch("依次"); put(s, 1, "iceB0", 2); expect([s.brake, stops(s)]).toEqual([1, 2]); put(s, 0, "iceA1", 3); put(s, 1, "iceB1", 3); expect(stops(s)).toBe(3); expect(why(s, 1, "iceA2", 4, "die")).toMatch("机长"); expect(why(s, 0, "iceB2", 4, "die")).toBeNull();
    const t = make("KEF-yellow", ["2", ""], { spots: filled("axis0", "axis1", "engine0", "engine1") }); put(t, 0, "iceA0", 2); expect([t.brake, t.spots, t.alt]).toEqual([0, {}, 1]);
  });
  it("实习生：用不同点数换离自己最近的标记，标记不能调点、不能放专注", () => {
    const s = make("ATL-green", ["4566", "1234"], { interns: [4, 2, 3, 5, 6, 1], coffee: 3 }); expect(why(s, 0, "train0", 4, "die")).toMatch("不是 4"); put(s, 0, "train0", 5); expect(s.step).toBe("token"); expect(s.token?.v).toBe(4); expect(waiting(s)).toEqual([0]); expect(why(s, 0, "focus0", 4, "token")).not.toBeNull();
    expect(() => apply(s, 0, { type: "PLACE", die: TOKEN, at: "gear2", v: 5 }, R)).toThrow("咖啡"); apply(s, 0, { type: "PLACE", die: TOKEN, at: "gear1" }, R); expect(s.gear[1]).toBe(true); expect(s.turn).toBe(1); expect(why(s, 1, "train1", 1, "die")).toMatch("不是 1"); expect(why(s, 1, "train1", 2, "die")).toBeNull();
  });
  it("限时：到点没放的骰子作废，必放位置空着就输，填好了照常进下一轮", () => {
    const S = "PBH-red", s = make(S, ["1111", "1111"], { spots: filled("axis0") }); expect(s.cfg.seconds).toBe(60); apply(s, 0, { type: "TIMEOUT" }, R); expect(s.result?.why).toBe("empty"); const t = make(S, ["11", "11"], { spots: filled("axis0", "axis1", "engine0", "engine1") }); apply(t, 0, { type: "TIMEOUT" }, R); expect([t.alt, t.fuel]).toEqual([1, 14]);
  });
  it("警报：对应位置放了没用，用对的颜色和点数解除；存着的咖啡照样能用", () => {
    const s = make("SYD-green-turb", ["1444", "4123"], { alarms: [{ n: 4, s: "on" }, { n: 1, s: "on" }, { n: 2, s: "down" }], coffee: 1 }); put(s, 1, "flap0", 1); expect(s.flaps[0]).toBe(false); put(s, 0, "focus0", 4); expect(s.coffee).toBe(1); expect(why(s, 1, "alarm4", 4, "die")).toMatch("机长"); put(s, 0, "alarm4", 4); expect(s.alarms[0].s).toBe("out"); expect(s.spots.alarm4).toBeUndefined(); expect(why(s, 1, "alarm2", 2, "die")).toMatch("没有响"); expect(why(s, 1, "alarm1", 1, "die")).toBeNull();
    expect(alarmSet("WAW-yellow-turb")).toEqual([1, 4, 6]);
  });
  it("警报翻完了就不再响；停在同一格下一轮还会响", () => { const s = make("SYD-red-turb", ["1", ""], { alarms: [{ n: 4, s: "out" }, { n: 1, s: "down" }], spots: filled("axis0", "axis1", "engine0", "engine1") }); put(s, 0, "gear0", 1); expect(s.alarms.map(a => a.s)).toEqual(["out", "on"]); });
  it("静默：看轮末停在哪一格", () => { const s = make("KBP-yellow-turb", ["1", ""], { pos: 5, spots: filled("axis0", "axis1", "engine0", "engine1") }); put(s, 0, "gear0", 1); expect(s.step).not.toBe("talk"); expect(s.quiet).toBe(true); s.pos = 3; s.hands = [[{ id: 0, v: 1 }], []]; s.step = "turn"; s.spots = filled("axis0", "axis1", "engine0", "engine1"); s.planes = s.planes.map(() => 0); put(s, 0, "gear0", 1); expect(s.step).toBe("talk"); });
  it("低能见度：开头只掷 2 颗，前两次放完各补 1 颗；颠簸：放完重掷自己剩下的", () => {
    const s = make("PEK-green-turb", ["1", ""], { alt: 1, spots: filled("axis0", "axis1", "engine0", "engine1") }); put(s, 0, "gear0", 1); expect(s.alt).toBe(2); apply(s, 0, { type: "READY" }, R); apply(s, 1, { type: "READY" }, R); if (s.step === "antic") apply(s, s.turn, { type: "ANTIC", die: null }, R); expect(s.hands.map(h => h.length)).toEqual([2, 2]); const keep = s.hands[0][1].v; apply(s, 0, { type: "PLACE", die: s.hands[0][0].id, at: "axis0" }, R); expect([s.hands[0].length, s.aside[0], s.hands[0][0].v]).toEqual([2, 1, keep]);
    const t = make("CPT-green-turb", ["1234", "1234"], { alt: 1 }); put(t, 1, "axis1", 1, () => 5); expect(t.hands[1].map(d => d.v)).toEqual([6, 6, 6]); expect(t.hands[0].map(d => d.v)).toEqual([1, 2, 3, 4]);
  });
  it("亚速尔：没有引擎，掷 4 用 3，轮末自己往前滑一格", () => { const s = make("TER-yellow-turb", ["11", "1"], { spots: filled("axis0", "axis1"), axis: -1 }); expect(why(s, 0, "engine0", 1, "die")).not.toBeNull(); s.hands = [[{ id: 0, v: 1 }, { id: 1, v: 1 }], [{ id: 4, v: 1 }]]; put(s, 0, "focus0", 1); expect(s.result ? s.result.why : s.pos).toBe(1); });
  it("湍流版华沙：没有起落架格，也不用管它", () => { const s = make("WAW-yellow-turb"); expect(noGear(s)).toBe(true); expect(spotsOf(s.cfg.id).some(x => x.id.startsWith("gear"))).toBe(false); expect(blue(s)).toBe(4); });
  it("高度轨 D 在着陆格也是低能见度", () => { expect(ALT.D.fog).toEqual([3, 4, 6]); expect(ALT.redBlack.roll).toEqual([0]); });
});
describe("能力", () => {
  const P = "PRG-green";
  it("掌控、精通：点数相同才给，存满了不再给", () => { const s = make(P, ["3344", "3344"], {}, ["control", "master"]); put(s, 0, "axis0", 3); put(s, 1, "axis1", 3); expect(s.coffee).toBe(1); const r = s.rerolls; engines(s, 4, 4); expect(s.rerolls).toBe(r + 1); const t = make(P, ["3344", "3344"], { coffee: 3, rerolls: 3 }, ["control", "master"]); put(t, 0, "axis0", 3); put(t, 1, "axis1", 3); engines(t, 4, 4); expect([t.coffee, t.rerolls]).toEqual([3, 3]); });
  it("同步：两边都有骰子就掷黑骰，副机长放任意颜色，放完轮到原来的下一位", () => {
    const s = make(P, ["1234", "1234"], { coffee: 2 }, ["sync", "team"]); put(s, 1, "flap0", 1); put(s, 0, "gear0", 1, () => 3); expect([s.step, s.black]).toEqual(["black", 4]); expect(waiting(s)).toEqual([1]); expect(reach(s, { v: 4, kind: "black" })).toEqual([2, 3, 4, 5]); expect(() => apply(s, 1, { type: "PLACE", die: BLACK, at: "engine0", v: 6 }, R)).toThrow(); apply(s, 1, { type: "PLACE", die: BLACK, at: "gear1", v: 3 }, R); expect([s.gear[1], s.coffee, s.turn, s.step]).toEqual([true, 1, 1, "turn"]); put(s, 0, "gear2", 5); expect(s.step).toBe("turn");
  });
  it("同步黑骰能参加重掷", () => { const s = make(P, ["1234", "1234"], {}, ["sync", "team"]); put(s, 1, "flap0", 1); put(s, 0, "gear0", 1, () => 0); apply(s, 1, { type: "REROLL" }, R); apply(s, 0, { type: "PICK", dice: [] }, R); apply(s, 1, { type: "PICK", dice: [BLACK] }, () => 5); expect([s.step, s.black]).toEqual(["black", 5]); });
  it("协作：两人各出一颗换点数，每轮一次；应变：整局每人一次", () => {
    const s = make(P, ["1234", "5666"], {}, ["team", "adapt"]); apply(s, 0, { type: "SWAP", die: 0 }, R); expect(viewFor(s, 1).ask!.pick[0]).toBe(-1); apply(s, 1, { type: "SWAP", die: 4 }, R); expect([s.hands[0][0].v, s.hands[1][0].v]).toEqual([5, 1]); expect(() => apply(s, 0, { type: "SWAP", die: 0 }, R)).toThrow("一次"); apply(s, 1, { type: "FLIP", die: 5 }, R); expect(s.hands[1][1].v).toBe(1); expect(() => apply(s, 1, { type: "FLIP", die: 5 }, R)).toThrow("一次");
  });
  it("预判：先手放第一颗前可以重掷一颗", () => { const s = setup({ id: P, perks: ["antic", "control"] }, R); apply(s, 0, { type: "READY" }, R); apply(s, 1, { type: "READY" }, R); expect(s.step).toBe("antic"); expect(() => apply(s, 1, { type: "ANTIC", die: null }, R)).toThrow(); apply(s, 0, { type: "ANTIC", die: 0 }, () => 5); expect([s.hands[0][0].v, s.step]).toEqual([6, "turn"]); });
  it("亚速尔不给精通，湍流版华沙不给同步", () => { expect(perksFor(scenario("TER-yellow-turb"))).not.toContain("master"); expect(perksFor(scenario("WAW-red-turb"))).not.toContain("sync"); expect(() => setup({ id: "PRG-green", perks: ["antic"] }, R)).toThrow("2 张"); });
  it("训练实习生时，标记放完才算天气，只算一次", () => { const s = make("SXM-yellow-turb", ["4566", "1234"], { alt: 2, interns: [1, 2, 3, 4, 5, 6] }); const ev = put(s, 0, "train0", 5, () => 5); expect(ev.some(e => e.t === "bump")).toBe(false); expect(apply(s, 0, { type: "PLACE", die: TOKEN, at: "axis0" }, () => 5).filter(e => e.t === "bump").length).toBe(1); });
});
describe("提醒和保密", () => {
  it("放下去马上会输、剩下的骰子不够填必放位置，都先提醒", () => {
    const s = make("YUL-green", ["2222", "6666"], { axis: 1 }); put(s, 0, "axis0", 2); expect(danger(s, 1, { type: "PLACE", die: 4, at: "axis1", v: 6 })).toBe("spin"); expect(danger(s, 1, { type: "PLACE", die: 4, at: "engine1", v: 6 })).toBeNull(); const t = make("YUL-green", ["12", "1234"]); expect(danger(t, 0, { type: "PLACE", die: 0, at: "gear0", v: 1 })).toBe("empty"); expect(danger(t, 0, { type: "PLACE", die: 0, at: "axis0", v: 1 })).toBeNull();
  });
  it("同伴的点数、没翻的警报、换骰子选了哪颗，都不发出去", () => { const s = make("SYD-green-turb", ["1234", "5666"]); const v = viewFor(s, 0); expect(v.hands[1].map(d => d.v)).toEqual([0, 0, 0, 0]); expect(v.hands[0].map(d => d.v)).toEqual([1, 2, 3, 4]); for (const a of v.alarms) if (a.s === "down") expect(a.n).toBe(0); expect(viewFor(s, -1).hands.flat().every(d => d.v === 0)).toBe(true); });
});
describe("电脑同伴把 59 条航线都打完", () => {
  it.each(SCENARIOS.map(s => [s.id]))("%s", id => {
    const S = scenario(id); for (let g = 0; g < 3; g++) {
      const r = rng(g * 31 + 7), s = setup({ id, perks: PERK_ORDER.filter(p => perksFor(S).includes(p)).slice(g % 2 ? 0 : -S.pick || 99, g % 2 ? S.pick : undefined).slice(0, S.pick) }, r); let n = 0;
      while (s.step !== "over") {
        expect(++n).toBeLessThan(300); const p = waiting(s)[0], v = viewFor(s, p), m = decide(v, p) as Move, from = structuredClone(s); if (m.type === "PLACE") expect(options(s, p, m.die).some(o => o.at === m.at && o.v === (m.v ?? o.v))).toBe(true); const l: { e: never; s: State }[] = []; for (const e of apply(s, p, m, r)) l.push({ e: e as never, s: structuredClone(s) }); const f = framesFor(l, from, p); expect(JSON.stringify(f.flatMap(x => x.d.hands?.[1 - p] ?? []).filter(d => d.v)) === "[]" || (s.step as string) === "over").toBe(true);
        expect(s.coffee).toBeLessThanOrEqual(3); expect(s.rerolls).toBeLessThanOrEqual(3); expect(Math.min(...s.planes)).toBeGreaterThanOrEqual(0); expect(s.pos).toBeLessThan(S.track.length);
      } expect(s.result).toBeTruthy();
    }
  });
  it.each(SCENARIOS.map((S, i) => [S.id, i] as const))("会推演的电脑只看自己看得见的，也能把 %s 飞完", (id, i) => {
    const S = scenario(id), r = rng(77); for (let g = i % 2, k = 0; k < 1; k++) {
      const all = PERK_ORDER.filter(p => perksFor(S).includes(p)), s = setup({ id, perks: (g ? [...all].reverse() : all).slice(0, S.pick) }, r); let n = 0;
      while (s.step !== "over") { expect(++n).toBeLessThan(300); const p = waiting(s)[0]; apply(s, p, think(viewFor(s, p), p, 2, 4), r); } expect(s.result).toBeTruthy();
    }
  }, 20_000);
});
