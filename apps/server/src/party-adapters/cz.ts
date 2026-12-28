import type { CzRoom, CzRoomStore } from "../cz-rooms.ts";
import type { PartyAdapter } from "../party.ts";
import { CZ_MIN, CZ_MAX, isCzTiming } from "../../../../packages/shared/src/cz-protocol.ts";

function claim(room: CzRoom, name: string) {
  const token = room.claim(name, true);
  const playerId = room.idByToken(token);
  if (!playerId) throw Error("猜字房间入座失败");
  return { token, playerId };
}

export const czParty = (store: CzRoomStore): PartyAdapter => ({
  game: "cz", min: CZ_MIN, max: CZ_MAX, bots: false,
  start(members, opts) {
    if (!members.length || members.length > CZ_MAX || (!opts.short && members.length < CZ_MIN) || opts.addBots)
      throw Error("人数不符合游戏要求");
    const room = store.create();
    try {
      // Preserve the Party member order: PartyStore uses this exact order for
      // credential mapping, placements and scores.
      const seats = members.map(member => claim(room, member.name));
      const hostIndex = opts.hostIndex ?? -1;
      // If the Party host is waiting off-table, first seated player hosts this game.
      const host = seats[hostIndex] ?? seats[0];
      room.file.hostId = host.playerId;
      if (opts.deckScope) room.file.deckScope = opts.deckScope;
      if (opts.settings !== undefined) {
        if (!isCzTiming(opts.settings)) throw Error("提示和猜字时间只能选择 60、90、120 或 180 秒。");
        room.lobby(host.token, {type:"SET_TIMING",timing:opts.settings});
      }
      if (!opts.short) room.lobby(host.token, {type: "START"});
      store.save(room);
      return { code: room.code, seats };
    } catch (error) {
      store.remove(room);
      throw error;
    }
  },
  join(code, name) {
    const room = store.rooms.get(code);
    if (!room || room.state || room.file.players.length >= CZ_MAX) return null;
    const seat = claim(room, name);
    store.save(room);
    return seat;
  },
  syncWaitingHost: (code, seat) => store.syncWaitingHost(code, seat),
  prepareWaitingLeave(seat) {
    const room = store.rooms.get(seat.code);
    if (!room || room.state || room.idByToken(seat.token) !== seat.playerId) return;
    const previous = room.file;
    const players = previous.players.filter(p => p.playerId !== seat.playerId);
    const hostId = previous.hostId === seat.playerId ? players[0]?.playerId ?? null : previous.hostId;
    room.file = { ...previous, players, hostId, version: previous.version + 1 };
    try { store.save(room); }
    catch (error) { room.file = previous; throw error; }
    return {
      commit() {
        room.connections.delete(seat.playerId);
        store.onWaitingHostChanged?.(room);
      },
      rollback() { room.file = previous; store.save(room); },
    };
  },
  replaySettings: code => store.rooms.get(code)?.timing,
  result(code) {
    const room = store.rooms.get(code);
    if (room?.state?.phase !== "FINISHED") return null;
    const totals = room.state.totals;
    return { finished: true, ranking: totals.map((_,i)=>i).sort((a,b)=>totals[b]-totals[a]), points: totals };
  }
});
