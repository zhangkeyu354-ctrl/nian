import { createFL, defaultMove, reduceFL, timeoutFL } from "../../../packages/flip7/src/index.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "fl",
  title: "Flip 7",
  min: 2,
  max: 10,
  bots: true,
  needsVersion: true,
  lobbySettings: (n) => ({ type: "SET_COUNT", count: n }),
  nextAction: (snap, seat) => {
    const v = snap.view;
    if (!v || v.phase === "FINISHED") return null;
    if (v.phase === "ROUND_END") {
      return !v.ack?.[seat] ? { type: "ACK" } : null;
    }
    if (v.pending && v.pending.seat === seat && v.pending.options?.length) {
      return { type: "TARGET", target: v.pending.options[0] };
    }
    if (v.phase === "PLAY" && !v.pending && v.turn === seat) {
      const me = v.players?.[seat];
      if (me && (me.line?.length ?? 0) >= 3) return { type: "STAY" };
      return { type: "HIT" };
    }
    return null;
  },
  ruleChecks: () => {
    const s0 = createFL(["A", "B"], { seed: 42 });
    const sAfterTimeout = timeoutFL(s0);
    let s = s0;
    for (let i = 0; i < 1200 && s.phase !== "FINISHED"; i++) {
      const mv = defaultMove(s);
      if (!mv) break;
      s = reduceFL(s, mv);
    }
    return [
      { name: "2人固定种子完整推进至FINISHED且有胜者", ok: s.phase === "FINISHED" && s.winners.length > 0 },
      { name: "操作超时自动推进不卡死", ok: sAfterTimeout.log.length > s0.log.length },
    ];
  },
});
