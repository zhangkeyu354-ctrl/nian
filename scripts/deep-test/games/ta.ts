import { botMove, createGame, waitingFor } from "../../../packages/menace/src/index.ts";
import { runLobbyCmdGameRound3 } from "./_lobby_harness.ts";

void runLobbyCmdGameRound3({
  game: "ta",
  title: "星际威胁",
  min: 4,
  max: 8,
  bots: false,
  isFinished: (snap) => snap.view?.phase === "over",
  nextCommand: (snap) => {
    const v = snap.view;
    if (!v || v.phase === "over") return null;
    const me: number = v.you;
    if (v.question) {
      const q = v.question.q;
      const d = v.question.data ?? {};
      if (q === "discard_down") return { t: "answer", value: v.hand?.[0]?.id };
      if (q === "salvage") return { t: "answer", value: [] };
      if (q === "formulate") return { t: "answer", value: v.hand?.[0]?.id };
      if (q === "rewind") return { t: "answer", value: d.cards?.[0]?.id ?? 0 };
      if (q === "deflect" || q === "paragon" || q === "resolute" || q === "assist" || q === "austere") return { t: "answer", value: false };
      if (d.options?.length) return { t: "answer", value: d.options[0] };
      if (d.cards?.length) return { t: "answer", value: d.cards[0].id };
      const other = v.players?.find((p: any) => !p.killed && p.seat !== me)?.seat;
      return { t: "answer", value: other ?? 0 };
    }
    if (!v.waiting?.includes(me)) return null;
    if (v.phase === "setup" && v.choices?.length) return { t: "choose", name: v.choices[0] };
    if (v.phase === "action") {
      if (v.hand?.length) return { t: "play", card: v.hand[0].id };
      if (v.deckCount > 0) return { t: "draw" };
      return { t: "pass" };
    }
    if (v.phase === "resolve" && v.leader === me) return { t: "reveal" };
    if (v.phase === "review") return { t: "confirm" };
    if (v.phase === "accuse" && v.leader === me) return { t: "end_accuse" };
    if (v.phase === "vote") return { t: "vote", target: null };
    return null;
  },
  ruleChecks: () => {
    let s = createGame(4, 42, "basic");
    for (let i = 0; i < 600 && s.phase !== "over"; i++) {
      const w = waitingFor(s);
      if (!w.length) break;
      s = botMove(s, w[0]);
    }
    return [
      { name: "4人局固定种子完整打到over终局", ok: s.phase === "over" },
      { name: "终局存在明确获胜阵营(crew或menace)", ok: s.winner === "crew" || s.winner === "menace" },
    ];
  },
});
