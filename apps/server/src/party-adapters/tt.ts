import type { PartyAdapter } from "../party.ts";
import { ttScore, type TtRooms } from "../tt-rooms.ts";

export function takeTimeParty(store: TtRooms): PartyAdapter {
  return {
    game: "tt", min: 2, max: 4, bots: true,
    start(members, opts) {
      const count = members.length + opts.addBots;
      if (!members.length || count > 4) throw Error("时序谜局需要 2–4 名玩家");
      const made = store.createParty(members.map(m => m.name), opts.hostIndex ?? 0, opts.addBots), from = (opts.settings as { from?: unknown } | undefined)?.from; if (from) store.inherit(made.code, from); return made;
    },
    /** 再来一局：接着上一桌的进度，过了就去下一关，没过就再试 */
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
      const room = store.get(code), score = room && ttScore(room); if (!room || score == null) return null;
      const seats = room.file.players.map((_, i) => i); return { finished: true, ranking: seats, points: seats.map(() => score) };
    },
  };
}
