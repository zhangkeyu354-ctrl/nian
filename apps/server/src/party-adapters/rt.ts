import { leader } from "../../../../packages/rich-town/src/index.ts";
import type { PartyAdapter } from "../party.ts";
import type { RichRoom } from "../rt-rooms.ts";

/** Party allocates the normal human seats but defaults to a short game. */
export function richTownParty(
  rooms: Map<string, RichRoom>,
  create: () => RichRoom,
  discard: (room: RichRoom) => void,
  publish: (room: RichRoom) => void,
  expire: (room: RichRoom, playerId?: string) => void,
): PartyAdapter {
  return {
    game: "rt", min: 2, max: 8, bots: true,
    start(members, opts) {
      if (members.length === 0 || members.length + opts.addBots > 8 || !opts.short && members.length + opts.addBots < 2) {
        throw Error("大富翁支持 2–8 位玩家");
      }
      const room = create();
      try {
        const seats = members.map(member => room.claim(member.name));
        room.addBots(opts.addBots);
        return { code: room.code, seats };
      } catch (e) {
        discard(room);
        throw e;
      }
    },
    join(code, name) {
      const room = rooms.get(code);
      return room && !room.file.state && room.file.players.length < 8 ? room.claim(name) : null;
    },
    syncHostSeat(code, id) {
      const room = rooms.get(code);
      if (room?.syncHost(id)) publish(room);
    },
    prepareWaitingLeave(seat) {
      const room = rooms.get(seat.code);
      if (!room || room.file.state || room.me(seat.token)?.id !== seat.playerId) return;
      return this.preparePartyKick!(seat, false);
    },
    preparePartyKick(seat, awardsRecorded) {
      const room=rooms.get(seat.code);
      if(!room)return {commit:()=>{},rollback:()=>{}};
      const staged=room.preparePartyKick(seat,awardsRecorded);
      return {
        returnToLobby:staged.returnToLobby,
        rollback:staged.rollback,
        commit(){
          if(staged.returnToLobby){expire(room);try{discard(room)}catch{console.warn("大富翁：已封禁的游戏子桌暂不能清理")}}
          else{expire(room,seat.playerId);publish(room)}
        },
      };
    },
    result(code) {
      const state = rooms.get(code)?.file.state;
      if (!state?.over) return null;
      return { finished: true, ranking: leader(state) };
    },
  };
}
