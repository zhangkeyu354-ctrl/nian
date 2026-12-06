import { CARDS, createPS, isAbsolute, reducePS, waitingFor } from "../../../packages/presages/src/index.ts";
import { botMove } from "../../../packages/presages/src/bot.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "ps",
  title: "奥秘小队",
  min: 4,
  max: 6,
  bots: true,
  needsVersion: true,
  nextAction: (snap, seat, isHost) => {
    const v = snap.view;
    if (!v) return null;
    if (v.phase === "ROUND_END") return isHost ? { type: "NEXT_ROUND" } : null;
    if (v.phase !== "PLAY" || !v.task) return null;
    const t = v.task;
    const card: number = t.legal?.find((c: number) => CARDS[c]?.timing !== "now") ?? t.legal?.[0];
    if (card === undefined) return null;
    if (t.kind === "SECRET" || t.kind === "ABSOLUTE" || t.kind === "CHANCE") {
      return { type: "PICK", card };
    }
    const others = (v.names ?? []).map((_: any, i: number) => i).filter((i: number) => i !== seat);
    const withCards = others.filter((i: number) => (v.handCounts?.[i] ?? 0) > 0);
    const unplayed = others.filter((i: number) => !v.slots?.[i]);
    const played = others.filter((i: number) => !!v.slots?.[i]);
    const act: Record<string, unknown> = { type: "PLAY", card };
    if (CARDS[card]?.timing === "now") {
      if (card === 15) act.dir = "HIGH";
      else if (card === 21) {
        const tgt = unplayed.find((i: number) => (v.handCounts?.[i] ?? 0) > 0);
        if (tgt !== undefined && t.kind === "PLAY") act.target = tgt;
      } else if (card === 24) {
        if (withCards.length) { act.mode = "SEE"; act.target = withCards[0]; }
      } else if (isAbsolute(card)) {
        if (withCards.length) {
          act.target = withCards[0];
          const rest = (v.hand ?? []).filter((c: number) => c !== card);
          if (rest.length) act.pick = rest[0];
        }
      } else if (card === 23 || card === 28 || card === 29) {
        if (played.length) act.target = played[0];
      } else if (withCards.length) {
        act.target = withCards[0];
      } else if (others.length) {
        act.target = others[0];
      }
    }
    return act;
  },
  ruleChecks: () => {
    let s = createPS(["A", "B", "C", "D"], { seed: 7 });
    for (let i = 0; i < 400 && s.phase !== "FINISHED"; i++) {
      if (s.phase === "ROUND_END") s = reducePS(s, { type: "NEXT_ROUND", actor: 0 });
      else s = reducePS(s, botMove(s, waitingFor(s)[0]));
    }
    return [
      { name: "4人局固定种子完整打到FINISHED", ok: s.phase === "FINISHED" },
      { name: "终局有明确获胜队伍", ok: ((s as any).winners?.length ?? 0) > 0 || ((s as any).wins ?? []).some((w: number) => w >= 2) },
    ];
  },
});
