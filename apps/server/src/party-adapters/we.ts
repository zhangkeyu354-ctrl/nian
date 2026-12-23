import type { PartyAdapter } from "../party.ts";
import type { WeRooms } from "../we-rooms.ts";

/** 普通房最多 20 人；派对房的座位数跟着人数最多的游戏走，这里不把它再撑大 */
const MAX = 16;
export function werewordsParty(store: WeRooms): PartyAdapter {
  return {
    game: "we", min: 2, max: MAX, bots: false,
    start(members, opts) {
      if (!members.length || members.length > MAX || (!opts.short && members.length < 2) || opts.addBots)
        throw Error(`狼人真言需要 2–${MAX} 名真人玩家`);
      return store.createParty(members.map(m => m.name), opts.hostIndex ?? 0);
    },
    join: (code, name) => (store.get(code)?.playerCount ?? MAX) < MAX ? store.joinParty(code, name) : null,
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
