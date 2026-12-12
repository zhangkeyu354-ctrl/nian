import { WMRoomStore } from "../wm-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { MAX_PLAYERS } from "../../../../packages/word-mahjong/src/index.ts";

/** 文字麻将接入派对房：按本局得分排（胡了的人在前）；流局按座位顺序 */
export const wordMahjongParty = (store: WMRoomStore) => lobbyParty({
  game: "wm", min: 2, max: MAX_PLAYERS, bots: true, store,
  addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }),
  ranking: (room) => {
    const s = room.state;
    if (s?.phase !== "FINISHED") return null;
    const delta = s.players.map(() => 0);
    for (const h of s.hus ?? []) h.pay.forEach((d, i) => { delta[i] += d; });
    return s.players.map((_, i) => i).sort((a, b) => delta[b] - delta[a]);
  },
});
