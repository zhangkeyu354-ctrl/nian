import { TWRoom } from "../tw-rooms.ts";
import type { PartyAdapter } from "../party.ts";
import { actionAdapter, rankScores } from "./action.ts";

export function twinsParty(rooms: Map<string, TWRoom>, directory: string): PartyAdapter {
  const adapter = actionAdapter({
    game: "tw", min: 3, max: 8, bots: true, rooms, directory,
    create: code => TWRoom.create(code, directory),
    action: (room, token, command) => {
      const seat = room.me(token)!;
      room.action(token, (room.file.seq[seat.id] ?? 0) + 1, command as Parameters<TWRoom["action"]>[2]);
    },
    settings: count => ({ type: "SET_SETTINGS", count }),
    ranking: state => {
      const s = state as TWRoom["file"]["state"];
      if (s?.phase !== "FINISHED") return null;
      const totals = s.players.map((_, i) => s.scores.reduce((sum, row) => sum + row[i], 0));
      return rankScores(totals);
    },
  });
  return { ...adapter, result: (code: string) => (Date.now() < (rooms.get(code)?.showUntil ?? 0) ? null : adapter.result(code)) };
}
