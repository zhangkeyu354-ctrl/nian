import { RRRoomStore } from "../rr-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { rankScores } from "./action.ts";

export const reflexRaceParty = (store: RRRoomStore) => {
  const lobby = lobbyParty({
    game: "rr", min: 2, max: 6, bots: true, store,
    configure: (room, token, settings) => {
      const target = (settings as { target?: unknown } | undefined)?.target;
      if (typeof target === "number") room.lobby(token, { type: "SET_TARGET", target });
    },
    addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }),
    ranking: room => room.state?.phase === "over" ? rankScores(room.file.players.map(p => room.state?.scores[p.playerId] ?? 0)) : null,
  });
  return {
    ...lobby,
    join(code: string, name: string) {
      // A late guest can take an empty seat until the table starts; after that the
      // round already has a fixed lineup. Returning players use their old seat.
      if (store.rooms.get(code)?.file.stage !== "lobby") return null;
      return lobby.join?.(code, name) ?? null;
    },
    replaySettings(previousCode: string) {
      const previous = store.rooms.get(previousCode);
      return previous ? { target: previous.file.target } : undefined;
    },
  };
};
