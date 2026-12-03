import { SKRoom } from "../sk-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { rankScores } from "./action.ts";
export const skullKingParty = (rooms: Map<string, SKRoom>, directory: string) => versionedParty({ game: "sk", min: 2, max: 8, bots: true, rooms, directory, create: code => SKRoom.create(code, directory), ranking: state => state?.phase === "FINISHED" ? rankScores(state.players.map(p => p.score)) : null });
