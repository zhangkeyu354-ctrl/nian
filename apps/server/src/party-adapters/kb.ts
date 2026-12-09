import { KBRoomStore } from "../kb-rooms.ts";
import { scoresKB, teamScoresKB, winnersKB } from "../../../../packages/kariba/src/index.ts";
import { lobbyParty } from "./lobby.ts";
import { rankScores } from "./action.ts";
export const karibaParty = (store: KBRoomStore) => {
  const base = lobbyParty({ game: "kb", min: 2, max: 8, bots: true, store, configure: (room, token, settings) => { if (room.file.players.length > 5 || (settings as { mode?: string } | undefined)?.mode === "team") room.lobby(token, { type: "SET_MODE", mode: "team" }); }, addBot: (room, token) => room.lobby(token, { type: "ADD_BOT", level: "normal" }), ranking: room => room.state?.phase === "FINISHED" ? room.state.options.mode === "team" ? rankScores(room.state.players.map(p => teamScoresKB(room.state!).get(p.team) ?? 0)) : rankScores(scoresKB(room.state).map(x => x.score)) : null });
  return { ...base, start(members: { name: string }[], opts: { addBots: number; settings?: unknown }) { if (opts.addBots && members.length + opts.addBots > 5) throw Error("人机仅支持 5 人以内的单人模式"); return base.start(members, opts); }, result(code: string) {
    const result = base.result(code), state = store.rooms.get(code)?.state;
    if (!result || !state || state.options.mode !== "team") return result;
    const winners = new Set(winnersKB(state));
    return { ...result, points: state.players.map((_, i) => winners.has(i) ? state.players.length : 0) };
  } };
};
