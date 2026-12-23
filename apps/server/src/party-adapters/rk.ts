import { RKRoom } from "../rk-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { rankScores } from "./action.ts";
/** 最后一手落桌、庆祝，再看一眼单局结算（Rummikub.tsx 的 RESULT_WAIT），之后派对房才弹总结算 */
const REVEAL_MS = 4800;
const finishedAt = new WeakMap<object, number>();
const revealed = (state: object) => {
  const at = finishedAt.get(state) ?? Date.now();
  finishedAt.set(state, at);
  return Date.now() - at >= REVEAL_MS;
};
export const rummikubParty = (rooms: Map<string, RKRoom>, directory: string) => {
  const base = versionedParty({ game: "rk", min: 2, max: 6, bots: true, rooms, directory, create: code => RKRoom.create(code, directory), settings: count => ({ type: "SET_SETTINGS", count, variant: count > 4 ? "xp" : "classic" }), ranking: state => state?.phase === "FINISHED" && state.result && revealed(state) ? rankScores(state.result.scores) : null });
  return { ...base, start(members: { name: string }[], opts: { addBots: number; settings?: unknown }) { if (members.length + opts.addBots > 4 && opts.addBots) throw Error("XP 模式暂不支持人机"); return base.start(members, opts); } };
};
