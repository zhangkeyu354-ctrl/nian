import { TCRoom } from "../tc-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { rankScores } from "./action.ts";
export const tucanoParty = (rooms: Map<string, TCRoom>, directory: string) => versionedParty({ game: "tc", min: 2, max: 4, bots: true, rooms, directory, create: code => TCRoom.create(code, directory), ranking: state => state?.phase === "FINISHED" && state.scores ? rankScores(state.scores.map(s => s.total)) : null });
