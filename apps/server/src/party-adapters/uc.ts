import type { PartyAdapter } from "../party.ts";
import type { UcRooms } from "../uc-rooms.ts";

export function undercoverParty(store: UcRooms): PartyAdapter {
  return {
    game: "uc", min: 4, max: 12, bots: false,
    start(members, opts) {
      if (!members.length || members.length > 12 || (!opts.short && members.length < 4) || opts.addBots)
        throw Error("谁是卧底需要 4–12 名真人玩家");
      return store.createParty(members.map(m => m.name), opts.hostIndex ?? 0);
    },
    join: (code, name) => store.joinParty(code, name),
    syncHostSeat:(code,id)=>store.setPartyHost(code,id),
    result(code) {
      const room = store.get(code);
      if (!room || room.phase !== "finished") return null;
      const winners = new Set(room.winnerSeats());
      const count = room.playerCount;
      const seats = Array.from({ length: count }, (_, i) => i);
      return {
        finished: true,
        ranking: [...seats.filter(i => winners.has(i)), ...seats.filter(i => !winners.has(i))],
        points: seats.map(i => winners.has(i) ? count : 0),
      };
    },
  };
}
