import { describe, expect, it } from "vitest";
import { createGame, reduceGame, type GameState } from "../../src/game.ts";

/** 原版第 2、3 轮：先抽新板；抽到线索板再选旧板替换，抽到事件板就进入事件。 */
function drawReplace(s: GameState, oldTile: string, now: number): GameState {
  const drawn = reduceGame(s, { type: "draw", seat: 0 }, now, () => 0.25);
  return drawn.pendingDraw ? reduceGame(drawn, { type: "replace", seat: 0, oldTile }, now) : drawn;
}


function roundTwo() {
  let state = createGame(6, 0, 4, true, 0, () => 0.25);
  state = reduceGame(state, { type: "start", seat: 0, location: "location-1" }, 0, () => 0);
  state = reduceGame(state, { type: "tick" }, 180_000, () => 0);
  for (const tile of state.board!.tiles) state = reduceGame(state, { type: "mark", seat: 0, tile, option: 0 }, 180_001);
  state = reduceGame(state, { type: "brief", seat: 0 }, 180_002);
  for (let i = 0; i < 5; i++) state = reduceGame(state, { type: "next_speaker", seat: 0 }, 180_003 + i, () => 0.25);
  return state;
}

describe("上线审核：事件边界", () => {
  it("倒数计时即使在第三轮抽到，也只在该轮简报结束后结案", () => {
    let state = roundTwo();
    state = drawReplace(state, state.board!.tiles[2], 181_000);
    for (const tile of state.board!.tiles) if (!(tile in state.board!.markers)) state = reduceGame(state, { type: "mark", seat: 0, tile, option: 0 }, 181_001);
    state = reduceGame(state, { type: "brief", seat: 0 }, 181_002);
    for (let i = 0; i < 5; i++) state = reduceGame(state, { type: "next_speaker", seat: 0 }, 181_003 + i);
    expect(state.phase).toBe("round3_search");

    state = { ...state, orangeDeck: ["event-06", ...state.orangeDeck.filter((tile) => tile !== "event-06")] } as GameState;
    state = drawReplace(state, state.board!.tiles[3], 182_000);
    expect(state.phase).toBe("event");
    expect(() => reduceGame(state, { type: "solve", seat: state.roles.indexOf("investigator"), guess: state.answer! }, 182_000)).toThrow();
    state = reduceGame(state, { type: "event_countdown", seat: 0, oldTiles: state.board!.tiles.slice(2, 4) as [string, string] }, 182_001);
    expect(state.phase).toBe("round3_search");
    expect(() => drawReplace(state, state.board!.tiles[2], 182_001)).toThrow();
    for (const tile of state.board!.tiles) if (!(tile in state.board!.markers)) state = reduceGame(state, { type: "mark", seat: 0, tile, option: 0 }, 182_002);
    state = reduceGame(state, { type: "brief", seat: 0 }, 182_003);
    expect(state.phase).toBe("round3_brief");
    for (let i = 0; i < 5; i++) state = reduceGame(state, { type: "next_speaker", seat: 0 }, 182_004 + i);
    expect(state.phase).toBe("result");
    expect(state.winner).toBe("evil");
    expect(state.resultReason).toBe("countdown");
  });

  it("最后一个好人仅剩扭转局势额外机会时，失败立即结案", () => {
    let state = roundTwo();
    const seat = state.roles.indexOf("investigator");
    state = {
      ...state,
      badges: state.badges.map((badge, index) => ["investigator", "witness"].includes(state.roles[index]) ? false : badge),
      previousSolver: seat,
      orangeDeck: ["event-03", ...state.orangeDeck.filter((tile) => tile !== "event-03")],
    };
    state = drawReplace(state, state.board!.tiles[2], 181_000);
    expect(state.phase).toBe("event_bonus");
    expect(state.bonusAttempts[seat]).toBe(1);
    const owner = state.answer!.owner;
    const wrongClue = state.players[owner].clues.find((clue) => clue !== state.answer!.clue)!;
    state = reduceGame(state, { type: "solve", seat, guess: { ...state.answer!, clue: wrongClue } }, 181_001);
    expect(state.phase).toBe("result");
    expect(state.winner).toBe("evil");
    expect(state.resultReason).toBe("all_good_badges");
  });
});
