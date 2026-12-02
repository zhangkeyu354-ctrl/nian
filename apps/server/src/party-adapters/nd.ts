import { NDRoom } from "../nd-rooms.ts";
import { versionedParty } from "./versioned.ts";
export const naodongParty = (rooms: Map<string, NDRoom>, directory: string) => versionedParty({ game: "nd", min: 4, max: 9, bots: false, rooms, directory, create: code => NDRoom.create(code, directory), ranking: state => state?.phase === "FINISHED" ? state.players.map((_, i) => i) : null });
