import { addTargets, canPlayView, createDU, reduceDU, valueOf } from "../../../packages/dnup/src/index.ts";
import { botMove } from "../../../packages/dnup/src/bot.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "du",
  title: "反转王牌",
  min: 2,
  max: 6,
  bots: true,
  needsVersion: true,
  lobbySettings: (n) => ({ type: "SET_SETTINGS", count: n, target: 3 }),
  settingsNote: "普通房与派对房用房主合法设置 target=3（最低门槛，未改规则）",
  nextAction: (snap, seat, isHost) => {
    const v = snap.view;
    if (!v) return null;
    if (v.phase === "ROUND_END") return isHost ? { type: "NEXT_ROUND" } : null;
    if (v.phase !== "PLAY" || v.turn !== seat) return null;
    const hand = v.hand ?? [];
    for (const c of hand) {
      if (canPlayView(v, 1, valueOf(c))) return { type: "PLAY", cards: [c.id] };
    }
    for (const c of hand) {
      const t = addTargets(v, seat, c)[0];
      if (t) return { type: "ADD", card: c.id, target: t.seat, zone: t.zone };
    }
    return { type: "ROTATE" };
  },
  ruleChecks: () => {
    let s = createDU(["A", "B"], { seed: 42, target: 2 });
    for (let i = 0; i < 400 && s.phase !== "FINISHED"; i++) {
      if (s.phase === "ROUND_END") s = reduceDU(s, { type: "NEXT_ROUND", actor: 0 });
      else s = reduceDU(s, botMove(s, s.turn));
    }
    return [
      { name: "2人目标2分固定种子完整打到FINISHED", ok: s.phase === "FINISHED" },
      { name: "终局存在达到目标分的胜者", ok: s.players.some((p: any) => p.score >= 2) },
    ];
  },
});
