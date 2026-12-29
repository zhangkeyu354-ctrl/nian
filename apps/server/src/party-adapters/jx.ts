import { JXRoom } from "../jx-rooms.ts";
import { sequencedParty } from "./sequenced.ts";
import { rankScores } from "./action.ts";
import { isTopicMode } from "../../../../packages/jinxo/src/index.ts";
export const jinxOParty = (rooms: Map<string, JXRoom>, directory: string) => {
  const adapter = sequencedParty({ game: "jx", min: 4, max: 8, bots: false, rooms, directory, create: code => JXRoom.create(code, directory), settings: (count, settings) => { const config = settings as { topics?: unknown; topicBallot?: unknown } | undefined; const t = config?.topics; return { type: "SET_SETTINGS", count, topics: isTopicMode(t) ? t : "standard", topicBallot: config?.topicBallot === true }; }, ranking: state => state?.phase === "FINISHED" ? rankScores(state.players.map((_, i) => state.scores.reduce((sum, row) => sum + row[i].total, 0))) : null });
  return { ...adapter, replaySettings: (code: string) => ({ topics: rooms.get(code)?.file.settings.topics, ...(rooms.get(code)?.file.settings.topicBallot ? { topicBallot: true } : {}) }), result: (code: string) => (Date.now() < (rooms.get(code)?.showUntil ?? 0) ? null : adapter.result(code)) };
};
