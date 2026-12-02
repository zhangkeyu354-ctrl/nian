import { TARoomStore } from "../ta-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { withWinnerPoints } from "./action.ts";
export const menaceParty = (store: TARoomStore) => withWinnerPoints(lobbyParty({ game: "ta", min: 4, max: 8, bots: true, store, addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }), ranking: room => room.state?.phase === "over" ? room.state.players.map((_, i) => i).sort((a, b) => Number(room.state?.winners.includes(b)) - Number(room.state?.winners.includes(a))) : null }), code => store.rooms.get(code)?.state?.winners ?? []);
