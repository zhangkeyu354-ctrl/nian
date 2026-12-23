import type { PartyAdapter } from "../party.ts";
import { ghRanking, type GhRooms } from "../gh-rooms.ts";

export function grandHotelParty(store: GhRooms): PartyAdapter {
  return {
    game: "gh", min: 2, max: 4, bots: true,
    start(members, opts) {
      const count = members.length + opts.addBots;
      if (!members.length || !opts.short && count < 2 || count > 4) throw Error("奥地利大饭店需要 2–4 名玩家");
      return store.createParty(members.map(m => m.name), opts.hostIndex ?? 0, opts.addBots);
    },
    join: (code, name) => store.joinParty(code, name),
    syncHostSeat: (code, id) => store.setPartyHost(code, id),
    prepareWaitingLeave(seat) {
      const room = store.get(seat.code);
      if (!room || room.file.state || room.me(seat.token)?.id !== seat.playerId) return;
      const previous = structuredClone(room.file); room.leaveLobby(seat.playerId);
      return { commit() { room.connections.delete(seat.playerId); store.onPartyHostChanged?.(room); }, rollback() { room.file = previous; room.save(); } };
    },
    result(code) {
      const room = store.get(code), end = room && ghRanking(room); if (!end) return null;
      const n = room.playerCount;
      return { finished: true, ranking: end.order, points: Array.from({ length: n }, (_, i) => end.winners.includes(i) ? n : 0) };
    },
  };
}
