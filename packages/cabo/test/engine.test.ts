import { describe, expect, it } from "vitest";
import { botMove } from "../src/bot.ts";
import { createCB, DECK_SIZE, reduceCB, rng, shuffledDeck, SNAP_MS, viewForCB, type CBState, type Command } from "../src/index.ts";

const run = (s: CBState, ...cmds: Command[]) => cmds.reduce(reduceCB, s);
/** 两人都看完牌，进入出牌 */
function ready(s: CBState) {
  for (let i = 0; i < s.players.length; i++) {
    if (!s.players[i].looked.length) s = run(s, { type: "LOOK", actor: i, idx: [0, 1] });
    s = run(s, { type: "READY", actor: i });
  }
  return s;
}
/** 直接改某人的手牌点数（测试用） */
function setRow(s: CBState, seat: number, vals: number[]) {
  s.players[seat].row = vals.map((v, i) => ({ c: { id: 900 + seat * 10 + i, v }, up: false }));
  return s;
}
const topDeck = (s: CBState, v: number) => { s.deck[s.deck.length - 1] = { id: 999, v }; return s; };

describe("牌库", () => {
  it("52 张：0 和 13 各 2 张，1–12 各 4 张", () => {
    const d = shuffledDeck(1);
    expect(d.length).toBe(52);
    expect(DECK_SIZE).toBe(52);
    const count = (v: number) => d.filter((c) => c.v === v).length;
    expect(count(0)).toBe(2);
    expect(count(13)).toBe(2);
    for (let v = 1; v <= 12; v++) expect(count(v)).toBe(4);
  });
  it("同一种子洗出同样的牌", () => expect(shuffledDeck(7)).toEqual(shuffledDeck(7)));
});

describe("开局", () => {
  it("每人 4 张，翻一张弃牌，先看 2 张再开始", () => {
    let s = createCB(["甲", "乙", "丙"], { seed: 3 });
    expect(s.players.every((p) => p.row.length === 4)).toBe(true);
    expect(s.discard.length).toBe(1);
    expect(s.deck.length).toBe(52 - 12 - 1);
    expect(() => run(s, { type: "LOOK", actor: 0, idx: [0] })).toThrow();
    s = run(s, { type: "LOOK", actor: 0, idx: [1, 3] });
    const v = viewForCB(s, 0);
    expect(v.peek.map((x) => x.idx)).toEqual([1, 3]);
    expect(viewForCB(s, 1).peek).toEqual([]);
    expect(() => run(s, { type: "DRAW", actor: 0 })).toThrow();
    s = ready(s);
    expect(s.phase).toBe("TURN");
    expect(viewForCB(s, 0).peek).toEqual([]);
  });
  it("两人局可开 6 张看 3 张；三人以上自动关掉", () => {
    const s = createCB(["甲", "乙"], { seed: 1, rules: { six: true } });
    expect(s.players[0].row.length).toBe(6);
    expect(() => run(s, { type: "LOOK", actor: 0, idx: [0, 1] })).toThrow();
    expect(createCB(["甲", "乙", "丙"], { seed: 1, rules: { six: true } }).players[0].row.length).toBe(4);
  });
  it.each([false, true])("开局查看位置公开、点数保密，确认后保留到开局完成（六张=%s）", (six) => {
    let s = createCB(["甲", "乙"], { seed: 37, rules: { six } });
    const chosen = six ? [0, 2, 5] : [1, 3];
    expect(viewForCB(s, 1).players[0].openingLook).toEqual([]);
    s = run(s, { type: "LOOK", actor: 0, idx: chosen });
    for (const seat of [0, 1, -1]) {
      const v = viewForCB(s, seat);
      expect(v.players[0].openingLook).toEqual(chosen);
      expect(v.players[0].row.every((x) => x.v === null)).toBe(true);
      expect(v.peek.map((x) => x.idx)).toEqual(seat === 0 ? chosen : []);
    }
    s = run(s, { type: "READY", actor: 0 });
    expect(viewForCB(s, 0).peek).toEqual([]);
    expect(viewForCB(s, 1).players[0].openingLook).toEqual(chosen);
    s = run(s, { type: "LOOK", actor: 1, idx: chosen }, { type: "READY", actor: 1 });
    expect(s.phase).toBe("TURN");
    expect(viewForCB(s, 0).players.every((p) => p.openingLook?.length === 0)).toBe(true);
  });
  it("别人看不到我的暗牌点数", () => {
    const s = ready(createCB(["甲", "乙"], { seed: 5 }));
    expect(viewForCB(s, 1).players[0].row.every((x) => x.v === null)).toBe(true);
  });
});

describe("回合", () => {
  it("摸牌后换掉一张：旧牌进弃牌堆，新牌暗放", () => {
    let s = ready(createCB(["甲", "乙"], { seed: 2 }));
    s = topDeck(setRow(s, 0, [9, 1, 2, 3]), 0);
    s = run(s, { type: "DRAW", actor: 0 });
    expect(viewForCB(s, 0).drawn?.v).toBe(0);
    expect(viewForCB(s, 1).drawn?.v).toBeNull();
    s = run(s, { type: "REPLACE", actor: 0, idx: [0] });
    expect(s.players[0].row[0]).toMatchObject({ c: { v: 0 }, up: false });
    expect(s.discard.at(-1)?.v).toBe(9);
    expect(s.turn).toBe(1);
  });
  it("从弃牌堆拿的牌明放、必须换；专家模式暗放", () => {
    for (const expert of [false, true]) {
      let s = ready(createCB(["甲", "乙"], { seed: 2, rules: { expert } }));
      s.discard.push({ id: 998, v: 1 });
      s = run(s, { type: "TAKE", actor: 0 });
      expect(() => run(s, { type: "DISCARD", actor: 0 })).toThrow();
      s = run(s, { type: "REPLACE", actor: 0, idx: [2] });
      expect(s.players[0].row[2].up).toBe(!expert);
    }
  });
  it("默认记忆版；明牌版可选", () => {
    expect(createCB(["甲", "乙"], { seed: 1 }).rules.expert).toBe(true);
    expect(createCB(["甲", "乙"], { seed: 1, rules: { expert: false } }).rules.expert).toBe(false);
  });
  it("一次换掉多张同点数的牌", () => {
    let s = ready(createCB(["甲", "乙"], { seed: 2 }));
    s = topDeck(setRow(s, 0, [5, 8, 5, 5]), 2);
    s = run(s, { type: "DRAW", actor: 0 }, { type: "REPLACE", actor: 0, idx: [0, 2, 3] });
    expect(s.players[0].row.map((x) => x.c.v)).toEqual([2, 8]);
    expect(s.discard.slice(-3).map((c) => c.v)).toEqual([5, 5, 5]);
  });
  it("换多张不全相同：翻开放回、新牌放最右；试 3 张以上再罚一张", () => {
    let s = ready(createCB(["甲", "乙"], { seed: 2 }));
    s = topDeck(setRow(s, 0, [5, 8, 6, 5]), 2);
    const before = s.deck.length;
    let t = run(s, { type: "DRAW", actor: 0 }, { type: "REPLACE", actor: 0, idx: [0, 1] });
    expect(t.players[0].row.map((x) => x.c.v)).toEqual([5, 8, 6, 5, 2]);
    expect(t.players[0].row.map((x) => x.up)).toEqual([false, false, false, false, false]);
    expect(t.deck.length).toBe(before - 1);
    t = run(s, { type: "DRAW", actor: 0 }, { type: "REPLACE", actor: 0, idx: [0, 1, 2] });
    expect(t.players[0].row.length).toBe(6);
    expect(t.deck.length).toBe(before - 2);
  });
});

describe("技能牌", () => {
  it("7/8 看自己，只有本人看得到", () => {
    let s = ready(createCB(["甲", "乙"], { seed: 4 }));
    s = topDeck(s, 7);
    s = run(s, { type: "DRAW", actor: 0 }, { type: "DISCARD", actor: 0 });
    expect(s.phase).toBe("POWER");
    expect(() => run(s, { type: "SPY", actor: 0, owner: 1, idx: 0 })).toThrow();
    s = run(s, { type: "PEEK", actor: 0, idx: 3 });
    expect(viewForCB(s, 0).reveal?.v).toBe(s.players[0].row[3].c.v);
    expect(viewForCB(s, 1).reveal).toBeNull();
    s = run(s, { type: "DONE", actor: 0 });
    expect(s.turn).toBe(1);
  });
  it("从弃牌堆拿的技能牌不能发动", () => {
    let s = ready(createCB(["甲", "乙"], { seed: 4 }));
    s.discard.push({ id: 998, v: 9 });
    s = run(s, { type: "TAKE", actor: 0 }, { type: "REPLACE", actor: 0, idx: [0] });
    expect(s.phase).toBe("TURN");
    expect(s.turn).toBe(1);
  });
  it("11/12 标准规则只能拿自己的牌去换", () => {
    let s = ready(createCB(["甲", "乙", "丙"], { seed: 4 }));
    s = topDeck(s, 12);
    s = run(s, { type: "DRAW", actor: 0 }, { type: "DISCARD", actor: 0 });
    expect(() => run(s, { type: "SWAP", actor: 0, a: { owner: 1, idx: 0 }, b: { owner: 2, idx: 0 } })).toThrow();
    const mine = s.players[0].row[1].c.id, theirs = s.players[2].row[3].c.id;
    s = run(s, { type: "SWAP", actor: 0, a: { owner: 0, idx: 1 }, b: { owner: 2, idx: 3 } });
    expect(s.players[0].row[1].c.id).toBe(theirs);
    expect(s.players[2].row[3].c.id).toBe(mine);
  });
  it("开了「两个对手互换」可以换别人两人的牌；两人局自动关掉", () => {
    let s = ready(createCB(["甲", "乙", "丙"], { seed: 4, rules: { swapAny: true } }));
    s = topDeck(s, 11);
    s = run(s, { type: "DRAW", actor: 0 }, { type: "DISCARD", actor: 0 }, { type: "SWAP", actor: 0, a: { owner: 1, idx: 0 }, b: { owner: 2, idx: 0 } });
    expect(s.turn).toBe(1);
    expect(createCB(["甲", "乙"], { seed: 1, rules: { swapAny: true } }).rules.swapAny).toBe(false);
  });
  it("技能可以不用", () => {
    let s = ready(createCB(["甲", "乙"], { seed: 4 }));
    s = topDeck(s, 9);
    s = run(s, { type: "DRAW", actor: 0 }, { type: "DISCARD", actor: 0 }, { type: "SKIP", actor: 0 });
    expect(s.turn).toBe(1);
  });
});

describe("喊 Cabo 与计分", () => {
  const callRound = (mine: number[], theirs: number[], rules = {}) => {
    let s = ready(createCB(["甲", "乙"], { seed: 9, rules }));
    s = setRow(setRow(s, 0, mine), 1, theirs);
    s = run(s, { type: "CALL", actor: 0 });
    expect(s.turn).toBe(1);
    return run(s, { type: "DRAW", actor: 1 }, { type: "DISCARD", actor: 1 }, ...(s.deck.at(-1)!.v >= 7 && s.deck.at(-1)!.v <= 12 ? [{ type: "SKIP", actor: 1 } as Command] : []));
  };
  it("喊的人最低记 0，别人记牌面和", () => {
    const s = callRound([1, 1, 2, 0], [5, 5, 5, 5]);
    expect(s.phase).toBe("ROUND_END");
    expect(s.results[0].scores).toEqual([0, 20]);
  });
  it("平局也算喊的人最低", () => {
    const s = callRound([5, 5, 5, 5], [5, 5, 5, 5]);
    expect(s.results[0].scores).toEqual([0, 20]);
  });
  it("喊错罚 10 分", () => {
    const s = callRound([6, 6, 6, 6], [1, 1, 1, 1]);
    expect(s.results[0].scores).toEqual([34, 4]);
  });
  it("神风：两张 12 两张 13 自己 0 分，别人各 50", () => {
    const s = callRound([5, 5, 5, 5], [12, 13, 12, 13]);
    expect(s.results[0].kamikaze).toBe(1);
    expect(s.results[0].scores).toEqual([50, 0]);
  });
  it("结算后所有牌翻开，全员确认后下一局，本局最低分先手", () => {
    let s = callRound([6, 6, 6, 6], [1, 1, 1, 1]);
    expect(viewForCB(s, 0).players[1].row.every((x) => x.v !== null)).toBe(true);
    s = run(s, { type: "READY", actor: 0 }, { type: "READY", actor: 1 });
    expect(s.round).toBe(2);
    expect(s.phase).toBe("LOOK");
    expect(s.start).toBe(1);
  });
  it("累计正好 100 降到 50，每人只有一次；超过 100 结束", () => {
    let s = ready(createCB(["甲", "乙"], { seed: 9 }));
    s.players[1].total = 80;
    s = setRow(setRow(s, 0, [0, 0, 1, 1]), 1, [5, 5, 5, 5]);
    s = run(s, { type: "CALL", actor: 0 });
    s = topDeck(s, 3);
    s = run(s, { type: "DRAW", actor: 1 }, { type: "DISCARD", actor: 1 });
    expect(s.players[1].total).toBe(50);
    expect(s.results[0].resets).toEqual([1]);
    s.players[1].total = 80;
    s = run(s, { type: "READY", actor: 0 }, { type: "READY", actor: 1 });
    s = ready(s);
    s = setRow(setRow(s, 0, [0, 0, 1, 1]), 1, [5, 5, 5, 5]);
    // 先手是 0（本局 0 分）
    s = run(s, { type: "CALL", actor: s.turn });
    s = topDeck(s, 3);
    s = run(s, { type: "DRAW", actor: s.turn }, { type: "DISCARD", actor: s.turn });
    expect(s.players[1].total).toBe(100);
    expect(s.phase).toBe("ROUND_END");
  });
  it("短局：超过 50 结束，名次按总分", () => {
    let s = ready(createCB(["甲", "乙", "丙"], { seed: 9, rules: { target: 50 } }));
    s.players[2].total = 45;
    s = setRow(setRow(setRow(s, 0, [0, 0, 1, 1]), 1, [2, 2, 2, 2]), 2, [3, 3, 3, 3]);
    s = run(s, { type: "CALL", actor: 0 });
    for (const a of [1, 2]) { s = topDeck(s, 3); s = run(s, { type: "DRAW", actor: a }, { type: "DISCARD", actor: a }); }
    expect(s.phase).toBe("FINISHED");
    expect(s.ranking).toEqual([0, 1, 2]);
  });
  it("牌堆摸完本局结束", () => {
    let s = ready(createCB(["甲", "乙"], { seed: 9 }));
    s.deck = [{ id: 997, v: 3 }];
    s = run(s, { type: "DRAW", actor: 0 }, { type: "DISCARD", actor: 0 });
    expect(s.phase).toBe("ROUND_END");
    expect(s.results[0].endedBy).toBe("deck");
  });
  it("一局只能喊一次", () => {
    let s = ready(createCB(["甲", "乙", "丙"], { seed: 9 }));
    s = run(s, { type: "CALL", actor: 0 });
    expect(() => run(s, { type: "CALL", actor: 1 })).toThrow();
  });
});

describe("抢拍", () => {
  const base = () => {
    let s = ready(createCB(["甲", "乙", "丙"], { seed: 11, rules: { snap: true } }));
    s = setRow(setRow(s, 1, [4, 6, 6, 9]), 2, [6, 1, 2, 3]);
    s = topDeck(s, 6);
    return run(s, { type: "DRAW", actor: 0, now: 1000 }, { type: "DISCARD", actor: 0, now: 1000 });
  };
  it("拍对：牌进弃牌堆，只算最快的", () => {
    let s = base();
    s = run(s, { type: "SNAP", actor: 2, idx: 0, now: 1200 });
    expect(s.players[2].row.length).toBe(3);
    expect(() => run(s, { type: "SNAP", actor: 1, idx: 1, now: 1300 })).toThrow();
  });
  it("拍错：翻开放回，再罚一张", () => {
    let s = base();
    s = run(s, { type: "SNAP", actor: 1, idx: 0, now: 1200 });
    expect(s.players[1].row.length).toBe(5);
    expect(s.players[1].row[0].up).toBe(false);
  });
  it("抢拍时间内下一位不能行动", () => {
    const s = base();
    expect(() => run(s, { type: "DRAW", actor: 1, now: 1000 + SNAP_MS - 1 })).toThrow();
    expect(run(s, { type: "DRAW", actor: 1, now: 1000 + SNAP_MS }).phase).toBe("DRAWN");
  });
  it("没开抢拍不能拍", () => {
    let s = ready(createCB(["甲", "乙"], { seed: 11 }));
    s = run(s, { type: "DRAW", actor: 0 });
    expect(() => run(s, { type: "SNAP", actor: 1, idx: 0 })).toThrow();
  });
});

describe("新加的房间开关", () => {
  const callRound = (mine: number[], theirs: number[], rules = {}) => {
    let s = ready(createCB(["甲", "乙"], { seed: 9, rules }));
    s = setRow(setRow(s, 0, mine), 1, theirs);
    s = run(s, { type: "CALL", actor: 0 });
    return run(s, { type: "DRAW", actor: 1 }, { type: "DISCARD", actor: 1 }, ...(s.deck.at(-1)!.v >= 7 && s.deck.at(-1)!.v <= 12 ? [{ type: "SKIP", actor: 1 } as Command] : []));
  };
  it("平局算喊的人输：平局要罚分；严格最低仍记 0", () => {
    expect(callRound([5, 5, 5, 5], [5, 5, 5, 5], { tieLoses: true }).results[0].scores).toEqual([30, 20]);
    expect(callRound([1, 1, 1, 1], [5, 5, 5, 5], { tieLoses: true }).results[0].scores).toEqual([0, 20]);
  });
  it("喊错罚分可选 5/20/25，乱填按 10", () => {
    expect(callRound([6, 6, 6, 6], [1, 1, 1, 1], { penalty: 25 }).results[0].scores).toEqual([49, 4]);
    expect(callRound([6, 6, 6, 6], [1, 1, 1, 1], { penalty: 5 }).results[0].scores).toEqual([29, 4]);
    expect(createCB(["甲", "乙"], { seed: 1, rules: { penalty: 7 as never } }).rules.penalty).toBe(10);
  });
  it("固定 4 局：打满 4 局结束，不看分数，也不做 100 降 50", () => {
    let s = ready(createCB(["甲", "乙"], { seed: 3, rules: { rounds: 4 } }));
    for (let round = 1; round <= 4; round++) {
      s = setRow(setRow(s, 0, [13, 13, 13, 12]), 1, [13, 13, 13, 12]);
      s = run(s, { type: "CALL", actor: s.turn });
      const other = s.turn;
      s = run(s, { type: "DRAW", actor: other });
      s = run(s, { type: "DISCARD", actor: other });
      if (s.phase === "POWER") s = run(s, { type: "SKIP", actor: other });
      if (round < 4) {
        expect(s.phase).toBe("ROUND_END");
        s = ready(run(s, { type: "READY", actor: 0 }, { type: "READY", actor: 1 }));
      }
    }
    expect(s.phase).toBe("FINISHED");
    expect(s.players.some((p) => p.total > 100)).toBe(true);
    expect(s.results.length).toBe(4);
  });
  it("喊停锁牌：喊了的人的牌不能被换", () => {
    let s = ready(createCB(["甲", "乙", "丙"], { seed: 4, rules: { lockCaller: true } }));
    s = run(s, { type: "CALL", actor: 0 });
    s = topDeck(s, 12);
    s = run(s, { type: "DRAW", actor: 1 }, { type: "DISCARD", actor: 1 });
    expect(s.phase).toBe("POWER");
    expect(() => run(s, { type: "SWAP", actor: 1, a: { owner: 1, idx: 0 }, b: { owner: 0, idx: 0 } })).toThrow(/锁/);
    expect(run(s, { type: "SWAP", actor: 1, a: { owner: 1, idx: 0 }, b: { owner: 2, idx: 0 } }).turn).toBe(2);
  });
  const snapBase = (rules = {}) => {
    let s = ready(createCB(["甲", "乙", "丙"], { seed: 11, rules: { snap: true, ...rules } }));
    s = setRow(setRow(s, 1, [4, 6, 6, 9]), 2, [6, 1, 2, 3]);
    s = topDeck(s, 6);
    return run(s, { type: "DRAW", actor: 0, now: 1000 }, { type: "DISCARD", actor: 0, now: 1000 });
  };
  it("拍别人的牌：拍对了他那张进弃牌堆，自己挑一张扣着塞给他", () => {
    let s = snapBase({ snapOthers: true });
    expect(() => run(s, { type: "SNAP", actor: 1, owner: 2, idx: 0, now: 1100 })).toThrow();
    const gift = s.players[1].row[3].c.id;
    s = run(s, { type: "SNAP", actor: 1, owner: 2, idx: 0, give: 3, now: 1100 });
    expect(s.players[1].row.length).toBe(3);
    expect(s.players[2].row.length).toBe(4);
    expect(s.players[2].row[0].c.id).toBe(gift);
    expect(s.players[2].row[0].up).toBe(false);
    expect(s.discard.at(-1)!.v).toBe(6);
  });
  it("拍别人的牌拍错：那张翻开，自己罚牌；没开这个开关不能拍别人", () => {
    let s = snapBase({ snapOthers: true });
    s = run(s, { type: "SNAP", actor: 1, owner: 2, idx: 1, give: 0, now: 1100 });
    expect(s.players[2].row[1].up).toBe(false);
    expect(s.players[1].row.length).toBe(5);
    expect(() => run(snapBase(), { type: "SNAP", actor: 1, owner: 2, idx: 0, give: 0, now: 1100 })).toThrow();
  });
  it("拍错罚 2 张", () => {
    const s = run(snapBase({ snapTwo: true }), { type: "SNAP", actor: 1, idx: 0, now: 1200 });
    expect(s.players[1].row.length).toBe(6);
  });
  it("没开抢拍时，拍别人和罚 2 张两个开关自动不生效", () => {
    const s = createCB(["甲", "乙"], { seed: 1, rules: { snapOthers: true, snapTwo: true } });
    expect(s.rules.snapOthers).toBe(false);
    expect(s.rules.snapTwo).toBe(false);
  });
});

describe("人机整局", () => {
  it("2–5 人、各种变体都能打完，不出错", () => {
    const variants = [{}, { expert: true }, { snap: true }, { swapAny: true }, { target: 50 as const }, { six: true },
      { rounds: 4 as const, penalty: 25 as const, tieLoses: true }, { lockCaller: true, swapAny: true, snap: true, snapOthers: true, snapTwo: true }];
    let games = 0;
    for (let n = 2; n <= 5; n++) for (const rules of variants) for (let seed = 1; seed <= 6; seed++) {
      let s = createCB(Array.from({ length: n }, (_, i) => "人" + i), { seed: seed * 31 + n, rules });
      const r = rng(seed);
      let now = 0;
      for (let step = 0; step < 20000 && s.phase !== "FINISHED"; step++) {
        now += SNAP_MS;
        let moved = false;
        for (let i = 0; i < n && !moved; i++) {
          const c = botMove(s, i, r);
          if (c) { s = reduceCB(s, { ...c, now }); moved = true; }
        }
        expect(moved).toBe(true);
      }
      expect(s.phase).toBe("FINISHED");
      expect(s.ranking?.length).toBe(n);
      const cards = s.players.reduce((t, p) => t + p.row.length, 0) + s.deck.length + s.discard.length;
      expect(cards).toBe(52);
      games++;
    }
    expect(games).toBe(4 * variants.length * 6);
  });
});
