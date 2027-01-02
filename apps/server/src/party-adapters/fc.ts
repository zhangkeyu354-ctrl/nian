import type { PartyAdapter } from "../party.ts";
import { fcResult, type FcRooms } from "../fc-rooms.ts";

export function firstContactParty(store: FcRooms): PartyAdapter {
  return {
    game: "fc", min: 2, max: 7, bots: true,
    start(members, opts) {
      const count = members.length + opts.addBots;
      if (!members.length || count < 2 || count > 7) throw Error("第一类接触需要 2–7 名玩家");
      const made = store.createParty(members.map(m => m.name), opts.hostIndex ?? 0, opts.addBots), from = (opts.settings as { from?: unknown } | undefined)?.from; if (from) store.inherit(made.code, from); return made;
    },
    /** 再来一局：选项接着用 */
    replaySettings: code => ({ from: code }),
    join: (code, name) => store.joinParty(code, name),
    syncHostSeat: (code, id) => store.setPartyHost(code, id),
    prepareWaitingLeave(seat) {
      const room = store.get(seat.code);
      if (!room || room.file.state || room.me(seat.token)?.id !== seat.playerId) return;
      const previous = structuredClone(room.file); room.leaveLobby(seat.playerId);
      return { commit() { room.connections.delete(seat.playerId); store.onPartyHostChanged?.(room); }, rollback() { room.file = previous; room.save(); } };
    },
    result(code) {
      const room = store.get(code), end = room && fcResult(room); if (!end) return null;
      const n = room.playerCount;
      return { finished: true, ranking: end.ranking, points: room.file.players.map((_, i) => end.winners.includes(i) ? n : Math.max(0, n - 1 - end.ranking.indexOf(i))) };
    },
  };
}
