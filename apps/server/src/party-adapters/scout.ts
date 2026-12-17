import { partyPoints } from "../../../../packages/scout/src/index.ts";
import type { PartyAdapter } from "../party.ts";
import type { ScoutRoom } from "../scout-rooms.ts";

/** Party allocates the normal human seats but always plays a full match. */
export function scoutParty(
  rooms: Map<string, ScoutRoom>,
  create: () => ScoutRoom,
  discard: (room: ScoutRoom) => void,
  publish: (room: ScoutRoom) => void,
  expire: (room: ScoutRoom, playerId?: string) => void,
): PartyAdapter {
  return {
    game: "scout", min: 2, max: 5, bots: true,
    start(members, opts) {
      if (members.length === 0 || members.length + opts.addBots > 5 || !opts.short && members.length + opts.addBots < 2) {
        throw Error("马戏星探支持 2–5 位玩家");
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
      return room && !room.file.state && room.file.players.length < 5 ? room.claim(name) : null;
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
          if(staged.returnToLobby){expire(room);try{discard(room)}catch{console.warn("马戏星探：已封禁的派对子房暂不能清理")}}
          else{expire(room,seat.playerId);publish(room)}
        },
      };
    },
    result(code) {
      const match = rooms.get(code)?.file.state;
      if (match?.phase !== "over") return null;
      return {
        finished: true,
        ranking: match.points.map((_, i) => i).sort((a, b) => match.points[b]! - match.points[a]!),
        points: partyPoints(match.points),
      };
    },
  };
}
