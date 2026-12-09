import { SPRoom } from "../sp-rooms.ts";
import { versionedParty } from "./versioned.ts";
export const spotsParty = (rooms: Map<string, SPRoom>, directory: string) => versionedParty({ game: "sp", min: 1, max: 4, bots: true, rooms, directory, create: code => SPRoom.create(code, directory), ranking: state => state?.phase === "FINISHED" ? state.players.map((_, i) => i).sort((a, b) => (a === state.winner ? -1 : b === state.winner ? 1 : a - b)) : null });
