import { describe, expect, it } from "vitest";
import { apply, blockAt, blockOwn, cutOf, fits, GEARS, leftAt, living, loners, mayRed, MISSIONS, mission, pairsFor, postable, RED, setup, solos, specials, usable, valOf, viewFor, waiting, wiresOf, YEL, type GearId, type Move, type State, type Wire } from "../src/engine.ts";
import { botMove, rank, safeMove } from "../src/bot.ts";
import { beatMs } from "../src/show.ts";

const rng = (a: number) => (n: number) => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n); };
const zero = () => 0;
/** 摆一个固定局面："1 1 5 r3.5 y2.1" 是一架；从队长 0 号开始，直接轮到他 */
function table(id: number, rows: string[][], more: Partial<State> = {}): State {
  const s = setup(rows.length, { mission: id, captain: 0 }, rng(7)); let k = 100; s.stands = []; s.captain = 0;
  rows.forEach((l, seat) => { s.players[seat].stands = l.map(t => s.stands.push({ seat, side: [], links: [], wires: t.split(" ").map((x): Wire => { const c = x[0] === "r" ? "r" : x[0] === "y" ? "y" : "b", cut = x.endsWith("!"), v = parseFloat(c === "b" ? x : x.slice(1)); return { id: k++, c, v, tags: [], ...(cut ? { cut: true as const } : {}), ...(x.endsWith("x") ? { x: true as const } : {}), ...(x.endsWith("f") ? { flip: true as const } : {}) }; }) }) - 1); });
  Object.assign(s, { step: "turn", queue: [], ask: null, actor: 0, doer: 0, turn: 1, gear: [], tokens: [0, ...Array(12).fill(2), 2], ready: rows.map((_, i) => i), yellows: s.stands.reduce((a, x) => a + x.wires.filter(w => w.c === "y").length, 0) }, more); return s;
}
const at = (s: State, stand: number, i: number) => s.stands[stand].wires[i].id;
const go = (s: State, seat: number, m: Move) => apply(s, seat, m, zero);
const say = (s: State, a: object) => go(s, s.ask!.seat, { type: "ANSWER", id: s.ask!.id, answer: a });
const cut = (s: State, seat: number, own: number, target: number, more: object = {}) => { const w = s.stands.flatMap(x => x.wires).find(q => q.id === own)!; go(s, seat, { type: "CUT", own, val: valOf(w), at: [target], ...more } as Move); };
const gear = (s: State, id: GearId) => { s.gear.push({ id, open: true, used: false }); };
const evs = (s: State, t: string) => s.events.filter(e => e.t === t);
const play = (id: number, n: number, seed: number, plain = false) => { const r = rng(seed), s = setup(n, { mission: id, captain: seed % n }, r); let k = 0; while (s.step !== "over") { if (k++ > 700) throw Error("打不完"); let moved = false; for (const i of waiting(s)) { const v = viewFor(s, i), m = plain ? safeMove(v, r) : botMove(v, r); if (!m) continue; apply(s, i, m, r); moved = true; break; } if (!moved) throw Error("卡住了 " + s.step); } return s; };

describe("发线", () => {
  it.each(MISSIONS.map(m => [m.id, m.name] as const))("%i %s：每种人数，线的根数、排序都对", id => {
    const m = mission(id);
    for (let n = 2; n <= 5; n++) for (let g = 0; g < 4; g++) {
      if (!fits(m, n)) { expect(() => setup(n, { mission: id, captain: 0 }, rng(1))).toThrow(); continue; }
      const s = setup(n, { mission: id, captain: g % n }, rng(g * 77 + n)), all = [...s.stands.flatMap(x => x.wires), ...(s.nano?.wires ?? [])], w = wiresOf(m, n), top = m.blueTo ?? 12;
      expect(all.filter(x => x.c === "r")).toHaveLength(w.red[0]); expect(all.filter(x => x.c === "y")).toHaveLength(w.yellow[0]); for (let v = 1; v <= 12; v++) expect(all.filter(x => x.c === "b" && x.v === v)).toHaveLength(v <= top ? 4 : 0);
      expect(new Set(all.map(x => x.id)).size).toBe(all.length); expect(s.markers.red).toHaveLength(w.red[1]); expect(s.markers.yellow).toHaveLength(w.yellow[1]);
      for (const x of s.stands) { const l = x.wires.filter(q => !q.x && !q.flip).map(q => q.v); expect(l).toEqual([...l].sort((a, b) => a - b)); }
      const size = s.stands.map(x => x.wires.length); expect(Math.max(...size) - Math.min(...size)).toBeLessThanOrEqual(id === 64 ? 3 : 1); expect(s.stands).toHaveLength(n === 2 ? 4 : n === 3 ? 4 : n);
      for (const x of s.gear) expect(m.ban ?? []).not.toContain(x.id);
    }
  });
  it.each(MISSIONS.map(m => [m.id, m.name] as const))("%i %s：发出来的装备都有机会解锁（反馈 #4687）", id => {
    for (let n = 2; n <= 5; n++) for (let g = 0; g < 60; g++) {
      if (!fits(mission(id), n)) continue;
      const s = setup(n, { mission: id, captain: 0 }, rng(g * 131 + n)), all = [...s.stands.flatMap(x => x.wires), ...(s.nano?.wires ?? [])], can = (v: number, k: number) => v !== s.danger && all.filter(w => w.c === "b" && w.v === v).length >= k;
      // 牌堆里剩下的也要查：工具箱夹层会从那里再抽两件
      for (const x of [...s.gear, ...(s.gear.some(q => q.id === "Y") ? s.pile.map(q => ({ id: q, open: false, used: false, lock: undefined, down: false })) : [])]) { if (x.open || x.down) continue; const [a, b] = x.id.split("-"); expect(x.id === "Y" ? all.filter(w => w.c === "y").length >= 2 : can(+a, b ? 4 : 2), `${n} 人发到 ${x.id}`).toBe(true); if (x.lock) expect(can(x.lock, 2)).toBe(true); }
      if (mission(id).gear === undefined && id !== 71) expect(s.gear).toHaveLength(n);
      // 18 关的雷达是单独摆的，不从牌堆拿
      if (mission(id).gear !== "radar") expect(new Set([...s.gear.map(q => q.id), ...s.pile]).size).toBe(s.gear.length + s.pile.length);
    }
  });
  it("3 关：拿掉 11、12 号装备，对讲机留着", () => { const seen = new Set<string>(); for (let g = 0; g < 200; g++) for (const x of setup(5, { mission: 3, captain: 0 }, rng(g)).gear) seen.add(x.id); expect([...seen].map(Number).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); });
  it("双黄线标记不会重复，红线位置在标出来的里面", () => { const s = setup(4, { mission: 8, captain: 0 }, rng(3)); for (const w of s.stands.flatMap(x => x.wires)) if (w.c !== "b") expect(s.markers[w.c === "r" ? "red" : "yellow"].map(m => m.v)).toContain(w.v); });
});

describe("剪线", () => {
  const four = () => table(4, [["1 2 5"], ["1 1 5 r6.5"], ["1 2 5"], ["2 2 5"]]);
  it("两人各一根剪中，轮到下一个", () => { const s = four(); cut(s, 0, at(s, 0, 0), at(s, 1, 0)); expect(s.stands[0].wires[0].cut).toBe(true); expect(s.stands[1].wires[0].cut).toBe(true); expect(s.doer).toBe(1); expect(s.dial).toBe(4); });
  it("剪错：引爆盘走一格，放真实提示，自己的线不亮", () => { const s = four(); cut(s, 0, at(s, 0, 0), at(s, 1, 2)); expect(s.dial).toBe(3); expect(s.stands[1].wires[2].tags).toEqual([{ k: "n", v: 5 }]); expect(s.stands[0].wires[0].cut).toBeUndefined(); expect(s.players[0].claims).toEqual([1]); expect(s.tokens[5]).toBe(1); });
  it("剪到红线立刻爆炸", () => { const s = four(); cut(s, 0, at(s, 0, 0), at(s, 1, 3)); expect(s.result).toMatchObject({ win: false, why: "red" }); });
  it("引爆盘走到头爆炸", () => { const s = four(); s.dial = 1; cut(s, 0, at(s, 0, 0), at(s, 1, 2)); expect(s.result?.why).toBe("dial"); });
  it("只能报自己手里有的数字，也不能指自己的线", () => { const s = four(); expect(() => go(s, 0, { type: "CUT", own: at(s, 0, 0), val: 9, at: [at(s, 1, 0)] })).toThrow(); expect(() => cut(s, 0, at(s, 0, 0), at(s, 0, 1))).toThrow("队友"); expect(() => cut(s, 1, at(s, 1, 0), at(s, 0, 0))).toThrow("轮到"); });
  it("剩下的全在自己手里才能独剪", () => { const s = table(4, [["1 1 2 2"], ["1! 1! 2"], ["2 3 3"]]); expect(solos(s, 0).map(x => x.val)).toEqual([1]); go(s, 0, { type: "SOLO", val: 1, slots: [at(s, 0, 0), at(s, 0, 1)] }); expect(cutOf(s, 1)).toBe(4); expect(s.valid).toEqual([1]); });
  it("手里只剩红线才能亮，全部剪完就赢", () => { const s = table(3, [["r1.5"], ["2 2"], ["2! 2!"]]); expect(mayRed(s, 0)).toBe(true); expect(mayRed(s, 1)).toBe(false); go(s, 0, { type: "RED" }); expect(s.doer).toBe(1); go(s, 1, { type: "SOLO", val: 2, slots: [at(s, 1, 0), at(s, 1, 1)] }); expect(s.result?.win).toBe(true); });
  it("黄线只认颜色", () => { const s = table(4, [["y1.1 5"], ["y7.1 5"], ["5 5"]]); go(s, 0, { type: "CUT", own: at(s, 0, 0), val: YEL, at: [at(s, 1, 0)] }); expect(cutOf(s, YEL)).toBe(2); });
  it("剪掉两根同号，装备解锁", () => { const s = four(); s.gear = [{ id: "1", open: false, used: false }]; cut(s, 0, at(s, 0, 0), at(s, 1, 0)); expect(s.gear[0].open).toBe(true); });
});

describe("探测器和装备", () => {
  const base = () => table(4, [["1 2 5"], ["1 1 5 r6.5"], ["1 2 5"], ["2 2 5"]]);
  it("只剩黄线时不能启动探测，非法提交不耗装备且仍能正常剪黄线", () => {
    const s = table(4, [["y1.1 1!"], ["y7.1 2"], ["3 4"]]);
    const own = at(s, 0, 0), target = at(s, 1, 0), before = structuredClone(s);
    expect(viewFor(s, 0).players[0].skill).toContain("不能报黄线");
    expect(() => cut(s, 0, own, target, { with: "double", at: [target, at(s, 1, 1)] })).toThrow("探测器");
    expect(s).toEqual(before);
    cut(s, 0, own, target);
    expect(cutOf(s, YEL)).toBe(2); expect(s.players[0].used).toBe(false);
  });
  it("剩两根可指的位置分布在不同线架时不能用双头；单目标全架探测器不受此限", () => {
    const s = table(4, [["1"], ["1 4x"], ["1f 1"]]);
    gear(s, "5"); expect(viewFor(s, 0).players[0].skill).toContain("同一架");
    expect(usable(s, 0, "5")).toBeNull();
    delete s.stands[1].wires[1].x; expect(viewFor(s, 0).players[0].skill).toBeNull();
  });
  it("重读已经提交双头的存档，保持已消耗并由队友处理，不重复扣除也不撤回", () => {
    const s = base(); cut(s, 0, at(s, 0, 0), 0, { at: [at(s, 1, 0), at(s, 1, 1)], with: "double" });
    const restored: State = JSON.parse(JSON.stringify(s)); expect(restored.players[0].used).toBe(true);
    expect(viewFor(restored, 1).ask?.k).toBe("pickCut"); expect(viewFor(restored, 0).ask).toBeNull();
    say(restored, { slot: at(restored, 1, 1) }); expect(restored.players[0].used).toBe(true);
    expect(restored.stands[1].wires[1].cut).toBe(true); expect(restored.doer).toBe(1);
  });
  it("第58关保留每回合可用探测器的原规则", () => {
    const s = table(58, [["2"], ["2 3"], ["4 5"]]); s.players[0].used = true;
    expect(viewFor(s, 0).players[0].skill).toBeNull();
  });
  it("双头探测器中两根，由队友决定剪哪根", () => { const s = base(); cut(s, 0, at(s, 0, 0), 0, { at: [at(s, 1, 0), at(s, 1, 1)], with: "double" }); expect(s.ask).toMatchObject({ k: "pickCut", seat: 1 }); say(s, { slot: at(s, 1, 1) }); expect(s.stands[1].wires[1].cut).toBe(true); expect(s.players[0].used).toBe(true); expect(s.doer).toBe(1); });
  it("探测器里有红线但不全是红线：不炸，提示放在不是红线的那根", () => { const s = base(); cut(s, 0, at(s, 0, 0), 0, { at: [at(s, 1, 2), at(s, 1, 3)], with: "double" }); expect(s.ask?.slots).toEqual([at(s, 1, 2)]); say(s, { slot: at(s, 1, 2) }); expect(s.dial).toBe(3); expect(s.step).not.toBe("over"); });
  it("探测器不能指两个线架，也不能指黄线数字", () => { const s = base(); expect(() => cut(s, 0, at(s, 0, 0), 0, { at: [at(s, 1, 0), at(s, 2, 0)], with: "double" })).toThrow("同一个线架"); });
  it("稳定器：剪到红线也不炸，引爆盘不动", () => { const s = base(); gear(s, "9"); go(s, 0, { type: "GEAR", id: "9" }); cut(s, 0, at(s, 0, 0), at(s, 1, 3)); expect(s.step).toBe("turn"); expect(s.dial).toBe(4); expect(s.stands[1].wires[3].tags).toEqual([]); });
  it("二选一射线：中了哪个剪哪个", () => { const s = base(); gear(s, "10"); go(s, 0, { type: "CUT", own: at(s, 0, 0), val: 1, own2: at(s, 0, 2), val2: 5, at: [at(s, 1, 2)], xy: "gear" }); expect(s.stands[0].wires[2].cut).toBe(true); expect(s.stands[0].wires[0].cut).toBeUndefined(); });
  it("对讲机：换来的线按大小插好，提示跟着线走", () => { const s = base(); gear(s, "2"); s.stands[2].wires[0].tags = [{ k: "n", v: 1 }]; go(s, 0, { type: "GEAR", id: "2", slots: [at(s, 0, 2)], seat: 2 }); const id = at(s, 2, 0); say(s, { slot: id }); expect(s.stands[0].wires.map(w => w.v)).toEqual([1, 1, 2]); expect(s.stands[2].wires.map(w => w.v)).toEqual([2, 5, 5]); expect(s.stands[0].wires.find(w => w.id === id)!.tags).toHaveLength(1); });
  it("抓钩：别人看不到勾来的是什么", () => { const s = base(); gear(s, "11-11"); const id = at(s, 1, 3); go(s, 0, { type: "GEAR", id: "11-11", slots: [id] }); expect(s.stands[0].wires.map(w => w.v)).toEqual([1, 2, 5, 6.5]); expect(JSON.stringify(evs(s, "hook"))).not.toContain("6.5"); });
  it("雷达不扫带 X 和反着的线", () => { const s = table(20, [["1 2"], ["1 3x"], ["1 2f"]]); gear(s, "8"); go(s, 0, { type: "GEAR", id: "8", val: 3 }); expect(evs(s, "radar")[0].yes).toEqual([false, false, false]); });
  it("标签要挂在相邻的两根上，一样和不一样分得清", () => { const s = base(); expect(pairsFor(s, 1, true)).toEqual([[at(s, 1, 0), at(s, 1, 1)]]); expect(pairsFor(s, 1, false)).toHaveLength(2); });
  it("分解枪：剪掉一个数字的全部", () => { const s = base(); s.gear = [{ id: "10-10", open: false, used: false }]; s.stands[0].wires.push({ id: 900, c: "b", v: 10, tags: [], cut: true }, { id: 901, c: "b", v: 10, tags: [], cut: true }, { id: 902, c: "b", v: 10, tags: [], cut: true }, { id: 903, c: "b", v: 10, tags: [], cut: true }); cut(s, 0, at(s, 0, 0), at(s, 1, 0)); expect(cutOf(s, 1)).toBe(4); });
  it("咖啡：指定下一个人", () => { const s = base(); gear(s, "11"); go(s, 0, { type: "GEAR", id: "11", seat: 3 }); expect(s.doer).toBe(3); });
});

describe("各关的特别规则", () => {
  it("9 关：前一个数字剪掉两根，才能剪后一个", () => { const s = table(9, [["1 2 5"], ["1 2 5"], ["1 1 2 2 5 5"]], { nums: [{ v: 5, up: true }, { v: 2, up: true }, { v: 1, up: true }] }); expect(blockOwn(s, 0, s.stands[0].wires[0])).toContain("5"); expect(blockOwn(s, 0, s.stands[0].wires[2])).toBeNull(); });
  it("11 关：危险数字当红线", () => { const s = table(11, [["1 5"], ["1 5"], ["1 1 5 5"]], { danger: 5 }); cut(s, 0, at(s, 0, 0), at(s, 1, 1)); expect(s.result?.why).toBe("red"); });
  it("13 关：三根红线要一次指全，错一根就炸", () => { const s = table(13, [["1 r2.5"], ["1 r4.5"], ["1 1 r6.5"]]); expect(specials(s, 0)[0]).toMatchObject({ k: "red3", count: 3 }); go(s, 0, { type: "SPECIAL", slots: [at(s, 0, 1), at(s, 1, 1), at(s, 2, 2)] }); expect(cutOf(s, RED)).toBe(3); expect(s.doer).toBe(1); });
  it("17 关：假提示写的是「不是这个数」", () => { const s = table(17, [["1 3 5"], ["1 3 5"], ["1 1 3 5"]]); s.actor = s.doer = 1; cut(s, 1, at(s, 1, 0), at(s, 0, 2)); expect(s.stands[0].wires[2].tags).toEqual([{ k: "not", v: 1 }]); });
  it("18 关：翻牌、雷达、点人，被点的人只能剪这个数", () => { const s = setup(4, { mission: 18, captain: 0 }, rng(2)); for (let i = 0; i < 4; i++) go(s, i, { type: "READY" }); expect(s.ask).toMatchObject({ k: "who", seat: 0 }); const q = s.ask!.seats![0]; say(s, { seat: q }); expect(s.doer).toBe(q); expect(s.need).toBe(s.top); });
  it("21 关：提示只有单双", () => { const s = table(21, [["1 2 5"], ["1 2 5"], ["1 1 5 5"]]); cut(s, 0, at(s, 0, 0), at(s, 1, 1)); expect(s.stands[1].wires[1].tags).toEqual([{ k: "par", v: 0 }]); });
  it("23 关：指定数字四根一次剪，剩下的装备全部能用", () => { const s = table(23, [["1 2"], ["1 2"], ["1 1 2 2"]], { goal: 1, deck: ["6", "8"] }); go(s, 0, { type: "SPECIAL", slots: [at(s, 0, 0), at(s, 1, 0), at(s, 2, 0), at(s, 2, 1)] }); expect(s.goalDone).toBe(true); expect(s.gear.every(g => g.open)).toBe(true); expect(s.gear).toHaveLength(2); });
  it("24 关：提示写这个数在这一架有几根", () => { const s = table(24, [["1 2 5"], ["2 2 5"], ["1 1 5 5"]]); cut(s, 0, at(s, 0, 0), at(s, 1, 1)); expect(s.stands[1].wires[1].tags).toEqual([{ k: "cnt", v: 2 }]); });
  it("29 关：猜中就多走一格", () => { const s = table(29, [["1 2 5"], ["1 2 5"], ["1 1 5 5"]]); s.players[2].cards = [{ v: 1, up: true }]; s.bet = { by: 2, v: 1 }; s.draw = [7]; cut(s, 0, at(s, 0, 0), at(s, 1, 0)); expect(s.dial).toBe(2); expect(s.players[0].cards.map(c => c.v)).toContain(1); });
  it("31 关：没法守约束就作废", () => { const s = table(31, [["2 r1.5"], ["1 2 3"], ["2 2 1 1"]]); s.players[1].cons = "A"; s.players.forEach(p => { p.claims = []; }); s.players[1].stands.forEach(i => { s.stands[i].wires = s.stands[i].wires.filter(w => w.v !== 2); }); s.stands[0].wires[0].v = 2; cut(s, 0, at(s, 0, 0), at(s, 2, 0)); expect(s.cons.off).toContain(1); });
  it("37 关：剪完四根换一张约束", () => { const s = table(37, [["1 2 5"], ["1 2 5"], ["1! 1! 5 5"]]); s.cons.cur = "C"; const n = s.cons.deck.length; cut(s, 0, at(s, 0, 0), at(s, 1, 0)); expect(s.cons.deck).toHaveLength(n - 1); });
  it("38、56、64 关：自己看不见的线，只有自己看不见", () => { const s = setup(3, { mission: 56, captain: 0 }, rng(4)); for (let i = 0; i < 3; i++) { const v = viewFor(s, i); for (const [k, x] of v.stands.entries()) for (const w of x.wires) expect(w.c !== undefined).toBe((s.stands[k].seat === i) !== !!w.flip); } });
  it("56 关：自己反着的线猜错就炸；剪中队友反着的线多走一格", () => { const a = table(56, [["1 2 5f"], ["1 2 5"], ["1 1 2f"]]); go(a, 0, { type: "CUT", own: at(a, 0, 2), val: 2, at: [at(a, 1, 1)] }); expect(a.result?.why).toBe("flip"); const b = table(56, [["1 2 5f"], ["1 2 5"], ["1 1 2f"]]); cut(b, 0, at(b, 0, 1), at(b, 2, 2)); expect(b.dial).toBe(2); expect(b.stands[2].wires[2].cut).toBe(true); });
  it("43 关：剪中纳诺站的数字，就拿到它肚子里的一根", () => { const s = table(43, [["1 2 5"], ["1 2 5"], ["1 1 5"]], { nano: { pos: 1, dir: 1, wires: [{ id: 77, c: "b", v: 2, tags: [] }] } }); cut(s, 0, at(s, 0, 0), at(s, 1, 0)); expect(s.nano!.wires).toHaveLength(0); expect(s.stands[0].wires.map(w => w.v)).toEqual([1, 2, 2, 5]); expect(s.nano!.pos).toBe(2); });
  it("44 关：氧气不够剪不了，轮到队长补满", () => { const s = table(44, [["1 12"], ["1 12"], ["1 1 12 12"]], { pool: 1 }); expect(blockOwn(s, 0, s.stands[0].wires[1])).toContain("氧气"); cut(s, 0, at(s, 0, 0), at(s, 1, 0)); expect(evs(s, "skip")).toHaveLength(2); expect(s.doer).toBe(0); expect(s.dial).toBe(1); expect(s.pool).toBe(6); });
  it("46 关：只剩 7 时必须一次剪完四根", () => { const s = table(46, [["7 7"], ["7"], ["7 r8.5"]]); expect(specials(s, 0)[0].must).toBe(true); go(s, 0, { type: "SPECIAL", slots: [at(s, 0, 0), at(s, 0, 1), at(s, 1, 0), at(s, 2, 0)] }); expect(cutOf(s, 7)).toBe(4); });
  it("47 关：要用两张牌算出来", () => { const s = table(47, [["1 2 5"], ["1 2 5"], ["1 1 5 5"]], { nums: [{ v: 1, up: true }, { v: 6, up: true }] }); expect(blockOwn(s, 0, s.stands[0].wires[1])).not.toBeNull(); go(s, 0, { type: "CUT", own: at(s, 0, 2), val: 5, at: [at(s, 1, 2)], cards: [1, 6] }); expect(s.nums.every(c => c.up)).toBe(true); });
  it("49 关：氧气交给队友", () => { const s = table(49, [["1 2 5"], ["1 2 5"], ["1 1 5 5"]]); s.players.forEach(p => { p.oxy = 6; }); go(s, 0, { type: "CUT", own: at(s, 0, 2), val: 5, at: [at(s, 1, 2)], to: 2 }); expect(s.players.map(p => p.oxy)).toEqual([1, 6, 11]); });
  it("53 关：剪中走一格，正好踩中退一格，剪错走两格", () => { const s = table(53, [["1 2 5"], ["1 2 5"], ["1 1 5 5"]], { nano: { pos: 5, dir: 1, wires: [] } }); cut(s, 0, at(s, 0, 2), at(s, 1, 2)); expect(s.nano!.pos).toBe(4); cut(s, 1, at(s, 1, 0), at(s, 2, 2)); expect(s.nano!.pos).toBe(6); });
  it("63 关：剩下的氧气传给左边", () => { const s = table(63, [["1 2 5"], ["1 2 5"], ["1 1 5 5"]]); s.players[0].oxy = 18; cut(s, 0, at(s, 0, 2), at(s, 1, 2)); expect(s.players[1].oxy).toBe(13); expect(s.pool).toBe(5); });
  it("65 关：回合结束送一张牌；线剪完还有亮牌就输", () => { const s = table(65, [["1"], ["1 2"], ["1 1 2 2 2"]]); s.players.forEach(p => { p.cards = []; }); s.players[0].cards = [{ v: 1, up: true }, { v: 2, up: true }, { v: 3, up: true }]; cut(s, 0, at(s, 0, 0), at(s, 1, 0)); expect(s.ask).toMatchObject({ k: "card", must: true }); say(s, { val: 2, seat: 1 }); expect(s.result?.why).toBe("cards"); });
  it("68 关：退过起点也会炸", () => { const s = table(68, [["2 12"], ["2 12"], ["2 2 12 12"]], { ticks: ["1:0"] }); s.dial = s.start = 3; cut(s, 0, at(s, 0, 1), at(s, 1, 1)); expect(s.ask).toBeTruthy(); say(s, { pick: "1:1" }); expect(s.result?.why).toBe("back"); });
  it("69 关：每行只有最左边的能剪", () => { const s = table(69, [["1 2"], ["1 2"], ["1 1 2 2"]]); expect(blockOwn(s, 0, s.stands[0].wires[1])).toContain("轮到"); cut(s, 0, at(s, 0, 0), at(s, 1, 0)); expect(s.ticks).toEqual(["0:0"]); });
  it("71 关：只能剪放着心的那一架", () => { const s = table(71, [["1 2", "3 4"], ["1 2", "3 4"]]); s.players[0].heart = 0; s.players[1].heart = 2; expect(blockAt(s, 0, at(s, 3, 0))).toContain("心"); expect(blockAt(s, 0, at(s, 2, 0))).toBeNull(); });
  it("10 关：时间到就炸，不能连着剪", () => { const s = setup(3, { mission: 10, captain: 0 }, rng(3)); for (let i = 0; i < 3; i++) go(s, i, { type: "READY" }); const settle = () => { for (let a = s.ask; a; a = s.ask) say(s, { slot: a.slots![0] }); }; settle(); expect(waiting(s)).toHaveLength(3); const l = rank(viewFor(s, 1), false)[0].m; go(s, 1, l); settle(); if (s.step !== "over") expect(waiting(s)).toEqual([0, 2]); go(s, -1, { type: "TIMEUP" }); expect(s.result?.win).toBe(false); });
});

describe("藏好该藏的", () => {
  it("别人的线看不到颜色和数字，旁观的人一根也看不到", () => {
    for (const m of MISSIONS) { const n = m.max ?? 3, s = setup(n, { mission: m.id, captain: 0 }, rng(m.id)); for (const me of [-1, 0]) { const v = viewFor(s, me); for (const x of v.stands) for (const w of x.wires) if (x.seat !== me && !w.flip || me < 0) { expect(w.c).toBeUndefined(); expect(w.v).toBeUndefined(); } expect(v).not.toHaveProperty("pile"); expect(v).not.toHaveProperty("draw"); expect(v).not.toHaveProperty("queue"); expect(v.nano ?? {}).not.toHaveProperty("wires"); } }
  });
  it("34 关：别人的约束和谁是短板都看不到；29 关看不到别人的数字牌；15 关看不到盖着的装备", () => {
    const a = setup(4, { mission: 34, captain: 0 }, rng(1)), v = viewFor(a, 1); expect(v.players.filter((_, i) => i !== 1).every(p => p.cons === null)).toBe(true); expect(v.weak).toBe(a.weak === 1);
    const b = viewFor(setup(4, { mission: 29, captain: 0 }, rng(1)), 1); expect(b.players[0].cards.every(c => c.v === null)).toBe(true); expect(viewFor(setup(4, { mission: 15, captain: 0 }, rng(1)), 1).gear.every(g => g.id === null)).toBe(true);
  });
});

/** 乱来：能点的都随机点，看会不会卡死、少线、多提示 */
function wild(s: State, i: number, r: (n: number) => number): Move | null {
  const v = viewFor(s, i), any = <T>(l: T[]) => l[r(l.length)], mine = leftAt(s, i).map(w => w.id), mates = living(s).filter(q => q !== i), theirs = s.stands.flatMap(x => x.seat === i ? [] : x.wires.filter(w => !w.cut && !w.x && !w.flip).map(w => w.id));
  if (!s.ask && s.step !== "brief" && r(3) === 0) for (const g of s.gear) { if (usable(s, i, g.id) || GEARS[g.id].when === "now") continue; if (["3", "5", "10", "9-9"].includes(g.id)) continue; const m: Move & { type: "GEAR" } = { type: "GEAR", id: g.id, val: 1 + r(12) }; if (g.id === "1" || g.id === "12") m.slots = any(pairsFor(s, i, g.id === "12")); if (g.id === "4") m.slots = [any(postable(s, i))]; if (g.id === "2-2") m.slots = [any(loners(s, i))]; if (g.id === "7") m.seats = [s.players.findIndex(p => p.used)]; if (g.id === "11") m.seat = any(mates); if (g.id === "11-11") m.slots = [any(theirs)]; if (g.id === "2") { m.slots = [any(leftAt(s, i).filter(w => !w.x && !w.flip)).id]; m.seat = s.stands[s.stands.findIndex(x => x.wires.some(w => w.id === any(theirs)))]?.seat ?? mates[0]; } return m; }
  if (!s.ask && s.step !== "brief" && v.players[i].skill === null && r(4) === 0) { const role = s.players[i].role; if (role === "radar") return { type: "SKILL", val: 1 + r(12) }; if (role === "walkie" && mine.length) return { type: "SKILL", slot: any(leftAt(s, i).filter(w => !w.x && !w.flip)).id, seat: s.stands.find(x => x.wires.some(w => w.id === theirs[0]))!.seat }; }
  if (v.can?.cons && r(6) === 0) return { type: "CONS" }; if (v.can?.coffee && r(5) === 0) return { type: "COFFEE", seat: any(mates) }; if (v.can?.accuse && r(6) === 0) return { type: "ACCUSE", seat: any(mates), cons: any(["A", "B", "C", "D", "E"] as const) }; if (v.can?.pass && r(4) === 0) return { type: "PASS" }; if (v.can?.foul && r(20) === 0) return { type: "FOUL" };
  const best = botMove(v, r); if (!best || best.type !== "CUT") return best; const l = rank(v, true).filter(x => x.m.type === "CUT" && x.p > .25); return l.length ? any(l.slice(0, 6)).m : best;
}
const TOKENS = (s: State) => s.tokens.reduce((a, b) => a + b, 0) + s.stands.reduce((a, x) => a + x.side.filter(t => t.k !== "red").length + x.wires.reduce((b, w) => b + w.tags.filter(t => t.k === "n" || t.k === "not").length, 0), 0);
describe("整局", () => {
  it.each(MISSIONS.map(m => [m.id, m.name] as const))("%i %s：电脑、代走、乱来都能打到结束", id => {
    const m = mission(id);
    for (let n = 2; n <= 5; n++) {
      if (!fits(m, n)) continue; for (const plain of n === 2 + id % 4 ? [false, true] : [false]) { const s = play(id, n, id * 100 + n, plain); expect(s.result).not.toBeNull(); expect(beatMs(s.events)).toBeGreaterThan(0); if (s.result!.win) expect(s.stands.every(x => x.wires.every(w => w.cut))).toBe(true); }
      const r = rng(id * 31 + n), s = setup(n, { mission: id, captain: 1 }, r), wires = s.stands.reduce((a, x) => a + x.wires.length, 0) + (s.nano?.wires.length ?? 0), tokens = TOKENS(s);
      for (let k = 0; s.step !== "over"; k++) { if (k > 900) throw Error("打不完"); let moved = false; for (const i of [...waiting(s), ...(s.ask ? [] : Array.from({ length: n }, (_, q) => q).filter(q => s.step !== "brief" && !waiting(s).includes(q) && r(8) === 0))]) { const mv = waiting(s).includes(i) ? wild(s, i, r) : null; if (!mv) continue; try { apply(s, i, mv, r); } catch (e) { throw Error(`${id} 关 ${n} 人 ${JSON.stringify(mv)}：${(e as Error).message}`); } moved = true; break; } if (!moved) throw Error(`${id} 关 ${n} 人卡住 ${s.step}`); expect(s.stands.reduce((a, x) => a + x.wires.length, 0) + (s.nano?.wires.length ?? 0)).toBe(wires); expect(TOKENS(s)).toBe(tokens); expect(s.tokens.every(t => t >= 0)).toBe(true); }
      expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    }
  });
});

describe("公开装备反馈（2026-12-30）", () => {
  it("两架合并成玩家有无，自己的红黄线及特殊X线不算", () => {
    const s=table(4,[["1 2","3 8"],["1 r7.5","8x y7.1"]]);
    gear(s,"8");go(s,0,{type:"GEAR",id:"8",val:8});
    expect(evs(s,"radar")[0]).toMatchObject({scope:"seat",yes:[true,false]});
    for(const me of [-1,0,1])expect(viewFor(s,me).events.find(e=>e.t==="radar")).toMatchObject({scope:"seat",yes:[true,false]});
  });
  it("旧存档逐架雷达公开前聚合，不发送双架位置", () => {
    const s=table(4,[["1 2","3 8"],["1 2","4 5"]]);
    s.events.push({n:++s.seq,t:"radar",p:1,v:8,yes:[false,true,false,false]});
    for(const me of [-1,0,1])expect(viewFor(s,me).events.at(-1)).toEqual({n:s.seq,t:"radar",p:1,v:8,scope:"seat",yes:[true,false]});
    expect(s.events.at(-1)?.yes).toEqual([false,true,false,false]); // 旧存档原始事件无需迁移
  });
  it("便利贴在所有玩家与观战的同一个线位可见", () => {
    const s=table(4,[["1 2","3 8"],["1 2","4 5"],["3 6"]]);
    gear(s,"4"); const id=at(s,1,1);go(s,0,{type:"GEAR",id:"4",slots:[id]});
    for(const me of [-1,0,1,2]){
      const v=viewFor(s,me),w=v.stands[1].wires[1];
      expect(w.id).toBe(id);expect(w.tags).toContainEqual({k:"n",v:8});expect(v.events.at(-1)).toMatchObject({t:"hint",p:0,stand:1,at:1,id,why:"gear",tag:{k:"n",v:8}});
      if(me!==0)expect(w.v).toBeUndefined();
    }
  });
  it("提示牌库存不足时保留原口头说明，不凭空生成实体提示", () => {
    const s=table(4,[["1 2","3 8"],["1 2","4 5"]]);gear(s,"4");s.tokens[8]=0;
    const id=at(s,1,1);go(s,0,{type:"GEAR",id:"4",slots:[id]});
    expect(s.stands[1].wires[1].tags).toEqual([]);expect(s.tokens[8]).toBe(0);
    expect(evs(s,"hint").at(-1)).toMatchObject({id,said:true,tag:{k:"n",v:8}});
  });
});

describe("已剪线的合法数量提示",()=>{
  it.each([24,40])("第 %i 关便利贴可以放在已剪线上，数量提示向所有人公布",id=>{
    const s=table(id,[["1! 2","3 8"],["1! 2","4 5"],["3 6"]]);gear(s,"4");
    const wire=at(s,0,0);expect(postable(s,0)).toContain(wire);
    go(s,0,{type:"GEAR",id:"4",slots:[wire]});
    for(const me of [-1,0,1,2])expect(viewFor(s,me).stands[0].wires[0]).toMatchObject({id:wire,cut:true,tags:[{k:"cnt",v:1}]});
  });
});
