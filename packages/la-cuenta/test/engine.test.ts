import { describe, expect, it } from "vitest";
import {
  botGrab, botMove, buildDeck, callState, createLC, emptyTable, reduceLC, startMoney, tableTotal, tipsPending, viewForLC, whyNot, wineTotal,
  type Card, type Cat, type Command, type Kind, type LCState,
} from "../src/index.ts";

let nextId = 1000;
const card = (k: Kind, p?: number, c?: Cat): Card => ({ id: nextId++, k, ...(p === undefined ? {} : { p }), ...(c === undefined ? {} : { c }) });
const veg = (p: number) => card("dish", p, 0), meat = (p: number) => card("dish", p, 1), fish = (p: number) => card("dish", p, 2);
/** 指定手牌的牌局，0 号先手 */
function game(hands: Card[][], over: Partial<LCState> = {}): LCState {
  const s = createLC(hands.map((_, i) => "玩家" + i), { seed: 1 });
  hands.forEach((h, i) => { s.players[i].hand = [...h]; });
  s.turn = 0; s.log = [];
  return { ...s, ...over };
}
const play = (s: LCState, actor: number, c: Card, more: { ups?: number; cat?: Cat } = {}) => reduceLC(s, { type: "PLAY", actor, id: c.id, ...more });

describe("牌表", () => {
  it("一共 100 张，特殊牌 42 张", () => {
    const deck = buildDeck();
    expect(deck).toHaveLength(100);
    const n = (k: Kind) => deck.filter((c) => c.k === k).length;
    expect([n("dish"), n("wine"), n("burnt"), n("reverse"), n("upgrade"), n("wc"), n("coffee"), n("cake"), n("half"), n("split"), n("tip")]).toEqual([48, 10, 8, 4, 4, 5, 10, 1, 3, 1, 6]);
  });
  it("红酒价格和开局钱", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(wineTotal)).toEqual([30, 60, 120, 180, 240, 270, 300]);
    expect([3, 4, 5, 6, 7, 8].map((n) => startMoney(n))).toEqual([900, 1000, 1100, 1200, 1300, 1400]);
    expect(startMoney(5, true)).toBe(550);
  });
});

describe("出牌", () => {
  it("同类菜不能更便宜，同价可以；别的类不受影响；出牌后不补牌", () => {
    const a = veg(40), b = veg(30), c = veg(40), d = meat(10);
    let s = play(game([[a, veg(10)], [b, c, d], [d]]), 0, a);
    expect(s.players[0].hand).toHaveLength(1);
    expect(() => play(s, 1, b)).toThrow("40 以上");
    s = play(s, 1, c);
    expect(whyNot(s.table, meat(10))).toBe("");
  });
  it("升级翻倍、可叠加，下一张按翻倍后的价", () => {
    const a = veg(30), u1 = card("upgrade"), u2 = card("upgrade"), b = veg(100);
    const s = play(game([[a, u1, u2, veg(10)], [b], [veg(10)]]), 0, a, { ups: 2 });
    expect(tableTotal(s.table)).toBe(120);
    expect(s.table.count).toBe(3);
    expect(() => play(s, 1, b)).toThrow("120 以上");
    expect(whyNot(emptyTable(), u1)).not.toBe("");
  });
  it("德文版规则书的例子：桌上 50，30 配升级算 60 能出；不配或还不够就不能", () => {
    const a = veg(50), b = veg(30), u = card("upgrade"), low = veg(20);
    let s = play(game([[a, veg(10)], [b, low, u], [veg(40), veg(70)]]), 0, a);
    expect(callState(s, 1, s.players[1].hand)).toBe("no");
    expect(() => play(s, 1, b)).toThrow("50 以上");
    expect(() => play(s, 1, low, { ups: 1 })).toThrow("50 以上");
    s = play(s, 1, b, { ups: 1 });
    expect([s.table.top[0], tableTotal(s.table), s.table.count]).toEqual([60, 110, 3]);
    expect(() => play(s, 2, s.players[2].hand[0])).toThrow("60 以上");
  });
  it("手里没有够价的菜，但配升级能出，就不算没牌可出", () => {
    const a = veg(50), u = card("upgrade");
    const s = play(game([[a, veg(10)], [veg(30), u], [veg(10)]]), 0, a);
    expect(() => reduceLC(s, { type: "CALL", actor: 1 })).toThrow();
    expect(botMove(s, 1, () => 0.5)).toMatchObject({ type: "PLAY", ups: 1 });
  });
  it("烧焦锁一类菜并打折，折扣也能升级；总价负数不倒找", () => {
    const b = card("burnt", -70), up = card("upgrade"), v = veg(100);
    let s = game([[b, up, veg(10)], [v], [meat(10)]]);
    expect(() => play(s, 0, b)).toThrow("哪一类");
    s = play(s, 0, b, { cat: 0, ups: 1 });
    expect(tableTotal(s.table)).toBe(-140);
    expect(viewForLC(s, 1).total).toBe(0);
    expect(() => play(s, 1, v)).toThrow("烧焦");
    s = reduceLC(s, { type: "CALL", actor: 1 });
    expect(s.bill).toMatchObject({ forced: true, reward: false });
    expect(s.players[1].money).toBe(900);
  });
  it("咖啡要三类都上过，烧焦不算上过；之后只能咖啡或厕所", () => {
    const t = { ...emptyTable(), served: [true, true, false] as [boolean, boolean, boolean], locked: [false, false, true] as [boolean, boolean, boolean] };
    expect(whyNot(t, card("coffee"))).toContain("海鲜");
    const k = { ...emptyTable(), served: [true, true, true] as [boolean, boolean, boolean], coffee: true };
    expect(whyNot(k, card("coffee"))).toBe("");
    expect(whyNot(k, card("wc"))).toBe("");
    for (const c of [card("wine"), veg(100), card("cake"), card("reverse"), card("burnt", -10)]) expect(whyNot(k, c)).not.toBe("");
  });
  it("换方向只管这一轮", () => {
    const r = card("reverse");
    let s = play(game([[r, veg(10)], [veg(10)], []]), 0, r);
    expect(s.turn).toBe(2);
    s = reduceLC(s, { type: "CALL", actor: 2 });
    s = reduceLC(s, { type: "CLEANUP", actor: 2 });
    expect([s.dir, s.turn, s.round]).toEqual([1, 2, 2]);
  });
  it("寿星加 40，不再轮到，也不能买单、不能被拉去分账", () => {
    const k = card("cake");
    let s = play(game([[k, veg(10)], [veg(10), veg(20)], [veg(20), veg(30)]]), 0, k);
    expect(tableTotal(s.table)).toBe(40);
    s = play(s, 1, s.players[1].hand[0]);
    s = play(s, 2, s.players[2].hand[0]);
    expect(s.turn).toBe(1);
    expect(callState(s, 0, s.players[0].hand)).toBe("no");
    expect(callState(s, 2, s.players[2].hand)).toBe("grab");
  });
  it("寿星有牌能出时会轮到他，可以出也可以跳过；别人不能跳过", () => {
    const k = card("cake"), w = card("wine");
    let s = play(game([[k, w, veg(10)], [veg(10), veg(20)], [veg(20), veg(30)]]), 0, k);
    expect(() => reduceLC(s, { type: "PASS", actor: 1 })).toThrow();
    s = play(s, 1, s.players[1].hand[0]);
    s = play(s, 2, s.players[2].hand[0]);
    expect(s.turn).toBe(0);
    expect(callState(s, 0, s.players[0].hand)).toBe("no");
    expect(reduceLC(s, { type: "PASS", actor: 0 }).turn).toBe(1);
    const t = play(s, 0, w);
    expect([t.turn, tableTotal(t.table)]).toEqual([1, 100]);
  });
  it("上厕所到自己下次行动前不能买单", () => {
    const w = card("wc");
    let s = play(game([[w, veg(10)], [veg(10), veg(20)], [veg(20), veg(30)]]), 0, w);
    s = play(s, 1, s.players[1].hand[0]);
    expect(() => reduceLC(s, { type: "CALL", actor: 0 })).toThrow();
    s = play(s, 2, s.players[2].hand[0]);
    expect(s.players[0].wc).toBe(false);
    expect(callState(s, 0, s.players[0].hand)).toBe("forced");
  });
});

/** 三人各出一张，桌上 veg10 veg20 veg30，共 60 */
function threePlayed(extra: [Card[], Card[], Card[]]) {
  const a = veg(10), b = veg(20), c = veg(30);
  let s = game([[a, veg(100), ...extra[0]], [b, veg(100), ...extra[1]], [c, veg(100), ...extra[2]]]);
  s = play(s, 0, a); s = play(s, 1, b);
  expect(callState(s, 0, s.players[0].hand)).toBe("no");
  return play(s, 2, c);
}
describe("买单", () => {
  it("够人数后谁都能抢，价格对不上要重看", () => {
    const s = threePlayed([[], [], []]);
    expect(() => reduceLC(s, { type: "CALL", actor: 2, seen: 50 })).toThrow("价格变了");
    const t = reduceLC(s, { type: "CALL", actor: 2, seen: 60 });
    expect(t.bill).toMatchObject({ payer: 2, reward: true, forced: false });
    expect(() => reduceLC(t, { type: "CALL", actor: 1, seen: 60 })).toThrow("已经有人");
  });
  it("只能自己回合买单：别人的回合抢不了，轮到自己且牌数够才行；没牌可出照样必须买", () => {
    const rules = { short: false, blind: false, ownTurn: true };
    let s = game([[veg(10), veg(90)], [veg(20), veg(90)], [veg(30), veg(90)]], { rules });
    expect(() => reduceLC(s, { type: "CALL", actor: 0 })).toThrow("牌还不够");
    s = play(s, 0, s.players[0].hand[0]);
    s = play(s, 1, s.players[1].hand[0]);
    s = play(s, 2, s.players[2].hand[0]);
    expect(s.turn).toBe(0);
    expect([0, 1, 2].map((i) => callState(s, i, s.players[i].hand))).toEqual(["grab", "no", "no"]);
    expect(callState(viewForLC(s, 1), 1, s.players[1].hand)).toBe("no");
    expect(() => reduceLC(s, { type: "CALL", actor: 1 })).toThrow("自己回合");
    expect(botGrab(s, 1, 0)).toBeNull();
    const paid = reduceLC(s, { type: "CALL", actor: 0 });
    expect(paid.bill).toMatchObject({ payer: 0, reward: true, forced: false, base: 60 });
    // 牌数没够，但轮到自己一张都出不了：照样必须买
    const top = veg(50), stuck = play(game([[top], [veg(10)], [veg(90)]], { rules }), 0, top);
    expect(callState(stuck, 1, stuck.players[1].hand)).toBe("forced");
    expect(reduceLC(stuck, { type: "CALL", actor: 1 }).bill).toMatchObject({ payer: 1, reward: false, forced: true });
  });
  it("小费按最便宜的菜算，能连加；买单人和厕所里的人不能加", () => {
    let s = threePlayed([[card("tip"), card("tip")], [card("tip")], [card("tip")]]);
    s.players[1].wc = true;
    s = reduceLC(s, { type: "CALL", actor: 2 });
    expect(s.phase).toBe("TIPS");
    expect(() => reduceLC(s, { type: "TIP", actor: 2 })).toThrow();
    expect(() => reduceLC(s, { type: "TIP", actor: 1 })).toThrow();
    s = reduceLC(reduceLC(s, { type: "TIP", actor: 0 }), { type: "TIP", actor: 0 });
    expect(tipsPending(s)).toBe(false);
    s = reduceLC(s, { type: "CLOSE_TIPS", actor: -1 });
    expect(s.players[2].money).toBe(820);
    expect(s.phase).toBe("CLEANUP");
  });
  it("一人一半：多的一块归喊买单的人", () => {
    let s = threePlayed([[], [], [card("half")]]);
    s.table.placed[0].card = { ...s.table.placed[0].card, p: 11 };
    s = reduceLC(reduceLC(s, { type: "CALL", actor: 2 }), { type: "CLOSE_TIPS", actor: -1 });
    expect(s.phase).toBe("SPLIT");
    expect(() => reduceLC(s, { type: "PAY", actor: 2, mode: "half", target: 2 })).toThrow();
    expect(() => reduceLC(s, { type: "PAY", actor: 2, mode: "split" })).toThrow();
    s = reduceLC(s, { type: "PAY", actor: 2, mode: "half", target: 0 });
    expect(s.phase).toBe("TIPS");
    s = reduceLC(s, { type: "CLOSE_TIPS", actor: -1 });
    expect(s.bill!.pays).toEqual([{ seat: 2, amount: 31, left: 869 }, { seat: 0, amount: 30, left: 870 }]);
  });
  it("全桌平摊向上取整，不算厕所里的人", () => {
    let s = threePlayed([[], [], [card("split")]]);
    s.players[1].wc = true;
    s.table.placed[0].card = { ...s.table.placed[0].card, p: 11 };
    s = reduceLC(reduceLC(s, { type: "CALL", actor: 2 }), { type: "CLOSE_TIPS", actor: -1 });
    s = reduceLC(reduceLC(s, { type: "PAY", actor: 2, mode: "split" }), { type: "CLOSE_TIPS", actor: -1 });
    expect(s.players.map((p) => p.money)).toEqual([869, 900, 869]);
  });
  it("亮出分账牌后还能加小费，大家按新总价分；一顿只能用一张分账牌", () => {
    let s = threePlayed([[card("tip")], [card("tip")], [card("half"), card("half")]]);
    s = reduceLC(s, { type: "CALL", actor: 2 });
    s = reduceLC(reduceLC(s, { type: "TIP_DONE", actor: 0 }), { type: "CLOSE_TIPS", actor: -1 });
    s = reduceLC(s, { type: "PAY", actor: 2, mode: "half", target: 0 });
    expect(s.bill).toMatchObject({ plan: { mode: "half", target: 0 }, mode: null, done: [] });
    expect(() => reduceLC(s, { type: "PAY", actor: 2, mode: "half", target: 1 })).toThrow();
    expect(botMove(s, 0)).toEqual({ type: "TIP_DONE", actor: 0 });
    s = reduceLC(reduceLC(s, { type: "TIP", actor: 1 }), { type: "CLOSE_TIPS", actor: -1 });
    expect(s.phase).toBe("CLEANUP");
    expect(s.players.map((p) => p.money)).toEqual([865, 900, 865]);
  });
  it("寿星不用付钱，但能加小费", () => {
    let s = threePlayed([[card("tip")], [], []]);
    s.players[0].birthday = true;
    s = reduceLC(reduceLC(s, { type: "CALL", actor: 2 }), { type: "TIP", actor: 0 });
    expect(s.bill!.total).toBe(70);
  });
  it("牌数够：任选弃牌、上限加一、先开下一轮；其他人补满", () => {
    let s = threePlayed([[], [], []]);
    s = reduceLC(reduceLC(s, { type: "CALL", actor: 2 }), { type: "CLOSE_TIPS", actor: -1 });
    const keep = s.players[2].hand[0].id;
    expect(() => reduceLC(s, { type: "CLEANUP", actor: 2, drop: [99999] })).toThrow();
    s = reduceLC(s, { type: "CLEANUP", actor: 2, drop: [] });
    expect(s.players.map((p) => p.hand.length)).toEqual([5, 5, 6]);
    expect(s.players[2].hand.some((c) => c.id === keep)).toBe(true);
    expect(s.turn).toBe(2);
  });
  it("牌数不够被迫买单：手牌全换，没有奖励", () => {
    const a = veg(100), junk = card("tip");
    let s = play(game([[a], [junk, veg(10)], [veg(10)]]), 0, a);
    s = reduceLC(s, { type: "CALL", actor: 1 });
    s = reduceLC(s, { type: "CLOSE_TIPS", actor: -1 });
    s = reduceLC(s, { type: "CLEANUP", actor: 1, drop: [] });
    expect(s.players[1].hand).toHaveLength(5);
    expect(s.players[1].hand.some((c) => c.id === junk.id)).toBe(false);
  });
  it("钱花光马上结束，剩钱最多的人赢，可以并列", () => {
    let s = threePlayed([[], [], []]);
    s.players[2].money = 50;
    s = reduceLC(reduceLC(s, { type: "CALL", actor: 2 }), { type: "CLOSE_TIPS", actor: -1 });
    expect(s.phase).toBe("FINISHED");
    expect(s.players[2].money).toBe(0);
    expect(s.winners).toEqual([0, 1]);
    expect(() => reduceLC(s, { type: "CLEANUP", actor: 2 })).toThrow();
  });
  it("桌上没有菜就没有小费环节", () => {
    const w = card("wine");
    let s = play(game([[w], [card("coffee")], [card("tip")]]), 0, w);
    s = reduceLC(s, { type: "CALL", actor: 1 });
    expect(s.phase).toBe("CLEANUP");
  });
});

describe("隐私和整局", () => {
  it("别人的手牌、谁有小费都不下发；盲账单藏总价", () => {
    let s = threePlayed([[card("tip")], [], []]);
    const v = viewForLC({ ...s, rules: { short: false, blind: true, ownTurn: false } }, 1);
    expect(v.total).toBeNull();
    expect(v.table.placed).toHaveLength(1);
    s = reduceLC(s, { type: "CALL", actor: 2 });
    s = reduceLC(s, { type: "TIP_DONE", actor: 0 });
    const text = JSON.stringify(viewForLC(s, 1));
    for (const c of s.players[0].hand) expect(text).not.toContain(`"id":${c.id},`);
    expect(text).not.toContain('"done"');
  });
  it("开轮没牌可出会重抽到能出为止", () => {
    for (let seed = 0; seed < 200; seed++) {
      const s = createLC(["a", "b", "c"], { seed });
      expect(s.players[0].hand.some((c) => whyNot(s.table, c) === "")).toBe(true);
    }
  });
  it("3 到 8 人机器人都能打完，100 张牌一张不多一张不少，重放结果一致", () => {
    for (let n = 3; n <= 8; n++) for (let g = 0; g < 4; g++) {
      const names = Array.from({ length: n }, (_, i) => "人" + i), opts = { seed: g * 97 + n, start: g % n, rules: { short: g === 3, blind: g === 2, ownTurn: g === 1 } };
      let s = createLC(names, opts), steps = 0;
      const cmds: Command[] = [];
      while (s.phase !== "FINISHED") {
        expect(++steps).toBeLessThan(4000);
        let c: Command | null = null;
        for (let i = 0; i < n && !c; i++) c = botGrab(s, i, ((steps * 37 + i * 11) % 100) / 100) ?? botMove(s, i, () => 0.5);
        if (!c) c = { type: "CLOSE_TIPS", actor: -1 };
        s = reduceLC(s, c); cmds.push(c);
        const held = [...s.deck, ...s.discard, ...s.players.flatMap((p) => p.hand), ...s.table.placed.flatMap((p) => [p.card, ...p.ups])];
        expect(new Set(held.map((x) => x.id)).size).toBe(100);
        expect(held).toHaveLength(100);
      }
      expect(cmds.reduce(reduceLC, createLC(names, opts))).toEqual(s);
    }
  }, 30_000);
});
