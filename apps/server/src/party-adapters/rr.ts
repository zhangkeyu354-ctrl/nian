import { RRRoomStore } from "../rr-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { rankScores } from "./action.ts";
export const reflexRaceParty = (store: RRRoomStore) => lobbyParty({ game: "rr", min: 2, max: 6, bots: true, store, addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }), ranking: room => room.state?.phase === "over" ? rankScores(room.file.players.map(p => room.state?.scores[p.playerId] ?? 0)) : null });
