import { FLRoom } from "../fl-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { withWinnerPoints } from "./action.ts";
export const flip7Party = (rooms: Map<string, FLRoom>, directory: string) => withWinnerPoints(versionedParty({ game: "fl", min: 2, max: 10, bots: true, rooms, directory, create: code => FLRoom.create(code, directory), settings: count => ({ type: "SET_COUNT", count }), ranking: state => state?.phase === "FINISHED" ? state.players.map((_, i) => i).sort((a, b) => state.players[b].score - state.players[a].score) : null }), code => rooms.get(code)?.file.state?.winners ?? []);
