import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { XBRoom } from "../xb-rooms.ts";
import type { PartyAdapter } from "../party.ts";
import { rankScores } from "./action.ts";
export function xiabaiwangParty(rooms: Map<string, XBRoom>, directory: string): PartyAdapter {
  return { game: "xb", min: 3, max: 10, bots: false,
    start(members, opts) {
      if (opts.addBots || (!opts.short && members.length < 3) || members.length > 10) throw Error("瞎掰王需要 3–10 人");
      let code: string; do code = randomBytes(5).toString("hex").slice(0, 6).toUpperCase(); while (rooms.has(code));
      const room = new XBRoom(code); rooms.set(code, room);
      try {
        const seats = members.map(m => { const token = room.join(m.name); return { token, playerId: room.player(token)!.id }; });
        if (!opts.short) room.command(seats[0].token, { type: "START" });
        mkdirSync(directory, { recursive: true }); const path = join(directory, code + ".json");
        writeFileSync(path + ".tmp", JSON.stringify(room.file), { mode: 0o600 }); renameSync(path + ".tmp", path);
        return { code, seats };
      } catch (e) { rooms.delete(code); rmSync(join(directory, code + ".json"), { force: true }); throw e; }
    },
    join(code, name) { const room = rooms.get(code); if (!room) return null; const token = room.join(name); return { token, playerId: room.player(token)!.id }; },
    result(code) {
      const state = rooms.get(code)?.file.state;
      return state?.phase === "over" ? { finished: true, ranking: rankScores(state.players.map(p => state.scores[p.id])) } : null;
    },
  };
}
