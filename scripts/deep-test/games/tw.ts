import { createTW, reduceTW, timeoutTW } from "../../../packages/twins/src/index.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "tw",
  title: "双胞胎",
  min: 3,
  max: 8,
  bots: true,
  needsVersion: false,
  nextAction: (snap, seat, isHost) => {
    const v = snap.view;
    if (!v) return null;
    if (v.phase === "PAIRING") {
      if (snap.waitingImages) return { type: "IMAGES_READY" };
      if (v.submitted?.[seat]) return null;
      const draft: [number, number][] = v.myDraft ?? [];
      if (draft.length < 5) {
        const k = draft.length;
        return { type: "PAIR", a: k * 2, b: k * 2 + 1 };
      }
      return { type: "SUBMIT" };
    }
    if (v.phase === "REVEAL") {
      return isHost ? { type: "REVEAL_ALL" } : null;
    }
    if (v.phase === "ROUND_END") {
      if (!v.nextReady?.includes(seat)) return { type: "NEXT_ROUND" };
      return null;
    }
    return null;
  },
  ruleChecks: () => {
    let s = createTW(["A", "B", "C"], { seed: 42 });
    // Verify timeout auto-advances PAIRING -> REVEAL without stalling
    const afterTimeout = timeoutTW(s);
    return [
      { name: "配对阶段超时自动推进不卡死", ok: afterTimeout.phase === "REVEAL" || afterTimeout.phase === "ROUND_END" },
      { name: "每轮发11张不重复图片槽位", ok: new Set(s.slots).size === 11 },
    ];
  },
});
