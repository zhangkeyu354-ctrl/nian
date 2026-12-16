import { partyPoints } from "../../../../packages/scout/src/index.ts";
import type { PartyAdapter } from "../party.ts";
import type { ScoutRoom } from "../scout-rooms.ts";

/** Party allocates the normal human seats but always plays a full match. */
export function scoutParty(
  rooms: Map<string, ScoutRoom>,
  create: () => ScoutRoom,
  discard: (room: ScoutRoom) => void,
  publish: (room: ScoutRoom) => void,
): PartyAdapter {
  return {
    game: "scout", min: 2, max: 5, bots: false,
    start(members, opts) {
      if (opts.addBots || members.length === 0 || members.length > 5 || !opts.short && members.length < 2) {
        throw Error("马戏星探支持 2–5 位真人");
      }
      const room = create();
      try {
        return { code: room.code, seats: members.map(member => room.claim(member.name)) };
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
