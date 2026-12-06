import { createSC, reduceSC } from "../../../packages/so-clover/src/index.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "sc",
  title: "四叶草",
  min: 3,
  max: 6,
  bots: false,
  needsVersion: false,
  lobbyReadyType: "READY_LOBBY",
  nextAction: (snap, seat) => {
    const v = snap.view;
    if (!v) return null;
    if (v.phase === "CLUE" && !v.done?.[seat] && v.own) {
      const idx = (v.own.clues ?? []).findIndex((c: string) => !c);
      if (idx >= 0) return { type: "CLUE", leaf: idx, text: `甲乙${seat}${idx}` };
      return { type: "READY", done: true };
    }
    if (v.phase === "SOLVE" && seat === v.decider) {
      const emptySlot = (v.placements ?? []).findIndex((p: any) => !p);
      if (emptySlot >= 0) {
        const used = new Set((v.placements ?? []).filter(Boolean).map((p: any) => p.token));
        const cand = (v.candidates ?? []).find((c: any) => !used.has(c.token));
        if (cand) return { type: "MOVE", token: cand.token, slot: emptySlot };
      } else {
        return { type: "SUBMIT" };
      }
    }
    return null;
  },
  ruleChecks: () => {
    let s = createSC(["A", "B", "C"], { seed: 42, distractors: 1 });
    for (let seat = 0; seat < 3; seat++) {
      let seq = 1;
      for (let leaf = 0; leaf < 4; leaf++) {
        s = reduceSC(s, { type: "CLUE", seat, seq: seq++, leaf, text: `甲乙${seat}${leaf}` });
      }
      s = reduceSC(s, { type: "READY", seat, seq: seq++, done: true });
    }
    return [
      { name: "全员写满4个提示词并就绪后进入SOLVE阶段", ok: s.phase === "SOLVE" },
      { name: "候选卡数量等于4张真卡+1张干扰卡=5", ok: s.boards[s.round].candidates.length === 5 },
    ];
  },
});
