import { LTRoomStore } from "../lt-rooms.ts";
import { lobbyParty } from "./lobby.ts";
import { ltRanking, MODES, type Mode } from "../../../../packages/liars-tavern/src/index.ts";
/** 骗子酒馆接入派对房：赢家第一，越晚出局名次越高 */
export const liarsTavernParty = (store: LTRoomStore) => lobbyParty({
  game: "lt", min: 2, max: 8, bots: true, store,
  // 派对设置里可带 { mode: "devil" }
  configure: (room, token, settings) => {
    room.file.partyManaged = true;
    const mode = (settings as { mode?: string } | undefined)?.mode;
    if (mode && mode in MODES) room.lobby(token, { type: "SET_MODE", mode: mode as Mode });
  },
  addBot: (room, token) => room.lobby(token, { type: "ADD_BOT" }),
  points: (room) => {
    const points: number[] = [];
    const humanCount = room.file.players.filter(p => !p.bot && room.file.lineup.includes(p.playerId)).length;
    for (const { seat, rank } of ltRanking(room.state!)) {
      const index = room.file.players.findIndex(p => p.playerId === room.file.lineup[seat]);
      if (index >= 0) points[index] = Math.max(0, humanCount - rank + 1);
    }
    return points;
  },
  ranking: (room) => {
    const s = room.state;
    if (s?.phase !== "FINISHED" || s.winner === null) return null;
    // 引擎座位是开局打乱后的顺序，派对房按入座顺序算名次
    const bySeat = [s.winner, ...[...s.outOrder].reverse()];
    return bySeat.map((i) => room.file.players.findIndex((p) => p.playerId === room.file.lineup[i])).filter((i) => i >= 0);
  },
});
