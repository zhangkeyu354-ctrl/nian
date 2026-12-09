import { describe, it, expect } from "vitest";
import { createMD, reduceMD, timeoutMD, viewForMD, finalScores, WORDS, type MDState, type MDCommand } from "../src/index.ts";

type Payload = MDCommand extends infer T ? (T extends unknown ? Omit<T, "seat" | "seq"> : never) : never;
const act = (s: MDState, seat: number, c: Payload) => reduceMD(s, { ...c, seat, seq: s.seq[seat] + 1 } as MDCommand);
const names = ["甲", "乙", "丙"];
function setup(target: number, word = "鱼", n = 3, mode: "text" | "voice" = "text", badLuck = false) {
  let s = createMD(names.concat(["丁", "戊", "己"]).slice(0, n), { seed: 5, mode });
  s.describer = 0;
  s.options = [{ word, target, badLuck }, { word: "球", target: 2, badLuck: false }];
  s = act(s, 0, { type: "PICK", index: 0 });
  return s;
}

describe("喵电感应引擎", () => {
  it("词库够大且不重复", () => {
    expect(WORDS.length).toBeGreaterThan(500);
    expect(new Set(WORDS).size).toBe(WORDS.length);
  });
  it("规则书例子：4 条提示的「鱼」第 3 条被猜中，只有猜中者得 3 分", () => {
    let s = setup(4);
    expect(viewForMD(s, 1).word).toBeNull();
    expect(viewForMD(s, 1).target).toBeNull();
    for (const clue of ["星座", "月亮"]) {
      s = act(s, 0, { type: "CLUE", text: clue });
      s = act(s, 1, { type: "GUESS", text: "星座图" });
      s = act(s, 2, { type: "GUESS", text: "行星" });
      expect(s.phase).toBe("JUDGE");
      s = act(s, 0, { type: "JUDGE", correct: [] });
    }
    s = act(s, 0, { type: "CLUE", text: "尾巴" });
    s = act(s, 1, { type: "PASS" });
    s = act(s, 2, { type: "GUESS", text: "鱼" });
    expect(s.phase).toBe("REVEAL");
    expect(s.score).toEqual([0, 0, 3]);
  });
  it("正好在指定条数猜中：出题人和猜中者都得分；同时猜中都得分", () => {
    let s = setup(2);
    s = act(s, 0, { type: "CLUE", text: "大海" });
    s = act(s, 1, { type: "PASS" });
    s = act(s, 2, { type: "PASS" });
    expect(s.phase).toBe("CLUE");
    s = act(s, 0, { type: "CLUE", text: "鳞片" });
    s = act(s, 1, { type: "GUESS", text: "鱼" });
    expect(viewForMD(s, 2).clues[1].guesses[0]).toMatchObject({ hidden: true });
    s = act(s, 2, { type: "GUESS", text: " 鱼！" });
    expect(s.score).toEqual([2, 2, 2]);
  });
  it("提示用完没人猜中，谁都不得分；出题人可以把近义答案算对", () => {
    let s = setup(1, "番茄");
    s = act(s, 0, { type: "CLUE", text: "红色" });
    s = act(s, 1, { type: "GUESS", text: "西红柿" });
    s = act(s, 2, { type: "GUESS", text: "苹果" });
    expect(s.phase).toBe("JUDGE");
    s = act(s, 0, { type: "JUDGE", correct: [1] });
    expect(s.score).toEqual([1, 1, 0]);
    expect(s.pendingReplay).toBe(true); // 1 条提示成功 → 连庄
    let t = setup(1);
    t = act(t, 0, { type: "CLUE", text: "海" });
    t = act(t, 1, { type: "PASS" });
    t = act(t, 2, { type: "PASS" });
    expect(t.phase).toBe("REVEAL");
    expect(t.score).toEqual([0, 0, 0]);
  });
  it("提示不能含谜底、不能重复、只能一个词", () => {
    let s = setup(3, "冰淇淋");
    expect(() => act(s, 0, { type: "CLUE", text: "冰" })).toThrow(/谜底/);
    expect(() => act(s, 0, { type: "CLUE", text: "冷 甜" })).toThrow(/一个词/);
    s = act(s, 0, { type: "CLUE", text: "甜" });
    s = act(s, 1, { type: "PASS" });
    s = act(s, 2, { type: "PASS" });
    expect(() => act(s, 0, { type: "CLUE", text: "甜" })).toThrow(/说过/);
  });
  it("5 人以上每条提示最多 3 人猜", () => {
    let s = setup(3, "鱼", 5);
    s = act(s, 0, { type: "CLUE", text: "水" });
    s = act(s, 1, { type: "GUESS", text: "河" });
    s = act(s, 2, { type: "GUESS", text: "海" });
    s = act(s, 3, { type: "GUESS", text: "湖" });
    expect(s.phase).toBe("JUDGE");
  });
  it("霉运卡：出题人发给一位对手，终局扣 1 分；连庄不计回合", () => {
    let s = setup(2, "鱼", 3, "text", true);
    s = act(s, 0, { type: "CLUE", text: "海" });
    s = act(s, 1, { type: "GUESS", text: "鱼" });
    s = act(s, 2, { type: "PASS" });
    expect(s.phase).toBe("BADLUCK");
    expect(() => act(s, 0, { type: "GIVE_BAD_LUCK", target: 0 })).toThrow();
    s = act(s, 0, { type: "GIVE_BAD_LUCK", target: 2 });
    expect(finalScores(s)).toEqual([0, 1, -1]);
    for (const p of [0, 1, 2]) s = act(s, p, { type: "NEXT" });
    expect(s.describer).toBe(1);
    expect(s.turnsDone).toBe(1);
  });
  it("诅咒：揭晓后才能指定某条提示质疑；多数同意 → 出题人拿诅咒 -4；已持有再拿则清零", () => {
    let s = setup(1);
    s.score[0] = 9;
    s = act(s, 0, { type: "CLUE", text: "白色" });
    expect(() => act(s, 1, { type: "CALL_VOTE", kind: "curse", clue: 0 })).toThrow();
    s = act(s, 1, { type: "PASS" });
    s = act(s, 2, { type: "PASS" });
    expect(s.phase).toBe("REVEAL");
    s = act(s, 1, { type: "CALL_VOTE", kind: "curse", clue: 0 });
    s = act(s, 2, { type: "VOTE", ok: true });
    expect(s.curse).toBe(0);
    expect(finalScores(s)[0]).toBe(5);
    expect(() => act(s, 2, { type: "CALL_VOTE", kind: "curse", clue: 0 })).toThrow();
    // 下一题再被诅咒：清零
    for (const i of [0, 1, 2]) s = act(s, i, { type: "NEXT" });
    s.describer = 0; // 测试用：仍由甲出题
    s.score[0] = 7;
    s = act(s, 0, { type: "PICK", index: 0 });
    s.chosen = { word: "鱼", target: 1, badLuck: false };
    s = act(s, 0, { type: "CLUE", text: "蓝色" });
    s = act(s, 1, { type: "PASS" });
    s = act(s, 2, { type: "PASS" });
    s = act(s, 2, { type: "CALL_VOTE", kind: "curse", clue: 0 });
    s = act(s, 1, { type: "VOTE", ok: true });
    expect(s.score[0]).toBe(0);
  });
  it("揭晓页有投票时，大家都点继续也要等投票结束", () => {
    let s = setup(1);
    s = act(s, 0, { type: "CLUE", text: "白色" });
    s = act(s, 1, { type: "PASS" });
    s = act(s, 2, { type: "PASS" });
    s = act(s, 1, { type: "CALL_VOTE", kind: "curse", clue: 0 });
    for (const i of [0, 1, 2]) s = act(s, i, { type: "NEXT" });
    expect(s.phase).toBe("REVEAL");
    s = act(s, 2, { type: "VOTE", ok: false });
    expect(s.phase).toBe("PICK");
  });
  it("5 人：有人不猜不占名额，名额满或全员表态立即结束这条提示", () => {
    let s = setup(3, "鱼", 5);
    s = act(s, 0, { type: "CLUE", text: "白色" });
    s = act(s, 1, { type: "PASS" });
    s = act(s, 2, { type: "GUESS", text: "云" });
    expect(viewForMD(s, 3).clues[0].guesses.find((g) => g.seat === 1)!.pass).toBe(true);
    s = act(s, 3, { type: "GUESS", text: "雪" });
    s = act(s, 4, { type: "GUESS", text: "牛奶" });
    expect(s.phase).toBe("JUDGE");
  });
  it("想太久了：反对票不成立", () => {
    let s = setup(3);
    s = act(s, 2, { type: "CALL_VOTE", kind: "slow" });
    s = act(s, 1, { type: "VOTE", ok: false });
    expect(s.vote).toBeNull();
    expect(s.badLuck[0]).toBe(0);
  });
  it("语音模式：出题人点「说完提示」后直接判断谁猜中", () => {
    let s = setup(2, "鱼", 3, "voice");
    s = act(s, 0, { type: "CLUE", text: "" });
    expect(s.phase).toBe("JUDGE");
    s = act(s, 0, { type: "JUDGE", correct: [] });
    s = act(s, 0, { type: "CLUE", text: "" });
    s = act(s, 0, { type: "JUDGE", correct: [2] });
    expect(s.score).toEqual([2, 0, 2]);
  });
  it("每人出题两次后结束；超时不会卡住", () => {
    let s = createMD(names, { seed: 9 });
    let guard = 0;
    while (s.phase !== "FINISHED" && guard++ < 500) s = timeoutMD(s.phase === "PICK" ? act(s, s.describer, { type: "PICK", index: 0 }) : s.phase === "CLUE" ? act(s, s.describer, { type: "CLUE", text: "提示" + s.clues.length + "号" }) : s);
    expect(s.phase).toBe("FINISHED");
    expect(s.turnsDone).toBe(6);
  });
});

describe("掉线兜底", () => {
  it("出题人不选词：替他选第一个；不给提示：这个词作废、谁都不得分", () => {
    let s = createMD(["甲", "乙", "丙"], { seed: 3 });
    const w = s.options[0].word;
    s = timeoutMD(s);
    expect(s.phase).toBe("CLUE");
    expect(s.chosen!.word).toBe(w);
    s = timeoutMD(s);
    expect(s.phase).toBe("REVEAL");
    expect(s.log[0].timedOut).toBe(true);
    expect(s.score).toEqual([0, 0, 0]);
  });
});

describe("两个都玩过，换一张", () => {
  it("只有出题人在挑词时能换，换来两个新词；每人限 2 次", () => {
    let s = createMD(["甲", "乙", "丙"], { seed: 4 });
    const d = s.describer, o = d === 0 ? 1 : 0;
    const before = s.options.map((x) => x.word);
    expect(() => act(s, o, { type: "REDRAW" })).toThrow(/出题人/);
    s = act(s, d, { type: "REDRAW" });
    expect(s.options.map((x) => x.word).some((w) => before.includes(w))).toBe(false);
    s = act(s, d, { type: "REDRAW" });
    expect(() => act(s, d, { type: "REDRAW" })).toThrow(/2 次/);
    expect(viewForMD(s, d).swapsLeft[d]).toBe(0);
  });
  it("开局避开大家玩过的词", () => {
    const avoid = WORDS.slice(0, WORDS.length - 2);
    const s = createMD(["甲", "乙", "丙"], { seed: 8, avoid });
    expect(s.options.every((o) => !avoid.includes(o.word))).toBe(true);
  });
});
