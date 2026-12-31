import type { PartyAdapter } from "../party.ts";
import { ctResult, type CtRooms } from "../ct-rooms.ts";

export function catanParty(store: CtRooms): PartyAdapter {
  return {
    game: "ct", min: 2, max: 6, bots: true,
    start(members, opts) {
      const count = members.length + opts.addBots;
      if (!members.length || count < 2 || count > 6) throw Error("卡坦岛要 2 到 6 个人，可以加电脑");
      const made = store.createParty(members.map(m => m.name), opts.hostIndex ?? 0, opts.addBots), from = (opts.settings as { from?: unknown } | undefined)?.from; if (from) store.inherit(made.code, from); return made;
    },
    /** 再来一局：选项接着用 */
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
      const room = store.get(code), end = room && ctResult(room);
      return end ? { finished: true, ...end } : null;
    },
  };
}
