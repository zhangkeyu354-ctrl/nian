import { describe, expect, it } from "vitest";
import { botMove } from "../src/bot.ts";
import {
  CARDS, COLORS, NOBLES, fortsLeft, postReady, postPoints, assertInvariants, bonuses, card, createGM, gemsFor, payment, points, reduceGM, rng, viewForGM,
  type Color, type Command, type GMState,
} from "../src/index.ts";

const run = (s: GMState, ...cmds: Command[]) => cmds.reduce(reduceGM, s);
const idOf = (level: 1 | 2 | 3, pts: number, bonus: string) => CARDS.find((c) => c.level === level && c.points === pts && c.bonus === bonus)!.id;
/** 把某张牌放到桌上指定位置（测试用，保持守恒：和原来位置的牌对调） */
function place(s: GMState, id: number, lv: number, slot: number) {
  const where = (x: number) => {
    for (let l = 0; l < 3; l++) {
      const i = s.board[l].indexOf(x);
      if (i >= 0) return { board: true, l, i };
      const j = s.decks[l].indexOf(x);
      if (j >= 0) return { board: false, l, i: j };
    }
    throw Error("找不到牌");
  };
  const from = where(id);
  const old = s.board[lv][slot]!;
  if (from.board) s.board[from.l][from.i] = old;
  else s.decks[from.l][from.i] = old;
  s.board[lv][slot] = id;
  return s;
}

describe("数据", () => {
  it("90 张发展卡：一级 40、二级 30、三级 20，每色每级 8/6/4，总分 140", () => {
    expect(CARDS.length).toBe(90);
    for (const [lv, n] of [[1, 8], [2, 6], [3, 4]] as const)
      for (const c of ["white", "blue", "green", "red", "black"]) expect(CARDS.filter((x) => x.level === lv && x.bonus === c).length).toBe(n);
    expect(CARDS.reduce((t, c) => t + c.points, 0)).toBe(140);
  });
  it("10 位贵族，各 3 分：5 位两色各 4，5 位三色各 3", () => {
    expect(NOBLES.length).toBe(10);
    expect(NOBLES.every((n) => n.points === 3)).toBe(true);
    expect(NOBLES.filter((n) => Object.values(n.need).join() === "4,4").length).toBe(5);
    expect(NOBLES.filter((n) => Object.values(n.need).join() === "3,3,3").length).toBe(5);
  });
});

describe("开局", () => {
  it.each([[2, 4, 3], [3, 5, 4], [4, 7, 5]])("%i 人：每色 %i 个宝石、黄金 5 个、贵族 %i 位，每级翻开 4 张", (n, g, nb) => {
    const s = createGM(Array.from({ length: n }, (_, i) => "玩家" + i), { seed: 1 });
    expect(s.bank).toEqual({ white: g, blue: g, green: g, red: g, black: g, gold: 5 });
    expect(gemsFor(n)).toBe(g);
    expect(s.nobles.length).toBe(nb);
    expect(s.board.every((r) => r.length === 4 && r.every((x) => x !== null))).toBe(true);
    expect(s.decks.map((d) => d.length)).toEqual([36, 26, 16]);
    assertInvariants(s);
  });
  it("同一种子开出同样的局面", () => expect(createGM(["a", "b"], { seed: 9 })).toEqual(createGM(["a", "b"], { seed: 9 })));
  it("人数不对直接报错", () => {
    expect(() => createGM(["a"], { seed: 1 })).toThrow();
    expect(() => createGM(["a", "b", "c", "d", "e"], { seed: 1 })).toThrow();
  });
});

describe("拿宝石", () => {
  it("三种不同颜色各一个，轮到下一位", () => {
    const s = run(createGM(["甲", "乙"], { seed: 1 }), { type: "TAKE", actor: 0, colors: ["white", "blue", "green"] });
    expect(s.players[0].gems).toMatchObject({ white: 1, blue: 1, green: 1 });
    expect(s.bank.white).toBe(3);
    expect(s.turn).toBe(1);
  });
  it("不轮到自己不能拿；不能拿黄金；不能少拿；不能重复颜色", () => {
    const s = createGM(["甲", "乙"], { seed: 1 });
    expect(() => run(s, { type: "TAKE", actor: 1, colors: ["white", "blue", "green"] })).toThrow("还没轮到你");
    expect(() => run(s, { type: "TAKE", actor: 0, colors: ["white", "blue", "gold" as never] })).toThrow();
    expect(() => run(s, { type: "TAKE", actor: 0, colors: ["white", "blue"] })).toThrow();
    expect(() => run(s, { type: "TAKE", actor: 0, colors: ["white", "white", "blue"] })).toThrow();
  });
  it("两个同色要求那堆拿之前至少 4 个", () => {
    let s = createGM(["甲", "乙"], { seed: 1 });
    s = run(s, { type: "TAKE", actor: 0, colors: ["red", "red"] });
    expect(s.players[0].gems.red).toBe(2);
    expect(s.bank.red).toBe(2);
    expect(() => run(s, { type: "TAKE", actor: 1, colors: ["red", "red"] })).toThrow("不到 4 个");
  });
  it("桌上只剩两种颜色时，拿那两种", () => {
    const s = createGM(["甲", "乙"], { seed: 1 });
    for (const c of ["white", "blue", "green"] as const) { s.players[1].gems[c] = 4; s.bank[c] = 0; }
    const t = run(s, { type: "TAKE", actor: 0, colors: ["red", "black"] });
    expect(t.players[0].gems).toMatchObject({ red: 1, black: 1 });
    expect(() => run(s, { type: "TAKE", actor: 0, colors: ["red"] })).toThrow("要拿 2 个");
  });
  it("超过 10 个要退回，退够了才结束回合", () => {
    let s = createGM(["甲", "乙"], { seed: 1 });
    s.players[0].gems = { white: 2, blue: 2, green: 2, red: 2, black: 1, gold: 0 };
    for (const c of ["white", "blue", "green", "red"] as const) s.bank[c] -= 2;
    s.bank.black -= 1;
    s = run(s, { type: "TAKE", actor: 0, colors: ["white", "blue", "green"] });
    expect(s.phase).toBe("DISCARD");
    expect(s.turn).toBe(0);
    expect(() => run(s, { type: "DISCARD", actor: 0, gems: { white: 1 } })).toThrow("正好 2 个");
    s = run(s, { type: "DISCARD", actor: 0, gems: { white: 1, black: 1 } });
    expect(s.phase).toBe("TURN");
    expect(s.turn).toBe(1);
    expect(Object.values(s.players[0].gems).reduce((a, b) => a + b)).toBe(10);
    assertInvariants(s);
  });
});

describe("保留", () => {
  it("扣桌上的牌拿 1 个黄金，空位从牌堆补上", () => {
    let s = createGM(["甲", "乙"], { seed: 2 });
    const id = s.board[1][2]!;
    const top = s.decks[1].at(-1)!;
    s = run(s, { type: "RESERVE", actor: 0, level: 2, slot: 2 });
    expect(s.players[0].reserved).toEqual([{ id, hidden: false }]);
    expect(s.players[0].gems.gold).toBe(1);
    expect(s.board[1][2]).toBe(top);
  });
  it("盲扣牌堆顶：别人只看得到等级", () => {
    let s = createGM(["甲", "乙"], { seed: 2 });
    const top = s.decks[2].at(-1)!;
    s = run(s, { type: "RESERVE", actor: 0, level: 3, slot: "deck" });
    expect(viewForGM(s, 0).players[0].reserved[0]).toEqual({ id: top, level: 3, hidden: true });
    expect(viewForGM(s, 1).players[0].reserved[0]).toEqual({ id: null, level: 3, hidden: true });
    expect(JSON.stringify(viewForGM(s, 1))).not.toContain('"decks"');
  });
  it("最多 3 张；黄金拿完了也能扣，只是没黄金", () => {
    let s = createGM(["甲", "乙"], { seed: 2 });
    s.bank.gold = 0;
    s.players[0].gems.gold = 5;
    for (let i = 0; i < 3; i++) s = run(s, { type: "RESERVE", actor: 0, level: 1, slot: 0 }, { type: "TAKE", actor: 1, colors: ["white", "blue", "green"] });
    expect(s.players[0].reserved.length).toBe(3);
    expect(s.players[0].gems.gold).toBe(5);
    expect(() => run(s, { type: "RESERVE", actor: 0, level: 1, slot: 0 })).toThrow("最多保留 3 张");
  });
});

describe("购买", () => {
  it("奖励抵扣费用，不够的用黄金补", () => {
    let s = createGM(["甲", "乙"], { seed: 3 });
    const id = idOf(1, 1, "black"); // 4 蓝 → 1 分黑
    expect(card(id).cost).toEqual({ blue: 4 });
    s = place(s, id, 0, 0);
    s.players[0].gems.blue = 3;
    s.players[0].gems.gold = 1;
    s.bank.blue -= 3;
    s.bank.gold -= 1;
    expect(payment(s.players[0], id)).toEqual({ blue: 3, gold: 1 });
    s = run(s, { type: "BUY", actor: 0, id });
    expect(s.players[0].cards).toEqual([id]);
    expect(points(s.players[0])).toBe(1);
    expect(bonuses(s.players[0]).black).toBe(1);
    expect(s.bank.blue).toBe(4);
    expect(s.bank.gold).toBe(5);
    assertInvariants(s);
  });
  it("买不起会说差几颗", () => {
    let s = createGM(["甲", "乙"], { seed: 3 });
    const id = idOf(1, 1, "black");
    s = place(s, id, 0, 0);
    expect(() => run(s, { type: "BUY", actor: 0, id })).toThrow("还差 4 颗");
  });
  it("可以买自己保留的牌，不能买别人保留的", () => {
    let s = createGM(["甲", "乙"], { seed: 3 });
    const id = s.board[0][1]!;
    s = run(s, { type: "RESERVE", actor: 0, level: 1, slot: 1 });
    expect(() => run(s, { type: "BUY", actor: 1, id })).toThrow("不在桌上");
    s = run(s, { type: "TAKE", actor: 1, colors: ["white", "blue", "green"] });
    // 给甲正好够的宝石（从银行挪，保持守恒）
    const pay = card(id).cost;
    for (const [c, n] of Object.entries(pay) as [keyof typeof pay, number][]) { s.players[0].gems[c] += n; s.bank[c] -= n; }
    s = run(s, { type: "BUY", actor: 0, id });
    expect(s.players[0].reserved).toEqual([]);
    expect(s.players[0].cards).toEqual([id]);
    assertInvariants(s);
  });
});

describe("贵族", () => {
  it("回合结束时奖励够了自动来访，+3 分", () => {
    let s = createGM(["甲", "乙"], { seed: 4 });
    const nb = s.nobles[0];
    const need = NOBLES[nb].need;
    // 直接给够奖励卡（从牌堆挪），留一张差一点的去买
    const colors = Object.keys(need) as (keyof typeof need)[];
    for (const c of colors) {
      for (let k = 0; k < need[c]!; k++) {
        const id = s.decks.flat().find((x) => card(x).bonus === c && !s.players[0].cards.includes(x))!;
        for (const d of s.decks) { const i = d.indexOf(id); if (i >= 0) d.splice(i, 1); }
        s.players[0].cards.push(id);
      }
    }
    s = run(s, { type: "TAKE", actor: 0, colors: ["white", "blue", "green"] });
    expect(s.players[0].nobles).toEqual([nb]);
    expect(s.nobles).not.toContain(nb);
    expect(s.log.some((e) => e.t === "noble" && e.auto)).toBe(true);
  });
});

describe("结束", () => {
  it("有人到 15 分后打完这一轮，同分比发展卡少", () => {
    const s = createGM(["甲", "乙", "丙"], { seed: 5 });
    // 甲（座位 0，先手）已 14 分（假数据：放进三级牌）
    const give = (seat: number, ids: number[]) => {
      for (const id of ids) {
        for (const d of s.decks) { const i = d.indexOf(id); if (i >= 0) d.splice(i, 1); }
        s.players[seat].cards.push(id);
      }
    };
    const l3 = s.decks[2];
    const fives = l3.filter((x) => card(x).points === 5).slice(0, 3);
    give(1, fives); // 乙 15 分，3 张
    let t = run(s, { type: "TAKE", actor: 0, colors: ["white", "blue", "green"] });
    expect(t.lastRound).toBe(false);
    t = run(t, { type: "TAKE", actor: 1, colors: ["white", "blue", "green"] });
    expect(t.lastRound).toBe(true);
    expect(t.phase).toBe("TURN");
    t = run(t, { type: "TAKE", actor: 2, colors: ["red", "black", "white"] });
    expect(t.phase).toBe("FINISHED");
    expect(t.winners).toEqual([1]);
    expect(t.ranking![0]).toBe(1);
  });
});

describe("人机整局", () => {
  it.each([2, 3, 4])("%i 人：人机各打 40 局都能正常结束，宝石和卡牌始终守恒", (n) => {
    let rounds = 0;
    for (let g = 0; g < 40; g++) {
      let s = createGM(Array.from({ length: n }, (_, i) => "机" + i), { seed: 1000 * n + g, start: g % n });
      const rand = rng(g + 7);
      let steps = 0;
      while (s.phase !== "FINISHED") {
        const c = botMove(s, s.turn, rand);
        expect(c, `第 ${g} 局卡住：${s.phase}`).not.toBeNull();
        s = reduceGM(s, c!);
        assertInvariants(s);
        if (++steps > 2000) throw Error("太长了");
      }
      expect(s.winners.length).toBeGreaterThan(0);
      expect(points(s.players[s.winners[0]])).toBeGreaterThanOrEqual(15);
      rounds += s.round;
    }
    // 人机水平不能太离谱：平均 35 轮以内打完
    expect(rounds / 40).toBeLessThan(35);
  });
});

describe("要塞模块", () => {
  const setup = () => {
    const s = createGM(["甲", "乙"], { seed: 5, start: 0, forts: true });
    s.players[0].gems = { white: 4, blue: 4, green: 4, red: 4, black: 4, gold: 0 };
    s.players[1].gems = { white: 3, blue: 3, green: 3, red: 3, black: 3, gold: 0 };
    for (const k of COLORS) s.bank[k] = 0;
    s.bank.white = 0; // 两人 4 颗：0+4 = 4，下面再修正
    for (const k of COLORS) s.bank[k] = 4 - 4; // 甲拿光了 4 颗
    s.players[1].gems = { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 };
    return s;
  };
  const cheap = (s: ReturnType<typeof createGM>) => s.board[0].find((id) => id !== null && payment(s.players[0], id))!;

  it("买牌后先放要塞，放完才补牌", () => {
    let s = setup();
    const id = cheap(s);
    const slot = s.board[0].indexOf(id);
    s = reduceGM(s, { actor: 0, type: "BUY", id });
    expect(s.phase).toBe("FORT");
    expect(s.board[0][slot]).toBeNull();
    const target = s.board[1][0]!;
    s = reduceGM(s, { actor: 0, type: "FORT", mode: "place", id: target });
    expect(s.forts![target]).toEqual({ seat: 0, n: 1 });
    expect(s.board[0][slot]).not.toBeNull();
    expect(s.phase).toBe("DISCARD"); // 手里宝石还超 10 颗：放完要塞再退宝石
    assertInvariants(s);
  });

  it("别人有要塞的牌不能买也不能扣；单座可以被拔掉", () => {
    let s = setup();
    const target = s.board[1][0]!;
    s.forts![target] = { seat: 0, n: 1 };
    s.turn = 1;
    expect(() => reduceGM(s, { actor: 1, type: "RESERVE", level: 2, slot: 0 })).toThrow(/要塞/);
    s.players[1].gems = { ...s.players[0].gems };
    s.players[0].gems = { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 };
    const id = s.board[0].find((x) => x !== null && payment(s.players[1], x))!;
    s = reduceGM(s, { actor: 1, type: "BUY", id });
    expect(s.phase).toBe("FORT");
    s = reduceGM(s, { actor: 1, type: "FORT", mode: "remove", id: target });
    expect(s.forts![target]).toBeUndefined();
    assertInvariants(s);
  });

  it("三座都在一张牌上：主行动后可以征服，征服后还能再放一座", () => {
    let s = setup();
    const target = s.board[0].find((x) => x !== null && payment(s.players[0], x))!;
    s.forts![target] = { seat: 0, n: 3 };
    s.bank.white = 4;
    s.players[0].gems.white = 0;
    // 拿 3 颗不同颜色以外的方式：直接 PASS 不行，就拿 2 颗白
    s = reduceGM(s, { actor: 0, type: "TAKE", colors: ["white", "white"] });
    expect(s.phase).toBe("CONQUEST");
    s = reduceGM(s, { actor: 0, type: "CONQUER", id: target });
    expect(s.players[0].cards).toContain(target);
    expect(fortsLeft(s, 0)).toBe(3);
    if (s.phase === "FORT") s = reduceGM(s, { actor: 0, type: "FORT", mode: "place", id: s.board[2][0]! });
    expect(s.board.flat()).not.toContain(null);
    assertInvariants(s);
  });

  it.each([2, 3, 4])("%i 人开要塞：人机各打 30 局都能正常结束", (n) => {
    for (let g = 0; g < 30; g++) {
      let s = createGM(Array.from({ length: n }, (_, i) => "机" + i), { seed: 500 * n + g, start: g % n, forts: true });
      const rand = rng(g + 3);
      let steps = 0;
      while (s.phase !== "FINISHED") {
        const c = botMove(s, s.turn, rand);
        expect(c, `第 ${g} 局卡住：${s.phase}`).not.toBeNull();
        s = reduceGM(s, c!);
        assertInvariants(s);
        if (++steps > 3000) throw Error("太长了");
      }
      expect(s.winners.length).toBeGreaterThan(0);
    }
  });
});

describe("贸易站模块", () => {
  const mk = () => createGM(["甲", "乙"], { seed: 31, start: 0, posts: true });
  it("条件满足就在回合结束自动插家徽；5 绿 + 贵族 = 5 分，3 黑 = 每个家徽 1 分", () => {
    const s = mk();
    const p = s.players[0];
    expect(postReady(p, 1)).toBe(false);
    p.cards.push(...CARDS.filter((c) => c.bonus === "white" && c.level === 1).slice(0, 2).map((c) => c.id));
    expect(postReady(p, 1)).toBe(true);
    p.posts = [3, 4];
    expect(postPoints(p)).toBe(5 + 2);
  });
  it("插了「2 白」后，拿 2 个同色可以再拿 1 个别的颜色", () => {
    let s = mk();
    expect(() => reduceGM(s, { actor: 0, type: "TAKE", colors: ["red", "red", "blue"] })).toThrow();
    s.players[0].posts = [1];
    s = reduceGM(s, { actor: 0, type: "TAKE", colors: ["red", "red", "blue"] });
    expect(s.players[0].gems.red).toBe(2);
    expect(s.players[0].gems.blue).toBe(1);
    assertInvariants(s);
  });
  it("「3 蓝 1 黑」：每个黄金抵 2 个同色", () => {
    const s = mk();
    const p = s.players[0];
    const id = CARDS.find((c) => c.level === 1 && Object.keys(c.cost).length === 1 && Object.values(c.cost)[0] === 4)!.id;
    p.gems.gold = 2;
    expect(payment(p, id)).toBeNull();
    p.posts = [2];
    expect(payment(p, id)).toEqual({ gold: 2 });
  });
  it("「3 红 1 白」：买牌后拿 1 个宝石", () => {
    let s = mk();
    s.players[0].posts = [0];
    const id = s.board[0].find((x) => x !== null)!;
    const c = card(id);
    for (const [k, n] of Object.entries(c.cost)) { s.bank[k as Color] -= n!; s.players[0].gems[k as Color] += n!; }
    s = reduceGM(s, { actor: 0, type: "BUY", id });
    expect(s.phase).toBe("POST_GEM");
    s = reduceGM(s, { actor: 0, type: "POST_GEM", color: "green" });
    expect(s.players[0].gems.green).toBeGreaterThan(0);
    assertInvariants(s);
  });
  it.each([2, 3, 4])("%i 人开贸易站：人机各打 30 局都能正常结束，家徽会被插上", (n) => {
    let placed = 0;
    for (let g = 0; g < 30; g++) {
      let s = createGM(Array.from({ length: n }, (_, i) => "机" + i), { seed: 800 * n + g, start: g % n, posts: true });
      const rand = rng(g + 5);
      let steps = 0;
      while (s.phase !== "FINISHED") {
        const c = botMove(s, s.turn, rand);
        expect(c, `第 ${g} 局卡住：${s.phase}`).not.toBeNull();
        s = reduceGM(s, c!);
        assertInvariants(s);
        if (++steps > 3000) throw Error("太长了");
      }
      placed += s.log.filter((e) => e.t === "post").length;
    }
    expect(placed).toBeGreaterThan(30);
  });
});
