import type { LdRooms } from "../ld-rooms.ts";
import type { PartyAdapter } from "../party.ts";
import { MAX } from "../../../../packages/landmarks/src/engine.ts";

export function landmarksParty(store: LdRooms): PartyAdapter {
  return {
    game: "ld", min: 2, max: MAX, bots: false,
    start(members, opts) {
      if (opts.addBots || (!opts.short && members.length < 2) || members.length > MAX) throw Error(`神秘导语需要 2–${MAX} 名真人玩家`);
      return store.createParty(members.map(m => m.name), opts.hostIndex ?? 0);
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
      const room = store.get(code), s = room?.file.state; if (!room || s?.phase !== "over" || room.now() < room.showUntil) return null;
      const n = s.teams.length, won = (i: number) => s.winner !== null && s.teams[i] === s.winner, seats = s.teams.map((_, i) => i);
      return { finished: true, ranking: [...seats.filter(won), ...seats.filter(i => !won(i))], points: seats.map(i => won(i) ? n : 0) };
    },
  };
}
