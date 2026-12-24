import { describe, expect, it } from "vitest";
import { createND, reduceND, timeoutFlipND, viewForND, type NDCommand, type NDState } from "../src/index.ts";
import { answerersND } from "../src/roles.ts";

const send = (s: NDState, type: string, data: object = {}, seat = s.captain) =>
  reduceND(s, { type, seat, seq: s.seq[seat] + 1, ...data } as NDCommand);
const make = (n: number) => createND(Array.from({ length: n }, (_, i) => `玩家${i}`), { seed: 7, naming: true });
/** 选题、写卡，停在队长点人之前 */
function toName(s: NDState) {
  s = send(s, "CHOOSE_TOPIC", { topicId: s.topicCards[s.round - 1].questions[0].id });
  for (const seat of answerersND(s)) s = send(s, "SUBMIT_ANSWER", { text: "答" }, seat);
  return s;
}
const call = (s: NDState, target: number) => send(send(s, "NAME_PLAYER", { target }), "FLIP", {}, target);
const sorted = (s: NDState) => answerersND(s).sort((a, b) => s.numbers[a]! - s.numbers[b]!);

describe("点名翻牌", () => {
  it("4–8 人队长也有数字、也写卡；9 人队长没有", () => {
    for (const n of [4, 8, 9]) {
      const s = toName(make(n));
      expect(s.phase).toBe("NAME");
      expect(s.numbers.filter((x) => x !== null)).toHaveLength(Math.min(n, 8));
      expect(s.numbers[s.captain] === null).toBe(n === 9);
    }
  });
  it("只有队长能点人，只有被点到的人能翻，不能重复点", () => {
    let s = toName(make(4));
    expect(() => send(s, "NAME_PLAYER", { target: 2 }, 1)).toThrow(/队长/);
    expect(() => send(s, "FLIP", {}, 2)).toThrow(/阶段/);
    s = send(s, "NAME_PLAYER", { target: 2 });
    expect(viewForND(s, 1)).toMatchObject({ phase: "FLIP", named: 2, revealed: [] });
    expect(() => send(s, "FLIP", {}, 0)).toThrow(/没有点你/);
    expect(() => send(s, "NAME_PLAYER", { target: 3 })).toThrow(/阶段/);
    s = send(s, "FLIP", {}, 2);
    expect(s).toMatchObject({ phase: "NAME", named: null });
    expect(() => send(s, "NAME_PLAYER", { target: 2 })).toThrow(/已经翻开/);
  });
  it("只和刚翻的前一张比，灯灭完立刻输", () => {
    let s = toName(make(4));
    const [a, b, c, d] = sorted(s);
    s = call(s, d); expect(s.poops).toBe(0);
    s = call(s, a); expect(s.poops).toBe(1);
    s = call(s, b); expect(s.poops).toBe(1);
    s = call(s, c); expect(s).toMatchObject({ poops: 1, phase: "ROUND_END" });
    while (s.phase !== "FINISHED") {
      if (s.phase === "ROUND_END") s = toName(send(s, "NEXT_ROUND"));
      const left = sorted(s).filter((i) => !s.revealed.some((r) => r.seat === i));
      s = call(s, left.at(-1)!);
    }
    expect(s.result?.success).toBe(false);
  });
  it("每轮都点对，五轮零失误；9 人也能打完", () => {
    for (const n of [4, 9]) {
      let s = make(n);
      for (let r = 0; r < 5; r++) {
        s = toName(s);
        for (const seat of sorted(s)) s = call(s, seat);
        if (r < 4) s = send(s, "NEXT_ROUND");
      }
      expect(s.result).toMatchObject({ success: true, level: "champions" });
    }
  });
  it("服务器可以替走开的人翻；不能和专家同开", () => {
    const s = timeoutFlipND(send(toName(make(4)), "NAME_PLAYER", { target: 1 }));
    expect(s.revealed[0].seat).toBe(1);
    expect(() => createND(["a", "b", "c", "d"], { seed: 1, naming: true, expert: true })).toThrow();
  });
});
