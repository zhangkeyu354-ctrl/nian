import { fanRevision, isFanMode } from "../../../../packages/splendor-pokemon/src/index.ts";
import type { PartyAdapter } from "../party.ts";
import { PKM_LIMITS, type PkmStore } from "../pkm-rooms.ts";

export function pkmParty(store: PkmStore): PartyAdapter {
  return {
    game: "pkm", ...PKM_LIMITS, bots: true,
    start(members, opts) {
      // 派对先入子桌候场；先手只能由在座房主按玩家实际情况确认。
      const previous=(opts.settings as {fanMode?:unknown}|undefined)?.fanMode;
      const fan=fanRevision()&&isFanMode(previous)?previous:undefined;
      const { room, seats } = store.create(true, members.map(m => m.name), opts.hostIndex, opts.addBots, fan);
      return { code: room.code, seats };
    },
    replaySettings(code) {
      const room=store.rooms.get(code);
      return room?.file.party&&room.phase==="finished"&&room.file.fanMode&&fanRevision()?{fanMode:{...room.file.fanMode}}:undefined;
    },
    join(code, name) {
      const room = store.rooms.get(code);
      if (!room?.file.party || room.phase !== "waiting" || room.file.players.length >= room.file.count) return null;
      const seat = room.claim(name, true);
      store.broadcast(room);
      return seat;
    },
    syncWaitingHost(code, seat) {
      const room = store.rooms.get(code);
      if (room?.syncWaitingHost(seat)) store.broadcast(room);
    },
    prepareWaitingLeave(seat) {
      const room = store.rooms.get(seat.code);
      return room?.prepareWaitingLeave(seat, () => store.broadcast(room));
    },
    preparePartyKick(seat, settled) {
      const room = store.rooms.get(seat.code);
      if (room?.phase === "finished" && settled) return { commit() {}, rollback() {} };
      if (!room || room.phase !== "waiting") throw Error("对局已开始，结算前不能移走宝可梦子桌座位");
      const transaction = room.prepareWaitingLeave(seat, () => store.broadcast(room));
      if (!transaction) throw Error("候场座位已变化，请刷新");
      return transaction;
    },
    result(code) { return store.rooms.get(code)?.partyResult() ?? null; },
  };
}
