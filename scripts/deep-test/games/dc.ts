import { createDC, reduceDC, timeoutDC, viewForDC } from "../../../packages/decrypto/src/index.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "dc",
  title: "截码战",
  min: 4,
  max: 8,
  bots: false,
  needsVersion: false,
  nextAction: (snap, seat) => {
    const v = snap.view;
    if (!v) return null;
    const t: 0 | 1 = v.myTeam;
    const tv = v.teams?.[t];
    if (!tv) return null;
    if (v.phase === "CLUE" && tv.encryptor === seat && !tv.clueDone) {
      return { type: "CLUE", clues: [`甲${v.round}`, `乙${v.round}`, `丙${v.round}`] };
    }
    if (v.phase === "GUESS") {
      if (tv.encryptor !== seat && !tv.done?.decode) {
        return { type: "GUESS", kind: "decode", guess: [1, 2, 3] };
      }
      if (v.needIntercept && !tv.done?.intercept) {
        return { type: "GUESS", kind: "intercept", guess: [1, 2, 3] };
      }
    }
    if (v.phase === "RESULT" && !v.nextReady?.includes(seat)) {
      return { type: "NEXT_ROUND" };
    }
    if (v.phase === "TIEBREAK" && !v.myTiebreakDone) {
      return { type: "TIEBREAK", words: ["苹果", "太阳", "大海", "山峰"] };
    }
    return null;
  },
  ruleChecks: () => {
    const s0 = createDC(
      [
        { name: "A", team: 0 },
        { name: "B", team: 0 },
        { name: "C", team: 1 },
        { name: "D", team: 1 },
      ],
      { seed: 42 },
    );
    const v0 = viewForDC(s0, 0);
    const enc0 = v0.teams[0].encryptor;
    const enc1 = v0.teams[1].encryptor;
    let s = reduceDC(s0, { type: "CLUE", seat: enc0, seq: 1, clues: ["甲", "乙", "丙"] });
    s = reduceDC(s, { type: "CLUE", seat: enc1, seq: 1, clues: ["丁", "戊", "己"] });
    const afterTo = timeoutDC(s);
    return [
      { name: "两队加密者提交3条线索后进入GUESS阶段", ok: s.phase === "GUESS" && !!s.clues[0] && !!s.clues[1] },
      { name: "首轮不截获且两队各持4个关键词", ok: s0.teams[0].words.length === 4 && s0.teams[1].words.length === 4 && afterTo.round === 1 },
    ];
  },
});
