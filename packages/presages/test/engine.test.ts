import { describe, expect, it } from "vitest";
import {
  createPS,
  reducePS,
  viewForPS,
  assertInvariants,
  resolveEnd,
  teamsFromAbsolutes,
  handSize,
  legalCards,
  type PSState,
  type Slot,
} from "../src/index.ts";
import { botMove } from "../src/bot.ts";

const slots = (...cards: number[]): Slot[] => cards.map((card, owner) => ({ card, owner }));

function playOut(n: number, seed: number) {
  let s = createPS(Array.from({ length: n }, (_, i) => "P" + i), { seed });
  let guard = 0;
  while (s.phase !== "FINISHED" && guard++ < 3000) {
    if (s.phase === "ROUND_END") s = reducePS(s, { type: "NEXT_ROUND", actor: 0 });
    else {
      const v = viewForPS(s, 0);
      s = reducePS(s, botMove(s, v.waiting[0]));
    }
    assertInvariants(s);
  }
  return s;
}

/** 造一个固定局面：4 人，指定手牌 */
function fixed(hands: number[][], leader = 0): PSState {
  const s = createPS(["A", "B", "C", "D"], { seed: 1 });
  s.players.forEach((p, i) => (p.hand = [...hands[i]].sort((a, b) => a - b)));
  const used = new Set(hands.flat());
  s.discard = Array.from({ length: 35 }, (_, i) => i + 1).filter((c) => !used.has(c));
  s.teams = [[0, 2], [1, 3]];
  s.players.forEach((p, i) => (p.team = i % 2));
  s.leader = leader;
  return s;
}

describe("开局", () => {
  it("分队：4–5 人最大+最小一队；6 人 30+35、31+34、32+33", () => {
    expect(teamsFromAbsolutes([33, 30, 35, 31]).map((t) => t.sort())).toEqual([[1, 2], [0, 3]]);
    expect(teamsFromAbsolutes([34, 30, 31, 35, 32])).toEqual([[1, 3], [2, 4, 0]]);
    expect(teamsFromAbsolutes([30, 31, 32, 33, 34, 35])).toEqual([[0, 5], [1, 4], [2, 3]]);
  });
  it("手牌数：4 人 5 张、6 人 4 张、5 人三人队 5 张两人队 4 张", () => {
    expect(handSize(4, 2)).toBe(5);
    expect(handSize(6, 2)).toBe(4);
    expect(handSize(5, 3)).toBe(5);
    expect(handSize(5, 2)).toBe(4);
    for (const n of [4, 5, 6]) {
      const s = createPS(Array(n).fill("x"), { seed: n });
      assertInvariants(s);
      s.players.forEach((p, i) => {
        expect(p.hand).toContain(s.absolutes[i]);
        expect(p.hand.length).toBe(handSize(n, s.teams[p.team].length));
      });
      expect(s.leader).toBe(s.absolutes.indexOf(Math.max(...s.absolutes)));
    }
  });
});

describe("回合结束结算（⌛ 同时生效）", () => {
  it("一般最大者赢并弃牌（和谐弃最低、夏是唯一黄色也弃）", () => expect(resolveEnd(slots(3, 29, 11, 20))).toEqual({ discarded: [3, 11, 29], winCard: 29 }));
  it("镜子：最低赢，悲伤同场时仍最低赢", () => {
    expect(resolveEnd(slots(14, 29, 22, 31)).winCard).toBe(14);
    expect(resolveEnd(slots(14, 26, 22, 31)).winCard).toBe(14);
  });
  it("悲伤：最高的不能赢，第二高赢", () => expect(resolveEnd(slots(26, 31, 22, 9)).winCard).toBe(26));
  it("生命 / 死亡互相弃掉", () => expect(resolveEnd(slots(1, 8, 22, 9)).discarded).toEqual([1, 8, 9, 22]));
  it("恐惧不会被效果弃掉，赢了才弃", () => {
    expect(resolveEnd(slots(27, 12, 3, 20)).discarded).toEqual([3, 27]);
    expect(resolveEnd(slots(12, 2, 3, 20)).discarded).not.toContain(12);
    expect(resolveEnd(slots(14, 12, 13, 20)).discarded).toContain(12);
  });
  it("狡黠算所有颜色：春不再是唯一绿色、平静看到红色", () => {
    const r = resolveEnd(slots(7, 17, 4, 31));
    expect(r.discarded).toContain(4);
    expect(r.discarded).not.toContain(7);
  });
  it("谜题遇到绝对弃掉；希望最低时弃掉；和谐弃最低", () => {
    expect(resolveEnd(slots(10, 30, 22, 23)).discarded).toEqual([10, 30]);
    expect(resolveEnd(slots(6, 30, 22, 23)).discarded).toContain(6);
    expect(resolveEnd(slots(20, 30, 9, 23)).discarded).toEqual([9, 30]);
  });
});

describe("立即效果", () => {
  it("律法：之后的人有符合的牌就必须出", () => {
    let s = fixed([[15, 2, 3], [4, 20, 21], [5, 6, 22], [7, 23, 24]]);
    s = reducePS(s, { type: "PLAY", actor: 0, card: 15, dir: "HIGH" });
    expect(legalCards(s, 1)).toEqual([20, 21]);
    expect(() => reducePS(s, { type: "PLAY", actor: 1, card: 4 })).toThrow();
  });
  it("梦：目标立刻出一张放到出梦的人面前，并被跳过", () => {
    let s = fixed([[21, 2, 3], [4, 20, 22], [5, 6, 9], [7, 23, 25]]);
    s = reducePS(s, { type: "PLAY", actor: 0, card: 21, target: 2 });
    expect(viewForPS(s, 2).task?.kind).toBe("DREAM");
    s = reducePS(s, { type: "PLAY", actor: 2, card: 9 });
    expect(s.slots[0]).toEqual({ card: 9, owner: 2 });
    expect(s.slots[2]).toEqual({ card: 21, owner: 0 });
    expect(viewForPS(s, 1).task?.kind).toBe("PLAY");
  });
  it("愤怒：对方收回，必须改出另一张", () => {
    let s = fixed([[2, 3, 1], [28, 20, 22], [5, 6, 9], [7, 23, 25]]);
    s = reducePS(s, { type: "PLAY", actor: 0, card: 3 });
    s = reducePS(s, { type: "PLAY", actor: 1, card: 28, target: 0 });
    expect(s.players[0].hand).toContain(3);
    expect(() => reducePS(s, { type: "PLAY", actor: 0, card: 3 })).toThrow();
    s = reducePS(s, { type: "PLAY", actor: 0, card: 1 });
    expect(s.slots[0]?.card).toBe(1);
  });
  it("背叛：拿走别人已出的牌，再出一张放到他面前", () => {
    let s = fixed([[2, 3, 1], [29, 20, 22], [5, 6, 9], [7, 23, 25]]);
    s = reducePS(s, { type: "PLAY", actor: 0, card: 3 });
    s = reducePS(s, { type: "PLAY", actor: 1, card: 29, target: 0 });
    expect(s.players[1].hand).toContain(3);
    s = reducePS(s, { type: "PLAY", actor: 1, card: 22 });
    expect(s.slots[0]).toEqual({ card: 22, owner: 1 });
  });
  it("绝对：双方各选一张，同时交换", () => {
    let s = fixed([[30, 3, 1], [4, 20, 22], [5, 6, 9], [7, 23, 25]]);
    s = reducePS(s, { type: "PLAY", actor: 0, card: 30, target: 2, pick: 3 });
    expect(viewForPS(s, 2).task?.kind).toBe("ABSOLUTE");
    s = reducePS(s, { type: "PICK", actor: 2, card: 9 });
    expect(s.players[0].hand).toEqual([1, 9]);
    expect(s.players[2].hand).toEqual([3, 5, 6]);
  });
  it("秘密：对方给我看一张，只有我们俩看得到", () => {
    let s = fixed([[24, 3, 1], [4, 20, 22], [5, 6, 9], [7, 23, 25]]);
    s = reducePS(s, { type: "PLAY", actor: 0, card: 24, mode: "SEE", target: 3 });
    s = reducePS(s, { type: "PICK", actor: 3, card: 23 });
    expect(viewForPS(s, 0).peeks[0]).toMatchObject({ from: 3, to: 0, card: 23 });
    expect(viewForPS(s, 1).peeks).toEqual([]);
  });
  it("嫉妒：与场上另一张交换位置", () => {
    let s = fixed([[2, 3, 1], [23, 20, 22], [5, 6, 9], [7, 31, 25]]);
    s = reducePS(s, { type: "PLAY", actor: 0, card: 3 });
    s = reducePS(s, { type: "PLAY", actor: 1, card: 23, target: 0 });
    expect(s.slots[0]?.card).toBe(23);
    expect(s.slots[1]?.card).toBe(3);
  });
});

describe("回合与轮", () => {
  it("赢家弃牌、其余回手；手牌剩 1 张的队赢一轮；骄傲改先手", () => {
    let s = fixed([[22, 2], [4, 20, 21], [5, 6, 9], [7, 23, 25]]);
    s = reducePS(s, { type: "PLAY", actor: 0, card: 22 });
    s = reducePS(s, { type: "PLAY", actor: 1, card: 4 });
    s = reducePS(s, { type: "PLAY", actor: 2, card: 5 });
    s = reducePS(s, { type: "PLAY", actor: 3, card: 7 });
    // 22 最大赢 → 0 号手里剩 1 张 → 0 号的队赢本轮
    expect(s.phase).toBe("ROUND_END");
    expect(s.wins).toEqual([1, 0]);
    expect(s.lastTurn?.next).toBe(1);
  });
  it("幸运被弃：主人再弃一张（不能弃恐惧），手牌清空的人赢", () => {
    let s = fixed([[13, 12, 2], [31, 20], [5, 6, 9], [7, 23, 25]]);
    s = reducePS(s, { type: "PLAY", actor: 0, card: 13 });
    s = reducePS(s, { type: "PLAY", actor: 1, card: 20 });
    s = reducePS(s, { type: "PLAY", actor: 2, card: 5 });
    s = reducePS(s, { type: "PLAY", actor: 3, card: 7 });
    // 20 赢；和谐弃最低 5；13 没被弃 → 不触发
    expect(s.pending).toEqual([]);
    expect(s.phase).toBe("ROUND_END");
  });
  it("人机能把 4/5/6 人局打完，不卡死", () => {
    for (const n of [4, 5, 6])
      for (let seed = 1; seed <= 30; seed++) {
        const s = playOut(n, seed * 7 + n);
        expect(s.phase).toBe("FINISHED");
        expect(Math.max(...s.wins)).toBe(2);
      }
  });
});
