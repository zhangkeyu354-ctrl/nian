import { RKRoom } from "../rk-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { rankScores } from "./action.ts";
export const rummikubParty = (rooms: Map<string, RKRoom>, directory: string) => {
  const base = versionedParty({ game: "rk", min: 2, max: 6, bots: true, rooms, directory, create: code => RKRoom.create(code, directory), settings: count => ({ type: "SET_SETTINGS", count, variant: count > 4 ? "xp" : "classic" }), ranking: state => state?.phase === "FINISHED" && state.result ? rankScores(state.result.scores) : null });
  return { ...base, start(members: { name: string }[], opts: { addBots: number; settings?: unknown }) { if (members.length + opts.addBots > 4 && opts.addBots) throw Error("XP 模式暂不支持人机"); return base.start(members, opts); } };
};
