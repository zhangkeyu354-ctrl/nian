import { PSRoom } from "../ps-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { rankScores, withWinnerPoints } from "./action.ts";
export const presagesParty = (rooms: Map<string, PSRoom>, directory: string) => withWinnerPoints(versionedParty({ game: "ps", min: 4, max: 6, bots: true, rooms, directory, create: code => PSRoom.create(code, directory), ranking: state => state?.phase === "FINISHED" ? rankScores(state.players.map(p => state.wins[p.team])) : null }), code => {
  const state = rooms.get(code)?.file.state;
  if (!state) return [];
  const best = Math.max(...state.players.map(p => state.wins[p.team]));
  return state.players.flatMap((p, i) => state.wins[p.team] === best ? [i] : []);
});
