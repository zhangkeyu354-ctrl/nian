import { CARDS, createNN, reduceNN } from "../../../packages/night-ninja/src/index.ts";
import { botMove } from "../../../packages/night-ninja/src/bot.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "nn",
  title: "忍者之夜",
  min: 4,
  max: 11,
  bots: true,
  needsVersion: true,
  lobbySettings: (count) => ({ type: "SET_COUNT", count }),
  nextAction: (snap, seat) => {
    const v = snap.view;
    if (!v) return null;
    if (v.phase === "DRAFT" && v.offer?.length && v.picked === null) {
      return { type: "DRAFT_PICK", card: v.offer[0] };
    }
    if (v.phase === "ROUND_END" && !v.acked?.[seat]) {
      return { type: "ACK" };
    }
    if (v.phase !== "NIGHT") return null;
    const pd = v.pending;
    if (!pd) {
      if (v.deciding) return { type: "DECIDE", cards: v.playable?.length ? [v.playable[0]] : [] };
      return null;
    }
    if (!pd.mine) return null;
    if (pd.type === "TARGET") {
      const legal: number[] = pd.targets ?? (v.players ?? []).map((_: any, i: number) => i).filter((i: number) => i !== seat && v.players[i]?.alive !== false);
      const c = CARDS[pd.card];
      if (c?.trick === "shapeshifter" && legal.length >= 2) {
        return { type: "TARGET", target: legal[0], target2: legal[1] };
      }
      return { type: "TARGET", target: legal[0] ?? 0 };
    }
    if (pd.type === "SHAPESHIFT") return { type: "CHOOSE", choice: "keep" };
    if (pd.type === "TROUBLE") return { type: "CHOOSE", choice: "keep" };
    if (pd.type === "MERCHANT_LOOK") return { type: "CHOOSE", choice: "house" };
    if (pd.type === "MERCHANT_SWAP") return { type: "CHOOSE", choice: "keep" };
    if (pd.type === "DIG") return { type: "CHOOSE", choice: "pick", index: 0 };
    if (pd.type === "DIG_PLAY") return { type: "CHOOSE", choice: "keep" };
    if (pd.type === "SHINOBI") return { type: "CHOOSE", choice: "spare" };
    if (pd.type === "REACT") return { type: "CHOOSE", choice: "none" };
    return { type: "CHOOSE", choice: "keep" };
  },
  ruleChecks: () => {
    let s = createNN(["A", "B", "C", "D"], { seed: 42 });
    for (let i = 0; i < 800 && s.phase !== "FINISHED"; i++) {
      for (let seat = 0; seat < 4 && s.phase !== "FINISHED"; seat++) {
        const mv = botMove(s, seat);
        if (mv) s = reduceNN(s, mv);
      }
    }
    return [
      { name: "4人局固定种子完整打到FINISHED", ok: s.phase === "FINISHED" },
      { name: "终局存在达到10分获胜者", ok: s.players.some((p: any) => p.tokens.reduce((a: number, b: number) => a + b, 0) >= 10) },
    ];
  },
});
