import { PSRoom } from "../ps-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { rankScores } from "./action.ts";
export const presagesParty = (rooms: Map<string, PSRoom>, directory: string) => versionedParty({ game: "ps", min: 4, max: 6, bots: true, rooms, directory, create: code => PSRoom.create(code, directory), ranking: state => state?.phase === "FINISHED" ? rankScores(state.players.map(p => state.wins[p.team])) : null });
