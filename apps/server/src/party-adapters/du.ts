import { DURoom } from "../du-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { rankScores } from "./action.ts";
export const dnupParty = (rooms: Map<string, DURoom>, directory: string) => versionedParty({ game: "du", min: 2, max: 6, bots: true, rooms, directory, create: code => DURoom.create(code, directory), ranking: state => state?.phase === "FINISHED" ? rankScores(state.players.map(p => p.score)) : null });
