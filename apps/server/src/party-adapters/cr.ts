import type { PartyAdapter } from "../party.ts";
import type { CrRooms } from "../cr-rooms.ts";

export function coffeeParty(store: CrRooms): PartyAdapter {
  return {
    game: "cr", min: 2, max: 4, bots: true,
    start(members, opts) {
      if (!members.length || (!opts.short && members.length + opts.addBots < 2) || members.length + opts.addBots > 4)
        throw Error("胡闹咖啡厅需要 2–4 名玩家");
      return store.createParty(members.map(m => m.name), opts.hostIndex ?? 0, opts.addBots);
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
