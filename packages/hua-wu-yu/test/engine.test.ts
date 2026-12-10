import { describe, it, expect } from "vitest";
import { createHW, reduceHW, timeoutHW, viewForHW, scoreRound, statsHW, CARDS, handSize, type HWState, type HWCommand } from "../src/index.ts";

type Payload = HWCommand extends infer T ? (T extends unknown ? Omit<T, "seat" | "seq"> : never) : never;
const act = (s: HWState, seat: number, c: Payload) => reduceHW(s, { ...c, seat, seq: s.seq[seat] + 1 } as HWCommand);
const NAMES = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛"];
const start = (n: number, seed = 7, extra: Partial<Parameters<typeof createHW>[1]> = {}) => {
  const s = createHW(NAMES.slice(0, n), { seed, ...extra });
  s.storyteller = 0;
  return s;
};
const others = (s: HWState) => s.players.map((_, i) => i).filter((i) => i !== s.storyteller);
/** 说书人出第一张，其他人交前几张 */
function toVote(s: HWState, clue = "等待") {
  s = act(s, s.storyteller, { type: "TELL", card: s.hands[s.storyteller][0], clue });
  for (const i of others(s)) s = act(s, i, { type: "SUBMIT", cards: s.hands[i].slice(0, s.players.length === 3 ? 2 : 1) });
  return s;
}
const storySlot = (s: HWState) => s.table.findIndex((t) => t.owner === s.storyteller);
const slotOf = (s: HWState, owner: number) => s.table.findIndex((t) => t.owner === owner);

describe("画物语引擎", () => {
  it("卡库不少于 312 张，编号不重复", () => {
    expect(CARDS.length).toBeGreaterThanOrEqual(312);
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(CARDS.length);
  });

  it("开局每人 6 张（3 人局 7 张），牌不重不漏", () => {
    for (const n of [3, 5, 8]) {
      const s = createHW(NAMES.slice(0, n), { seed: n });
      expect(s.hands.every((h) => h.length === handSize(n))).toBe(true);
      expect(s.deck.length + n * handSize(n)).toBe(CARDS.length);
    }
  });

  it("计分：部分人找到 → 说书人和找到的人各 3，骗到的票每张 +1", () => {
    let s = toVote(start(4));
    const st = storySlot(s);
    s = act(s, 1, { type: "VOTE", slot: st });
    s = act(s, 2, { type: "VOTE", slot: slotOf(s, 3) });
    s = act(s, 3, { type: "VOTE", slot: slotOf(s, 2) });
    expect(s.phase).toBe("REVEAL");
    expect(s.score).toEqual([3, 3, 1, 1]);
    expect(s.log[0].kind).toBe("some");
  });

  it("计分：全员找到 → 说书人 0，其他人各 2", () => {
    let s = toVote(start(4));
    for (const i of [1, 2, 3]) s = act(s, i, { type: "VOTE", slot: storySlot(s) });
    expect(s.score).toEqual([0, 2, 2, 2]);
    expect(s.log[0].kind).toBe("all");
  });

  it("计分：没人找到 → 说书人 0，其他人各 2，再加骗到的票", () => {
    let s = toVote(start(4));
    s = act(s, 1, { type: "VOTE", slot: slotOf(s, 2) });
    s = act(s, 2, { type: "VOTE", slot: slotOf(s, 1) });
    s = act(s, 3, { type: "VOTE", slot: slotOf(s, 1) });
    expect(s.score).toEqual([0, 4, 3, 2]);
    expect(s.log[0].kind).toBe("none");
  });

  it("不能投自己的牌，不能重复投，说书人不投票", () => {
    let s = toVote(start(4));
    expect(() => act(s, 1, { type: "VOTE", slot: slotOf(s, 1) })).toThrow("不能投自己");
    expect(() => act(s, 0, { type: "VOTE", slot: slotOf(s, 1) })).toThrow("说书人不投票");
    s = act(s, 1, { type: "VOTE", slot: storySlot(s) });
    expect(() => act(s, 1, { type: "VOTE", slot: slotOf(s, 2) })).toThrow("已经投过");
  });

  it("3 人局每人交 2 张，两张的得票都算", () => {
    let s = start(3);
    expect(() => act(act(s, 0, { type: "TELL", card: s.hands[0][0], clue: "雾" }), 1, { type: "SUBMIT", cards: [s.hands[1][0]] })).toThrow("请选 2 张牌");
    s = toVote(s);
    expect(s.table.length).toBe(5);
    const mine = s.table.map((t, i) => (t.owner === 2 ? i : -1)).filter((i) => i >= 0);
    s = act(s, 1, { type: "VOTE", slot: mine[0] });
    s = act(s, 2, { type: "VOTE", slot: storySlot(s) });
    expect(s.score).toEqual([3, 0, 4]);
  });

  it("打字模式线索必填，最多 30 字；语音模式可以不写", () => {
    const s = start(4);
    expect(() => act(s, 0, { type: "TELL", card: s.hands[0][0], clue: "  " })).toThrow("请写一句线索");
    expect(() => act(s, 0, { type: "TELL", card: s.hands[0][0], clue: "字".repeat(31) })).toThrow("最多 30");
    expect(() => act(s, 0, { type: "TELL", card: s.hands[1][0], clue: "雨" })).toThrow("不在你手里");
    const v = start(4, 7, { mode: "voice" });
    expect(act(v, 0, { type: "TELL", card: v.hands[0][0], clue: "" }).phase).toBe("SUBMIT");
  });

  it("隐私：手牌、说书人的牌、谁交了哪张、投票内容在揭晓前不外泄", () => {
    let s = start(4);
    const v1 = viewForHW(s, 1);
    expect(v1.hand).toEqual(s.hands[1]);
    expect(JSON.stringify(v1)).not.toContain(s.hands[2][0]);
    expect(JSON.stringify(v1)).not.toContain(s.deck[0]);
    const story = s.hands[0][0];
    s = act(s, 0, { type: "TELL", card: story, clue: "回家" });
    expect(viewForHW(s, 0).myStoryCard).toBe(story);
    expect(JSON.stringify(viewForHW(s, 1))).not.toContain(story);
    const sub = s.hands[1][0];
    s = act(s, 1, { type: "SUBMIT", cards: [sub] });
    expect(JSON.stringify(viewForHW(s, 2))).not.toContain(sub);
    expect(viewForHW(s, 2).submitted).toEqual([false, true, false, false]);
    for (const i of [2, 3]) s = act(s, i, { type: "SUBMIT", cards: [s.hands[i][0]] });
    const v2 = viewForHW(s, 2);
    expect(v2.table).toHaveLength(4);
    expect(JSON.stringify(v2)).not.toContain('"owner"');
    expect(v2.mySlots).toEqual([slotOf(s, 2)]);
    s = act(s, 1, { type: "VOTE", slot: storySlot(s) });
    expect(viewForHW(s, 2).myVote).toBeNull();
    expect(viewForHW(s, 1).myVote).toBe(storySlot(s));
    expect(viewForHW(s, 2).voted).toEqual([false, true, false, false]);
  });

  it("摊开顺序是洗乱的：说书人的牌不总在同一个位置", () => {
    const positions = new Set<number>();
    for (let seed = 1; seed < 40; seed++) {
      const s = toVote(start(5, seed));
      positions.add(storySlot(s));
    }
    expect(positions.size).toBeGreaterThan(2);
  });

  it("超时：说书超时本轮作废；出牌超时随机替交；投票超时当弃票；揭晓超时进下一轮", () => {
    let s = start(4);
    s = timeoutHW(s);
    expect(s.phase).toBe("REVEAL");
    expect(s.log[0].kind).toBe("void");
    expect(s.score).toEqual([0, 0, 0, 0]);
    s = timeoutHW(s);
    expect(s.phase).toBe("TELL");
    expect(s.storyteller).toBe(1);
    s = act(s, 1, { type: "TELL", card: s.hands[1][0], clue: "灯" });
    s = act(s, 0, { type: "SUBMIT", cards: [s.hands[0][0]] });
    s = timeoutHW(s);
    expect(s.phase).toBe("VOTE");
    expect(s.table).toHaveLength(4);
    s = act(s, 0, { type: "VOTE", slot: storySlot(s) });
    s = timeoutHW(s);
    expect(s.phase).toBe("REVEAL");
    // 甲找到了，乙丙弃票 → 部分找到
    expect(s.log[1].kind).toBe("some");
    expect(s.log[1].gains).toEqual([3, 3, 0, 0]);
  });

  it("揭晓后全员点继续才进下一轮；补满手牌、说书人顺移", () => {
    let s = toVote(start(4));
    for (const i of [1, 2, 3]) s = act(s, i, { type: "VOTE", slot: storySlot(s) });
    s = act(s, 0, { type: "NEXT" });
    s = act(s, 1, { type: "NEXT" });
    s = act(s, 1, { type: "NEXT" });
    expect(s.phase).toBe("REVEAL");
    s = act(s, 2, { type: "NEXT" });
    s = act(s, 3, { type: "NEXT" });
    expect(s.phase).toBe("TELL");
    expect(s.storyteller).toBe(1);
    expect(s.hands.every((h) => h.length === 6)).toBe(true);
    expect(s.discard).toHaveLength(4);
  });

  it("有人到终局分数：先看完本轮结果，再进总结算", () => {
    let s = toVote(start(4, 3, { target: 20 }));
    s.score = [0, 18, 0, 0];
    for (const i of [1, 2, 3]) s = act(s, i, { type: "VOTE", slot: storySlot(s) });
    expect(s.phase).toBe("REVEAL");
    s = timeoutHW(s);
    expect(s.phase).toBe("FINISHED");
    expect(s.endReason).toBe("score");
  });

  it("牌堆补不满时结束", () => {
    const pool = CARDS.slice(0, 4 * 6 + 4).map((c) => c.id);
    let s = start(4, 9, { pool });
    s = toVote(s);
    for (const i of [1, 2, 3]) s = act(s, i, { type: "VOTE", slot: storySlot(s) });
    s = timeoutHW(s);
    expect(s.phase).toBe("TELL");
    s = toVote(s);
    for (const i of others(s)) s = act(s, i, { type: "VOTE", slot: storySlot(s) });
    s = timeoutHW(s);
    expect(s.phase).toBe("FINISHED");
    expect(s.endReason).toBe("deck");
    expect(() => createHW(NAMES.slice(0, 4), { seed: 1, pool: pool.slice(0, 20) })).toThrow("不够开局");
  });

  it("避开的牌排到牌堆最后", () => {
    const avoid = CARDS.slice(0, 200).map((c) => c.id);
    const s = createHW(NAMES.slice(0, 4), { seed: 4, avoid });
    const dealt = s.hands.flat();
    expect(dealt.every((id) => !avoid.includes(id))).toBe(true);
  });

  it("scoreRound 单独验算弃票：弃票不算找到", () => {
    const table = [{ card: "a", owner: 0 }, { card: "b", owner: 1 }, { card: "c", owner: 2 }];
    expect(scoreRound(3, 0, table, [null, null, null])).toEqual({ gains: [0, 2, 2], kind: "none" });
  });

  for (const n of [3, 4, 5, 6, 7, 8]) {
    it(`${n} 人固定种子随机整局 50 局，全部走到终局且牌数守恒`, () => {
      for (let g = 0; g < 50; g++) {
        let s = createHW(NAMES.slice(0, n), { seed: 1000 * n + g, target: [20, 30, 40][g % 3] });
        let r = (g * 7919 + 13) >>> 0;
        const rnd = (k: number) => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return r % k; };
        let steps = 0;
        while (s.phase !== "FINISHED") {
          expect(steps++).toBeLessThan(5000);
          if (rnd(25) === 0) { s = timeoutHW(s); continue; }
          if (s.phase === "TELL") s = act(s, s.storyteller, { type: "TELL", card: s.hands[s.storyteller][rnd(6)], clue: "线索" + steps });
          else if (s.phase === "SUBMIT") {
            const i = others(s).find((x) => !s.submitted[x])!;
            const h = [...s.hands[i]];
            s = act(s, i, { type: "SUBMIT", cards: n === 3 ? [h.splice(rnd(h.length), 1)[0], h[rnd(h.length)]] : [h[rnd(h.length)]] });
          } else if (s.phase === "VOTE") {
            const i = others(s).find((x) => !s.voted[x])!;
            const ok = s.table.map((t, k) => (t.owner === i ? -1 : k)).filter((k) => k >= 0);
            s = act(s, i, { type: "VOTE", slot: ok[rnd(ok.length)] });
          } else if (s.phase === "REVEAL") for (let i = 0; i < n; i++) s = act(s, i, { type: "NEXT" });
        }
        expect(s.endReason).toBeTruthy();
        const st = statsHW(s);
        expect(st.reduce((a, x) => a + x.tells, 0)).toBe(s.log.filter((l) => l.kind !== "void").length);
        expect(s.log.reduce((a, l) => a + l.gains.reduce((x, y) => x + y, 0), 0)).toBe(s.score.reduce((a, b) => a + b, 0));
      }
    }, 60_000);
  }
});
