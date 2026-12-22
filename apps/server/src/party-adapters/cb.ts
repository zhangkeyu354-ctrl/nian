import { CBRoomStore } from "../cb-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { MAX_PLAYERS, MIN_PLAYERS } from "../../../../packages/cabo/src/index.ts";

/** 整场打完后，牌桌上还要逐家亮牌、宣布结果；等这么久再让派对房弹总结算 */
const REVEAL_MS = 4500;
const finishedAt = new WeakMap<object, number>();
const revealed = (room: object, over: boolean) => {
  if (!over) { finishedAt.delete(room); return false; }
  const at = finishedAt.get(room) ?? Date.now();
  finishedAt.set(room, at);
  return Date.now() - at >= REVEAL_MS;
};

/** 卡波接入派对房：按整场总分从低到高排 */
export const caboParty = (store: CBRoomStore) => lobbyParty({
  game: "cb", min: MIN_PLAYERS, max: MAX_PLAYERS, bots: true, store,
  addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }),
  ranking: (room) => (revealed(room, room.state?.phase === "FINISHED") ? room.state!.ranking : null),
});
