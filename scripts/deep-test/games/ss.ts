import { createSS, reduceSS } from "../../../packages/soda-smugglers/src/index.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "ss",
  title: "汽水走私犯",
  min: 3,
  max: 8,
  bots: false,
  needsVersion: true,
  needsRound: true,
  nextAction: (snap, seat) => {
    const v = snap.view;
    if (!v) return null;
    if (v.phase === "PACK" && seat !== v.guard) {
      const me = v.players?.[seat];
      if (me && !me.submitted && me.hand?.length >= 3) {
        const need = v.event === "holiday" ? 3 : 2;
        const luggage = me.hand.slice(0, need).map((c: any) => c.id);
        const bribe = me.hand[need]?.id;
        if (bribe) return { type: "SUBMIT", luggage, bribe };
      }
      return null;
    }
    if ((v.phase === "BRIBE" || v.phase === "INSPECT" || v.phase === "ARREST") && seat === v.guard) {
      return { type: "ADVANCE" };
    }
    if (v.phase === "ROUND_END" && seat === v.guard) {
      return { type: "NEXT_ROUND" };
    }
    return null;
  },
  ruleChecks: () => {
    const now = 1_700_000_000_000;
    let s = createSS(["A", "B", "C"], { seed: 42, firstGuard: 0 }, now);
    for (const seat of [1, 2]) {
      const h = s.players[seat].hand;
      s = reduceSS(s, { type: "SUBMIT", actor: seat, seq: 1, now: now + 10, luggage: [h[0], h[1]], bribe: h[2] });
    }
    const capsTotal = s.bank + s.players.reduce((a, p) => a + p.caps, 0);
    return [
      { name: "所有旅客提交行李与贿赂后进入BRIBE阶段", ok: s.phase === "BRIBE" },
      { name: "银行与玩家瓶盖总面值严格守恒422", ok: capsTotal === 422 },
    ];
  },
});
