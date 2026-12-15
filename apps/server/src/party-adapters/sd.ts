import { SDRoomStore } from "../sd-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { MAX_PLAYERS, MIN_PLAYERS } from "../../../../packages/splendor-duel/src/index.ts";

/** 璀璨宝石·对决接入派对房：赢的排第一 */
export const splendorDuelParty = (store: SDRoomStore) => lobbyParty({
  game: "sd", min: MIN_PLAYERS, max: MAX_PLAYERS, bots: true, store,
  addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }),
  ranking: (room) => (room.state?.phase === "FINISHED" && room.state.winner !== null ? [room.state.winner, 1 - room.state.winner] : null),
});
