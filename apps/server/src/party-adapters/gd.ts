import type { PartyAdapter } from "../party.ts";
import { gdResult, type GdRooms } from "../gd-rooms.ts";

export function guandanParty(store: GdRooms): PartyAdapter {
  return {
    game: "gd", min: 4, max: 6, bots: true,
    start(members, opts) {
      const count = members.length + opts.addBots;
      if (!members.length || members.length > 6) throw Error("掼蛋是 4 个人或 6 个人玩的");
      // 五个人时补一个电脑，打六人局
      const made = store.createParty(members.map(m => m.name), opts.hostIndex ?? 0, (count > 4 ? 6 : 4) - members.length), from = (opts.settings as { from?: unknown } | undefined)?.from; if (from) store.inherit(made.code, from); return made;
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
      const room = store.get(code), end = room && gdResult(room);
      return end ? { finished: true, ...end } : null;
    },
  };
}
