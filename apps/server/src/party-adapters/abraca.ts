import type { PartyAdapter } from "../party.ts";
import type { AbracaRooms } from "../abraca-rooms.ts";

function adapter(store: AbracaRooms, head: Pick<PartyAdapter, "game" | "min" | "max">): PartyAdapter {
  const { rules } = store;
  return {
    ...head, bots: true,
    start(members, opts) {
      const count = members.length + opts.addBots;
      if (!members.length || count > head.max || !opts.short && count < head.min) throw Error(`${rules.title}需要 ${head.min}–${head.max} 名玩家`);
      return store.createParty(members.map(m => m.name), opts.hostIndex ?? 0, opts.addBots, opts.settings);
    },
    join: (code, name) => store.joinParty(code, name),
    syncHostSeat: (code, id) => store.setPartyHost(code, id),
    replaySettings: code => store.get(code)?.file.settings,
    prepareWaitingLeave(seat) {
      const room = store.get(seat.code);
      if (!room || room.file.state || room.me(seat.token)?.id !== seat.playerId) return;
      const previous = structuredClone(room.file), online = room.connections.get(seat.playerId); room.remove(seat.playerId);
      return { commit() { store.onPartyHostChanged?.(room); }, rollback() { room.file = previous; if (online) room.connections.set(seat.playerId, online); room.save(); } };
    },
    result(code) {
      const room = store.get(code); if (!room?.settled) return null;
      const end = rules.ranking(room.file.state)!, n = room.playerCount;
      return { finished: true, ranking: end.order, points: Array.from({ length: n }, (_, i) => end.winners.includes(i) ? n : 0) };
    },
  };
}
export const abracaWhatParty = (store: AbracaRooms) => adapter(store, { game: "ab", min: 2, max: 5 });
export const abracaWhoParty = (store: AbracaRooms) => adapter(store, { game: "aw", min: 3, max: 6 });
