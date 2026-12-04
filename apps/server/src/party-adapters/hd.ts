import { HDRoom } from "../hd-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { withWinnerPoints } from "./action.ts";
export const criminalDanceParty = (rooms: Map<string, HDRoom>, directory: string) => withWinnerPoints(versionedParty({ game: "hd", min: 3, max: 8, bots: true, rooms, directory, create: code => HDRoom.create(code, directory), settings: count => ({ type: "SET_COUNT", count }), ranking: state => state?.phase === "FINISHED" ? state.players.map((_, i) => i).sort((a, b) => state.players[b].score - state.players[a].score) : null }), code => rooms.get(code)?.file.state?.winners ?? []);
