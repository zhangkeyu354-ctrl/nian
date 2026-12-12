import { CBRoomStore } from "../cb-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { MAX_PLAYERS, MIN_PLAYERS } from "../../../../packages/cabo/src/index.ts";

/** 卡波接入派对房：按整场总分从低到高排 */
export const caboParty = (store: CBRoomStore) => lobbyParty({
  game: "cb", min: MIN_PLAYERS, max: MAX_PLAYERS, bots: true, store,
  addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }),
  ranking: (room) => (room.state?.phase === "FINISHED" ? room.state.ranking : null),
});
