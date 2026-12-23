import { LCRoomStore } from "../lc-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { MAX_PLAYERS, MIN_PLAYERS } from "../../../../packages/la-cuenta/src/index.ts";

/** 买单接入派对房。并列第一都算赢，得同样的分 */
export const laCuentaParty = (store: LCRoomStore) => ({
  replaySettings(code: string) {
    const room = store.rooms.get(code);
    return room?.state?.phase === "FINISHED" ? { ...room.file.rules } : undefined;
  },
  ...lobbyParty({
  game: "lc", min: MIN_PLAYERS, max: MAX_PLAYERS, bots: true, store,
  syncWaitingHost: (code, seat) => store.syncWaitingHost(code, seat),
  addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }),
  configure: (room, token, settings) => {
    const raw = settings && typeof settings === "object" ? settings as { short?: unknown; blind?: unknown; ownTurn?: unknown } : {};
    room.lobby(token, { type: "SET_RULES", rules: { short: raw.short === true, blind: raw.blind === true, ownTurn: raw.ownTurn === true } });
  },
  ranking: (room) => (room.state?.phase === "FINISHED" ? room.state.ranking : null),
  points: (room) => room.state!.players.map((p) => {
    const all = room.state!.players;
    return all.length - all.filter((x) => x.money > p.money).length;
  }),
  }),
});
