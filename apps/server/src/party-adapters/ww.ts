import { withWaitingLeave } from "../party-waiting-leave.ts";
import { WWRoom } from "../ww-rooms.ts";
import { sequencedParty } from "./sequenced.ts";
import { rankScores } from "./action.ts";
export const witsWagersParty = (rooms: Map<string, WWRoom>, directory: string, broadcast?: (room: WWRoom) => void) => withWaitingLeave(sequencedParty({
  game: "ww", min: 3, max: 7, bots: true, rooms, directory, create: code => WWRoom.create(code, directory),
  ranking: state => state?.phase === "FINISHED" ? rankScores(state.chips) : null,
}), rooms, room => room.save(), broadcast);
