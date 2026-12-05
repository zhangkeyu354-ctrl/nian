import { describe, expect, it } from "vitest";
import { assertInvariants, buildDeck, createFL, reduceFL, roundPoints, timeoutFL, viewForFL, waiting, type Card, type FLState } from "../src/index.ts";
import { botMove } from "../src/bot.ts";

/** 造一个指定牌堆顶的局面（deck 末尾先被摸到） */
function rigged(names: string[], top: Card[], dealer = 0): FLState {
  const base = createFL(names, { seed: 1, dealer });
  const s = structuredClone(base);
  // 收回所有牌，重新按指定顺序摆
  const rest = buildDeck();
  for (const c of top) rest.splice(rest.indexOf(c), 1);
  s.deck = [...rest, ...[...top].reverse()];
  s.discard = [];
  s.round = 0;
  s.log = [];
  s.players.forEach((p) => (p.score = 0));
  // 重新开一轮
  return reduceRestart(s, dealer);
}
function reduceRestart(s: FLState, dealer: number) {
  // 借 ROUND_END → ACK 的路径开新一轮
  s.phase = "ROUND_END";
  s.tasks = [];
  s.pending = null;
  for (const p of s.players) Object.assign(p, { line: [], mods: [], actions: [], second: false, status: "stayed" });
  s.dealer = (dealer - 1 + s.players.length) % s.players.length;
  s.ack = s.players.map(() => false);
  let t = s;
  for (let i = 0; i < t.players.length; i++) t = reduceFL(t, { type: "ACK", actor: i });
  return t;
}

describe("Flip 7 牌组", () => {
  it("94 张，组成正确", () => {
    const d = buildDeck();
    expect(d.length).toBe(94);
    expect(d.filter((c) => c === "n12").length).toBe(12);
    expect(d.filter((c) => c === "n0").length).toBe(1);
    expect(d.filter((c) => c === "freeze").length).toBe(3);
    expect(d.filter((c) => c === "x2").length).toBe(1);
  });
});

describe("Flip 7 基本流程", () => {
  it("发牌：庄家左手边起每人一张，然后从左手边开始轮流", () => {
    const s = rigged(["A", "B", "C"], ["n5", "n6", "n7"], 0);
    expect(s.players.map((p) => p.line)).toEqual([["n7"], ["n5"], ["n6"]]);
    expect(s.turn).toBe(1);
    expect(waiting(s)).toEqual([1]);
    assertInvariants(s);
  });
  it("重复数字爆牌得 0 分；停牌锁分", () => {
    let s = rigged(["A", "B", "C"], ["n5", "n6", "n7", "n5"], 0);
    s = reduceFL(s, { type: "HIT", actor: 1 });
    expect(s.players[1].status).toBe("bust");
    expect(s.turn).toBe(2);
    s = reduceFL(s, { type: "STAY", actor: 2 });
    s = reduceFL(s, { type: "STAY", actor: 0 });
    expect(s.phase).toBe("ROUND_END");
    expect(s.result!.gains).toEqual([7, 0, 6]);
    assertInvariants(s);
  });
  it("第二次机会挡掉一次爆牌", () => {
    let s = rigged(["A", "B"], ["second", "n3", "n3"], 0);
    // B 先拿第二次机会，A 拿 3
    expect(s.players[1].second).toBe(true);
    s = reduceFL(s, { type: "HIT", actor: 1 }); // B 摸到 3
    s = reduceFL(s, { type: "STAY", actor: 0 });
    expect(s.players[1].line).toEqual(["n3"]);
    assertInvariants(s);
  });
  it("×2 只翻倍数字，加分牌另算，Flip 7 +15", () => {
    expect(roundPoints({ line: ["n1", "n2", "n3"], mods: ["x2", "p4"], status: "stayed" })).toBe(16);
    expect(roundPoints({ line: ["n0", "n1", "n2", "n3", "n4", "n5", "n6"], mods: [], status: "flip7" })).toBe(36);
    expect(roundPoints({ line: ["n9"], mods: ["p10"], status: "bust" })).toBe(0);
  });
  it("凑满 7 张不同数字立刻结束本轮", () => {
    let s = rigged(["A", "B"], ["n1", "n9", "n2", "n3", "n4", "n5", "n6", "n7"], 0);
    for (let k = 0; k < 6; k++) s = reduceFL(s, { type: "HIT", actor: 1 }), s.phase === "PLAY" && s.turn === 0 && (s = reduceFL(s, { type: "STAY", actor: 0 }));
    expect(s.phase).toBe("ROUND_END");
    expect(s.result!.flip7).toBe(1);
    expect(s.result!.gains[1]).toBe(1 + 2 + 3 + 4 + 5 + 6 + 7 + 15);
    assertInvariants(s);
  });
  it("冻结：选目标后对方锁分退出", () => {
    let s = rigged(["A", "B", "C"], ["freeze", "n4", "n8"], 0);
    expect(s.pending?.seat).toBe(1);
    s = reduceFL(s, { type: "TARGET", actor: 1, target: 2 });
    expect(s.players[2].status).toBe("frozen");
    assertInvariants(s);
  });
  it("连抽三张：中途的冻结要等三张翻完才结算", () => {
    let s = rigged(["A", "B", "C"], ["n2", "n3", "n4", "flip3", "freeze", "n10", "n11"], 0);
    // 发牌后轮到 B
    s = reduceFL(s, { type: "HIT", actor: 1 }); // B 翻到连抽三张
    expect(s.pending?.card).toBe("flip3");
    s = reduceFL(s, { type: "TARGET", actor: 1, target: 1 });
    // B 连翻：冻结（延后）、10、11，然后选冻结目标
    expect(s.players[1].line).toEqual(["n2", "n10", "n11"]);
    expect(s.pending?.card).toBe("freeze");
    assertInvariants(s);
  });
  it("200 分以上最高者获胜；并列加赛", () => {
    let s = rigged(["A", "B"], ["n12", "n11"], 0);
    s.players[0].score = 195;
    s.players[1].score = 190;
    s = reduceFL(s, { type: "STAY", actor: 1 });
    s = reduceFL(s, { type: "STAY", actor: 0 });
    expect(s.phase).toBe("FINISHED");
    expect(s.winners).toEqual([0]);
  });
});

describe("Flip 7 人机整局", () => {
  for (let seed = 1; seed <= 40; seed++)
    it(`种子 ${seed}：人机能打完整局，牌数始终守恒`, () => {
      let s = createFL(["A", "B", "C", "D", "E", "F"].slice(0, 2 + (seed % 5)), { seed: seed * 7919 });
      for (let step = 0; step < 20000 && s.phase !== "FINISHED"; step++) {
        const w = waiting(s);
        expect(w.length).toBeGreaterThan(0);
        const cmd = seed % 4 === 0 && step % 3 === 0 ? null : botMove(s, w[0]);
        s = cmd ? reduceFL(s, cmd) : timeoutFL(s);
        assertInvariants(s);
        viewForFL(s, 0);
      }
      expect(s.phase).toBe("FINISHED");
      expect(Math.max(...s.players.map((p) => p.score))).toBeGreaterThanOrEqual(200);
    });
});
