import { withWaitingLeave } from "../party-waiting-leave.ts";
import { FLRoom } from "../fl-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { withWinnerPoints } from "./action.ts";
export const flip7Party = (rooms: Map<string, FLRoom>, directory: string, broadcast?: (room: FLRoom) => void) => {
  const adapter = versionedParty({
    game: "fl", min: 2, max: 10, bots: true, rooms, directory, create: code => FLRoom.create(code, directory),
    settings: count => ({ type: "SET_COUNT", count }),
    ranking: state => state?.phase === "FINISHED" ? state.players.map((_, i) => i).sort((a, b) => state.players[b].score - state.players[a].score) : null,
  });
  // 牌桌上还在演最后几步、大家还没看清本轮结果时，先不弹整场总结算
  const shown = { ...adapter, result: (code: string) => { const room = rooms.get(code); return room && Date.now() < room.showUntil + 3000 ? null : adapter.result(code); } };
  const scored = withWinnerPoints(shown, code => rooms.get(code)?.file.state?.winners ?? []);
  return withWaitingLeave(scored, rooms, room => room.save(), broadcast);
};
