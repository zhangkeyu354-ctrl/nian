import { JXRoom } from "../jx-rooms.ts";
import { sequencedParty } from "./sequenced.ts";
import { rankScores } from "./action.ts";
export const jinxOParty = (rooms: Map<string, JXRoom>, directory: string) => sequencedParty({ game: "jx", min: 4, max: 8, bots: false, rooms, directory, create: code => JXRoom.create(code, directory), ranking: state => state?.phase === "FINISHED" ? rankScores(state.players.map((_, i) => state.scores.reduce((sum, row) => sum + row[i].total, 0))) : null });
