import { describe, expect, it } from "vitest";
import {
  CARDS,
  createSC,
  outside,
  reduceSC,
  viewForSC,
  type SCState,
  type SCCommand,
} from "../src/index.ts";
const names = ["甲", "乙", "丙"];
function go(s: SCState, seat: number, cmd: Omit<SCCommand, "seat" | "seq">) {
  return reduceSC(s, { ...cmd, seat, seq: s.seq[seat] + 1 } as SCCommand);
}
function clues(s: SCState) {
  for (let seat = 0; seat < s.players.length; seat++) {
    for (let leaf = 0; leaf < 4; leaf++)
      s = go(s, seat, { type: "CLUE", leaf, text: "联想" + leaf } as never);
    s = go(s, seat, { type: "READY", done: true } as never);
  }
  return s;
}
function placeAnswer(s: SCState, seat: number, wrong = false) {
  const b = s.boards[s.round];
  for (let slot = 0; slot < 4; slot++) {
    if (b.locked.includes(slot)) continue;
    const card = b.candidates.find((c) => c.card.id === b.cards[slot].id)!;
    const target =
      wrong && slot === 0
        ? b.candidates.find((c) => !b.cards.some((x) => x.id === c.card.id))!
        : card;
    s = go(s, seat, { type: "MOVE", token: target.token, slot } as never);
    const r = s.boards[s.round].placements[slot]!.rotation;
    for (let k = 0; k < (b.rotations[slot] - r + 4) % 4; k++)
      s = go(s, seat, { type: "ROTATE", token: target.token } as never);
  }
  return s;
}
describe("幸运四叶草卡库", () => {
  it("500 张、2000 个不同的非空词与唯一 ID", () => {
    expect(CARDS).toHaveLength(500);
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(500);
    const words = CARDS.flatMap((c) => c.words);
    expect(words).toHaveLength(2000);
    expect(words.every((w) => typeof w === "string" && w.trim())).toBe(true);
    expect(new Set(words).size).toBe(2000);
  });
  it("同一局发牌及干扰卡不重复，视图不泄漏卡 ID 和答案", () => {
    const s = clues(createSC(names, 42, 2));
    expect(s.phase).toBe("SOLVE");
    expect(
      new Set(s.boards.flatMap((b) => b.candidates.map((c) => c.card.id))).size,
    ).toBe(18);
    const v = viewForSC(s, 1);
    expect(JSON.stringify(v)).not.toMatch(/SC\d{4}/);
    expect(v.answer).toBeNull();
    expect(v.own).toBeNull();
    expect(v.candidates).toHaveLength(6);
    expect(JSON.stringify(viewForSC(createSC(names, 42), 1))).not.toMatch(
      /SC\d{4}/,
    );
  });
  it("旋转后叶片面对的两个关键词改变", () => {
    let s = createSC(names, 3);
    const before = outside(s.boards[0], 0);
    s = go(s, 0, { type: "ROTATE_OWN", slot: 0 } as never);
    expect(outside(s.boards[0], 0)[0]).toBe(s.boards[0].cards[0].words[3]);
    expect(outside(s.boards[0], 0)[1]).toBe(before[1]);
  });
  it("第一次全对得 6 分，主人不能操作，决定者才能提交", () => {
    let s = clues(createSC(names, 11));
    expect(() =>
      go(s, 0, { type: "MOVE", token: 0, slot: 0 } as never),
    ).toThrow();
    s = placeAnswer(s, 1);
    expect(() => go(s, 2, { type: "SUBMIT" } as never)).toThrow();
    s = go(s, 1, { type: "SUBMIT" } as never);
    expect(s.phase).toBe("REVEAL");
    expect(s.total).toBe(6);
    expect(viewForSC(s, 2).answer).toHaveLength(4);
  });
  it("第一次错牌退回，正确卡锁定；第二次按正确卡计分", () => {
    let s = clues(createSC(names, 12));
    s = placeAnswer(s, 1, true);
    s = go(s, 1, { type: "SUBMIT" } as never);
    expect(s.phase).toBe("SOLVE");
    expect(s.boards[0].attempt).toBe(2);
    expect(s.boards[0].locked).toEqual([1, 2, 3]);
    expect(s.boards[0].placements[0]).toBeNull();
    expect(() =>
      go(s, 2, {
        type: "ROTATE",
        token: s.boards[0].placements[1]!.token,
      } as never),
    ).toThrow();
    s = placeAnswer(s, 1);
    s = go(s, 1, { type: "SUBMIT" } as never);
    expect(s.total).toBe(4);
  });
  it("卡牌拖回候选区后保留当前方向", () => {
    let s = clues(createSC(names, 29));
    const token = s.boards[0].candidates[0].token;
    s = go(s, 1, { type: "MOVE", token, slot: 0 } as never);
    s = go(s, 1, { type: "ROTATE", token } as never);
    const rotation = s.boards[0].placements[0]!.rotation;
    s = go(s, 1, { type: "MOVE", token, slot: null } as never);
    expect(
      s.boards[0].candidates.find((c) => c.token === token)?.rotation,
    ).toBe(rotation);
  });
  it("3–6 人完整流程均可结算", () => {
    for (let n = 3; n <= 6; n++) {
      let s = clues(
        createSC(
          Array.from({ length: n }, (_, i) => String(i)),
          n,
        ),
      );
      for (let round = 0; round < n; round++) {
        const decider = (round + 1) % n;
        s = placeAnswer(s, decider);
        s = go(s, decider, { type: "SUBMIT" } as never);
        s = go(s, 0, { type: "NEXT" } as never);
      }
      expect(s.phase).toBe("FINISHED");
      expect(s.total).toBe(n * 6);
    }
  });
  it("跳过断线玩家后仍能完成整局，满分减少且结算公开回顾", () => {
    let s = createSC(names, 42);
    s = go(s, 0, { type: "SKIP", target: 1 } as never);
    expect(() => go(s, 1, { type: "READY", done: true } as never)).toThrow();
    for (const seat of [0, 2]) {
      for (let leaf = 0; leaf < 4; leaf++) s = go(s, seat, { type: "CLUE", leaf, text: "联想" + leaf } as never);
      s = go(s, seat, { type: "READY", done: true } as never);
    }
    expect(s.phase).toBe("SOLVE");
    expect(viewForSC(s, 1).maxScore).toBe(12);
    const spectatorToken = s.boards[0].candidates[0].token;
    s = go(s, 1, { type: "MOVE", token: spectatorToken, slot: 0 } as never);
    expect(s.boards[0].placements[0]?.token).toBe(spectatorToken);
    expect(viewForSC(s, 1).review).toBeNull();
    for (const round of [0, 2]) {
      expect(s.round).toBe(round);
      const decider = viewForSC(s, 1).decider;
      expect(decider).not.toBe(1);
      s = placeAnswer(s, decider);
      s = go(s, decider, { type: "SUBMIT" } as never);
      s = go(s, 0, { type: "NEXT" } as never);
    }
    expect(s.phase).toBe("FINISHED");
    expect(s.total).toBe(12);
    const review = viewForSC(s, 1).review!;
    expect(review[1].skipped).toBe(true);
    expect(review[1].answer).toEqual([]);
    expect(review[2].clues).toHaveLength(4);
    expect(review[2].answer).toHaveLength(4);
  });
});
