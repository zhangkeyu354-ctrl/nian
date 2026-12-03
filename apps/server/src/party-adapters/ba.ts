import { randomInt, randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { BARoom } from "../ba-rooms.ts";
import type { PartyAdapter } from "../party.ts";
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function blackAParty(rooms: Map<string, BARoom>, directory: string): PartyAdapter {
  return { game: "ba", min: 4, max: 4, bots: true,
    start(members, opts) {
      if (!members.length || members.length + opts.addBots > 4 || (!opts.short && members.length + opts.addBots !== 4)) throw Error("双黑A五十K需要 4 个座位");
      let code: string; do code = Array.from({ length: 4 }, () => CHARS[randomInt(CHARS.length)]).join(""); while (rooms.has(code));
      const room = BARoom.create(code, directory); rooms.set(code, room);
      try {
        const seats = members.map(m => room.claim(m.name));
        for (let i = 0; i < opts.addBots; i++) room.addBot(seats[0].token);
        for (const seat of seats) room.ready(seat.token, true, randomUUID());
        room.save(); return { code, seats: seats.map(({ token, playerId }) => ({ token, playerId })) };
      } catch (e) { rooms.delete(code); rmSync(join(directory, code + ".json"), { force: true }); throw e; }
    },
    join(code, name) { const room = rooms.get(code); if (!room) return null; const s = room.claim(name); room.ready(s.token, true, randomUUID()); room.save(); return { token: s.token, playerId: s.playerId }; },
    result(code) {
      const file = rooms.get(code)?.file;
      if (file?.phase !== "RESULT" || !file.round?.result) return null;
      const winners = new Set(file.round.result.winnerIds);
      return { finished: true, ranking: file.players.map((_, i) => i).sort((a, b) => Number(winners.has(b)) - Number(winners.has(a))), points: file.players.map((_, i) => winners.has(i) ? file.players.length : 0) };
    },
  };
}
