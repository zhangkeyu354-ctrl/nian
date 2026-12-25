import type { PartyAdapter } from "../party.ts";
import { wlRanking, type WlRooms } from "../wl-rooms.ts";

export function woodlandParty(store: WlRooms): PartyAdapter {
  return {
    game: "wl", min: 2, max: 5, bots: true,
    start(members, opts) {
      const count = members.length + opts.addBots;
      if (!members.length || count > 5) throw Error("森森不息需要 2–5 名玩家");
      const made = store.createParty(members.map(m => m.name), opts.hostIndex ?? 0, opts.addBots), from = (opts.settings as { from?: unknown } | undefined)?.from; if (from) store.inherit(made.code, from); return made;
    },
    /** 再来一局：沿用上一局的节奏和扩展 */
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
      const room = store.get(code), end = room && wlRanking(room); if (!end) return null;
      return { finished: true, ranking: end.order, points: end.scores };
    },
  };
}
