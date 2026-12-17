import { RRRoomStore } from "../rr-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { rankScores } from "./action.ts";

export const reflexRaceParty = (store: RRRoomStore) => ({
  ...lobbyParty({
    game: "rr", min: 2, max: 6, bots: true, store,
    configure: (room, token, settings) => {
      const target = (settings as { target?: unknown } | undefined)?.target;
      if (typeof target === "number") room.lobby(token, { type: "SET_TARGET", target });
    },
    addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }),
    ranking: room => room.state?.phase === "over" ? rankScores(room.file.players.map(p => room.state?.scores[p.playerId] ?? 0)) : null,
  }),
  replaySettings(previousCode: string) {
    const previous = store.rooms.get(previousCode);
    return previous ? { target: previous.file.target } : undefined;
  },
});
