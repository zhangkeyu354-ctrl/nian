import { AZRoom } from "../az-rooms.ts";
import { azMax, azSettings } from "../../../../packages/shared/src/az/index.ts";
import { versionedParty } from "./versioned.ts";

/** 房间里先选版本和模块；双人对决只坐两人，其余的人候场。 */
export const azulParty = (rooms: Map<string, AZRoom>, directory: string) => ({
  ...versionedParty({ game: "az", min: 2, max: 4, bots: true, rooms, directory, create: code => AZRoom.create(code, directory),
    settings: (count, raw) => ({ type: "SET_SETTINGS", count, settings: azSettings(raw) }),
    ranking: state => state?.phase === "ended" && state.results ? [...state.results].sort((a, b) => a.rank - b.rank || a.seat - b.seat).map(r => r.seat) : null }),
  seatLimit: (raw: unknown) => azMax(raw),
  replaySettings(code: string) {
    const f = rooms.get(code)?.file;
    if (f?.state?.phase === "ended") return structuredClone(f.settings);
  },
});
