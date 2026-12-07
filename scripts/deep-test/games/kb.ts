import { assertInvariants, createKB, reduceKB, simpleAI, valueOf, winnersKB } from "../../../packages/kariba/src/index.ts";
import { runLobbyCmdGameRound3 } from "./_lobby_harness.ts";

void runLobbyCmdGameRound3({
  game: "kb",
  title: "卡里巴湖",
  min: 2,
  max: 5,
  bots: true,
  addBotAction: { type: "ADD_BOT", level: "normal" },
  isFinished: (snap) => snap.view?.phase === "FINISHED",
  nextCommand: (snap) => {
    const v = snap.view;
    if (!v || v.phase !== "PLAY" || v.turn !== v.you || !v.hand?.length) return null;
    const val = valueOf(v.hand[0]);
    const cardIds = v.hand.filter((id: string) => valueOf(id) === val);
    return { type: "PLAY", cardIds, version: snap.version };
  },
  ruleChecks: () => {
    let s = createKB(["A", "B"], { seed: 42, mode: "solo" });
    assertInvariants(s);
    const seqs = [0, 0];
    for (let i = 0; i < 300 && s.phase === "PLAY"; i++) {
      const cardIds = simpleAI(s, s.turn, () => 0.5);
      seqs[s.turn]++;
      s = reduceKB(s, { type: "PLAY", actor: s.turn, cardIds, seq: seqs[s.turn], now: 1_700_000_000_000 + i * 100 });
    }
    assertInvariants(s);
    return [
      { name: "2人局固定种子完整打到FINISHED", ok: s.phase === "FINISHED" },
      { name: "终局存在明确胜者且牌数守恒", ok: winnersKB(s).length > 0 },
    ];
  },
});
