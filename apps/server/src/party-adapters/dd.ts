import { withWaitingLeave } from "../party-waiting-leave.ts";
import { DDRoom } from "../dd-rooms.ts";
import type { PartyAdapter } from "../party.ts";
import { actionAdapter, rankScores } from "./action.ts";

export function doodleDashParty(rooms: Map<string, DDRoom>, directory: string, broadcast?: (room: DDRoom) => void): PartyAdapter {
  return withWaitingLeave(actionAdapter({
    game: "dd", min: 3, max: 7, bots: true, rooms, directory,
    create: code => DDRoom.create(code, directory),
    action: (room, token, command) => {
      const seat = room.me(token)!;
      room.action(token, room.file.version, (room.file.seq[seat.id] ?? 0) + 1, command as Parameters<DDRoom["action"]>[3]);
    },
    settings: count => ({ type: "SET_SETTINGS", count }),
    ranking: state => {
      const s = state as DDRoom["file"]["state"];
      return s?.phase === "FINISHED" ? rankScores(s.scores) : null;
    },
  }), rooms, room => room.save(), broadcast);
}
