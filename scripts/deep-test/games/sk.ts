import { CARDS, createSK, legalPlays, reduceSK, viewForSK } from "../../../packages/skull-king/src/index.ts";
import { botMove } from "../../../packages/skull-king/src/bot.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "sk",
  title: "骷髅王",
  min: 2,
  max: 8,
  bots: true,
  needsVersion: true,
  nextAction: (snap, seat, isHost) => {
    const v = snap.view;
    if (!v) return null;
    if (v.phase === "ROUND_END") return isHost ? { type: "NEXT_ROUND" } : null;
    if (v.phase === "BID") {
      if (!v.players?.[seat]?.bidDone) return { type: "BID", bid: 0 };
      return null;
    }
    if (v.phase === "PLAY" && v.turn === seat) {
      const legal = v.legal ?? legalPlays(v.hand ?? [], v.trick ?? []);
      if (!legal.length) return null;
      const id = legal[0];
      return CARDS[id]?.kind === "tigress" ? { type: "PLAY", id, as: "escape" } : { type: "PLAY", id };
    }
    return null;
  },
  ruleChecks: () => {
    let s = createSK(["船长", "大副"], { seed: 42, settings: { kraken: false, whale: false, loot: false, abilities: false } });
    for (let i = 0; i < 600 && s.phase !== "FINISHED"; i++) {
      if (s.phase === "ROUND_END") s = reduceSK(s, { type: "NEXT_ROUND", actor: 0 });
      else if (s.phase === "BID") {
        const idx = s.players.findIndex((p: any) => p.bid === null);
        s = reduceSK(s, botMove(s, idx >= 0 ? idx : 0));
      } else {
        const turn = viewForSK(s, 0).turn;
        s = reduceSK(s, botMove(s, turn >= 0 ? turn : 0));
      }
    }
    return [
      { name: "10轮完整计分至FINISHED", ok: s.phase === "FINISHED" && (s.round === 9 || s.round === 10) },
      { name: "终局所有玩家均有数值总分", ok: s.players.every((p: any) => Number.isFinite(p.score)) },
    ];
  },
});
