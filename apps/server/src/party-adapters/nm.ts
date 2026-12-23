import { NMRoomStore } from "../nm-rooms.ts";
import { VARIANTS, type Variant } from "../../../../packages/six-nimmt/src/index.ts";
import { lobbyParty } from "./lobby.ts";
import { rankScores } from "./action.ts";
/** 最后一张牌的演出放完、看一眼结果，再让房间弹总结算 */
const LINGER_MS = 3500;
/** 牛头王接入派对房：默认经典 66 分；派对设置里可带 { variant } */
export const sixNimmtParty = (store: NMRoomStore) => lobbyParty({
  game: "nm", min: 2, max: 10, bots: true, store,
  configure: (room, token, settings) => {
    const variant = (settings as { variant?: string } | undefined)?.variant;
    if (variant && variant in VARIANTS) room.lobby(token, { type: "SET_VARIANT", variant: variant as Variant });
  },
  addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }),
  // 牛头越少名次越高；合作模式全队同名次
  ranking: (room) => room.state?.phase !== "FINISHED" || Date.now() < room.showUntil + LINGER_MS ? null
    : room.state.coop ? room.state.players.map((_, i) => i)
    : rankScores(room.state.players.map((p) => -p.total)),
});
