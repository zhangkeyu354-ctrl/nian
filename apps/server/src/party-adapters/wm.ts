import { WMRoomStore } from "../wm-rooms.ts";
import { lobbyParty } from "./lobby.ts";

/** 文字麻将接入派对房：胡牌的人排第一；流局按座位顺序 */
export const wordMahjongParty = (store: WMRoomStore) => lobbyParty({
  game: "wm", min: 2, max: 4, bots: true, store,
  addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }),
  ranking: (room) => {
    const s = room.state;
    if (s?.phase !== "FINISHED") return null;
    const who = s.result?.kind === "win" ? s.result.who : null;
    const seats = s.players.map((_, i) => i);
    return who === null ? seats : [who, ...seats.filter((i) => i !== who)];
  },
});
