import { createJX, reduceJX, timeoutJX } from "../../../packages/jinxo/src/index.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "jx",
  title: "撞词大作战",
  min: 4,
  max: 8,
  bots: false,
  needsVersion: false,
  nextAction: (snap, seat) => {
    const v = snap.view;
    if (!v) return null;
    if (v.phase === "CHOOSE" && v.chooser === seat) {
      return { type: "CHOOSE_TOPIC", index: 0 };
    }
    if (v.phase === "WRITE" && !v.submitted?.includes(seat)) {
      const board: any[] = v.boards?.[seat] ?? [];
      const empties = board.map((c, i) => (c ? -1 : i)).filter(i => i >= 0).slice(0, 3);
      if (empties.length === 3) {
        const t = v.topicIndex ?? 0;
        const answers = empties.map((cell, k) => ({
          cell,
          text: k === 0 && seat < 2 ? `撞词${t}` : `答${t}${k}${seat}`,
        }));
        return { type: "SUBMIT", answers };
      }
    }
    if (v.phase === "CALL" && v.active === seat) {
      if (v.callable?.length) return { type: "CALL", cell: v.callable[0] };
      return { type: "PASS_CALL" };
    }
    if (v.phase === "MATCH" && v.call) {
      if (v.call.awaitConfirm && v.call.seat === seat) return { type: "CONFIRM" };
      if (v.call.seat !== seat && !v.call.done?.includes(seat)) return { type: "CLAIM", cell: null };
    }
    if (v.phase === "ROUND_END" && !v.nextReady?.includes(seat)) {
      return { type: "NEXT_ROUND" };
    }
    return null;
  },
  ruleChecks: () => {
    let s = createJX(["A", "B", "C", "D"], { seed: 42 });
    const chosen = reduceJX(s, { type: "CHOOSE_TOPIC", seat: s.firstPlayer, seq: 1, index: 0 });
    const afterTo = timeoutJX(chosen);
    return [
      { name: "选定话题后从CHOOSE进入WRITE阶段", ok: chosen.phase === "WRITE" && chosen.topics.length === 1 },
      { name: "4人局初始化9宫格答题板且超时不破坏不变量", ok: afterTo.boards.length === 4 && afterTo.boards[0].length === 9 },
    ];
  },
});
