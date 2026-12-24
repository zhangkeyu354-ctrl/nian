import type { PartyAdapter } from "../party.ts";
import { gcRanking, type GcRooms } from "../gc-rooms.ts";

export function goodCopParty(store: GcRooms): PartyAdapter {
  return {
    game: "gc", min: 4, max: 8, bots: true,
    start(members, opts) {
      const count = members.length + opts.addBots;
      if (!members.length || count > 8) throw Error("无间风云需要 4–8 名玩家");
      const made = store.createParty(members.map(m => m.name), opts.hostIndex ?? 0, opts.addBots), from = (opts.settings as { from?: unknown } | undefined)?.from; if (from) store.inherit(made.code, from); return made;
    },
    /** 再来一局：沿用上一局的玩法；晋升模式里攒的勋章和晋升牌也带过来 */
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
      const room = store.get(code), end = room && gcRanking(room); if (!end) return null;
      const n = room.playerCount;
      return { finished: true, ranking: end.order, points: Array.from({ length: n }, (_, i) => end.winners.includes(i) ? n : 0) };
    },
  };
}
