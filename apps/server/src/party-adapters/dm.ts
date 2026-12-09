import { randomInt } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { DMRoom } from "../dm-rooms.ts";
import { isKiller } from "../../../../packages/dying-message/src/index.ts";
import type { PartyAdapter } from "../party.ts";

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function dyingMessageParty(rooms: Map<string, DMRoom>, directory: string): PartyAdapter {
  return { game: "dm", min: 4, max: 10, bots: false,
    start(members, opts) {
      if (opts.addBots || (!opts.short && members.length < 4) || members.length > 10) throw Error("请留遗言需要 4–10 人");
      let code: string; do code = Array.from({ length: 4 }, () => CHARS[randomInt(CHARS.length)]).join(""); while (rooms.has(code));
      const room = DMRoom.create(code, directory); rooms.set(code, room);
      try {
        const first = room.claim(members[0].name);
        room.action(first.token, room.file.version, { type: "SET_COUNT", count: opts.short ? Math.max(4, members.length) : members.length });
        const seats = [first, ...members.slice(1).map(m => room.claim(m.name))];
        for (const seat of seats) room.action(seat.token, room.file.version, { type: "READY" });
        if (!opts.short) room.action(first.token, room.file.version, { type: "START" }); room.save();
        return { code, seats };
      } catch (e) { rooms.delete(code); rmSync(join(directory, code + ".json"), { force: true }); throw e; }
    },
    join(code, name) { const room = rooms.get(code); if (!room) return null; const seat = room.claim(name); room.action(seat.token, room.file.version, { type: "READY" }); room.save(); return seat; },
    result(code) {
      const s = rooms.get(code)?.file.state; if (s?.phase !== "GAME_OVER") return null;
      const won = (seat: number) => (s.winner === "GUILTY") === isKiller(s.players[seat]);
      return { finished: true, ranking: s.players.map((_, i) => i).sort((a, b) => Number(won(b)) - Number(won(a))), points: s.players.map((_, i) => won(i) ? s.players.length : 0) };
    },
  };
}
