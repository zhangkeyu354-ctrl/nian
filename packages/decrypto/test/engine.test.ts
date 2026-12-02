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
});
