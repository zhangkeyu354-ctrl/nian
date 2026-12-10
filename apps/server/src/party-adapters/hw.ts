import { HWRoom } from "../hw-rooms.ts";
import { sequencedParty } from "./sequenced.ts";
import { rankScores } from "./action.ts";
import { DEFAULT_TARGET } from "../../../../packages/hua-wu-yu/src/index.ts";
export const huaWuYuParty = (rooms: Map<string, HWRoom>, directory: string) => sequencedParty({ game: "hw", min: 3, max: 8, bots: false, rooms, directory, create: code => HWRoom.create(code, directory), settings: (count, settings) => ({ type: "SET_SETTINGS", count, mode: (settings as { mode?: string } | undefined)?.mode === "text" ? "text" : "voice", target: DEFAULT_TARGET }), ranking: state => state?.phase === "FINISHED" ? rankScores(state.score) : null });
