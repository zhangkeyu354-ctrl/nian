import { createMD, reduceMD, timeoutMD } from "../../../packages/miao-dian/src/index.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "md",
  title: "妙语点睛",
  min: 3,
  max: 8,
  bots: false,
  needsVersion: false,
  lobbySettings: (count) => ({ type: "SET_SETTINGS", count, mode: "text" }),
  settingsNote: "语音/打字模式按指令使用打字模式（mode=text）走完完整流程",
  nextAction: (snap, seat) => {
    const v = snap.view;
    if (!v) return null;
    if (v.phase === "PICK" && v.describer === seat) {
      return { type: "PICK", index: 0 };
    }
    if (v.phase === "CLUE" && v.describer === seat) {
      return { type: "CLUE", text: `甲乙丙${(v.clues?.length ?? 0) + 1}` };
    }
    if (v.phase === "GUESS" && v.describer !== seat) {
      const last = v.clues?.[v.clues.length - 1];
      if (last && !last.guesses?.some((g: any) => g.seat === seat)) {
        return { type: "GUESS", text: "猜词" };
      }
    }
    if (v.phase === "JUDGE" && v.describer === seat) {
      const last = v.clues?.[v.clues.length - 1];
      const first = last?.guesses?.find((g: any) => !g.pass)?.seat;
      return { type: "JUDGE", correct: first !== undefined ? [first] : [] };
    }
    if (v.phase === "BADLUCK" && v.describer === seat) {
      return { type: "GIVE_BAD_LUCK", target: (seat + 1) % v.players.length };
    }
    if (v.phase === "REVEAL" && !v.ready?.includes(seat)) {
      return { type: "NEXT" };
    }
    return null;
  },
  ruleChecks: () => {
    const s0 = createMD(["A", "B", "C"], { seed: 42, mode: "text" });
    const s1 = reduceMD(s0, { type: "PICK", seat: s0.describer, seq: 1, index: 0 });
    const s2 = timeoutMD(s1, "phase");
    return [
      { name: "出题人选词后进入CLUE阶段且保留谜底", ok: s1.phase === "CLUE" && !!s1.chosen },
      { name: "CLUE阶段超时作废并自动推进至REVEAL", ok: s2.phase === "REVEAL" && !!s2.log[s2.log.length - 1]?.timedOut },
    ];
  },
});
