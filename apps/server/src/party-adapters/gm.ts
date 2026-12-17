import { withWaitingLeave } from "../party-waiting-leave.ts";
import { GMRoomStore } from "../gm-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { MAX_PLAYERS, MIN_PLAYERS } from "../../../../packages/splendor/src/index.ts";

/** 璀璨宝石接入派对房：按名次排 */
export const splendorParty = (store: GMRoomStore) => withWaitingLeave(lobbyParty({
  game: "gm", min: MIN_PLAYERS, max: MAX_PLAYERS, bots: true, store,
  syncWaitingHost: (code, seat) => store.syncWaitingHost(code, seat),
  addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }),
  ranking: (room) => (room.state?.phase === "FINISHED" ? room.state.ranking : null),
}), store.rooms, room => store.save(room), room => store.onWaitingHostChanged?.(room));
