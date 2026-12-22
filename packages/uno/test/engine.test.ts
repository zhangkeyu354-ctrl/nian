import { describe, expect, it } from "vitest";
import { botMove } from "../src/bot.ts";
import { buildDeck, buildFlipDark, createUN, reduceUN, rng, viewForUN, type Card, type Command, type UNState } from "../src/index.ts";

const run = (s: UNState, ...cmds: Command[]) => cmds.reduce(reduceUN, s);
let nid = 5000;
const C = (k: Card["k"], c: Card["c"], v = 0): Card => ({ id: nid++, k, c, v });
function setup(s: UNState, hands: Card[][], topCard: Card) {
  hands.forEach((h, i) => { s.players[i].hand = h; });
  s.discard = [topCard];
  s.color = topCard.c ?? "r";
  s.turn = 0;
  return s;
}

describe("牌组", () => {
  it("经典 108 张，无情 168 张", () => {
    expect(buildDeck("classic").length).toBe(108);
    expect(buildDeck("mercy").length).toBe(168);
    const d = buildDeck("classic");
    expect(d.filter((x) => x.k === "n" && x.v === 0).length).toBe(4);
    expect(d.filter((x) => x.k === "w4").length).toBe(4);
  });
  it("开局每人 7 张，起始牌是数字牌", () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = createUN(["甲", "乙", "丙"], { seed });
      expect(s.players.every((p) => p.hand.length === 7)).toBe(true);
      expect(s.discard[0].k).toBe("n");
      expect(s.deck.length + s.discard.length + 21).toBe(108);
    }
  });
  it("别人看不到我的手牌", () => {
    const s = createUN(["甲", "乙"], { seed: 3 });
    const v = viewForUN(s, 1);
    expect(v.hand).toEqual(s.players[1].hand);
    expect(JSON.stringify(v)).not.toContain(JSON.stringify(s.players[0].hand[0]));
  });
});

describe("经典规则", () => {
  it("同色或同数字才能出", () => {
    let s = createUN(["甲", "乙", "丙"], { seed: 1 });
    const r5 = C("n", "r", 5), b5 = C("n", "b", 5), g3 = C("n", "g", 3);
    s = setup(s, [[r5, b5, g3, C("n", "y", 1)], [C("n", "y", 2), C("n", "y", 3)], [C("n", "y", 4), C("n", "y", 6)]], C("n", "r", 9));
    expect(() => run(s, { type: "PLAY", actor: 0, id: g3.id })).toThrow();
    s = run(s, { type: "PLAY", actor: 0, id: r5.id });
    expect(s.turn).toBe(1);
  });
  it("摸一张能出可以马上出，否则轮到下家", () => {
    let s = createUN(["甲", "乙"], { seed: 1, rules: { drawUntil: false } });
    s = setup(s, [[C("n", "g", 3), C("n", "g", 4)], [C("n", "y", 2), C("n", "y", 3)]], C("n", "r", 9));
    s.deck.push(C("n", "b", 1));
    s = run(s, { type: "DRAW", actor: 0 });
    expect(s.turn).toBe(1);
    s = setup(s, [[C("n", "g", 3), C("n", "g", 4)], [C("n", "y", 2), C("n", "y", 3)]], C("n", "r", 9));
    const r1 = C("n", "r", 1);
    s.deck.push(r1);
    s = run(s, { type: "DRAW", actor: 0 });
    expect(s.drawnId).toBe(r1.id);
    expect(() => run(s, { type: "PLAY", actor: 0, id: s.players[0].hand[0].id })).toThrow();
    s = run(s, { type: "PLAY", actor: 0, id: r1.id });
    expect(s.turn).toBe(1);
  });
  it("+2 不开叠加：下家只能摸 2 张并跳过", () => {
    let s = createUN(["甲", "乙", "丙"], { seed: 1, rules: { stack: false } });
    const d2 = C("d2", "r"), d2b = C("d2", "b");
    s = setup(s, [[d2, C("n", "g", 1)], [d2b, C("n", "y", 3)], [C("n", "y", 4), C("n", "y", 6)]], C("n", "r", 9));
    s = run(s, { type: "PLAY", actor: 0, id: d2.id });
    expect(() => run(s, { type: "PLAY", actor: 1, id: d2b.id })).toThrow();
    s = run(s, { type: "DRAW", actor: 1 });
    expect(s.players[1].hand.length).toBe(4);
    expect(s.turn).toBe(2);
  });
  it("叠加：+2 接 +2，第三家摸 4 张", () => {
    let s = createUN(["甲", "乙", "丙"], { seed: 1 });
    const d2 = C("d2", "r"), d2b = C("d2", "b");
    s = setup(s, [[d2, C("n", "g", 1)], [d2b, C("n", "y", 3)], [C("n", "y", 4), C("n", "y", 6)]], C("n", "r", 9));
    s = run(s, { type: "PLAY", actor: 0, id: d2.id }, { type: "PLAY", actor: 1, id: d2b.id }, { type: "DRAW", actor: 2 });
    expect(s.players[2].hand.length).toBe(6);
    expect(s.turn).toBe(0);
  });
  it("+4 质疑：违规出牌者摸 4；合法则质疑者摸 6", () => {
    let s = createUN(["甲", "乙", "丙"], { seed: 1 });
    const w4 = C("w4", null);
    s = setup(s, [[w4, C("n", "r", 1), C("n", "g", 2)], [C("n", "y", 3), C("n", "y", 5)], [C("n", "y", 4), C("n", "y", 6)]], C("n", "r", 9));
    let t = run(s, { type: "PLAY", actor: 0, id: w4.id, color: "b" }, { type: "CHALLENGE", actor: 1 });
    expect(t.players[0].hand.length).toBe(6);
    expect(t.turn).toBe(1);
    s.players[0].hand = [w4, C("n", "g", 1), C("n", "g", 2)];
    t = run(s, { type: "PLAY", actor: 0, id: w4.id, color: "b" }, { type: "CHALLENGE", actor: 1 });
    expect(t.players[1].hand.length).toBe(8);
    expect(t.turn).toBe(2);
  });
  it("两人局反转=跳过", () => {
    let s = createUN(["甲", "乙"], { seed: 1 });
    const rev = C("rev", "r");
    s = setup(s, [[rev, C("n", "g", 1)], [C("n", "y", 3), C("n", "y", 5)]], C("n", "r", 9));
    s = run(s, { type: "PLAY", actor: 0, id: rev.id });
    expect(s.turn).toBe(0);
  });
  it("剩 1 张没喊 UNO 被抓罚 2；喊了抓不了", () => {
    let s = createUN(["甲", "乙", "丙"], { seed: 1 });
    const r1 = C("n", "r", 1);
    s = setup(s, [[r1, C("n", "g", 1)], [C("n", "y", 3), C("n", "y", 5)], [C("n", "y", 4), C("n", "y", 6)]], C("n", "r", 9));
    let t = run(s, { type: "PLAY", actor: 0, id: r1.id }, { type: "CATCH", actor: 2, target: 0 });
    expect(t.players[0].hand.length).toBe(3);
    t = run(s, { type: "PLAY", actor: 0, id: r1.id, uno: true });
    expect(() => run(t, { type: "CATCH", actor: 2, target: 0 })).toThrow();
    // 下家行动后窗口关闭
    t = run(s, { type: "PLAY", actor: 0, id: r1.id }, { type: "DRAW", actor: 1 });
    expect(() => run(t, { type: "CATCH", actor: 2, target: 0 })).toThrow();
  });
  it("出完最后一张 +2：下家先摸 2 再算分", () => {
    let s = createUN(["甲", "乙"], { seed: 1 });
    const d2 = C("d2", "r");
    s = setup(s, [[d2], [C("n", "y", 3), C("n", "y", 5)]], C("n", "r", 9));
    s = run(s, { type: "PLAY", actor: 0, id: d2.id });
    expect(s.phase).toBe("FINISHED");
    expect(s.results[0].hands[1].length).toBe(4);
    expect(s.ranking![0]).toBe(0);
  });
  it("7-0：7 换手", () => {
    let s = createUN(["甲", "乙", "丙"], { seed: 1, rules: { sevenZero: true } });
    const r7 = C("n", "r", 7);
    const h2 = [C("n", "y", 4), C("n", "y", 6), C("n", "b", 2)];
    s = setup(s, [[r7, C("n", "g", 1)], [C("n", "y", 3), C("n", "y", 5)], h2], C("n", "r", 9));
    expect(() => run(s, { type: "PLAY", actor: 0, id: r7.id })).toThrow();
    s = run(s, { type: "PLAY", actor: 0, id: r7.id, target: 2 });
    expect(s.players[0].hand).toEqual(h2);
    expect(s.players[2].hand.length).toBe(1);
  });
  it("抢出：同色同数字可以插队", () => {
    let s = createUN(["甲", "乙", "丙"], { seed: 1, rules: { jumpIn: true } });
    const r5 = C("n", "r", 5), r5b = C("n", "r", 5);
    s = setup(s, [[r5, C("n", "g", 1)], [C("n", "y", 3), C("n", "y", 5)], [r5b, C("n", "y", 6)]], C("n", "r", 9));
    s = run(s, { type: "PLAY", actor: 0, id: r5.id }, { type: "PLAY", actor: 2, id: r5b.id });
    expect(s.turn).toBe(0);
  });
  it("计分制：500 分", () => {
    let s = createUN(["甲", "乙"], { seed: 1, rules: { target: 500 } });
    const r1 = C("n", "r", 1);
    s = setup(s, [[r1], [C("w", null), C("n", "y", 5)]], C("n", "r", 9));
    s = run(s, { type: "PLAY", actor: 0, id: r1.id });
    expect(s.phase).toBe("ROUND_END");
    expect(s.players[0].total).toBe(55);
    s = run(s, { type: "READY", actor: 0 }, { type: "READY", actor: 1 });
    expect(s.round).toBe(2);
    expect(s.turn).toBe(1);
  });
});

describe("无情版", () => {
  it("叠加只能接相同或更大的", () => {
    let s = createUN(["甲", "乙", "丙"], { seed: 1, rules: { mode: "mercy" } });
    const w6 = C("w6", null), d2 = C("d2", "r"), w10 = C("w10", null);
    s = setup(s, [[w6, C("n", "g", 1)], [d2, w10, C("n", "y", 3)], [C("n", "y", 4), C("n", "y", 6)]], C("n", "r", 9));
    s = run(s, { type: "PLAY", actor: 0, id: w6.id, color: "r" });
    expect(() => run(s, { type: "PLAY", actor: 1, id: d2.id })).toThrow();
    s = run(s, { type: "PLAY", actor: 1, id: w10.id, color: "g" }, { type: "DRAW", actor: 2 });
    expect(s.players[2].hand.length).toBe(18);
  });
  it("25 张出局，剩一人就赢", () => {
    let s = createUN(["甲", "乙"], { seed: 1, rules: { mode: "mercy" } });
    const w10 = C("w10", null);
    const big = Array.from({ length: 16 }, (_, i) => C("n", "y", i % 9 + 1));
    s = setup(s, [[w10, C("n", "g", 1)], big], C("n", "r", 9));
    s = run(s, { type: "PLAY", actor: 0, id: w10.id, color: "r" }, { type: "DRAW", actor: 1 });
    expect(s.players[1].out).toBe(true);
    expect(s.phase).toBe("FINISHED");
    expect(s.ranking![0]).toBe(0);
  });
  it("弃同色、全员跳过、颜色轮盘", () => {
    let s = createUN(["甲", "乙", "丙"], { seed: 1, rules: { mode: "mercy" } });
    const dall = C("dall", "r"), sk = C("skall", "b"), roul = C("wroul", null);
    s = setup(s, [[dall, C("n", "r", 1), C("n", "r", 2), sk, roul, C("n", "g", 2)], [C("n", "y", 3), C("n", "y", 5)], [C("n", "y", 4), C("n", "y", 6)]], C("n", "r", 9));
    s = run(s, { type: "PLAY", actor: 0, id: dall.id });
    expect(s.players[0].hand.length).toBe(3);
    s.turn = 0; s.color = "b";
    s = run(s, { type: "PLAY", actor: 0, id: sk.id });
    expect(s.turn).toBe(0);
    s = run(s, { type: "PLAY", actor: 0, id: roul.id, color: "g" });
    expect(s.phase).toBe("ROULETTE");
    s = run(s, { type: "PICK", actor: 1, color: "r" });
    const got = s.players[1].hand;
    expect(got[got.length - 1].c).toBe("r");
    expect(s.turn).toBe(2);
  });
  it("0：所有人按方向传手牌", () => {
    let s = createUN(["甲", "乙", "丙"], { seed: 1, rules: { mode: "mercy" } });
    const r0 = C("n", "r", 0);
    const h1 = [C("n", "y", 3)], h2 = [C("n", "y", 4), C("n", "y", 6)];
    s = setup(s, [[r0, C("n", "g", 1), C("n", "g", 2)], h1, h2], C("n", "r", 9));
    s = run(s, { type: "PLAY", actor: 0, id: r0.id });
    expect(s.players[1].hand.map((x) => x.v)).toEqual([1, 2]);
    expect(s.players[2].hand).toEqual(h1);
    expect(s.players[0].hand).toEqual(h2);
  });
});

describe("Flip 版", () => {
  it("112 张，亮面暗面各一套，开局亮面", () => {
    expect(buildDeck("flip").length).toBe(112);
    expect(buildFlipDark().length).toBe(112);
    const s = createUN(["甲", "乙", "丙"], { seed: 4, rules: { mode: "flip" } });
    expect(s.side).toBe("light");
    expect(Object.keys(s.other).length).toBe(112);
    expect(s.discard[0].k).toBe("n");
  });
  it("别人能看到我手牌朝外的那一面，自己看不到；牌堆顶露出另一面", () => {
    const s = createUN(["甲", "乙"], { seed: 4, rules: { mode: "flip" } });
    const v0 = viewForUN(s, 0), v1 = viewForUN(s, 1);
    expect(v0.backs[0]).toBeNull();
    expect(v1.backs[0]).toEqual(s.players[0].hand.map((c) => s.other[c.id]));
    expect(v0.deckBack).toEqual(s.other[s.deck[s.deck.length - 1].id]);
  });
  it("打出翻转：全部翻到暗面，颜色跟着新的顶牌走", () => {
    let s = createUN(["甲", "乙", "丙"], { seed: 4, rules: { mode: "flip" } });
    const fl = C("flip", "r");
    s = setup(s, [[fl, C("n", "g", 3)], [C("n", "y", 3), C("n", "y", 5)], [C("n", "y", 4), C("n", "y", 6)]], C("n", "r", 9));
    const all = [fl, ...s.players.flatMap((p) => p.hand), ...s.discard];
    all.forEach((c, i) => { s.other[c.id] = { k: "n", c: (["p", "t", "o", "u"] as const)[i % 4], v: (i % 9) + 1 }; });
    s.other[fl.id] = { k: "n", c: "o", v: 2 };
    s = run(s, { type: "PLAY", actor: 0, id: fl.id });
    expect(s.side).toBe("dark");
    expect(s.discard[s.discard.length - 1]).toMatchObject({ k: "n", c: "o", v: 2 });
    expect(s.color).toBe("o");
    expect(s.players[1].hand.every((c) => ["p", "t", "o", "u"].includes(c.c!))).toBe(true);
    expect(s.other[fl.id]).toMatchObject({ k: "flip", c: "r" });
    expect(s.turn).toBe(1);
  });
  it("翻过来顶上是万能牌：出翻转的人选颜色", () => {
    let s = createUN(["甲", "乙"], { seed: 4, rules: { mode: "flip" } });
    const fl = C("flip", "r");
    s = setup(s, [[fl, C("n", "g", 3)], [C("n", "y", 3), C("n", "y", 5)]], C("n", "r", 9));
    for (const c of [...s.players.flatMap((p) => p.hand), ...s.discard]) s.other[c.id] = { k: "n", c: "p", v: 1 };
    s.other[fl.id] = { k: "w", c: null, v: 0 };
    s = run(s, { type: "PLAY", actor: 0, id: fl.id });
    expect(s.phase).toBe("ROULETTE");
    expect(() => run(s, { type: "PICK", actor: 0, color: "r" })).toThrow();
    s = run(s, { type: "PICK", actor: 0, color: "t" });
    expect(s.color).toBe("t");
    expect(s.turn).toBe(1);
  });
  it("+1、+5、万能抽色", () => {
    let s = createUN(["甲", "乙", "丙"], { seed: 4, rules: { mode: "flip", stack: false } });
    const d1 = C("d1", "r");
    s = setup(s, [[d1, C("n", "g", 3)], [C("n", "y", 3), C("n", "y", 5)], [C("n", "y", 4), C("n", "y", 6)]], C("n", "r", 9));
    s = run(s, { type: "PLAY", actor: 0, id: d1.id }, { type: "DRAW", actor: 1 });
    expect(s.players[1].hand.length).toBe(3);
    expect(s.turn).toBe(2);
    let t = createUN(["甲", "乙"], { seed: 4, rules: { mode: "flip", challenge: false } });
    t.side = "dark";
    const wdc = C("wdc", null);
    t = setup(t, [[wdc, C("n", "o", 3)], [C("n", "p", 3), C("n", "p", 5)]], C("n", "p", 9));
    t.deck.push(C("n", "t", 2), C("n", "u", 1), C("n", "p", 7));
    t = run(t, { type: "PLAY", actor: 0, id: wdc.id, color: "t" });
    expect(t.drawColor).toBe(true);
    t = run(t, { type: "DRAW", actor: 1 });
    expect(t.players[1].hand.length).toBe(5);
    expect(t.players[1].hand[4].c).toBe("t");
    expect(t.turn).toBe(0);
  });
});

describe("全部打完才结束", () => {
  const P = (over = {}) => ({ playOut: true, ...over });
  const Y = (v: number) => C("n", "y", v);
  it("默认关闭；关着时第一个出完就结束", () => {
    expect(createUN(["甲", "乙"], { seed: 1 }).rules.playOut).toBe(false);
    const r1 = C("n", "r", 1);
    const s = run(setup(createUN(["甲", "乙", "丙"], { seed: 1 }), [[r1], [Y(3)], [Y(4)]], C("n", "r", 9)), { type: "PLAY", actor: 0, id: r1.id });
    expect(s.phase).toBe("FINISHED");
    expect(s.results[0].order).toBeUndefined();
  });
  it("出完的人记名次退场，其余人接着打到只剩一人", () => {
    const r1 = C("n", "r", 1), r2 = C("n", "r", 2), y5 = Y(5);
    let s = setup(createUN(["甲", "乙", "丙"], { seed: 1, rules: P() }), [[r1], [r2, y5], [Y(4), C("w", null)]], C("n", "r", 9));
    s = run(s, { type: "PLAY", actor: 0, id: r1.id });
    expect(s.phase).toBe("PLAY");
    expect(s.players[0].place).toBe(1);
    expect(viewForUN(s, 0).playable).toEqual([]);
    expect(() => run(s, { type: "CATCH", actor: 0, target: 1 })).toThrow("出完");
    s = run(s, { type: "PLAY", actor: 1, id: r2.id, uno: true });
    expect(s.turn).toBe(2);
    s = run(s, { type: "PLAY", actor: 2, id: s.players[2].hand[1].id, color: "y", uno: true });
    expect(s.turn).toBe(1); // 跳过已经出完的甲
    s = run(s, { type: "PLAY", actor: 1, id: y5.id });
    expect(s.phase).toBe("FINISHED");
    expect(s.ranking).toEqual([0, 1, 2]);
    expect(s.results[0].order).toEqual([0, 1, 2]);
  });
  it("最后一张是 +2：罚牌只算一次，下家照常可以接", () => {
    const d2 = C("d2", "r"), e2 = C("d2", "b");
    let s = setup(createUN(["甲", "乙", "丙"], { seed: 1, rules: P() }), [[d2], [e2, Y(1), Y(2)], [Y(4), Y(6)]], C("n", "r", 9));
    s = run(s, { type: "PLAY", actor: 0, id: d2.id });
    expect([s.pending, s.turn]).toEqual([2, 1]);
    s = run(s, { type: "PLAY", actor: 1, id: e2.id }, { type: "DRAW", actor: 2 });
    expect(s.players[2].hand.length).toBe(6);
    expect(s.turn).toBe(1);
  });
  it("最后一张让本局结束时，剩下的人先摸罚牌再算分", () => {
    const d2 = C("d2", "r");
    const s = run(setup(createUN(["甲", "乙"], { seed: 1, rules: P() }), [[d2], [Y(3)]], C("n", "r", 9)), { type: "PLAY", actor: 0, id: d2.id });
    expect(s.phase).toBe("FINISHED");
    expect(s.results[0].hands[1].length).toBe(3);
  });
  it("最后一张是反转 / 全员跳过：轮到下一个还在场的人", () => {
    const rev = C("rev", "r"), all = C("skall", "r");
    let s = setup(createUN(["甲", "乙", "丙"], { seed: 1, rules: P() }), [[rev], [Y(1), Y(2)], [Y(4), Y(6)]], C("n", "r", 9));
    expect(run(s, { type: "PLAY", actor: 0, id: rev.id }).turn).toBe(2);
    s = setup(createUN(["甲", "乙", "丙"], { seed: 1, rules: P({ mode: "mercy" }) }), [[all], [Y(1), Y(2)], [Y(4), Y(6)]], C("n", "r", 9));
    const end = run(s, { type: "PLAY", actor: 0, id: all.id });
    expect(end.turn).toBe(1);
    expect(end.log.some((e) => e.t === "skip")).toBe(false); // 出完了，不能再说「再出一张」
  });
  it("最后一张翻转、翻出万能牌：出完的人还能选颜色", () => {
    const f = C("flip", "r");
    let s = setup(createUN(["甲", "乙", "丙"], { seed: 1, rules: P({ mode: "flip" }) }), [[f], [], []], C("n", "r", 9));
    s.players[1].hand = [s.deck.pop()!, s.deck.pop()!];
    s.players[2].hand = [s.deck.pop()!, s.deck.pop()!];
    s.other[f.id] = { k: "w", c: null, v: 0 };
    s.other[s.discard[0].id] = { k: "n", c: "p", v: 1 };
    s = run(s, { type: "PLAY", actor: 0, id: f.id });
    expect([s.phase, s.players[0].place]).toEqual(["ROULETTE", 1]);
    expect(botMove(s, 0, rng(1))?.type).toBe("PICK");
    s = run(s, { type: "PICK", actor: 0, color: "t" });
    expect([s.phase, s.turn, s.color]).toEqual(["PLAY", 1, "t"]);
  });
  it("计分制：每个出完的人都拿走那一刻其他人手里的牌分", () => {
    const r1 = C("n", "r", 1), r2 = C("n", "r", 2);
    const s = run(setup(createUN(["甲", "乙", "丙"], { seed: 1, rules: P({ target: 500 }) }), [[r1], [r2], [Y(4), Y(6)]], C("n", "r", 9)),
      { type: "PLAY", actor: 0, id: r1.id }, { type: "PLAY", actor: 1, id: r2.id });
    expect(s.phase).toBe("ROUND_END");
    expect(s.results[0].scores).toEqual([12, 10, 0]);
  });
  for (const mode of ["classic", "mercy", "flip"] as const) it(`${mode}：全人机 200 局都能打完，名次完整`, () => {
    for (let g = 0; g < 200; g++) {
      const n = 2 + (g % 9);
      let s = createUN(Array.from({ length: n }, (_, i) => `机${i}`), { seed: g + 1, rules: P({ mode, sevenZero: g % 2 === 0, jumpIn: g % 3 === 0, drawUntil: g % 4 === 0, stack: g % 5 !== 0, target: g % 7 === 0 ? 500 : 0 }) });
      const r = rng(g * 13 + 5);
      let steps = 0;
      while (s.phase !== "FINISHED") {
        if (++steps > 30000) throw new Error(`第 ${g} 局卡住`);
        let c: Command | null = null;
        for (let i = 0; i < n && !c; i++) c = botMove(s, (s.turn + i) % n, r, g % 2 ? "easy" : "normal");
        if (!c) throw new Error(`第 ${g} 局没人能动：${s.phase}`);
        s = reduceUN(s, c);
        if (s.phase === "PLAY") {
          expect(s.players[s.turn].place).toBeNull();
          expect(s.players[s.turn].out).toBe(false);
          expect(s.deck.length + s.discard.length + s.aside.length + s.players.reduce((t, p) => t + p.hand.length, 0)).toBe(mode === "mercy" ? 168 : mode === "flip" ? 112 : 108);
        }
      }
      const last = s.results[s.results.length - 1];
      expect([...last.order!].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
      expect(s.players.filter((p) => p.place === null && !p.out).length).toBeLessThanOrEqual(1);
    }
  });
});

describe("人机整局", () => {
  for (const mode of ["classic", "mercy", "flip"] as const) {
    it(`${mode}：全人机 300 局不卡死、牌数守恒`, () => {
      for (let g = 0; g < 300; g++) {
        const n = 2 + (g % 9);
        const rules = mode === "flip" ? { mode, jumpIn: g % 2 === 0, stack: g % 3 !== 0, challenge: g % 4 !== 0, drawUntil: g % 5 === 0, target: (g % 7 === 0 ? 500 : 0) as 0 | 500 } : mode === "classic" ? { sevenZero: g % 2 === 0, jumpIn: g % 3 === 0, drawUntil: g % 4 === 0, stack: g % 5 !== 0, target: (g % 7 === 0 ? 500 : 0) as 0 | 500 } : { mode, jumpIn: g % 2 === 0 };
        let s = createUN(Array.from({ length: n }, (_, i) => `机${i}`), { seed: g + 1, rules });
        const r = rng(g * 13 + 5);
        let steps = 0;
        while (s.phase !== "FINISHED") {
          if (++steps > 20000) throw new Error(`第 ${g} 局卡住`);
          let moved = false;
          for (let i = 0; i < n && !moved; i++) {
            const seat = (s.turn + i) % n;
            const c = botMove(s, seat, r, g % 2 ? "easy" : "normal");
            if (!c) continue;
            s = reduceUN(s, c);
            moved = true;
          }
          if (!moved) throw new Error(`第 ${g} 局没人能动：${s.phase}`);
          if (s.phase === "PLAY" || s.phase === "ROULETTE") {
            const total = s.deck.length + s.discard.length + s.aside.length + s.players.reduce((t, p) => t + p.hand.length, 0);
            expect(total).toBe(mode === "mercy" ? 168 : mode === "flip" ? 112 : 108);
            if (mode === "flip") expect(Object.keys(s.other).length).toBe(112);
          }
        }
        expect(s.ranking!.length).toBe(n);
      }
    });
  }
});
