import { CNRoomStore } from "../cn-rooms.ts";
import { lobbyParty } from "./lobby.ts";
export const codenamesParty = (store: CNRoomStore) => lobbyParty({ game: "cn", min: 4, max: 16, bots: false, store, deferStart: true, ranking: room => room.state?.phase === "over" ? room.file.players.map((_, i) => i).sort((a, b) => Number(room.file.players[b].team === room.state?.winner) - Number(room.file.players[a].team === room.state?.winner)) : null });
