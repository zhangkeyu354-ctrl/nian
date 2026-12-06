import { createSP, isComplete, reduceSP } from "../../../packages/spots/src/index.ts";
import { botMove, suggestPlace } from "../../../packages/spots/src/bot.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "sp",
  title: "狗运当骰",
  min: 2,
  max: 4,
  bots: true,
  needsVersion: true,
  nextAction: (snap, seat) => {
    const v = snap.view;
    if (!v || v.phase !== "TURN" || v.turn !== seat) return null;
    const cmd = botMove({ ...v, deck: v.deck ?? [] } as any, seat);
    if (!cmd) return null;
    const { actor: _a, ...rest } = cmd as any;
    return rest;
  },
  ruleChecks: () => {
    let s = createSP(["A", "B"], { seed: 42 });
    for (let i = 0; i < 600 && s.phase !== "FINISHED"; i++) {
      s = reduceSP(s, botMove(s, s.turn));
    }
    return [
      { name: "2人局固定种子完整打到FINISHED", ok: s.phase === "FINISHED" },
      { name: "终局存在凑齐6只狗的胜者", ok: s.winner !== null },
    ];
  },
});
