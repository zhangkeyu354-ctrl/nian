import { BFRoomStore } from "../bf-rooms.ts";
import { lobbyParty } from "./lobby.ts";
export const bossFightersParty = (store: BFRoomStore) => lobbyParty({ game: "bf", min: 2, max: 4, bots: true, store, deferStart: true, addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }), ranking: room => room.state && (room.state.phase === "won" || room.state.phase === "lost") ? room.file.seats.map((_, i) => i) : null });
