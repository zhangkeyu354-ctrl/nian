import { CNRoomStore } from "../cn-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { withWinnerPoints } from "./action.ts";
export const codenamesParty = (store: CNRoomStore) => withWinnerPoints(lobbyParty({ game: "cn", min: 4, max: 16, bots: false, store, deferStart: true, ranking: room => room.state?.phase === "over" ? room.file.players.map((_, i) => i).sort((a, b) => Number(room.file.players[b].team === room.state?.winner) - Number(room.file.players[a].team === room.state?.winner)) : null }), code => {
  const room = store.rooms.get(code);
  return room ? room.file.players.flatMap((p, i) => p.team === room.state?.winner ? [i] : []) : [];
});
