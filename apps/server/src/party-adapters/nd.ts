import { NDRoom } from "../nd-rooms.ts";
import { versionedParty } from "./versioned.ts";
export const naodongParty = (rooms: Map<string, NDRoom>, directory: string) => {
  const base = versionedParty({ game: "nd", min: 4, max: 9, bots: false, rooms, directory, create: code => NDRoom.create(code, directory), ranking: state => state?.phase === "FINISHED" ? state.players.map((_, i) => i) : null });
  return { ...base, result(code: string) {
    if (Date.now() < (rooms.get(code)?.showUntil ?? 0)) return null; // 等揭晓和结算演完
    const result = base.result(code), state = rooms.get(code)?.file.state;
    return result && state?.result ? { ...result, points: state.players.map(() => state.result!.success ? state.players.length : 0) } : result;
  } };
};
