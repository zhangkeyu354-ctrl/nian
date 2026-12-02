import { NNRoom } from "../nn-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { withWinnerPoints } from "./action.ts";
export const nightNinjaParty = (rooms: Map<string, NNRoom>, directory: string) => withWinnerPoints(versionedParty({ game: "nn", min: 4, max: 11, bots: true, rooms, directory, create: code => NNRoom.create(code, directory), settings: count => ({ type: "SET_COUNT", count }), ranking: state => state?.phase === "FINISHED" ? state.players.map((_, i) => i).sort((a, b) => Number(state.winners.includes(b)) - Number(state.winners.includes(a))) : null }), code => rooms.get(code)?.file.state?.winners ?? []);
