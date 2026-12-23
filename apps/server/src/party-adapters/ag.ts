import type { PartyAdapter } from "../party.ts";
import { PARTY_FINAL_MS } from "../../../../packages/agricola/src/show.ts";
import { loadAg, type AgRooms } from "../ag-rooms.ts";

export function agricolaParty(store: AgRooms): PartyAdapter {
  /** 哪桌什么时候打完的：等大家看完算账再弹派对总结算 */
  const shown = new Map<string, number>();
  return {
    game: "ag", min: 1, max: 6, bots: true,
    start(members, opts) {
      const count = members.length + opts.addBots;
      if (!members.length || count > 6) throw Error("农场主需要 1–6 名玩家");
      void loadAg().catch(() => {});
      return store.createParty(members.map(m => m.name), opts.hostIndex ?? 0, opts.addBots);
    },
    join: (code, name) => store.joinParty(code, name),
    syncHostSeat: (code, id) => store.setPartyHost(code, id),
    prepareWaitingLeave(seat) {
      const room = store.get(seat.code);
      if (!room || room.file.state || room.me(seat.token)?.id !== seat.playerId) return;
      const previous = structuredClone(room.file); room.leaveLobby(seat.playerId);
      return { commit() { room.connections.delete(seat.playerId); store.onPartyHostChanged?.(room); }, rollback() { room.file = previous; room.save(); } };
    },
    result(code) {
      const room = store.get(code), end = room?.ranking(); if (!room || !end) { if (room) shown.delete(room.code); return null; }
      const first = shown.get(room.code) ?? Date.now(); shown.set(room.code, first); if (Date.now() - first < PARTY_FINAL_MS) return null;
      const n = room.playerCount;
      return { finished: true, ranking: end.order, points: Array.from({ length: n }, (_, i) => end.winners.includes(i) ? n : 0) };
    },
  };
}
