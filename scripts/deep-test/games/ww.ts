import { createWW, reduceWW, timeoutWW } from "../../../packages/wits-wagers/src/index.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "ww",
  title: "一智千金",
  min: 3,
  max: 7,
  bots: true,
  needsVersion: false,
  nextAction: (snap, seat) => {
    const v = snap.view;
    if (!v) return null;
    if (v.phase === "ANSWER") {
      if (v.answered?.[seat]) return null;
      return { type: "ANSWER", value: 100 + seat * 10 };
    }
    if (v.phase === "BET") {
      if (v.done?.[seat]) return null;
      return { type: "DONE_BET" };
    }
    if (v.phase === "REVEAL") {
      if (!v.ready?.includes(seat)) return { type: "NEXT" };
      return null;
    }
    return null;
  },
  ruleChecks: () => {
    const s0 = createWW(["A", "B", "C"], { seed: 42 });
    const afterTo = timeoutWW(s0);
    return [
      { name: "答题阶段超时自动推进不卡死", ok: afterTo.phase !== "ANSWER" || afterTo.round !== s0.round },
      { name: "3人局初始化筹码与题目完整", ok: s0.players.length === 3 && s0.chips.length === 3 && Number.isInteger(s0.round.qi) },
    ];
  },
});
