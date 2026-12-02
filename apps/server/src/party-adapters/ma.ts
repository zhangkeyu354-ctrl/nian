import { MARoomStore } from "../ma-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { rankScores } from "./action.ts";
export const magicalAthleteParty = (store: MARoomStore) => lobbyParty({ game: "ma", min: 2, max: 8, bots: true, store, addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }), ranking: room => room.state?.phase === "over" ? rankScores(room.state.players.map(p => p.chips.reduce((n, chip) => n + chip.value, 0))) : null });
