import type { PartyAdapter } from "../party.ts";
import { edResult, type EdRooms } from "../ed-rooms.ts";

export function eternalDecksParty(store: EdRooms): PartyAdapter {
  return {
    game: "ed", min: 1, max: 4, bots: true,
    start(members, opts) {
      const count = members.length + opts.addBots;
      if (!members.length || count > 4) throw Error("永恒牌需要 1–4 名玩家");
      const made = store.createParty(members.map(m => m.name), opts.hostIndex ?? 0, opts.addBots), from = (opts.settings as { from?: unknown } | undefined)?.from; if (from) store.inherit(made.code, from); return made;
    },
    /** 再来一局：过了就到下一关，没过就重来这一关 */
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
      const room = store.get(code), end = room && edResult(room); if (!end) return null;
      const n = room.playerCount;
      return { finished: true, ranking: Array.from({ length: n }, (_, i) => i), points: Array.from({ length: n }, () => end.win ? n : 0) };
    },
  };
}
