import { UNRoomStore } from "../un-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { MAX_PLAYERS, MIN_PLAYERS } from "../../../../packages/uno/src/index.ts";

/** UNO 接入派对房 */
export const unoParty = (store: UNRoomStore) => lobbyParty({
  game: "un", min: MIN_PLAYERS, max: MAX_PLAYERS, bots: true, store,
  syncWaitingHost: (code, seat) => store.syncWaitingHost(code, seat),
  addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }),
  ranking: (room) => (room.state?.phase === "FINISHED" ? room.state.ranking : null),
});
