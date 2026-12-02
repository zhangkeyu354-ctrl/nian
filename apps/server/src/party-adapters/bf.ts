import { BFRoomStore } from "../bf-rooms.ts";
import { lobbyParty } from "./lobby.ts";
export const bossFightersParty = (store: BFRoomStore) => {
  const base = lobbyParty({ game: "bf", min: 2, max: 4, bots: true, store, deferStart: true, addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }), ranking: room => room.state && (room.state.phase === "won" || room.state.phase === "lost") ? room.file.seats.map((_, i) => i) : null });
  return { ...base, result(code: string) {
    const result = base.result(code), room = store.rooms.get(code);
    return result && room ? { ...result, points: room.file.seats.map(() => room.state?.phase === "won" ? room.file.seats.length : 0) } : result;
  } };
};
