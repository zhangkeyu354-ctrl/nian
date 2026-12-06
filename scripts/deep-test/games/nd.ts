import { createND, reduceND, timeoutAnswersND } from "../../../packages/naodong-scale/src/index.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "nd",
  title: "脑洞量表",
  min: 4,
  max: 9,
  bots: false,
  needsVersion: true,
  needsRound: true,
  nextAction: (snap, seat) => {
    const v = snap.view;
    if (!v) return null;
    if (v.phase === "CHOOSE_TOPIC" && v.captain === seat && v.choices?.length) {
      return { type: "CHOOSE_TOPIC", topicId: v.choices[0].id };
    }
    if (v.phase === "ANSWER" && v.captain !== seat && !v.players?.[seat]?.ready) {
      return { type: "SUBMIT_ANSWER", text: `脑洞${v.round}_${seat}` };
    }
    if (v.phase === "ORDER" && v.captain === seat && v.order?.length) {
      return { type: "LOCK_ORDER", order: v.order };
    }
    if (v.phase === "REVEAL" && v.captain === seat) {
      return { type: "REVEAL_NEXT" };
    }
    if (v.phase === "ROUND_END" && v.captain === seat) {
      return { type: "NEXT_ROUND" };
    }
    return null;
  },
  ruleChecks: () => {
    const s0 = createND(["A", "B", "C", "D"], { seed: 42 });
    const s1 = reduceND(s0, { type: "CHOOSE_TOPIC", seat: s0.captain, seq: 1, topicId: s0.topicCards[0].questions[0].id });
    const s2 = timeoutAnswersND(s1);
    return [
      { name: "队长选题后进入ANSWER且全员(除队长)发秘密数字", ok: s1.phase === "ANSWER" && s1.numbers.filter(n => n !== null).length === 3 },
      { name: "作答阶段超时自动补齐并推进至ORDER阶段", ok: s2.phase === "ORDER" && s2.order.length === 3 },
    ];
  },
});
