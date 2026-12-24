import { describe, expect, it } from "vitest";
import { assertInvariants, buildDeck, createFV, giveOptions, MAX_PLAYERS, MIN_PLAYERS, reduceFV, riskOf, roundPoints, timeoutFV, unseen, waiting, wouldBust, type Card, type FVState, type Status } from "../src/index.ts";
import { botMove } from "../src/bot.ts";

const pts = (line: Card[], mods: Card[] = [], status: Status = "stayed", brutal = false) => roundPoints({ line, mods, status }, brutal);
/** 摆一个局面：每人面前的牌、轮到谁、接下来从牌堆顶依次翻到什么 */
function table(hands: Card[][], top: Card[], o: { brutal?: boolean; mods?: Card[][]; status?: Status[]; turn?: number } = {}): FVState {
  const s = createFV(hands.map((_, i) => "甲乙丙丁戊"[i]), { seed: 1, dealer: hands.length - 1, brutal: o.brutal });
  const pool = buildDeck(), take = (c: Card) => { const i = pool.indexOf(c); if (i < 0) throw Error("没有这么多 " + c); pool.splice(i, 1); return c; };
  s.players.forEach((p, i) => Object.assign(p, { line: hands[i].map(take), mods: (o.mods?.[i] ?? []).map(take), dead: [], status: o.status?.[i] ?? "active", bustCard: undefined }));
  const next = top.map(take).reverse();
  Object.assign(s, { tasks: [], pending: null, phase: "PLAY", turn: o.turn ?? 0, discard: [], deck: [...pool, ...next], result: null });
  assertInvariants(s);
  return s;
}
const hit = (s: FVState, a = 0) => reduceFV(s, { type: "HIT", actor: a });
const st = (s: FVState) => s.players.map((p) => p.status);

describe("牌表和计分", () => {
  it("108 张：92 数字、6 减分、10 行动", () => {
    const d = buildDeck(), n = (c: Card) => d.filter((x) => x === c).length;
    expect(d.length).toBe(108);
    expect([n("n0"), n("n1"), n("n6"), n("n7"), n("u7"), n("n12"), n("n13"), n("l13")]).toEqual([1, 1, 6, 6, 1, 12, 12, 1]);
    for (const c of ["m2", "m4", "m6", "m8", "m10", "d2"] as Card[]) expect(n(c)).toBe(1);
    for (const c of ["one", "four", "swap", "steal", "toss"] as Card[]) expect(n(c)).toBe(2);
  });
  it("先减半（舍去小数）再减分，普通模式最低 0，凑满再 +15", () => {
    expect(pts(["n12", "n9"], ["d2", "m4"])).toBe(6);
    expect(pts(["n5"], ["m10"])).toBe(0);
    expect(pts(["n5"], ["m10"], "stayed", true)).toBe(-5);
    expect(pts(["n0", "n1", "n2", "n3", "n4", "n5", "n6"], ["m4"], "flip7")).toBe(32);
    expect(pts(["n0", "n12"])).toBe(0);
    expect(pts(["n0", "n12"], ["m10"], "stayed", true)).toBe(0);
    expect(pts(["n12"], [], "bust")).toBe(0);
    expect(pts(["n12"], ["m6"], "bust", true)).toBe(-6);
    expect(Object.is(pts(["n12"], [], "bust", true), 0)).toBe(true);
  });
  it("爆牌判断：幸运 13、倒霉 7", () => {
    expect(wouldBust(["n13"], "n13")).toBe(true);
    expect(wouldBust(["n13"], "l13")).toBe(false);
    expect(wouldBust(["l13"], "n13")).toBe(false);
    expect(wouldBust(["l13", "n13"], "n13")).toBe(true);
    expect(wouldBust(["n7"], "u7")).toBe(false);
    expect(wouldBust(["u7"], "n7")).toBe(true);
    expect(riskOf({ n7: 1, u7: 1, one: 2 }, ["n7"])).toBe(0.25);
  });
});

describe("特殊数字牌", () => {
  it("归零：不能停牌，超时也替他翻", () => {
    const s = table([["n0", "n5"], ["n4"], ["n3"]], ["n9"]);
    expect(() => reduceFV(s, { type: "STAY", actor: 0 })).toThrow("归零");
    expect(timeoutFV(s).players[0].line).toEqual(["n0", "n5", "n9"]);
  });
  it("倒霉 7：清掉自己的数字牌和减分牌，有 7 也不爆；之后再来 7 才爆", () => {
    let s = hit(table([["n7", "n12"], ["n4"], ["n3"]], ["u7", "n5", "n6", "n7"], { mods: [["m4"]] }));
    expect([s.players[0].line, s.players[0].mods, s.players[0].status]).toEqual([["u7"], [], "active"]);
    s = hit(hit(hit(s, 1), 2));
    expect(s.players[0].status).toBe("bust");
    assertInvariants(s);
  });
  it("两张 13 都算进 7 张", () => {
    const s = hit(table([["n13", "n1", "n2", "n3", "n4", "n5"], ["n4"], ["n3"]], ["l13"]));
    expect(s.result).toMatchObject({ flip7: 0, gains: [56, 4, 3] });
  });
  it("六张不同时翻到倒霉 7 不算凑满", () => {
    const s = hit(table([["n1", "n2", "n3", "n4", "n5", "n6"], ["n4"], ["n3"]], ["u7"]));
    expect(s.phase).toBe("PLAY");
    expect(s.players[0].line).toEqual(["u7"]);
  });
});

describe("行动牌", () => {
  it("再来一张：给停牌的人也得翻，会爆；在场的人翻完就停", () => {
    const s = hit(table([["n5"], ["n4"], ["n3"]], ["one", "n4"], { status: ["active", "stayed", "active"] }));
    expect(s.pending).toMatchObject({ type: "GIVE", seat: 0, options: [0, 1, 2] });
    expect(st(reduceFV(s, { type: "GIVE", actor: 0, target: 1 }))).toEqual(["active", "bust", "active"]);
    const t = reduceFV(s, { type: "GIVE", actor: 0, target: 2 });
    expect([t.players[2].line, t.players[2].status, t.turn]).toEqual([["n3", "n4"], "stayed", 0]);
  });
  it("再来一张翻到行动牌：先处理完再停；翻到翻四张要翻完四张", () => {
    let s = hit(table([["n5"], ["n4"], ["n3"]], ["one", "four", "n6", "n8", "n9", "n10"]));
    s = reduceFV(s, { type: "GIVE", actor: 0, target: 1 });
    expect(s.pending).toMatchObject({ type: "GIVE", seat: 1, card: "four" });
    s = reduceFV(s, { type: "GIVE", actor: 1, target: 1 });
    expect([s.players[1].line.length, s.players[1].status, s.turn]).toEqual([5, "stayed", 2]);
  });
  it("翻四张：行动牌和减分牌等四张翻完，按顺序处理；爆牌就作废", () => {
    let s = hit(table([["n5"], ["n4"], ["n3"]], ["four", "m10", "n6", "toss", "n8"]));
    s = reduceFV(s, { type: "GIVE", actor: 0, target: 2 });
    expect(s.pending).toMatchObject({ type: "GIVE", seat: 2, card: "m10" });
    s = reduceFV(s, { type: "GIVE", actor: 2, target: 0 });
    expect(s.players[0].mods).toEqual(["m10"]);
    expect(s.pending).toMatchObject({ type: "GIVE", seat: 2, card: "toss" });
    s = reduceFV(s, { type: "PICK", actor: 2, picks: [{ seat: 1, card: "n4" }] });
    expect([s.players[1].line, s.turn]).toEqual([[], 1]);
    assertInvariants(s);
    let b = hit(table([["n5"], ["n4"], ["n3"]], ["four", "m10", "n3"]));
    b = reduceFV(b, { type: "GIVE", actor: 0, target: 2 });
    expect([b.pending, b.players[2].status, b.discard.includes("m10")]).toEqual([null, "bust", true]);
    assertInvariants(b);
  });
  it("翻四张里用再来一张把自己翻爆，后面的行动牌照样处理", () => {
    let s = hit(table([["n5"], ["n4"], ["n3"]], ["four", "one", "m8", "n6", "n8", "n5"]));
    s = reduceFV(s, { type: "GIVE", actor: 0, target: 0 });
    s = reduceFV(s, { type: "GIVE", actor: 0, target: 0 });
    expect(s.players[0].status).toBe("bust");
    expect(s.pending).toMatchObject({ type: "GIVE", seat: 0, card: "m8", options: [1, 2] });
  });
  it("翻四张途中来了倒霉 7：之前的牌全弃，剩下的继续翻", () => {
    let s = hit(table([["n5"], ["n4"], ["n3"]], ["four", "m10", "n6", "u7", "n9"]));
    s = reduceFV(s, { type: "GIVE", actor: 0, target: 0 });
    expect([s.players[0].line, s.pending]).toEqual([["u7", "n9"], null]);
    assertInvariants(s);
  });
  it("偷牌可以交给别人，只剩会爆的牌也得偷", () => {
    let s = hit(table([["n13"], ["n13"], []], ["steal"]));
    s = reduceFV(s, { type: "GIVE", actor: 0, target: 1 });
    expect(s.pending).toMatchObject({ type: "PICK", seat: 1, options: [{ seat: 0, card: "n13" }] });
    s = reduceFV(s, { type: "PICK", actor: 1, picks: [{ seat: 0, card: "n13" }] });
    expect([st(s), s.players[0].line]).toEqual([["active", "bust", "active"], []]);
    assertInvariants(s);
  });
  it("偷到第七张算 FLIP 7，偷走幸运 13 和归零会跟着生效", () => {
    const s = hit(table([["n1", "n2", "n3", "n4", "n5", "n6"], ["n9", "l13"], ["n0"]], ["steal"]));
    expect(reduceFV(s, { type: "PICK", actor: 0, picks: [{ seat: 1, card: "n9" }] }).result).toMatchObject({ flip7: 0, gains: [45, 13, 0] });
  });
  it("交换可以同时弄爆两个人；换来倒霉 7 会清场", () => {
    let s = hit(table([["n2"], ["n10", "n11"], ["n10", "n11"]], ["swap"]));
    expect(() => reduceFV(s, { type: "PICK", actor: 0, picks: [{ seat: 1, card: "n10" }, { seat: 1, card: "n11" }] })).toThrow("两个人");
    s = reduceFV(s, { type: "PICK", actor: 0, picks: [{ seat: 1, card: "n10" }, { seat: 2, card: "n11" }] });
    expect(st(s)).toEqual(["active", "bust", "bust"]);
    assertInvariants(s);
    let t = hit(table([["u7", "n3"], ["n10", "n11"], ["n5"]], ["swap"]));
    t = reduceFV(t, { type: "PICK", actor: 0, picks: [{ seat: 0, card: "u7" }, { seat: 1, card: "n10" }] });
    expect([t.players[0].line, t.players[1].line]).toEqual([["n3", "n10"], ["u7"]]);
    assertInvariants(t);
  });
  it("开局没牌可偷、可换、可弃就直接弃掉", () => {
    for (const c of ["steal", "swap", "toss"] as Card[]) {
      const s = hit(table([[], [], []], [c]));
      expect([s.pending, s.discard, s.turn]).toEqual([null, [c], 1]);
    }
  });
  it("爆了的人不能碰；只剩自己没爆就只能给自己", () => {
    const s = hit(table([["n5"], ["n4"], ["n3"]], ["m6"], { status: ["active", "bust", "bust"] }));
    expect([s.players[0].mods, s.pending]).toEqual([["m6"], null]);
  });
});

describe("残酷模式", () => {
  it("减分牌能给爆牌的人；凑满可以让别人扣 15", () => {
    const o = { brutal: true, status: ["active", "bust", "stayed"] as Status[] };
    let s = hit(table([["n1", "n2", "n3", "n4", "n5", "n6"], ["n4"], ["n3"]], ["m6", "n8"], o));
    expect(giveOptions(s, "m6")).toEqual([0, 1, 2]);
    s = hit(reduceFV(s, { type: "GIVE", actor: 0, target: 1 }));
    expect(s.pending).toEqual({ type: "REVENGE", seat: 0, options: [1, 2] });
    expect(reduceFV(s, { type: "REVENGE", actor: 0, target: null }).result!.gains).toEqual([44, -6, 3]);
    expect(reduceFV(s, { type: "REVENGE", actor: 0, target: 2 }).result!.gains).toEqual([29, -6, -12]);
  });
});

describe("整局", () => {
  it("各人数、两种模式，人机打完，每一步牌数守恒，存档能还原", () => {
    let rounds = 0, games = 0;
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) for (const brutal of [false, true]) for (let seed = 1; seed <= 2; seed++) {
      let s = createFV(Array.from({ length: n }, (_, i) => "P" + i), { seed: seed * 97 + n, brutal });
      for (let k = 0; s.phase !== "FINISHED"; k++) {
        if (k > 6000) throw Error(`${n} 人打不完`);
        const [a] = waiting(s);
        s = reduceFV(s, botMove(s, a)!);
        assertInvariants(s);
        if (!brutal) for (const p of s.players) expect(p.score).toBeGreaterThanOrEqual(0);
      }
      expect(Math.max(...s.players.map((p) => p.score))).toBe(s.players[s.winners[0]].score);
      expect(s.players[s.winners[0]].score).toBeGreaterThanOrEqual(200);
      rounds += s.round; games++;
    }
    expect(rounds / games).toBeGreaterThan(4);
  }, 20_000);
  it("没人操作、全靠超时也能打完", () => {
    let s = createFV(["甲", "乙", "丙"], { seed: 5, target: 100 });
    for (let k = 0; s.phase !== "FINISHED"; k++) { if (k > 6000) throw Error("卡住"); s = timeoutFV(s); assertInvariants(s); }
  });
  it("牌堆数出来的剩余和牌堆一致", () => {
    const s = createFV(["甲", "乙", "丙"], { seed: 5 });
    expect(Object.values(unseen(s)).reduce((a, b) => a + b, 0)).toBe(s.deck.length);
  });
});
