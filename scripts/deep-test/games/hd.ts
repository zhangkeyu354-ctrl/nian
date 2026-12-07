import { createHD, defaultMove, reduceHD } from "../../../packages/criminal-dance/src/index.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "hd",
  title: "犯人在跳舞",
  min: 3,
  max: 8,
  bots: true,
  needsVersion: true,
  lobbySettings: (n) => ({ type: "SET_COUNT", count: n }),
  nextAction: (snap, seat) => {
    const v = snap.view;
    if (!v || v.phase === "FINISHED") return null;
    if (v.phase === "ROUND_END") {
      return !v.ack?.[seat] ? { type: "ACK" } : null;
    }
    if (v.pending) {
      if (v.pending.type === "TARGET" && v.pending.seat === seat && v.pending.targets?.length) {
        return { type: "TARGET", target: v.pending.targets[0] };
      }
      if (v.pending.type === "DOG_DISCARD" && v.pending.target === seat && v.hand?.length) {
        const safe = v.hand.find((c: any) => c.kind !== "culprit") ?? v.hand[0];
        return { type: "PICK", card: safe.id };
      }
      if (v.pending.type === "TRADE") {
        const idx = v.pending.seat === seat ? 0 : v.pending.target === seat ? 1 : -1;
        if (idx >= 0 && !v.pending.done?.[idx] && v.hand?.length) {
          return { type: "PICK", card: v.hand[0].id };
        }
      }
      if (v.pending.type === "INFO" && v.pending.active?.[seat] && !v.pending.done?.[seat] && v.hand?.length) {
        return { type: "PICK", card: v.hand[0].id };
      }
      return null;
    }
    if (v.phase === "PLAY" && v.turn === seat && v.hand?.length) {
      const card = v.hand.find((c: any) => c.ok) ?? v.hand[0];
      return { type: "PLAY", card: card.id };
    }
    return null;
  },
  ruleChecks: () => {
    let s = createHD(["A", "B", "C"], { seed: 42, target: 5 });
    for (let i = 0; i < 600 && s.phase !== "FINISHED"; i++) {
      const mv = defaultMove(s);
      if (!mv) break;
      s = reduceHD(s, mv);
    }
    return [
      { name: "3人固定种子完整计分至FINISHED", ok: s.phase === "FINISHED" },
      { name: "终局存在达到目标分的获胜者", ok: s.winners.length > 0 },
    ];
  },
});
