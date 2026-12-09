import { SSRoom } from "../ss-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { rankScores } from "./action.ts";
export const sodaParty = (rooms: Map<string, SSRoom>, directory: string) => versionedParty({ game: "ss", min: 3, max: 8, bots: false, rooms, directory, create: code => SSRoom.create(code, directory), ranking: state => state?.phase === "FINISHED" && state.result ? rankScores(state.result.scores) : null });
