import { describe, expect, it } from "vitest";
import { BOARD, FAMILIES, applyGame, createGame, findDeal, matchesDeal, viewFor, type Family, type State } from "../src/index.ts";

const setup = (count = 3, seed = 12345) =>
  createGame(
    Array.from({ length: count }, (_, i) => ({ id: `p${i + 1}`, name: ["甲", "乙", "丙", "丁", "戊", "己"][i] })),
    seed,
  );

function place(s: State, space: number) {
  const first = s.seats.findIndex(x => x.id === s.turn);
  const actor = s.seats[(first + s.seats.length - 1) % s.seats.length].id;
  return applyGame(s, actor, { type: "PLACE", space });
}

function passAll(s: State): State {
  let cur = s;
  while (cur.pending) {
    const responder = cur.seats.find(p => p.id !== cur.pending!.actor && !cur.pending!.passes.includes(p.id))!;
    cur = applyGame(cur, responder.id, { type: "PASS" });
  }
  return cur;
}

describe("我是大老板标准版规则引擎", () => {
  it("照片棋盘 16 格的家族数与分红结构完整", () => {
    expect(BOARD).toHaveLength(16);
    for (const space of BOARD) {
      expect(space.groups.reduce((n, g) => n + g.count, 0)).toBe(space.investors);
      expect(space.dividends).toBe(space.investors + 1);
      expect(space.status).toBe("CONFIRMED");
      for (const group of space.groups) {
        expect(group.count).toBeLessThanOrEqual(group.families.length);
        expect(group.families.every(f => FAMILIES.includes(f))).toBe(true);
      }
    }
  });

  it("牌组为 98 张；3–6 人按规则分配投资人与公共投资人", () => {
    const s3 = setup(3);
    expect(s3.deck.length + s3.seats.reduce((n, p) => n + p.hand.length, 0)).toBe(98);
    expect(s3.seats.map(p => p.investors.length)).toEqual([2, 2, 2]);
    expect(s3.publicInvestors).toHaveLength(0);

    const s4 = setup(4);
    expect(s4.seats.map(p => p.investors.length)).toEqual([1, 1, 1, 1]);
    expect(s4.publicInvestors).toHaveLength(2);

    const s5 = setup(5);
    expect(s5.seats.map(p => p.investors.length)).toEqual([1, 1, 1, 1, 1]);
    expect(s5.publicInvestors).toHaveLength(1);

    const s6 = setup(6);
    expect(s6.seats.map(p => p.investors.length)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(s6.publicInvestors).toHaveLength(0);
  });

  it("其他座位的手牌、现金、进账、牌堆与弃牌堆明细不得出现在快照，仅公开张数", () => {
    const s = setup(3);
    s.seats[1].cash = 17;
    s.seats[1].receipts = [6, 11];
    s.discard.push({ id: "disc-1", kind: "boss" });
    const v = viewFor(s, s.seats[0].id);
    expect(v.seats[1].hand).toEqual([]);
    expect(v.seats[1].handCount).toBe(5);
    expect(v.seats[1].cash).toBe(-1);
    expect(v.seats[1].receipts).toEqual([]);
    expect(v.deck).toEqual([]);
    expect(v.deckCount).toBe(s.deck.length);
    expect(v.discard).toEqual([]);
    expect(v.discardCount).toBe(1);
    expect(v.seed).toBe(0);
  });

  it("只有先手右侧玩家可以设起点；骰子跳过成交格", () => {
    const s = setup(3);
    expect(() => applyGame(s, s.turn, { type: "PLACE", space: 0 })).toThrow();
    const placed = place(s, 9);
    expect(placed.phase).toBe("turn");
    placed.closed = [10];
    const moved = applyGame(placed, placed.turn, { type: "ROLL" });
    expect(moved.marker).not.toBe(10);
    expect(moved.phase).toBe("moved");
  });

  it("老板发起交易自动同意自己的投资人；集齐组合且支付不超总额方可成交", () => {
    let s = place(setup(3), 9); // 第 10 格需要 C + G
    const boss = s.turn;
    s = applyGame(s, boss, { type: "OPEN" });
    const bossSeat = s.seats.find(p => p.id === boss)!;
    // 老板自己的投资人已自动生成 accepted offer
    for (const f of bossSeat.investors) {
      expect(s.offers.some(o => o.owner === boss && o.family === f && o.accepted && o.ask === 0)).toBe(true);
    }
    for (const f of ["C", "G"] as Family[]) {
      const owner = s.seats.find(p => p.investors.includes(f))!;
      if (owner.id !== boss) {
        s = applyGame(s, owner.id, { type: "OFFER", family: f, ask: 1 });
      }
    }
    for (const o of s.offers) {
      if (!o.accepted) s = applyGame(s, boss, { type: "ACCEPT", offerId: o.id });
    }
    const chosen = s.offers.filter(o => o.family === "C" || o.family === "G").map(o => o.id);
    expect(() => applyGame(s, boss, { type: "CLOSE", offerIds: [chosen[0]] })).toThrow();
    s = applyGame(s, boss, { type: "CLOSE", offerIds: chosen });
    expect(s.closed).toEqual([9]);
    expect(s.deal).toBe(2);
    expect(s.seats.reduce((n, p) => n + p.cash, 0)).toBe(6);
  });

  it("出差牌使投资人本次不可用，对成员牌则立刻弃置两张牌", () => {
    let s = place(setup(3), 9);
    const boss = s.turn;
    s = applyGame(s, boss, { type: "OPEN" });
    const other = s.seats.find(p => p.id !== boss)!;
    const targetFam = other.investors[0];
    s.seats.find(p => p.id === boss)!.hand.push({ id: "t-any-1", kind: "travel" });
    s = applyGame(s, boss, { type: "TRAVEL", cardId: "t-any-1", family: targetFam, target: other.id });
    s = passAll(s);
    expect(s.traveled).toContain(targetFam);
    expect(() => applyGame(s, other.id, { type: "OFFER", family: targetFam, ask: 1 })).toThrow("出差中");

    // 对场上成员牌出差：成员牌和出差牌立刻进弃牌堆
    s.seats.find(p => p.id === other.id)!.hand.push({ id: "team-x", kind: "team", family: "C" });
    s = applyGame(s, other.id, { type: "TEAM", cardId: "team-x" });
    expect(s.table.some(x => x.card.id === "team-x")).toBe(true);
    s.seats.find(p => p.id === boss)!.hand.push({ id: "t-any-2", kind: "travel" });
    s = applyGame(s, boss, { type: "TRAVEL", cardId: "t-any-2", family: "C", teamCardId: "team-x" });
    s = passAll(s);
    expect(s.table.some(x => x.card.id === "team-x")).toBe(false);
    expect(s.discard.map(c => c.id)).toEqual(expect.arrayContaining(["team-x", "t-any-2"]));
  });

  it("老板牌生效后易手并重置原老板接受的报价；停止牌可抵消老板牌", () => {
    let s = place(setup(3), 9);
    const oldBoss = s.turn;
    s = applyGame(s, oldBoss, { type: "OPEN" });
    const other = s.seats.find(p => p.id !== oldBoss)!;
    const third = s.seats.find(p => p.id !== oldBoss && p.id !== other.id)!;

    // 停止牌抵消老板牌；已选择放行的玩家不得反悔再打停止牌
    other.hand.push({ id: "forced-boss-1", kind: "boss" });
    third.hand.push({ id: "forced-stop-1", kind: "stop" });
    s = applyGame(s, other.id, { type: "BOSS", cardId: "forced-boss-1" });
    s = applyGame(s, oldBoss, { type: "PASS" });
    s.seats.find(p => p.id === oldBoss)!.hand.push({ id: "late-stop", kind: "stop" });
    expect(() => applyGame(s, oldBoss, { type: "STOP", cardId: "late-stop" })).toThrow("已选择放行");
    s = applyGame(s, third.id, { type: "STOP", cardId: "forced-stop-1" });
    expect(s.boss).toBe(oldBoss);
    expect(s.discard.map(x => x.id)).toEqual(expect.arrayContaining(["forced-boss-1", "forced-stop-1"]));

    // 无人阻止时老板牌生效
    s.seats.find(p => p.id === third.id)!.hand.push({ id: "forced-boss-2", kind: "boss" });
    s = applyGame(s, third.id, { type: "BOSS", cardId: "forced-boss-2" });
    s = passAll(s);
    expect(s.boss).toBe(third.id);
    // 新老板的投资人自动 accepted，原老板名下不应残留任何 0 元报价
    for (const f of s.seats.find(p => p.id === third.id)!.investors) {
      expect(s.offers.some(o => o.owner === third.id && o.family === f && o.accepted && o.ask === 0)).toBe(true);
    }
    expect(s.offers.filter(o => o.owner === oldBoss)).toHaveLength(0);

    // 旧老板重新 OFFER 报价 3 → 新老板 ACCEPT → 凑齐成交后旧老板现金 +3
    const oldBossFam = s.seats.find(p => p.id === oldBoss)!.investors[0];
    s.marker = 9; // 第 10 格需要 C + G（共 $6M）
    s.seats.find(p => p.id === oldBoss)!.investors = ["C"];
    s.seats.find(p => p.id === third.id)!.investors = ["G"];
    s.offers = [{ id: `${third.id}-G-investor`, owner: third.id, family: "G", ask: 0, accepted: true }];
    const cashBefore = s.seats.find(p => p.id === oldBoss)!.cash;
    s = applyGame(s, oldBoss, { type: "OFFER", family: "C", ask: 3 });
    const oldOffer = s.offers.find(o => o.owner === oldBoss && o.family === "C")!;
    s = applyGame(s, third.id, { type: "ACCEPT", offerId: oldOffer.id });
    const dealIds = findDeal(s, third.id)!;
    expect(dealIds).not.toBeNull();
    s = applyGame(s, third.id, { type: "CLOSE", offerIds: dealIds });
    expect(s.seats.find(p => p.id === oldBoss)!.cash).toBe(cashBefore + 3);
    expect(oldBossFam).toBeTruthy();
  });

  it("findDeal 回溯能找出最优合法组合，凑不齐时返回 null", () => {
    let s = place(setup(3), 3); // 第 4 格(index 3): 2×{C,L,S} + 2×{D,G,W}，5 份×$2M = $10M
    const boss = s.turn;
    s = applyGame(s, boss, { type: "OPEN" });
    // 构造多组不同价格的已接受报价（全部属于非老板）：C(5), L(1), S(1), D(2), G(2) -> 回溯应避开高价 C，选 L+S+D+G (共 $6M)
    const other = s.seats.find(p => p.id !== boss)!.id;
    s.offers = [
      { id: "o-C", owner: other, family: "C", ask: 5, accepted: true },
      { id: "o-L", owner: other, family: "L", ask: 1, accepted: true },
      { id: "o-S", owner: other, family: "S", ask: 1, accepted: true },
      { id: "o-D", owner: other, family: "D", ask: 2, accepted: true },
      { id: "o-G", owner: other, family: "G", ask: 2, accepted: true },
    ];
    const picked = findDeal(s, boss);
    expect(picked).not.toBeNull();
    expect(matchesDeal(s, picked!)).toBe(true);
    expect(picked).toEqual(expect.arrayContaining(["o-L", "o-S", "o-D", "o-G"]));

    // 确实凑不齐（只有 1 个 {D,G,W}）时返回 null
    s.offers = s.offers.filter(o => o.family !== "G");
    expect(findDeal(s, boss)).toBeNull();
  });

  it("4 人局三张雇佣牌必须先雇佣公共投资人，公共为空后才可挖其他玩家", () => {
    let s = place(setup(4), 0);
    const actor = s.turn;
    const me = s.seats.find(p => p.id === actor)!;
    const other = s.seats.find(p => p.id !== actor)!;
    me.hand.push(
      { id: "rec-a", kind: "recruit" },
      { id: "rec-b", kind: "recruit" },
      { id: "rec-c", kind: "recruit" },
    );
    // 有公共投资人时不能挖他人
    expect(() =>
      applyGame(s, actor, { type: "RECRUIT", cardIds: ["rec-a", "rec-b", "rec-c"], family: other.investors[0], target: other.id }),
    ).toThrow("公共投资人");

    const pubFam = s.publicInvestors[0];
    s = applyGame(s, actor, { type: "RECRUIT", cardIds: ["rec-a", "rec-b", "rec-c"], family: pubFam });
    s = passAll(s);
    expect(s.publicInvestors).not.toContain(pubFam);
    expect(s.seats.find(p => p.id === actor)!.investors).toContain(pubFam);
  });

  it("抽牌超过 12 张进入弃牌阶段，弃至 12 张后切到下一位玩家", () => {
    let s = place(setup(3), 0);
    const actor = s.turn;
    const me = s.seats.find(p => p.id === actor)!;
    while (me.hand.length < 11) me.hand.push({ id: `pad-${me.hand.length}`, kind: "recruit" });
    s = applyGame(s, actor, { type: "ROLL" });
    s = applyGame(s, actor, { type: "DRAW" });
    expect(s.phase).toBe("discard");
    expect(s.seats.find(p => p.id === actor)!.hand.length).toBe(14);
    const dropIds = s.seats.find(p => p.id === actor)!.hand.slice(0, 2).map(c => c.id);
    s = applyGame(s, actor, { type: "DISCARD", cardIds: dropIds });
    expect(s.phase).toBe("turn");
    expect(s.turn).not.toBe(actor);
  });

  it("谈判失败不关闭棋盘格，未用成员牌返回手牌并轮到最终老板左边", () => {
    let s = place(setup(3), 9);
    const old = s.turn;
    s = applyGame(s, old, { type: "OPEN" });
    s.seats.find(p => p.id === old)!.hand.push({ id: "team-return", kind: "team", family: "C" });
    s = applyGame(s, old, { type: "TEAM", cardId: "team-return" });
    s = applyGame(s, old, { type: "FAIL" });
    expect(s.closed).toEqual([]);
    expect(s.deal).toBe(1);
    expect(s.turn).not.toBe(old);
    expect(s.marker).toBe(9);
    expect(s.seats.find(p => p.id === old)!.hand.some(c => c.id === "team-return")).toBe(true);
  });

  it("固定种子完成三局标准对局并停在合法的结束牌", () => {
    for (const seed of [11, 29, 2026]) {
      let s = place(setup(3, seed), 0);
      while (s.phase !== "finished") {
        const boss = s.turn;
        s = applyGame(s, boss, { type: "OPEN" });
        const space = BOARD[s.marker!];
        const needed = space.groups.flatMap(g => g.families.slice(0, g.count));
        for (const family of needed) {
          const owner = s.seats.find(p => p.investors.includes(family))!;
          if (owner.id !== boss) {
            s = applyGame(s, owner.id, { type: "OFFER", family, ask: 0 });
          }
        }
        for (const o of s.offers) if (!o.accepted) s = applyGame(s, boss, { type: "ACCEPT", offerId: o.id });
        const chosen = needed.map(f => s.offers.find(o => o.family === f && o.accepted)!.id);
        s = applyGame(s, boss, { type: "CLOSE", offerIds: chosen });
        if (s.phase === "end-roll") {
          s = applyGame(s, s.lastBoss!, { type: "END_ROLL" });
        }
      }
      expect(s.closed.length).toBeGreaterThanOrEqual(10);
      expect(s.closed.length).toBeLessThanOrEqual(15);
      expect(s.winner.length).toBeGreaterThan(0);
      expect(s.seats.reduce((n, p) => n + p.cash, 0)).toBeGreaterThan(0);
    }
  });
});

describe("2026-12-09 用户裁定与复核修正", () => {
  it("手上投资人字母最靠前的玩家先手", () => {
    for (let seed = 1; seed < 40; seed++) {
      for (const n of [3, 4, 5, 6]) {
        const s = createGame(Array.from({ length: n }, (_, i) => ({ id: "p" + i, name: "P" + i })), seed);
        const first = FAMILIES.find(f => s.seats.some(p => p.investors.includes(f)))!;
        expect(s.seats.find(p => p.id === s.turn)!.investors).toContain(first);
      }
    }
  });
  it("老板易手后之前的约定全部作废", () => {
    let s = createGame([{ id: "a", name: "甲" }, { id: "b", name: "乙" }, { id: "c", name: "丙" }], 3);
    const placer = s.seats[(s.seats.findIndex(p => p.id === s.turn) + 2) % 3].id;
    s = applyGame(s, placer, { type: "PLACE", space: 1 });
    const boss = s.turn;
    s = applyGame(s, boss, { type: "OPEN" });
    const other = s.seats.find(p => p.id !== boss)!;
    const third = s.seats.find(p => p.id !== boss && p.id !== other.id)!;
    s = applyGame(s, third.id, { type: "OFFER", family: third.investors[0], ask: 2 });
    s = applyGame(s, boss, { type: "ACCEPT", offerId: s.offers.find(o => o.owner === third.id)!.id });
    s.seats.find(p => p.id === other.id)!.hand.push({ id: "boss-x", kind: "boss" });
    s = applyGame(s, other.id, { type: "BOSS", cardId: "boss-x" });
    s = applyGame(s, boss, { type: "PASS" });
    s = applyGame(s, third.id, { type: "PASS" });
    expect(s.boss).toBe(other.id);
    expect(s.offers.filter(o => o.owner === third.id).every(o => !o.accepted)).toBe(true);
    expect(s.log.at(-1)).toContain("作废");
  });
  it("任何玩家手牌超过 12 张都要先弃牌，弃到 12 张为止", () => {
    let s = createGame([{ id: "a", name: "甲" }, { id: "b", name: "乙" }, { id: "c", name: "丙" }], 5);
    const placer = s.seats[(s.seats.findIndex(p => p.id === s.turn) + 2) % 3].id;
    s = applyGame(s, placer, { type: "PLACE", space: 1 });
    s = applyGame(s, s.turn, { type: "OPEN" });
    const p = s.seats.find(x => x.id !== s.boss)!;
    for (let i = 0; i < 9; i++) p.hand.push({ id: "extra-" + i, kind: "recruit" });
    expect(p.hand.length).toBe(14);
    expect(() => applyGame(s, p.id, { type: "OFFER", family: p.investors[0], ask: 1 })).toThrow("先弃牌");
    expect(() => applyGame(s, p.id, { type: "DISCARD", cardIds: p.hand.slice(0, 3).map(c => c.id) })).toThrow("12");
    s = applyGame(s, p.id, { type: "DISCARD", cardIds: p.hand.slice(0, 2).map(c => c.id) });
    expect(s.seats.find(x => x.id === p.id)!.hand).toHaveLength(12);
    expect(() => applyGame(s, p.id, { type: "DISCARD", cardIds: [s.seats.find(x => x.id === p.id)!.hand[0].id] })).toThrow();
  });
});
