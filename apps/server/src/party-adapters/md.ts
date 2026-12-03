import { MDRoom } from "../md-rooms.ts";
import { sequencedParty } from "./sequenced.ts";
import { rankScores } from "./action.ts";
export const miaoDianParty = (rooms: Map<string, MDRoom>, directory: string) => sequencedParty({ game: "md", min: 3, max: 6, bots: false, rooms, directory, create: code => MDRoom.create(code, directory), settings: (count, settings) => ({ type: "SET_SETTINGS", count, mode: (settings as { mode?: string } | undefined)?.mode === "text" ? "text" : "voice" }), ranking: state => state?.phase === "FINISHED" ? rankScores(state.score) : null });
