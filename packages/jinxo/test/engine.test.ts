import { describe, it, expect } from "vitest";
import { TOPIC_CARDS, ADVANCED_CARDS, normalize, createJX, reduceJX, timeoutJX, scoreBoard, viewForJX, type JXState, type JXCommand } from "../src/index.ts";

type Payload = JXCommand extends infer T ? (T extends unknown ? Omit<T, "seat" | "seq"> : never) : never;
const act = (s: JXState, seat: number, c: Payload) => reduceJX(s, { ...c, seat, seq: s.seq[seat] + 1 } as JXCommand);

// 每人每个话题写 3 个答案；words[seat][topic] = 三个词
function fillRound(s: JXState, words: string[][][]) {
  for (let t = 0; t < 3; t++) {
    s = act(s, (s.firstPlayer + t) % s.players.length, { type: "CHOOSE_TOPIC", index: 0 });
    for (let p = 0; p < s.players.length; p++)
      s = act(s, p, { type: "SUBMIT", answers: words[p][t].map((text, k) => ({ cell: t * 3 + k, text })) });
  }
  return s;
}
const names = ["甲", "乙", "丙", "丁"];

describe("JinxO 引擎", () => {
  it("四个话题写完进入揭晓，写答案时看不到别人", () => {
    let s = createJX(names, { seed: 7 });
    expect(s.phase).toBe("CHOOSE");
    s = act(s, s.firstPlayer, { type: "CHOOSE_TOPIC", index: 1 });
    s = act(s, 0, { type: "SUBMIT", answers: [0, 1, 2].map((cell) => ({ cell, text: "词" + cell })) });
    const v = viewForJX(s, 1);
    expect(v.boards[0][0]).toMatchObject({ hidden: true, text: "" });
    expect(() => act(s, 0, { type: "SUBMIT", answers: [] })).toThrow();
  });
  it("板上不能重复，字数受限", () => {
    let s = createJX(names, { seed: 1 });
    s = act(s, s.firstPlayer, { type: "CHOOSE_TOPIC", index: 0 });
    expect(() => act(s, 0, { type: "SUBMIT", answers: [{ cell: 0, text: "苹果" }, { cell: 1, text: "苹 果" }, { cell: 2, text: "梨" }] })).toThrow(/写过/);
    expect(() => act(s, 0, { type: "SUBMIT", answers: [{ cell: 0, text: "一二三四五六七八九十一二三" }, { cell: 1, text: "a" }, { cell: 2, text: "b" }] })).toThrow();
  });
  it("自动判撞、JinxO 星星、无人撞划叉、认领与质疑投票", () => {
    let s = createJX(names, { seed: 3 });
    s.firstPlayer = 0; s.active = 0;
    const w = (p: number) => [0, 1, 2].map((t) => [0, 1, 2].map((k) => `p${p}t${t}k${k}`));
    const words = [w(0), w(1), w(2), w(3)];
    words[0][0][0] = "番茄"; words[1][0][0] = "番茄";
    words[0][0][1] = "香蕉"; words[1][0][1] = "香蕉"; words[2][0][1] = "香蕉";
    words[0][1][0] = "土豆"; words[3][1][0] = "马铃薯";
    words[0][1][1] = "铅笔"; words[2][1][1] = "钢笔";
    s = fillRound(s, words);
    const passAll = (except: number[]) => { for (let p = 0; p < 4; p++) if (s.phase === "MATCH" && !except.includes(p) && !s.call!.done.includes(p) && p !== s.call!.seat) s = act(s, p, { type: "CLAIM", cell: null }); };
    // 座位 0 喊番茄：只有座位 1 自动撞 → 两人等 2、3 表态后结算 JinxO
    s = act(s, 0, { type: "CALL", cell: 0 });
    expect(s.phase).toBe("MATCH");
    passAll([]);
    expect(s.boards[0][0]).toMatchObject({ mark: "circle", star: true });
    expect(s.boards[1][0]).toMatchObject({ mark: "circle", star: true });
    expect(s.active).toBe(1);
    // 轮到 1、2、3 各喊一个无人撞的 → 划叉
    for (const p of [1, 2, 3]) { s = act(s, p, { type: "CALL", cell: 8 }); passAll([]); expect(s.boards[p][8]!.mark).toBe("cross"); }
    // 座位 0 喊香蕉：1、2 自动撞 → 多人撞，不给星
    s = act(s, 0, { type: "CALL", cell: 1 }); passAll([]);
    expect(s.boards[0][1]).toMatchObject({ mark: "circle", star: false });
    expect(s.boards[2][1]!.mark).toBe("circle");
    for (const p of [1, 2, 3]) { s = act(s, p, { type: "CALL", cell: 7 }); passAll([]); }
    // 座位 0 喊土豆：座位 3 认领马铃薯，没人质疑也必须获足够赞成票才算 JinxO
    s = act(s, 0, { type: "CALL", cell: 3 });
    s = act(s, 3, { type: "CLAIM", cell: 3 });
    passAll([]);
    expect(s.call!.awaitConfirm).toBe(true);
    s = act(s, 0, { type: "CONFIRM" });
    expect(s.boards[3][3]!.mark).toBe("open");
    for (const p of [1, 2, 3]) s = act(s, p, { type: "CONFIRM" });
    expect(s.phase).toBe("VOTE");
    expect(() => act(s, 3, { type: "VOTE", target: 3, ok: true })).toThrow(/自己/);
    for (const p of [0, 1, 2]) s = act(s, p, { type: "VOTE", target: 3, ok: p !== 1 });
    expect(s.boards[3][3]).toMatchObject({ mark: "circle", star: true });
    for (const p of [1, 2, 3]) { s = act(s, p, { type: "CALL", cell: 6 }); passAll([]); }
    // 座位 0 喊铅笔：座位 2 认领钢笔，座位 1 质疑 → 投票，1 和 3 投不算，0 投算 → 不算
    s = act(s, 0, { type: "CALL", cell: 4 });
    s = act(s, 2, { type: "CLAIM", cell: 4 });
    s = act(s, 1, { type: "CHALLENGE", target: 2 });
    passAll([]);
    expect(s.call?.awaitConfirm).toBe(true);
    for (const p of [0, 1, 2, 3]) s = act(s, p, { type: "CONFIRM" });
    expect(s.phase).toBe("VOTE");
    s = act(s, 0, { type: "VOTE", target: 2, ok: true });
    s = act(s, 3, { type: "VOTE", target: 2, ok: false });
    expect(s.boards[0][4]!.mark).toBe("cross");
    expect(s.boards[2][4]!.mark).toBe("open");
    // 后续：同一段揭晓里已喊过的答案不能再喊
    expect(() => act(s, 1, { type: "CALL", cell: 0 })).toThrow();
  });
  it("有人写完的答案全标完时本轮立刻结束，三轮后结束", () => {
    let s = createJX(names, { seed: 9 });
    for (let r = 0; r < 3; r++) {
      const words = [0, 1, 2, 3].map((p) => [0, 1, 2].map((t) => [0, 1, 2].map((k) => `r${r}p${p}t${t}k${k}`)));
      s = fillRound(s, words);
      let guard = 0;
      while (s.phase !== "ROUND_END" && s.phase !== "FINISHED" && guard++ < 100) {
        const cell = viewForJX(s, s.active).callable[0];
        s = act(s, s.active, { type: "CALL", cell });
        for (let p = 0; p < 4; p++) if (s.phase === "MATCH" && p !== s.call!.seat && !s.call!.done.includes(p)) s = act(s, p, { type: "CLAIM", cell: null });
      }
      expect(s.scores.length).toBe(r + 1);
      if (r < 2) { s = act(s, 0, { type: "NEXT_ROUND" }); expect(s.phase).toBe("ROUND_END"); for (const p of [1, 2, 3]) s = act(s, p, { type: "NEXT_ROUND" }); expect(s.phase).toBe("CHOOSE"); }
    }
    expect(s.phase).toBe("FINISHED");
  });
  it("计分：圈 1 分、星 +2、整行整列加分", () => {
    const c = (mark: "circle" | "cross" | "open", star = false) => ({ text: "x", topic: 0, mark, star });
    const b = [c("circle", true), c("circle"), c("circle"), c("circle"), c("cross"), c("open"), c("circle"), c("open"), c("open")];
    // 圈 5，星 1，第一行 +3，第一列 +1
    expect(scoreBoard(b)).toEqual({ circles: 5, crosses: 1, stars: 1, bonus: 4, total: 5 + 2 + 4 });
  });
  it("掉线不卡：复核后必须表决，超时未获过半赞成不算撞", () => {
    let s = createJX(names, { seed: 5 });
    s.firstPlayer = 0; s.active = 0;
    const words = [0, 1, 2, 3].map((p) => [0, 1, 2].map((t) => [0, 1, 2].map((k) => `p${p}t${t}k${k}`)));
    words[0][0][0] = "土豆"; words[1][0][0] = "马铃薯";
    s = fillRound(s, words);
    s = act(s, 0, { type: "CALL", cell: 0 });
    s = act(s, 1, { type: "CLAIM", cell: 0 });
    s = timeoutJX(s); // 2、3 没表态；第一次超时只结束配对
    expect(s.call?.awaitConfirm).toBe(true);
    expect(s.boards[1][0]!.mark).toBe("open");
    s = timeoutJX(s); // 第二次超时才结束独立质疑期
    expect(s.phase).toBe("VOTE");
    s = act(s, 0, { type: "VOTE", target: 1, ok: true });
    s = timeoutJX(s); // 一人赞成、两人弃权，不是过半
    expect(s.phase).toBe("CALL");
    expect(s.boards[1][0]).toMatchObject({ mark: "open", star: false });
    s = act(s, 1, { type: "CALL", cell: 8 });
    s = act(s, 2, { type: "CLAIM", cell: 8 });
    s = act(s, 3, { type: "CHALLENGE", target: 2 });
    s = act(s, 0, { type: "CLAIM", cell: null });
    s = act(s, 3, { type: "CLAIM", cell: null });
    expect(s.call?.awaitConfirm).toBe(true);
    s = timeoutJX(s);
    expect(s.phase).toBe("VOTE");
    s = timeoutJX(s); // 只有质疑人的「不算」
    expect(s.boards[1][8]!.mark).toBe("cross");
  });
});

describe("JinxO 结算", () => {
  it("下一轮要等所有人确认；超时直接开始；最低分先手", () => {
    let s = createJX(["甲", "乙", "丙", "丁"], { seed: 11 });
    const words = [0, 1, 2, 3].map((p) => [0, 1, 2].map((t) => [0, 1, 2].map((k) => `p${p}t${t}k${k}`)));
    words[2][0][0] = "同"; words[3][0][0] = "同";
    s = fillRound(s, words);
    let g = 0;
    while (s.phase !== "ROUND_END" && g++ < 200) {
      if (s.phase === "CALL") s = act(s, s.active, { type: "CALL", cell: viewForJX(s, s.active).callable[0] });
      else for (let p = 0; p < 4; p++) if (s.phase === "MATCH" && p !== s.call!.seat && !s.call!.done.includes(p)) s = act(s, p, { type: "CLAIM", cell: null });
    }
    expect(s.lastCall).toBeTruthy();
    expect(s.scores[0].every((x) => typeof x.crosses === "number")).toBe(true);
    s = act(s, 0, { type: "NEXT_ROUND" });
    expect(viewForJX(s, 1).nextReady).toEqual([0]);
    s = timeoutJX(s);
    expect(s.phase).toBe("CHOOSE");
    const last = s.scores[0].map((x) => x.total);
    expect(last[s.firstPlayer]).toBe(Math.min(...last));
  });
});

describe("话题卡都玩过，换一张", () => {
  it("只有选话题的人能换；每人限 2 次；换掉的卡本局不再出现", () => {
    let s = createJX(["甲", "乙", "丙", "丁"], { seed: 5 });
    const ch = (s.firstPlayer + s.topicIndex) % 4;
    const first = s.card!.id;
    expect(() => act(s, (ch + 1) % 4, { type: "REDRAW_TOPIC" })).toThrow();
    s = act(s, ch, { type: "REDRAW_TOPIC" });
    expect(s.card!.id).not.toBe(first);
    expect(s.usedCards).toContain(first);
    s = act(s, ch, { type: "REDRAW_TOPIC" });
    expect(() => act(s, ch, { type: "REDRAW_TOPIC" })).toThrow(/2 次/);
    expect(viewForJX(s, ch).swapsLeft[ch]).toBe(0);
  });
});

describe("JinxO 题库", () => {
  it("每卡三题，卡号和题目都不重复，停用的卡号不再出现", () => {
    const all = [...TOPIC_CARDS, ...ADVANCED_CARDS], topics = all.flatMap((c) => c.topics);
    expect(all.every((c) => c.topics.length === 3 && c.topics.every((t) => t.trim()))).toBe(true);
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
    expect(new Set(topics.map(normalize)).size).toBe(topics.length);
    expect(all.filter((c) => /^jx(2(?!00)|3|4|500)/.test(c.id))).toEqual([]);
  });
  it("所有卡都抽得到", () => {
    const drawn = new Set<string>();
    for (let seed = 0; seed < TOPIC_CARDS.length; seed++) drawn.add(createJX(names, { seed, avoid: [...drawn] }).card!.id);
    expect(drawn.size).toBe(TOPIC_CARDS.length);
  });
  it("默认只抽标准题，进阶只抽进阶题，混合两种都有，换题也一样", () => {
    const adv = new Set(ADVANCED_CARDS.map((c) => c.id));
    const share = (topicMode?: "standard" | "mixed" | "advanced") => {
      let hit = 0;
      for (let seed = 0; seed < 200; seed++) {
        const s = createJX(names, { seed, topicMode }), t = act(s, s.firstPlayer, { type: "REDRAW_TOPIC" });
        hit += Number(adv.has(s.card!.id)) + Number(adv.has(t.card!.id));
      }
      return hit / 400;
    };
    expect(share()).toBe(0);
    expect(share("standard")).toBe(0);
    expect(share("advanced")).toBe(1);
    expect(share("mixed")).toBeGreaterThan(0.4);
    expect(share("mixed")).toBeLessThan(0.6);
  });
});
