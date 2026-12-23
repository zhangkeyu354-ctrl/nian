import { randomInt } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { DCRoom } from "../dc-rooms.ts";
import type { PartyAdapter } from "../party.ts";
import { withWinnerPoints } from "./action.ts";
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function decryptoParty(rooms: Map<string, DCRoom>, directory: string): PartyAdapter {
  return withWinnerPoints({ game: "dc", min: 4, max: 8, bots: false,
    start(members, opts) {
      if (opts.addBots || (!opts.short && members.length < 4) || members.length > 8) throw Error("截码战需要 4–8 人");
      let code: string; do code = Array.from({ length: 4 }, () => CHARS[randomInt(CHARS.length)]).join(""); while (rooms.has(code));
      const room = DCRoom.create(code, directory); rooms.set(code, room);
      try {
        const first = room.claim(members[0].name);
        room.action(first.token, 1, { type: "SET_SETTINGS", count: opts.short ? Math.max(4, members.length) : members.length });
        const seats = [first, ...members.slice(1).map(m => room.claim(m.name))];
        // Team selection remains in the original game lobby, as required.
        room.save(); return { code, seats };
      } catch (e) { rooms.delete(code); rmSync(join(directory, code + ".json"), { force: true }); throw e; }
    },
    join(code, name) { const room = rooms.get(code); if (!room) return null; const seat = room.claim(name); room.save(); return seat; },
    result(code) {
      const room = rooms.get(code), s = room?.file.state;
      return s?.phase === "FINISHED" && Date.now() >= room!.showUntil ? { finished: true, ranking: s.players.map((_, i) => i).sort((a, b) => Number(s.players[b].team === s.winner) - Number(s.players[a].team === s.winner)) } : null;
    },
  }, code => {
    const state = rooms.get(code)?.file.state;
    return state ? state.players.flatMap((p, i) => p.team === state.winner ? [i] : []) : [];
  });
}
