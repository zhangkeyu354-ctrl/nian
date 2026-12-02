import { KBRoomStore } from "../kb-rooms.ts";
import { scoresKB } from "../../../../packages/kariba/src/index.ts";
import { lobbyParty } from "./lobby.ts";
import { rankScores } from "./action.ts";
export const karibaParty = (store: KBRoomStore) => {
  const base = lobbyParty({ game: "kb", min: 2, max: 8, bots: true, store, configure: (room, token, settings) => { if (room.file.players.length > 5 || (settings as { mode?: string } | undefined)?.mode === "team") room.lobby(token, { type: "SET_MODE", mode: "team" }); }, addBot: (room, token) => room.lobby(token, { type: "ADD_BOT", level: "normal" }), ranking: room => room.state?.phase === "FINISHED" ? rankScores(scoresKB(room.state).map(x => x.score)) : null });
  return { ...base, start(members: { name: string }[], opts: { addBots: number; settings?: unknown }) { if (opts.addBots && members.length + opts.addBots > 5) throw Error("人机仅支持 5 人以内的单人模式"); return base.start(members, opts); } };
};
