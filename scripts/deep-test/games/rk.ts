import { assertInvariants, createRK, reduceRK } from "../../../packages/rummikub/src/index.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "rk",
  title: "拉密",
  min: 2,
  max: 4,
  bots: true,
  needsVersion: true,
  addBotAction: { type: "ADD_BOT", level: "normal" },
  lobbySettings: (n) => ({ type: "SET_SETTINGS", count: n, games: 1 }),
  nextAction: (snap, seat) => {
    const v = snap.view;
    if (!v || v.phase === "FINISHED") return null;
    if (v.phase === "PLAYING" && v.current === seat) {
      return { type: "DRAW" };
    }
    if (v.phase === "ROUND_OVER" && seat === 0) {
      return { type: "NEXT_GAME" };
    }
    return null;
  },
  ruleChecks: () => {
    let s = createRK(["A", "B"], { seed: 42, minutes: 0 });
    assertInvariants(s);
    const now = 1_700_000_000_000;
    for (let i = 0; i < 200 && s.phase === "PLAYING"; i++) {
      s = reduceRK(s, { type: "DRAW", actor: s.current, seq: i + 1, now: now + i * 100 });
    }
    assertInvariants(s);
    return [
      { name: "2人经典106张牌摸空后完整结算至FINISHED", ok: s.phase === "FINISHED" && !!s.result },
      { name: "全程满足106张牌守恒不变量", ok: s.pool.length === 0 },
    ];
  },
});
