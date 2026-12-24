import type { PartyAdapter } from "../party.ts";
import { SSRoom } from "../ss-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { rankScores } from "./action.ts";
export const sodaParty = (rooms: Map<string, SSRoom>, directory: string): PartyAdapter => {
  const base = versionedParty({ game: "ss", min: 3, max: 8, bots: false, rooms, directory, create: code => SSRoom.create(code, directory), ranking: state => state?.phase === "FINISHED" && state.result ? rankScores(state.result.scores) : null });
  // 最后一轮开箱和名次演完，再弹派对房总结算
  return { ...base, result: code => Date.now() < (rooms.get(code)?.showUntil ?? 0) ? null : base.result(code) };
};
