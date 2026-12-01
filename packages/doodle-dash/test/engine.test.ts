import { describe, it, expect } from "vitest";
import { createDD, reduceDD, tickDD, viewForDD, assertInvariants, drawersOf, cardOf, type DDState, type Drawing } from "../src/index.ts";

const names = (n: number) => Array.from({ length: n }, (_, i) => "P" + i);
const pic = (rev = 1): Drawing => ({ rev, strokes: [{ w: 10, p: [10, 10, 200, 300] }] });
let T = 1000;
const r = (s: DDState, c: any) => reduceDD(s, c, (T += 10));
/** 选词并开画，返回画手列表 */
function start(s: DDState, n = 1) {
  s = r(s, { type: "PICK", actor: s.guesser, number: n });
  return s;
}
/** 掷到停为止 */
function rollToStop(s: DDState) {
  let i = 0;
  while (!s.stopped && i++ < 500) s = r(s, { type: "ROLL", actor: s.die! });
  expect(s.stopped).toBe(true);
  return s;
}
function finishOrder(s: DDState, order: number[]) {
  for (const p of order) if (!s.stopped) s = r(s, { type: "FINISH", actor: p, drawing: pic(5) });
  return s;
}

describe("开局与轮数 (T01)", () => {
  it.each([[3, 12], [4, 12], [5, 10], [6, 12], [7, 14]])("%i 人 %i 轮，猜词次数均衡", (n, rounds) => {
    const s = createDD(names(n), { seed: 7 });
    expect(s.totalRounds).toBe(rounds);
    expect(new Set(s.deck).size).toBe(rounds);
    const count = Array(n).fill(0);
    for (let i = 0; i < rounds; i++) count[(s.firstGuesser + i) % n]++;
    expect(Math.max(...count) - Math.min(...count)).toBe(0);
  });
});

describe("选词与隐藏信息 (T02/T03/T18)", () => {
  it("猜词者看不到词，画手看到同一个词", () => {
    let s = createDD(names(5), { seed: 3 });
    expect(viewForDD(s, s.guesser).word).toBeNull();
    s = start(s, 4);
    const w = cardOf(s.card).words[3].forms;
    for (const d of drawersOf(s)) expect(viewForDD(s, d).word).toEqual(w);
    expect(viewForDD(s, s.guesser).word).toBeNull();
    expect(JSON.stringify(viewForDD(s, s.guesser))).not.toContain(w[0]);
  });
  it("家庭模式不能选难词", () => {
    let s = createDD(names(4), { seed: 3, family: true });
    const star = cardOf(s.card).words.findIndex((w) => w.starred) + 1;
    expect(viewForDD(s, s.guesser).blocked).toEqual([star]);
    expect(() => r(s, { type: "PICK", actor: s.guesser, number: star })).toThrow();
  });
  it("未翻开的画不会发给猜词者", () => {
    let s = start(createDD(names(5), { seed: 9 }));
    const [a, b, c, d] = drawersOf(s);
    s = finishOrder(s, [a, b]);
    expect(viewForDD(s, s.guesser).revealed).toEqual({});
    expect(viewForDD(s, c).revealed).toEqual({});
    s = rollToStop(s);
    expect(Object.keys(viewForDD(s, s.guesser).revealed)).toEqual([String(a)]);
    void d;
  });
});

describe("圆柱和骰子 (T04–T11)", () => {
  it("开画前不能交画", () => {
    const s = createDD(names(4), { seed: 1 });
    expect(() => r(s, { type: "FINISH", actor: drawersOf(s)[0] })).toThrow();
  });
  it("4+ 人：第一个拿圆柱，第二个拿骰子；其余人可提前锁画但不抢骰", () => {
    let s = start(createDD(names(6), { seed: 2 }));
    const [a, b, c] = drawersOf(s);
    s = finishOrder(s, [a, b, c]);
    expect([s.token, s.die]).toEqual([a, b]);
    expect(s.finished).toEqual([a, b, c]);
    expect(() => r(s, { type: "ROLL", actor: c })).toThrow();
    expect(() => r(s, { type: "SAVE", actor: a, drawing: pic(9) })).toThrow();
    const again = r(s, { type: "FINISH", actor: a });
    expect(again.finished).toEqual([a, b, c]);
  });
  it("3 人：第一个画完直接拿骰子，没有圆柱，揭画两组", () => {
    let s = start(createDD(names(3), { seed: 4 }));
    const [a, b] = drawersOf(s);
    s = finishOrder(s, [a]);
    expect(s.token).toBeNull();
    expect(s.die).toBe(a);
    s = rollToStop(s);
    expect(s.groups).toEqual([[a], [b]]);
  });
  it("空白面可以接着画，停止面全体停笔并保留未完成的画", () => {
    let s = start(createDD(names(5), { seed: 11 }));
    const [a, b, c, d] = drawersOf(s);
    s = r(s, { type: "SAVE", actor: c, drawing: pic(2) });
    s = finishOrder(s, [a, b]);
    let blank = 0;
    while (!s.stopped) {
      s = r(s, { type: "ROLL", actor: b });
      if (!s.stopped) {
        blank++;
        s = r(s, { type: "SAVE", actor: d, drawing: pic(10 + blank) });
      }
    }
    expect(s.rolls.at(-1)!.face).toBe(0);
    expect(s.drawings[c].strokes.length).toBe(1);
    expect(() => r(s, { type: "SAVE", actor: d, drawing: pic(999) })).toThrow();
    expect(s.groups).toEqual([[a], [b], [c, d]]);
  });
  it("骰子概率约 1/6", () => {
    let s = start(createDD(names(4), { seed: 5 }));
    const [a, b] = drawersOf(s);
    s = finishOrder(s, [a, b]);
    let stops = 0;
    const N = 12000;
    for (let i = 0; i < N; i++) {
      const n = reduceDD(s, { type: "ROLL", actor: b }, 1);
      if (n.stopped) stops++;
      s = { ...s, rng: n.rng };
    }
    expect(stops / N).toBeGreaterThan(0.15);
    expect(stops / N).toBeLessThan(0.183);
  });
  it("持骰者不掷，服务器代掷；画太久自动叫停", () => {
    let s = start(createDD(names(4), { seed: 6 }));
    const [a, b] = drawersOf(s);
    s = finishOrder(s, [a, b]);
    let now = T;
    let guard = 0;
    while (!s.stopped && guard++ < 500) s = tickDD(s, (now += 9000)) ?? s;
    expect(s.stopped).toBe(true);
    let t = start(createDD(names(4), { seed: 6 }));
    t = tickDD(t, t.drawStart + 150_000)!;
    expect(t.stopReason).toBe("timeout");
    expect(t.groups).toEqual([drawersOf(t)]);
  });
});

describe("猜词与计分 (T12–T17, T19)", () => {
  function toReveal(n: number, seed = 21) {
    let s = start(createDD(names(n), { seed }));
    const d = drawersOf(s);
    s = finishOrder(s, d.slice(0, n >= 4 ? 2 : 1));
    return rollToStop(s);
  }
  const ans = (s: DDState) => cardOf(s.card).words[s.pick! - 1].forms[0];
  it("首组猜中：猜词者和首组 +1", () => {
    let s = toReveal(5);
    s = r(s, { type: "GUESS", actor: s.guesser, text: ans(s) });
    expect(s.phase).toBe("RESULT");
    expect(s.scorers.sort()).toEqual([s.guesser, s.token!].sort());
  });
  it("第三组猜中：组内所有人和猜词者 +1；首两组 0", () => {
    let s = toReveal(6);
    const v = drawersOf(s);
    s = r(s, { type: "GUESS", actor: s.guesser, text: "乱猜一" });
    for (const p of v) if (s.vote) s = r(s, { type: "JUDGE", actor: p, accept: false });
    expect(s.groupIndex).toBe(1);
    s = r(s, { type: "GUESS", actor: s.guesser, text: "乱猜二" });
    for (const p of v) if (s.vote) s = r(s, { type: "JUDGE", actor: p, accept: false });
    s = r(s, { type: "GUESS", actor: s.guesser, text: " " + ans(s) + "！" });
    expect(s.scorers.sort()).toEqual([s.guesser, ...s.groups[2]].sort());
    expect(s.scores.reduce((a, b) => a + b)).toBe(1 + s.groups[2].length);
    expect(s.scores[s.token!]).toBe(0);
  });
  it("全错 0 分；3 人最多猜两次", () => {
    let s = toReveal(3);
    for (let i = 0; i < 2; i++) {
      s = r(s, { type: "GUESS", actor: s.guesser, text: "不对" + i });
      for (const p of drawersOf(s)) if (s.vote) s = r(s, { type: "JUDGE", actor: p, accept: false });
    }
    expect(s.phase).toBe("RESULT");
    expect(s.guesses.length).toBe(2);
    expect(s.scores).toEqual([0, 0, 0]);
  });
  it("非猜词者不能猜；画手投票过半判对；超时判错", () => {
    let s = toReveal(5);
    expect(() => r(s, { type: "GUESS", actor: s.token!, text: "x" })).toThrow();
    s = r(s, { type: "GUESS", actor: s.guesser, text: "近义说法" });
    expect(s.vote).not.toBeNull();
    expect(viewForDD(s, s.guesser).word).toBeNull();
    expect(() => r(s, { type: "GUESS", actor: s.guesser, text: "再猜" })).toThrow();
    const v = drawersOf(s);
    s = r(s, { type: "JUDGE", actor: v[0], accept: true });
    s = r(s, { type: "JUDGE", actor: v[1], accept: true });
    expect(s.vote).not.toBeNull();
    s = r(s, { type: "JUDGE", actor: v[2], accept: true });
    expect(s.guesses[0]).toMatchObject({ correct: true, by: "vote" });
    let t = toReveal(5);
    t = r(t, { type: "GUESS", actor: t.guesser, text: "近义说法" });
    t = tickDD(t, t.vote!.deadline)!;
    expect(t.guesses[0]).toMatchObject({ correct: false, by: "timeout" });
    expect(t.groupIndex).toBe(1);
  });
});

describe("违规换卡与轮次 (T20–T22)", () => {
  it("违规确认后换卡重来，猜词者和积分不变", () => {
    let s = start(createDD(names(4), { seed: 31 }));
    const g = s.guesser, card = s.card, round = s.round;
    const [a, b] = drawersOf(s);
    s = rollToStop(finishOrder(s, [a, b]));
    s = r(s, { type: "REPORT", actor: s.guesser, artist: a });
    for (const p of [0, 1, 2, 3]) if (s.violation && p !== a) s = r(s, { type: "REPORT_VOTE", actor: p, accept: true });
    expect(s.phase).toBe("PICK");
    expect([s.guesser, s.round]).toEqual([g, round]);
    expect(s.card).not.toBe(card);
    expect(s.drawings[a].strokes).toEqual([]);
    expect(s.token).toBeNull();
  });
  it("整局模拟：每种人数 200 局，不变式成立", () => {
    for (const n of [3, 4, 5, 6, 7])
      for (let seed = 1; seed <= 200; seed++) {
        let s = createDD(names(n), { seed, family: seed % 2 === 0 });
        let now = 0;
        let rnd = seed * 7919;
        const pick = () => ((rnd = (rnd * 1103515245 + 12345) & 0x7fffffff), rnd);
        while (s.phase !== "FINISHED") {
          assertInvariants(s);
          if (s.phase === "PICK") {
            const ok = [1, 2, 3, 4, 5, 6, 7].filter((x) => !viewForDD(s, s.guesser).blocked.includes(x));
            s = reduceDD(s, { type: "PICK", actor: s.guesser, number: ok[pick() % ok.length] }, (now += 100));
          } else if (s.phase === "DRAW") {
            const free = drawersOf(s).filter((d) => !s.finished.includes(d));
            if (s.die !== null || !free.length) s = reduceDD(s, { type: "ROLL", actor: s.die! }, (now += 100));
            else s = reduceDD(s, { type: "FINISH", actor: free[pick() % free.length], drawing: pic(1) }, (now += 100));
          } else if (s.phase === "REVEAL") {
            if (s.vote) s = tickDD(s, s.vote.deadline)!;
            else if (pick() % 4 === 0) s = reduceDD(s, { type: "GUESS", actor: s.guesser, text: cardOf(s.card).words[s.pick! - 1].forms[0] }, (now += 100));
            else s = reduceDD(s, { type: "GUESS", actor: s.guesser, text: "错" }, (now += 100));
          } else if (s.phase === "RESULT") s = tickDD(s, (now += 61_000))!;
        }
        expect(s.history.length).toBe(s.totalRounds);
        const total = s.history.reduce((a, h) => a + h.scorers.length, 0);
        expect(s.scores.reduce((a, b) => a + b)).toBe(total);
        for (const h of s.history) {
          if (n === 3) expect(h.token).toBeNull();
          expect(h.groups.flat().sort()).toEqual(names(n).map((_, i) => i).filter((i) => i !== h.guesser));
        }
      }
  }, 120_000);
});

describe("玩过了换一张", () => {
  it("画手换卡：回到选号、换新卡、每人限 2 次", () => {
    let s = createDD(names(4), { seed: 11 });
    const drawer = (s.guesser + 1) % 4;
    for (let i = 0; i < 2; i++) {
      const old = s.card;
      s = reduceDD(s, { type: "PICK", actor: s.guesser, number: 1 }, 1000);
      s = reduceDD(s, { type: "SWAP", actor: drawer }, 1500);
      expect(s.phase).toBe("PICK");
      expect(s.card).not.toBe(old);
      expect(s.swapped).toBe(i + 1);
      assertInvariants(s);
    }
    s = reduceDD(s, { type: "PICK", actor: s.guesser, number: 1 }, 2000);
    expect(() => reduceDD(s, { type: "SWAP", actor: drawer }, 2500)).toThrow();
    expect(() => reduceDD(s, { type: "SWAP", actor: s.guesser }, 2500)).toThrow();
  });
  it("avoid 里的卡排在最后", () => {
    const avoid = Array.from({ length: 100 }, (_, i) => i);
    const s = createDD(names(4), { seed: 5, avoid });
    expect([...s.deck, ...s.spare.slice(0, 20)].every((id) => !avoid.includes(id))).toBe(true);
  });
});
