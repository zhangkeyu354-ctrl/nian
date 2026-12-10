import { describe, expect, it } from "vitest";
import {
  BUFFALO, botPass, botPick, bullheads, cheapestRow, createNM, flipValue, reduceNM, sumHeads, viewForNM,
  type Command, type NMState, type Variant, type EndRule, type Special,
} from "../src/index.ts";

type Body = Record<string, unknown> & { type: string };
function run(s: NMState, actor: number | "server", body: Body, now = 1000): NMState {
  const seq = (s.seq[String(actor)] ?? 0) + 1;
  return reduceNM(s, { ...body, actor, seq, now } as unknown as Command);
}
/** 指定桌面和手牌，方便对照规则书例子 */
function setup(n: number, rows: number[][], hands: number[][], variant: Variant = "classic", end?: EndRule): NMState {
  const s = createNM(Array.from({ length: n }, (_, i) => "P" + i), { seed: 1, variant, end });
  s.rows = rows.map((cards) => ({ cards }));
  hands.forEach((h, i) => (s.players[i].hand = h));
  return s;
}
const rowsOf = (s: NMState) => s.rows.map((r) => r.cards);

/** 用人机把一场打完（合作模式由队员按「放下一张」） */
function playOut(s: NMState, limit = 5000): NMState {
  for (let step = 0; step < limit && s.phase !== "FINISHED"; step++) {
    if (s.phase === "DRAFT") s = run(s, s.draft!.turn, { type: "DRAFT", card: s.draft!.pool[0] });
    else if (s.phase === "PASS") { const i = s.players.findIndex((p) => p.pass === null); s = run(s, i, { type: "PASS", card: botPass(s, i) }); }
    else if (s.phase === "SELECT") { const i = s.players.findIndex((p) => p.pick === null); s = run(s, i, { type: "PICK", card: botPick(s, i) }); }
    else if (s.phase === "CHOOSE_ROW") s = run(s, s.pending!.who, { type: "ROW", row: cheapestRow(s) });
    else if (s.phase === "PLACE") s = run(s, 0, { type: "NEXT" });
    else if (s.phase === "ROUND_END") { const i = s.players.findIndex((p) => !p.ready); s = run(s, i, { type: "CONTINUE" }); }
  }
  return s;
}

describe("牛头与基础数据", () => {
  it("牛头数按规则书分类", () => {
    expect([1, 5, 10, 11, 55, 100, 104, 99, 66].map(bullheads)).toEqual([1, 2, 3, 5, 7, 3, 1, 5, 5]);
    expect(sumHeads(Array.from({ length: 104 }, (_, i) => i + 1))).toBe(171);
  });
  it("开局每人 10 张、4 排各 1 张，没有重复牌", () => {
    const s = createNM(["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"], { seed: 7 });
    const all = [...s.players.flatMap((p) => p.hand), ...s.rows.flatMap((r) => r.cards)];
    expect(all).toHaveLength(104);
    expect(new Set(all).size).toBe(104);
  });
  it("人数限制：锦标赛最少 4 人，合作 1–6 人，竞技 2–10 人", () => {
    expect(() => createNM(["a", "b", "c"], { seed: 1, end: { kind: "tournament" } })).toThrow("最少 4 人");
    expect(() => createNM(["a"], { seed: 1 })).toThrow();
    expect(createNM(["a"], { seed: 1, variant: "coop" }).players).toHaveLength(1);
    expect(() => createNM(Array(7).fill("x"), { seed: 1, variant: "coop" })).toThrow();
    expect(() => createNM(Array(11).fill("x"), { seed: 1 })).toThrow();
  });
});

describe("经典规则（规则书例子）", () => {
  it("例 1：14、15、44、61 依次放入第 1、1、3、4 排", () => {
    let s = setup(4, [[12], [37], [43], [58]], [[14, 1], [15, 2], [44, 3], [61, 4]]);
    s = run(s, 0, { type: "PICK", card: 14 }); s = run(s, 1, { type: "PICK", card: 15 });
    s = run(s, 2, { type: "PICK", card: 44 }); s = run(s, 3, { type: "PICK", card: 61 });
    expect(rowsOf(s)).toEqual([[12, 14, 15], [37], [43, 44], [58, 61]]);
    expect(s.phase).toBe("SELECT");
  });
  it("规则 3：放第 6 张的人收前 5 张；之后的牌接在新排首后面", () => {
    let s = setup(4, [[12, 14, 15, 17, 19], [37], [43, 44], [58, 61]], [[21, 1], [26, 2], [30, 3], [36, 4]]);
    s.rows[0].cards = [12, 14, 15, 19, 21 - 1];
    for (const [i, c] of [[0, 21], [1, 26], [2, 30], [3, 36]] as const) s = run(s, i, { type: "PICK", card: c });
    // 21 是第 6 张：P0 收 5 张；26、30、36 接在 21 后面
    expect(s.players[0].pile).toEqual([12, 14, 15, 19, 20]);
    expect(rowsOf(s)[0]).toEqual([21, 26, 30, 36]);
  });
  it("规则 4：低牌要出牌的人自选一排收；别人的牌等他选完再放", () => {
    let s = setup(4, [[12, 14, 15], [37], [43, 44], [58, 61]], [[3, 1], [9, 2], [68, 4], [83, 5]]);
    for (const [i, c] of [[0, 3], [1, 9], [2, 68], [3, 83]] as const) s = run(s, i, { type: "PICK", card: c });
    expect(s.phase).toBe("CHOOSE_ROW");
    expect(s.pending).toMatchObject({ who: 0, card: 3 });
    expect(() => run(s, 1, { type: "ROW", row: 1 })).toThrow("出这张牌的人");
    s = run(s, 0, { type: "ROW", row: 1 });
    expect(s.players[0].pile).toEqual([37]);
    expect(rowsOf(s)).toEqual([[12, 14, 15], [3, 9], [43, 44], [58, 61, 68, 83]]);
  });
  it("出牌前可以改选；全员选好才翻开", () => {
    let s = setup(2, [[12], [37], [43], [58]], [[14, 20], [15, 30]]);
    s = run(s, 0, { type: "PICK", card: 14 });
    s = run(s, 0, { type: "PICK", card: 20 });
    expect(s.phase).toBe("SELECT");
    s = run(s, 1, { type: "PICK", card: 15 });
    expect(rowsOf(s)[0]).toEqual([12, 15, 20]);
  });
  it("看不到别人的手牌和没翻开的选择", () => {
    let s = createNM(["a", "b"], { seed: 3 });
    s = run(s, 0, { type: "PICK", card: s.players[0].hand[0] });
    const v = viewForNM(s, 1);
    expect(v.hand).toEqual(s.players[1].hand);
    expect(JSON.stringify(v)).not.toContain(JSON.stringify(s.players[0].hand));
    expect(v.players[0].picked).toBe(true);
    expect(v.myPick).toBeNull();
  });
});

describe("结束条件", () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10])("%i 人经典 66 分打完整场", (n) => {
    const s = playOut(createNM(Array.from({ length: n }, (_, i) => "P" + i), { seed: n * 11 }));
    expect(s.phase).toBe("FINISHED");
    expect(Math.max(...s.players.map((p) => p.total))).toBeGreaterThanOrEqual(66);
    const min = Math.min(...s.players.map((p) => p.total));
    expect(s.winners.every((w) => s.players[w].total === min)).toBe(true);
    // 每局牛头加总 = 被收走的牌
    for (const p of s.players) expect(p.rounds.reduce((a, b) => a + b, 0)).toBe(p.total);
  });
  it("固定局数：正好打 2 局", () => {
    const s = playOut(createNM(["a", "b", "c"], { seed: 5, end: { kind: "rounds", rounds: 2 } }));
    expect(s.round).toBe(2);
    expect(s.players[0].rounds).toHaveLength(2);
  });
  it("锦标赛：固定 3 局", () => {
    const s = playOut(createNM(["a", "b", "c", "d"], { seed: 9, end: { kind: "tournament" } }));
    expect(s.round).toBe(3);
  });
  it("自定分数：先到 20 分就结束", () => {
    const s = playOut(createNM(["a", "b", "c", "d", "e"], { seed: 2, end: { kind: "score", target: 20 } }));
    expect(Math.max(...s.players.map((p) => p.total))).toBeGreaterThanOrEqual(20);
  });
  it("每局结束先停在结算页，全员继续或超时才开下一局", () => {
    let s = createNM(["a", "b"], { seed: 4 });
    for (let k = 0; k < 400 && s.phase !== "ROUND_END"; k++) {
      if (s.phase === "SELECT") { const i = s.players.findIndex((p) => p.pick === null); s = run(s, i, { type: "PICK", card: botPick(s, i) }); }
      else if (s.phase === "CHOOSE_ROW") s = run(s, s.pending!.who, { type: "ROW", row: cheapestRow(s) });
    }
    expect(s.phase).toBe("ROUND_END");
    expect(() => run(s, "server", { type: "TIMEOUT" }, s.deadline! - 1)).toThrow();
    s = run(s, 0, { type: "CONTINUE" });
    expect(s.phase).toBe("ROUND_END");
    const t = run(s, "server", { type: "TIMEOUT" }, s.deadline!);
    expect(t.round).toBe(2);
    s = run(s, 1, { type: "CONTINUE" });
    expect(s.round).toBe(2);
    expect(s.players[0].hand).toHaveLength(10);
  });
  it("超时：替没选的人出牌、替要选排的人收牛头最少的排", () => {
    let s = createNM(["a", "b", "c"], { seed: 8, seconds: 30, now: 0 });
    expect(s.deadline).toBe(30_000);
    s = run(s, 0, { type: "PICK", card: s.players[0].hand[0] }, 100);
    s = run(s, "server", { type: "TIMEOUT" }, 30_000);
    expect(s.trick === 2 || s.phase === "CHOOSE_ROW").toBe(true);
    for (let k = 0; k < 2000 && s.phase !== "FINISHED"; k++) s = run(s, "server", { type: "TIMEOUT" }, s.deadline!);
    expect(s.phase).toBe("FINISHED");
  });
});

describe("Gigamic 基础变体", () => {
  it("传牌：每人把选的牌传给下家，最后一张不传", () => {
    let s = setup(3, [[50], [60], [70], [80]], [[1, 2], [3, 4], [5, 6]], "pass");
    s.phase = "PASS";
    s = run(s, 0, { type: "PASS", card: 1 }); s = run(s, 1, { type: "PASS", card: 3 }); s = run(s, 2, { type: "PASS", card: 5 });
    expect(s.players.map((p) => p.hand)).toEqual([[2, 5], [1, 4], [3, 6]]);
    expect(s.phase).toBe("SELECT");
    const done = playOut(createNM(["a", "b", "c"], { seed: 3, variant: "pass", end: { kind: "rounds", rounds: 1 } }));
    expect(done.phase).toBe("FINISHED");
  });
  it("可变排长：第一张 3 牛头牌后面接 2 张，第 3 张收（规则书例子 10）", () => {
    let s = setup(2, [[10, 12], [80], [90], [100]], [[13, 14, 2], [16, 3, 4]], "varlen");
    expect(s.rows[0].cards).toEqual([10, 12]);
    s = run(s, 0, { type: "PICK", card: 13 }); s = run(s, 1, { type: "PICK", card: 16 });
    expect(rowsOf(s)[0]).toEqual([16]);
    expect(s.players[1].pile).toEqual([10, 12, 13]);
  });
  it("可变排长：排首 15（2 牛头）后面只能再接 1 张", () => {
    let s = setup(2, [[15], [80], [90], [100]], [[16, 50], [17, 60]], "varlen");
    s = run(s, 0, { type: "PICK", card: 16 }); s = run(s, 1, { type: "PICK", card: 17 });
    expect(rowsOf(s)[0]).toEqual([17]);
    expect(s.players[1].pile).toEqual([15, 16]);
  });
  it("可变排长：没有多牛头牌时照常 5 张；55 后面能接 6 张", () => {
    let s = setup(2, [[55], [80], [90], [100]], [[56, 57, 58], [59, 61, 62]], "varlen");
    s.rows[0].cards = [55, 56, 57, 58, 59, 61, 62];
    let t = setup(2, [[55, 56, 57, 58, 59, 61, 62], [80], [90], [100]], [[63, 1], [64, 2]], "varlen");
    t = run(t, 0, { type: "PICK", card: 63 }); t = run(t, 1, { type: "PICK", card: 64 });
    expect(rowsOf(t)[0]).toEqual([63, 64]);
    expect(t.players[0].pile).toHaveLength(7);
    void s;
  });
});

describe("30 周年粉丝牌", () => {
  it("奇偶：开局放在最小起始牌那排，按奇偶翻面", () => {
    const s = createNM(["a", "b"], { seed: 21, variant: "oddeven" });
    const low = s.rows.reduce((b, r, i) => (r.cards[0] < s.rows[b].cards[0] ? i : b), 0);
    expect(s.marks.oddeven).toEqual({ row: low, even: s.rows[low].cards[0] % 2 === 0 });
  });
  it("奇偶：规则书例子——90 不能接奇数排，改到 52 那排成为第 6 张；之后奇偶牌移到 31 那排", () => {
    let s = setup(2, [[11, 21, 31], [40, 44, 48, 50, 52], [92, 95], [81, 83, 85]], [[90, 1], [99, 2]], "oddeven");
    s.marks.oddeven = { row: 3, even: false };
    s = run(s, 0, { type: "PICK", card: 90 }); s = run(s, 1, { type: "PICK", card: 99 });
    expect(s.players[0].pile).toEqual([40, 44, 48, 50, 52]);
    expect(s.marks.oddeven).toEqual({ row: 0, even: false });
    // 99：第 3 排 95 差 4 最小（第 1 排 31 是奇偶排、接奇数，但差 68）
    expect(rowsOf(s)[2]).toEqual([92, 95, 99]);
  });
  it("奇偶：只能进奇偶排但奇偶不对时，按低牌处理", () => {
    let s = setup(2, [[50], [60], [70], [80]], [[82, 1], [3, 2]], "oddeven");
    s.marks.oddeven = { row: 3, even: false };
    s = run(s, 0, { type: "PICK", card: 82 }); s = run(s, 1, { type: "PICK", card: 3 });
    expect(s.phase).toBe("CHOOSE_ROW");
    expect(s.pending?.card).toBe(3);
  });
  it("登山：例子——21 差值离 26（降序排）更近，成为第 6 张；登山牌往上移一排", () => {
    let s = setup(2, [[1], [5, 7, 9, 12], [60], [50, 40, 33, 30, 26]], [[21, 99], [70, 98]], "mountain");
    s.marks.mountain = { row: 3, dir: -1 };
    s = run(s, 0, { type: "PICK", card: 21 }); s = run(s, 1, { type: "PICK", card: 70 });
    expect(s.players[0].pile).toEqual([50, 40, 33, 30, 26]);
    expect(s.marks.mountain).toEqual({ row: 2, dir: -1 });
    // 登山牌移到第 3 排后，第 4 排恢复升序：70 接在 21 后面（第 3 排 60 现在只能降序）
    expect(rowsOf(s)[3]).toEqual([21, 70]);
  });
  it("登山：差值相同时优先登山排；到顶后掉头", () => {
    let s = setup(2, [[10], [30], [50], [70]], [[40, 1], [99, 3]], "mountain");
    s.marks.mountain = { row: 2, dir: -1 };
    s = run(s, 0, { type: "PICK", card: 40 }); s = run(s, 1, { type: "PICK", card: 99 });
    expect(rowsOf(s)[2]).toEqual([50, 40]);
    // 登山牌在第 2 排时有人收排：移到最上面一排并掉头
    let t = setup(2, [[10], [50, 45, 40, 35, 30], [60], [70]], [[29, 1], [99, 3]], "mountain");
    t.marks.mountain = { row: 1, dir: -1 };
    t = run(t, 0, { type: "PICK", card: 29 }); t = run(t, 1, { type: "PICK", card: 99 });
    expect(t.players[0].pile).toEqual([50, 45, 40, 35, 30]);
    expect(t.marks.mountain).toEqual({ row: 0, dir: 1 });
  });
  it("跳跃奶牛：例子——43 是第 6 个位置，收 4 张；奶牛跳到排尾最小的 53 那排", () => {
    let s = setup(2, [[3, 6, 9, 13], [70, 78], [100, 104], [50, 53]], [[43, 1], [99, 2]], "cow");
    s.marks.cow = { row: 0 };
    s = run(s, 0, { type: "PICK", card: 43 }); s = run(s, 1, { type: "PICK", card: 99 });
    expect(s.players[0].pile).toEqual([3, 6, 9, 13]);
    expect(rowsOf(s)[0]).toEqual([43]);
    expect(s.marks.cow).toEqual({ row: 3 });
  });
  it("跳跃奶牛：跳进 5 张的排要再收一次，最大那张留下当排首", () => {
    let s = setup(2, [[3, 6], [70, 78], [100, 104], [10, 20, 30, 40, 50]], [[7, 1], [99, 2]], "cow");
    s.marks.cow = { row: 0 };
    s = run(s, 0, { type: "PICK", card: 7 }); s = run(s, 1, { type: "PICK", card: 99 });
    expect(rowsOf(s)[0]).toEqual([3, 6, 7]);
    expect(s.players[0].pile).toEqual([10, 20, 30, 40]);
    expect(rowsOf(s)[3]).toEqual([50]);
    expect(s.marks.cow!.row).not.toBe(3);
  });
  it("数字反转：24 反转成 42 放进去，放下后变回 24；同数时反转的人先放", () => {
    expect(flipValue(24)).toBe(42);
    expect(flipValue(90)).toBe(9);
    expect(() => flipValue(100)).toThrow("100–104");
    expect(() => flipValue(5)).toThrow("CHECK_REQUIRED");
    let s = setup(2, [[11, 12, 13, 14, 22], [40], [60], [70]], [[24, 1], [42 + 1, 2]], "flip");
    s.players.forEach((p) => (p.flip = true));
    s = run(s, 0, { type: "PICK", card: 24, flip: true }); s = run(s, 1, { type: "PICK", card: 43 });
    // 放下后 24 变回原数，43 接在 24 后面（差 19，比第 1 排的 22 差 21 小）
    expect(rowsOf(s)[1]).toEqual([40, 24, 43]);
    expect(s.players[0].flip).toBe(false);
    expect(() => run(s, 0, { type: "PICK", card: 1, flip: true })).toThrow("用掉");
    let t = setup(2, [[1], [2], [3], [4]], [[31, 9], [13, 8]], "flip");
    t.players.forEach((p) => (p.flip = true));
    t = run(t, 0, { type: "PICK", card: 31, flip: true }); t = run(t, 1, { type: "PICK", card: 13 });
    const order = t.events.flatMap((e) => (e.t === "PLACE" ? [e.card] : []));
    expect(order).toEqual([31, 13]);
  });
  it.each(["oddeven", "mountain", "cow", "flip"] as const)("%s 3–6 人都能打完整场", (variant) => {
    for (const n of [2, 3, 6, 10]) {
      const s = playOut(createNM(Array.from({ length: n }, (_, i) => "P" + i), { seed: n + 100, variant }));
      expect(s.phase).toBe("FINISHED");
      const cards = [...s.players.flatMap((p) => p.pile), ...s.rows.flatMap((r) => r.cards)];
      expect(new Set(cards).size).toBe(cards.length);
    }
  });
});

describe("合作：击败水牛", () => {
  const coop = (n: number, seed = 1) => createNM(Array.from({ length: n }, (_, i) => "P" + i), { seed, variant: "coop" });
  it("特殊牌数量按人数：1 人 0、2 人 2、3 人 4、4 人 6、5 人 11、6 人 16；翻开 2 张", () => {
    const counts = [1, 2, 3, 4, 5, 6].map((n) => { const c = coop(n).coop!; return c.stack.length + c.faceUp.length; });
    expect(counts).toEqual([0, 2, 4, 6, 11, 16]);
    expect(coop(3).coop!.faceUp).toHaveLength(2);
    expect(coop(1).coop!.faceUp).toHaveLength(0);
  });
  it("水牛有 10 张暗牌；翻牌后队员逐张「放下一张」", () => {
    let s = coop(2);
    expect(s.coop!.deck).toHaveLength(10);
    s = run(s, 0, { type: "PICK", card: s.players[0].hand[0] });
    s = run(s, 1, { type: "PICK", card: s.players[1].hand[0] });
    expect(s.phase).toBe("PLACE");
    expect(s.queue).toHaveLength(3);
    expect(s.queue.some((p) => p.who === BUFFALO)).toBe(true);
    const v = viewForNM(s, 0);
    expect(v.coop!.deckCount).toBe(9);
    expect(JSON.stringify(v)).not.toContain(JSON.stringify(s.coop!.deck));
  });
  it("水牛的低牌收牛头最少的排，并列取排尾最大的", () => {
    let s = setup(1, [[20, 21], [30, 31], [10, 11], [90]], [[95]], "coop");
    s.coop!.deck = [5];
    s = run(s, 0, { type: "PICK", card: 95 });
    s = run(s, 0, { type: "NEXT" });
    // 排牛头：[20,21]=4、[30,31]=4、[10,11]=8、[90]=3 → 收 [90]
    expect(s.coop!.pile).toEqual([90]);
  });
  it("1–2 人时团队分数翻倍；少于水牛才算赢", () => {
    for (const n of [1, 2, 3, 6]) {
      const s = playOut(coop(n, n + 40));
      expect(s.phase).toBe("FINISHED");
      const r = s.coop!.result!;
      expect(r.doubled).toBe(n <= 2);
      expect(r.team).toBe(sumHeads(s.coop!.team) * (n <= 2 ? 2 : 1));
      expect(r.win).toBe(r.team < r.buffalo);
    }
  });
  function coopAt(faceUp: Special[], rows: number[][], hands: number[][], buffalo: number[]) {
    const s = setup(hands.length, rows, hands, "coop");
    s.coop!.faceUp = faceUp; s.coop!.stack = []; s.coop!.deck = buffalo;
    return s;
  }
  function reveal(s: NMState) { s.players.forEach((p, i) => (s = run(s, i, { type: "PICK", card: p.hand[0] }))); return s; }
  it("7 nimmt!：这排第 7 张才收，收 6 张", () => {
    let s = coopAt(["TAKE7", "STOP"], [[10, 12, 13, 15, 17], [40], [60], [80]], [[20, 1], [21, 2]], [99, 98]);
    s = reveal(s);
    s = run(s, 0, { type: "SPECIAL", special: "TAKE7", row: 0 });
    s = run(s, 0, { type: "NEXT" });
    expect(rowsOf(s)[0]).toEqual([10, 12, 13, 15, 17, 20]);
    s = run(s, 0, { type: "NEXT" });
    expect(s.coop!.team).toEqual([10, 12, 13, 15, 17, 20]);
    expect(s.rows[0].take7).toBeUndefined();
  });
  it("停！：水牛只能放到别的排；撤掉后恢复", () => {
    let s = coopAt(["STOP", "TAKE7"], [[10, 11, 12, 13, 14], [20], [21, 22], [80]], [[90, 1]], [25]);
    s = reveal(s);
    s = run(s, 0, { type: "SPECIAL", special: "STOP", row: 2 });
    s = run(s, 0, { type: "NEXT" });
    expect(rowsOf(s)[1]).toEqual([20, 25]);
    s = run(s, 0, { type: "UNSTOP", row: 2 });
    expect(s.rows[2].stop).toBeUndefined();
  });
  it("替换：本人把牌收回、换一张立刻放；不能替水牛换", () => {
    let s = coopAt(["REPLACE", "STOP"], [[10, 11, 12, 13, 17], [5], [60], [80]], [[25, 15]], [99]);
    s = reveal(s);
    expect(() => run(s, 1 - 1, { type: "SPECIAL", special: "REPLACE", card: 99 })).toThrow();
    s = run(s, 0, { type: "SPECIAL", special: "REPLACE", card: 15 });
    expect(rowsOf(s)[1]).toEqual([5, 15]);
    expect(s.players[0].hand).toEqual([25]);
  });
  it("插入：低牌 10 插到 5 和 11 之间；满排变 6 张时最后一张留下", () => {
    let s = coopAt(["INSERT", "STOP"], [[5, 11, 13], [40], [60], [80]], [[10, 1]], [99]);
    s = reveal(s);
    s = run(s, 0, { type: "SPECIAL", special: "INSERT", who: 0, row: 0 });
    expect(rowsOf(s)[0]).toEqual([5, 10, 11, 13]);
    expect(() => run(s, 0, { type: "SPECIAL", special: "STOP", row: 0 })).not.toThrow();
    let t = coopAt(["INSERT", "STOP"], [[5, 11, 13, 15, 17], [40], [60], [80]], [[10, 1]], [99]);
    t = reveal(t);
    t = run(t, 0, { type: "SPECIAL", special: "INSERT", who: 0, row: 0 });
    expect(rowsOf(t)[0]).toEqual([17]);
    expect(t.coop!.team).toEqual([5, 10, 11, 13, 15]);
    expect(() => { let u = coopAt(["INSERT", "STOP"], [[5], [40], [60], [80]], [[10, 1]], [99]); u = reveal(u); run(u, 0, { type: "SPECIAL", special: "INSERT", who: BUFFALO, row: 0 }); }).toThrow("水牛");
  });
  it("移动：例子——把 7 移到上面那排，水牛的 15 变成第 6 张", () => {
    let s = coopAt(["SHIFT", "STOP"], [[1, 3, 9, 11], [6, 7], [60], [80]], [[99, 1]], [15]);
    s = reveal(s);
    s = run(s, 0, { type: "SPECIAL", special: "SHIFT", from: 1, card: 7, to: 0 });
    expect(rowsOf(s)[0]).toEqual([1, 3, 7, 9, 11]);
    s = run(s, 0, { type: "NEXT" });
    expect(s.coop!.pile).toEqual([1, 3, 7, 9, 11]);
    expect(rowsOf(s)[0]).toEqual([15]);
  });
  it("移动：移空一排后，下一张牌必须放进去；移进满排要收（最后一张留下）", () => {
    let s = coopAt(["SHIFT", "STOP"], [[1, 3, 9, 11, 13], [7], [60], [80]], [[99, 1]], [70]);
    s = reveal(s);
    s = run(s, 0, { type: "SPECIAL", special: "SHIFT", from: 1, card: 7, to: 0 });
    expect(rowsOf(s)[0]).toEqual([13]);
    expect(s.coop!.team).toEqual([1, 3, 7, 9, 11]);
    expect(s.coop!.empty).toBe(1);
    s = run(s, 0, { type: "NEXT" });
    expect(rowsOf(s)[1]).toEqual([70]);
    expect(s.coop!.empty).toBeNull();
  });
  it("首张、末张、排序改变放牌顺序", () => {
    let s = coopAt(["FIRST", "LAST"], [[1], [2], [3], [4]], [[100, 9], [50, 8]], [70]);
    s = reveal(s);
    expect(s.queue.map((p) => p.who)).toEqual([1, BUFFALO, 0]);
    s = run(s, 0, { type: "SPECIAL", special: "FIRST", who: 0 });
    expect(s.queue.map((p) => p.who)).toEqual([0, 1, BUFFALO]);
    s.coop!.faceUp = ["LAST", "SORT"];
    s = run(s, 0, { type: "SPECIAL", special: "LAST", who: 1 });
    expect(s.queue.map((p) => p.who)).toEqual([0, BUFFALO, 1]);
    s = run(s, 0, { type: "SPECIAL", special: "SORT", order: [BUFFALO, 1, 0] });
    expect(s.queue.map((p) => p.who)).toEqual([BUFFALO, 1, 0]);
    expect(() => run(s, 0, { type: "SPECIAL", special: "FIRST", who: 0 })).toThrow("没有翻开");
  });
  it("单人没有特殊牌", () => {
    let s = coop(1);
    s = run(s, 0, { type: "PICK", card: s.players[0].hand[0] });
    expect(() => run(s, 0, { type: "SPECIAL", special: "STOP", row: 0 })).toThrow();
  });
});

describe("专家（明牌挑牌）", () => {
  it("只用 1 到 人数×10+4，按顺时针轮流挑，挑完剩 4 张起排", () => {
    let s = createNM(["a", "b", "c"], { seed: 3, variant: "expert", end: { kind: "rounds", rounds: 2 } });
    expect(s.phase).toBe("DRAFT");
    expect(s.draft!.pool).toEqual(Array.from({ length: 34 }, (_, i) => i + 1));
    expect(s.rows).toEqual([]);
    const first = s.draft!.first;
    const order: number[] = [];
    while (s.phase === "DRAFT") {
      order.push(s.draft!.turn);
      expect(() => run(s, (s.draft!.turn + 1) % 3, { type: "DRAFT", card: s.draft!.pool[0] })).toThrow("还没轮到你");
      s = run(s, s.draft!.turn, { type: "DRAFT", card: s.draft!.pool[s.draft!.pool.length - 1] });
    }
    expect(order.length).toBe(30);
    expect(order.slice(0, 6)).toEqual([0, 1, 2, 0, 1, 2].map((k) => (first + k) % 3));
    expect(s.players.every((p) => p.hand.length === 10)).toBe(true);
    // 每次都挑最大的，剩下 1–4 起排
    expect(rowsOf(s)).toEqual([[1], [2], [3], [4]]);
    expect(s.phase).toBe("SELECT");
    expect(() => run(s, 0, { type: "DRAFT", card: 5 })).toThrow("不是挑牌阶段");
  });
  it("下一轮由下一位先挑；打完整场", () => {
    let s = createNM(["a", "b", "c", "d"], { seed: 9, variant: "expert", end: { kind: "rounds", rounds: 3 } });
    const firsts = [s.draft!.first];
    for (let step = 0; step < 5000 && s.phase !== "FINISHED"; step++) {
      if (s.phase === "DRAFT") s = run(s, s.draft!.turn, { type: "DRAFT", card: botDraftOf(s) });
      else if (s.phase === "SELECT") { const i = s.players.findIndex((p) => p.pick === null); s = run(s, i, { type: "PICK", card: botPick(s, i) }); }
      else if (s.phase === "CHOOSE_ROW") s = run(s, s.pending!.who, { type: "ROW", row: cheapestRow(s) });
      else if (s.phase === "ROUND_END") { const i = s.players.findIndex((p) => !p.ready); s = run(s, i, { type: "CONTINUE" }); if (s.phase === "DRAFT") firsts.push(s.draft!.first); }
    }
    expect(s.phase).toBe("FINISHED");
    expect(firsts).toEqual([0, 1, 2].map((k) => (firsts[0] + k) % 4));
  });
  it("最多 6 人", () => {
    expect(() => createNM(["a", "b", "c", "d", "e", "f", "g"], { seed: 1, variant: "expert" })).toThrow("2–6");
  });
  it("超时替该挑的人挑一张", () => {
    let s = createNM(["a", "b"], { seed: 2, variant: "expert", seconds: 30, now: 0 });
    const who = s.draft!.turn;
    s = run(s, "server", { type: "TIMEOUT" }, 30_000);
    expect(s.players[who].hand.length).toBe(1);
    expect(s.draft!.turn).toBe((who + 1) % 2);
  });
});

describe("行李箱", () => {
  it("发到行李箱的人在前 20 张里；收排时传给左边（下一位）", () => {
    const seen = new Set<number>();
    for (let seed = 1; seed < 60; seed++) {
      const s = createNM(["a", "b", "c", "d", "e"], { seed, variant: "luggage" });
      expect(s.luggage).not.toBeNull();
      seen.add(s.luggage!);
      expect(s.players.every((p) => p.hand.length === 10)).toBe(true);
    }
    expect(seen.size).toBe(5);
    let s = setup(3, [[10], [20], [30], [40]], [[5, 50], [41, 60], [42, 70]], "luggage");
    s.luggage = 0;
    // 5 比所有排尾都小：P0 选一排收走，行李箱传给 P1
    s = run(s, 0, { type: "PICK", card: 5 });
    s = run(s, 1, { type: "PICK", card: 41 });
    s = run(s, 2, { type: "PICK", card: 42 });
    expect(s.phase).toBe("CHOOSE_ROW");
    s = run(s, 0, { type: "ROW", row: 0 });
    expect(s.luggage).toBe(1);
    expect(s.events.some((e) => e.t === "LUGGAGE" && e.from === 0 && e.to === 1)).toBe(true);
  });
  it("最后一位收排传回第一位；别人收排不传", () => {
    let s = setup(3, [[10], [20], [30], [40]], [[45, 50], [46, 60], [5, 70]], "luggage");
    s.luggage = 1;
    s = run(s, 0, { type: "PICK", card: 45 });
    s = run(s, 1, { type: "PICK", card: 46 });
    s = run(s, 2, { type: "PICK", card: 5 });
    s = run(s, 2, { type: "ROW", row: 1 });
    expect(s.luggage).toBe(1);
    // 最后一位（P2）收排：传回 P0
    let t = setup(3, [[10], [20], [30], [40]], [[45, 50], [46, 60], [5, 70]], "luggage");
    t.luggage = 2;
    t = run(t, 0, { type: "PICK", card: 45 });
    t = run(t, 1, { type: "PICK", card: 46 });
    t = run(t, 2, { type: "PICK", card: 5 });
    t = run(t, 2, { type: "ROW", row: 1 });
    expect(t.luggage).toBe(0);
  });
  it("每轮结束时拿着行李箱的人多算 10 牛头", () => {
    let s = createNM(["a", "b", "c"], { seed: 4, variant: "luggage", end: { kind: "rounds", rounds: 1 } });
    s = playOut(s);
    const holder = s.luggage!;
    const round = s.players.map((p) => sumHeads(p.pile));
    expect(s.players.map((p) => p.total)).toEqual(round.map((h, i) => h + (i === holder ? 10 : 0)));
  });
});

function botDraftOf(s: NMState) { return s.draft!.pool[Math.floor(s.draft!.pool.length / 2)]; }
