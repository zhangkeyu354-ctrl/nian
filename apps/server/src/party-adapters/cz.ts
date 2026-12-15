import type { CzRoomStore } from "../cz-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { CZ_MIN, CZ_MAX } from "../../../../packages/shared/src/cz-protocol.ts";
export const czParty=(store:CzRoomStore)=>lobbyParty({
  game: "cz",min:CZ_MIN,max:CZ_MAX,bots:false,store,
  prepare: (room, opts) => { if (opts.deckScope) room.file.deckScope = opts.deckScope; },
  ranking:room=>room.state?.phase==="FINISHED"
    ? room.state.totals.map((_,i)=>i).sort((a,b)=>room.state!.totals[b]-room.state!.totals[a]) : null,
  points:room=>room.state?.totals??[],
});
