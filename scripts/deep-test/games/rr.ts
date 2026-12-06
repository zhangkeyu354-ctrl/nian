import { createRRGame, reduceRR } from "../../../packages/reflex-race/src/index.ts";
import { runLobbyCmdGameRound3 } from "./_lobby_harness.ts";

function solveRR(items: { obj: number; color: number }[]): number {
  const exact = items.find(it => it.obj === it.color);
  if (exact) return exact.obj;
  return [0, 1, 2, 3, 4].find(o => !items.some(it => it.obj === o || it.color === o)) ?? 0;
}

void runLobbyCmdGameRound3({
  game: "rr",
  title: "眼疾手快",
  min: 2,
  max: 6,
  bots: true,
  settingsNote: "普通房与派对房使用房主合法目标分 target=3（未改规则）",
  isFinished: (snap) => snap.view?.phase === "over",
  setupLobby: async (_code, seats, sendLobby) => {
    await sendLobby(seats[0], { type: "SET_TARGET", target: 3 });
  },
  setupPartyLobby: async (_code, seats, sendLobby) => {
    await sendLobby(seats[0], { type: "SET_TARGET", target: 3 });
  },
  nextCommand: (snap, _pid, seatIdx) => {
    const v = snap.view;
    if (!v || v.phase !== "live" || seatIdx !== 0 || !v.card?.items) return null;
    if (v.revealAt && Date.now() < v.revealAt) return null;
    return { type: "TAP", obj: solveRR(v.card.items) };
  },
  ruleChecks: () => {
    const now = 1_700_000_000_000;
    let s = createRRGame({
      players: [{ id: "p1", name: "A" }, { id: "p2", name: "B" }],
      target: 2,
      seed: 42,
      now,
    });
    const wrong = (s.card.answer + 1) % 5;
    const sWrong = reduceRR(s, { type: "TAP", player: "p1", obj: wrong, at: s.revealAt + 100 });
    const sRight = reduceRR(s, { type: "TAP", player: "p2", obj: s.card.answer, at: s.revealAt + 200 });
    return [
      { name: "点错扣1分且仍停留在live可继续作答", ok: sWrong.scores.p1 === -1 && sWrong.phase === "live" },
      { name: "点对加1分并进入reveal公布答案", ok: sRight.scores.p2 === 1 && sRight.phase === "reveal" },
    ];
  },
});
