import type { PartyAdapter } from "./party.ts";
import type { FLRoom } from "./fl-rooms.ts";
import type { FVRoom } from "./fv-rooms.ts";
import type { WWRoom } from "./ww-rooms.ts";
import type { DDRoom } from "./dd-rooms.ts";
import type { GMRoom } from "./gm-rooms.ts";
import { forgetSeen } from "./seen.ts";

/** 仅用于已核对过存档、人数和候场条件的五种房间，不默认套用到其他适配器。 */
export function withWaitingLeave<R extends FLRoom | FVRoom | WWRoom | DDRoom | GMRoom>(
  adapter: PartyAdapter, rooms: ReadonlyMap<string, R>, save: (room: R) => void, publish?: (room: R) => void,
): PartyAdapter {
  return {
    ...adapter,
    prepareWaitingLeave(seat) {
      const room = rooms.get(seat.code);
      if (!room || seat.game !== adapter.game) return;
      const before = room.file;
      if (before.game === "splendor" ? before.stage !== "lobby" || ("state" in room && room.state) : before.state) return;
      const draft = structuredClone(before);
      const index = draft.players.findIndex(p => !p.bot && p.token === seat.token &&
        ("playerId" in p ? p.playerId : p.id) === seat.playerId);
      if (index < 0) return;
      draft.players.splice(index, 1);
      if (draft.game === "splendor") {
        if (draft.hostId === seat.playerId) draft.hostId = draft.players.find(p => !p.bot)?.playerId ?? null;
      } else {
        delete draft.seq[seat.playerId];
        if (draft.game !== "flip7" && draft.game !== "flip7v") forgetSeen(draft, seat.playerId);
        if (draft.game === "wits-wagers" && draft.hostId === seat.playerId) draft.hostId = draft.players.find(p => !p.bot)?.id;
        // 原先满座才收缩人数；保留房主主动留出的空位，不低于游戏最少人数。
        const settings = draft.game === "wits-wagers" ? draft.settings : draft;
        if (settings.count === before.players.length) settings.count = Math.max(adapter.min, draft.players.length);
        draft.version++;
      }
      room.file = draft;
      try { save(room); }
      catch (error) { room.file = before; throw error; }
      return {
        commit() {
          room.connections.delete(seat.playerId);
          if ("awaySince" in room) room.awaySince.delete(seat.playerId);
          publish?.(room);
        },
        rollback() { room.file = before; save(room); },
      };
    },
  };
}
