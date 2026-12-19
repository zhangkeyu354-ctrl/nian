import { HMRoom } from "../hm-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { rankScores } from "./action.ts";
export const harmoniesParty = (rooms: Map<string, HMRoom>, directory: string) => versionedParty({ game: "hm", min: 1, max: 4, bots: true, rooms, directory, create: code => HMRoom.create(code, directory), ranking: state => state?.phase === "ended" && state.results ? rankScores(state.results.map(s => s.total)) : null });
