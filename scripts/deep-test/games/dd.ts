import { createDD, PEN_WIDTHS, reduceDD, tickDD } from "../../../packages/doodle-dash/src/index.ts";
import { runTokenGameRound3 } from "./_harness.ts";

const STROKE_DRAWING = {
  rev: 1,
  strokes: [
    { w: PEN_WIDTHS[0], p: [40, 40, 160, 40, 160, 120, 40, 120, 40, 40] },
    { w: PEN_WIDTHS[0], p: [70, 80, 130, 80] },
  ],
};

void runTokenGameRound3({
  game: "dd",
  title: "灵魂画手",
  min: 3,
  max: 7,
  bots: true,
  needsVersion: true,
  nextAction: (snap, seat) => {
    const v = snap.view;
    if (!v) return null;
    if (v.phase === "PICK" && v.guesser === seat) {
      const n = [1, 2, 3, 4, 5, 6, 7].find(x => !(v.blocked ?? []).includes(x)) ?? 1;
      return { type: "PICK", number: n };
    }
    if (v.phase === "DRAW" && v.guesser !== seat && !v.stopped) {
      if (!v.finished?.includes(seat)) {
        return { type: "FINISH", drawing: STROKE_DRAWING };
      }
      if (v.die === seat) {
        return { type: "ROLL" };
      }
    }
    if (v.phase === "REVEAL") {
      if (v.vote) {
        if (v.guesser !== seat && v.vote.mine === null) return { type: "JUDGE", accept: true };
        return null;
      }
      if (v.guesser === seat && !v.violation) {
        return { type: "GUESS", text: "苹果" };
      }
    }
    if (v.phase === "RESULT" && !v.ready?.includes(seat)) {
      return { type: "NEXT" };
    }
    return null;
  },
  ruleChecks: () => {
    const now = 1_700_000_000_000;
    let s = createDD(["A", "B", "C"], { seed: 42 });
    const afterPick = reduceDD(s, { type: "PICK", actor: s.guesser, number: 1 }, now + 100);
    const drawer = [0, 1, 2].find(i => i !== afterPick.guesser)!;
    const afterFinish = reduceDD(afterPick, { type: "FINISH", actor: drawer, drawing: STROKE_DRAWING }, now + 200);
    const afterTick = tickDD(afterPick, now + 1_000_000, {});
    return [
      { name: "选号后进入DRAW且画手提交带笔触画作成功", ok: afterFinish.phase === "DRAW" && afterFinish.drawings[drawer].strokes.length === 2 },
      { name: "作画超时后tickDD自动停笔进入REVEAL", ok: afterTick?.phase === "REVEAL" && afterTick.stopReason === "timeout" },
    ];
  },
});
