import { describe, it, expect } from "vitest";
import { createDC, reduceDC, timeoutDC, viewForDC, encryptorOf, WORDS, type DCState, type Team } from "../src/index.ts";

const P = (n: number) => Array.from({ length: n }, (_, i) => ({ name: "P" + i, team: (i % 2) as Team }));
function harness(n = 4, seed = 3) {
  let s: DCState = createDC(P(n), { seed });
  const seq = Array(n).fill(0);
  const act = (seat: number, c: any) => (s = reduceDC(s, { ...c, seat, seq: ++seq[seat] }));
  const clues = () => ([0, 1] as Team[]).forEach((t) => act(encryptorOf(s, t), { type: "CLUE", clues: ["a", "b", "c"] }));
  const decoder = (t: Team) => s.teams[t].members.find((m) => m !== encryptorOf(s, t))!;
  const wrong = (c: number[]) => [c[1], c[0], c[2]];
  return { get s() { return s; }, act, clues, decoder, wrong };
}

describe("截码战", () => {
  it("词库不重复且够用", () => {
    expect(new Set(WORDS).size).toBe(WORDS.length);
    expect(WORDS.length).toBeGreaterThan(300);
  });
  it("两队 8 个不同关键词、隐私", () => {
    const h = harness();
    const s = h.s;
    expect(new Set([...s.teams[0].words, ...s.teams[1].words]).size).toBe(8);
    const enc = encryptorOf(s, 0);
    expect(viewForDC(s, enc).myCode).toEqual(s.codes[0]);
    const other = s.teams[0].members.find((m) => m !== enc)!;
    expect(viewForDC(s, other).myCode).toBeNull();
    expect(viewForDC(s, s.teams[1].members[0]).myWords).toEqual(s.teams[1].words);
  });
  it("对手线索在两队都交完前不可见", () => {
    const h = harness();
    h.act(encryptorOf(h.s, 0), { type: "CLUE", clues: ["x", "y", "z"] });
    expect(viewForDC(h.s, h.s.teams[1].members[0]).teams[0].clues).toBeNull();
    expect(viewForDC(h.s, h.s.teams[0].members[0]).teams[0].clues).toEqual(["x", "y", "z"]);
  });
  it("第 1 轮不截获；解错得失误；截获 2 次获胜", () => {
    const h = harness();
    h.clues();
    expect(h.s.phase).toBe("GUESS");
    h.act(h.decoder(0), { type: "GUESS", kind: "decode", guess: h.s.codes[0] });
    h.act(h.decoder(1), { type: "GUESS", kind: "decode", guess: h.wrong(h.s.codes[1]) });
    expect(h.s.phase).toBe("RESULT");
    expect(h.s.teams[1].misses).toBe(1);
    for (let i = 0; i < 4; i++) h.act(i, { type: "NEXT_ROUND" });
    for (let r = 0; r < 2; r++) {
      expect(h.s.phase).toBe("CLUE");
      h.clues();
      h.act(h.decoder(0), { type: "GUESS", kind: "decode", guess: h.s.codes[0] });
      h.act(h.decoder(1), { type: "GUESS", kind: "decode", guess: h.s.codes[1] });
      h.act(h.s.teams[0].members[0], { type: "GUESS", kind: "intercept", guess: h.s.codes[1] });
      h.act(h.s.teams[1].members[0], { type: "GUESS", kind: "intercept", guess: h.wrong(h.s.codes[0]) });
      if (r === 0) for (let i = 0; i < 4; i++) h.act(i, { type: "NEXT_ROUND" });
    }
    expect(h.s.teams[0].intercepts).toBe(2);
    const s = timeoutDC(h.s);
    expect(s.phase).toBe("FINISHED");
    expect(s.winner).toBe(0);
  });
  it("加密者轮换、加密者不能解码", () => {
    const h = harness(6);
    const e0 = encryptorOf(h.s, 0);
    h.clues();
    expect(() => h.act(e0, { type: "GUESS", kind: "decode", guess: h.s.codes[0] })).toThrow();
  });
  it("8 轮打平进入猜词决胜", () => {
    const h = harness();
    for (let r = 0; r < 8; r++) {
      h.clues();
      h.act(h.decoder(0), { type: "GUESS", kind: "decode", guess: h.s.codes[0] });
      h.act(h.decoder(1), { type: "GUESS", kind: "decode", guess: h.s.codes[1] });
      if (r > 0) {
        h.act(h.s.teams[0].members[0], { type: "GUESS", kind: "intercept", guess: h.wrong(h.s.codes[1]) });
        h.act(h.s.teams[1].members[0], { type: "GUESS", kind: "intercept", guess: h.wrong(h.s.codes[0]) });
      }
      for (let i = 0; i < 4; i++) h.act(i, { type: "NEXT_ROUND" });
    }
    expect(h.s.phase).toBe("TIEBREAK");
    h.act(0, { type: "TIEBREAK", words: [...h.s.teams[1].words] });
    h.act(1, { type: "TIEBREAK", words: ["?", "?", "?", "?"] });
    expect(h.s.phase).toBe("FINISHED");
    expect(h.s.winner).toBe(0);
  });

  it("CLUE 一队交、超时 → 另一队线索为 3 条空，进入 GUESS", () => {
    const h = harness();
    h.act(encryptorOf(h.s, 0), { type: "CLUE", clues: ["松树", "月亮", "河流"] });
    expect(h.s.phase).toBe("CLUE");
    const next = timeoutDC(h.s);
    expect(next.phase).toBe("GUESS");
    expect(next.clues[0]).toEqual(["松树", "月亮", "河流"]);
    expect(next.clues[1]).toEqual(["", "", ""]);
    // 第 1 轮不截获，intercept 已标记完成
    expect(next.done[0].intercept).toBe(true);
    expect(next.done[1].intercept).toBe(true);
  });

  it("第 1 轮 GUESS 一队解码、另一队未交超时 → 未交队失误 +1，进入 RESULT", () => {
    const h = harness();
    h.clues();
    h.act(h.decoder(0), { type: "GUESS", kind: "decode", guess: h.s.codes[0] });
    expect(h.s.phase).toBe("GUESS");
    const next = timeoutDC(h.s);
    expect(next.phase).toBe("RESULT");
    expect(next.teams[0].misses).toBe(0);
    expect(next.teams[1].misses).toBe(1);
    expect(next.teams[0].log[0].decodeTimeout).toBe(false);
    expect(next.teams[1].log[0].decodeTimeout).toBe(true);
    expect(next.teams[1].log[0].decode).toEqual([0, 0, 0]);
  });

  it("第 2 轮起：只交了解码没交截获 → 截获不加分且标记截获超时", () => {
    const h = harness();
    h.clues();
    h.act(h.decoder(0), { type: "GUESS", kind: "decode", guess: h.s.codes[0] });
    h.act(h.decoder(1), { type: "GUESS", kind: "decode", guess: h.s.codes[1] });
    for (let i = 0; i < 4; i++) h.act(i, { type: "NEXT_ROUND" });
    expect(h.s.round).toBe(2);
    h.clues();
    // 0 队完成解码 + 截获（截获猜对），1 队只交了解码没交截获
    h.act(h.decoder(0), { type: "GUESS", kind: "decode", guess: h.s.codes[0] });
    h.act(h.s.teams[0].members[0], { type: "GUESS", kind: "intercept", guess: h.s.codes[1] });
    h.act(h.decoder(1), { type: "GUESS", kind: "decode", guess: h.s.codes[1] });
    const next = timeoutDC(h.s);
    expect(next.phase).toBe("RESULT");
    expect(next.teams[0].intercepts).toBe(1);
    expect(next.teams[1].intercepts).toBe(0);
    expect(next.teams[0].log[1].interceptTimeout).toBe(true);
    expect(next.teams[0].log[1].interceptOk).toBe(false);
    expect(next.teams[1].log[1].interceptTimeout).toBe(false);
  });

  it("草稿选满但未锁定 → 超时仍按空答案处理", () => {
    const h = harness();
    h.clues();
    h.act(h.decoder(0), { type: "GUESS", kind: "decode", guess: h.s.codes[0] });
    // 1 队把草稿选成完全正确的密码，但没有锁定（DRAFT 而非 GUESS）
    h.act(h.decoder(1), { type: "DRAFT", kind: "decode", guess: h.s.codes[1] });
    const next = timeoutDC(h.s);
    expect(next.phase).toBe("RESULT");
    expect(next.teams[1].misses).toBe(1);
    expect(next.teams[1].log[0].decodeOk).toBe(false);
    expect(next.teams[1].log[0].decodeTimeout).toBe(true);
    expect(next.teams[1].log[0].decode).toEqual([0, 0, 0]);
  });

  it("两队都按时交 → 立即推进不受超时影响", () => {
    const h = harness();
    h.clues();
    expect(h.s.phase).toBe("GUESS");
    h.act(h.decoder(0), { type: "GUESS", kind: "decode", guess: h.s.codes[0] });
    h.act(h.decoder(1), { type: "GUESS", kind: "decode", guess: h.s.codes[1] });
    expect(h.s.phase).toBe("RESULT");
    expect(h.s.teams[0].log[0].decodeTimeout).toBe(false);
    expect(h.s.teams[1].log[0].decodeTimeout).toBe(false);
  });
});

import { createDC as _mixCreate, WORDS as _W, HARD_WORDS as _H } from "../src/index.ts";
import { it as _it, expect as _ex } from "vitest";
_it("混合词库：标准与进阶的词都会出现", () => {
  const ps = ["a", "b", "c", "d"].map((name, i) => ({ name, team: (i % 2) as 0 | 1 }));
  let std = 0, hard = 0;
  for (let seed = 1; seed < 80; seed++) { const s = _mixCreate(ps, { seed, mix: true }); for (const w of s.used) { if (_W.includes(w)) std++; if (_H.includes(w)) hard++; } }
  _ex(std).toBeGreaterThan(0); _ex(hard).toBeGreaterThan(0);
});
