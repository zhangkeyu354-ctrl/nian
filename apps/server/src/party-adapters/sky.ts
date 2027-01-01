import type { PartyAdapter } from "../party.ts";
import { skyResult, type SkyRooms } from "../sky-rooms.ts";

export function skyTeamParty(store: SkyRooms): PartyAdapter {
  return {
    game: "sky", min: 2, max: 2, bots: true,
    start(members, opts) {
      const count = members.length + opts.addBots;
      if (!members.length || count !== 2) throw Error("天合小队要两个人，也可以加一个电脑");
      const made = store.createParty(members.map(m => m.name), opts.hostIndex ?? 0, opts.addBots), from = (opts.settings as { from?: unknown } | undefined)?.from; if (from) store.inherit(made.code, from); return made;
    },
    /** 再来一局：飞成了就换下一条航线，没飞成就重来这一条 */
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
      const room = store.get(code), end = room && skyResult(room); if (!end) return null;
      const n = room.playerCount;
      return { finished: true, ranking: Array.from({ length: n }, (_, i) => i), points: Array.from({ length: n }, () => end.win ? n : 0) };
    },
  };
}
