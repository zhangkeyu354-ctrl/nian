import { rmSync } from "node:fs";
import { join } from "node:path";
import { RoomStore } from "../rooms.ts";
import type { PartyAdapter } from "../party.ts";
import { withWinnerPoints } from "./action.ts";
export function dbdParty(store: RoomStore, directory: string): PartyAdapter {
  return withWinnerPoints({ game: "dbd", min: 3, max: 5, bots: true,
    start(members, opts) {
      const count = members.length;
      if (!opts.short && !(count >= 3 && count <= 5 && opts.addBots === 0) && !(count === 1 && opts.addBots === 4)) throw Error("黎明杀机需 3–5 名玩家，或 1 人加 4 名人机练习");
      const room = store.create({ playerCount: count === 1 && opts.addBots === 4 ? 5 : Math.min(5, Math.max(3, count)) as 3 | 4 | 5 }, false);
      try {
        const seats = members.map(m => { const token = room.claim(undefined, m.name); return { token, playerId: room.idByToken(token)! }; });
        // The game's own lobby is the killer/side selection stage. Each player
        // chooses there; the original START or START_PRACTICE action follows it.
        store.save(room); return { code: room.code, seats };
      } catch (e) { store.rooms.delete(room.code); rmSync(join(directory, room.code + ".json"), { force: true }); throw e; }
    },
    join(code, name) { const room = store.rooms.get(code); if (!room) return null; const token = room.claim(undefined, name); store.save(room); return { token, playerId: room.idByToken(token)! }; },
    result(code) {
      const room = store.rooms.get(code), winner = room?.state?.winner;
      if (!room || !winner) return null;
      return { finished: true, ranking: room.file.seats.map((_, i) => i).sort((a, b) => Number(room.file.seats[b].side === winner) - Number(room.file.seats[a].side === winner)) };
    },
  }, code => {
    const room = store.rooms.get(code), winner = room?.state?.winner;
    return room && winner ? room.file.seats.flatMap((s, i) => s.side === winner ? [i] : []) : [];
  });
}
