import { randomInt } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { SCRoom } from "../sc-rooms.ts";
import type { PartyAdapter } from "../party.ts";
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function soCloverParty(
  rooms: Map<string, SCRoom>,
  directory: string,
): PartyAdapter {
  return {
    game: "sc",
    min: 3,
    max: 6,
    bots: false,
    start(members, opts) {
      if (
        opts.addBots ||
        (!opts.short && members.length < 3) ||
        members.length > 6
      )
        throw Error("幸运四叶草需要 3–6 人");
      let code: string;
      do
        code = Array.from(
          { length: 4 },
          () => CHARS[randomInt(CHARS.length)],
        ).join("");
      while (rooms.has(code));
      const room = SCRoom.create(code, directory);
      rooms.set(code, room);
      try {
        const first = room.claim(members[0].name);
        room.action(first.token, 1, {
          type: "SET_SETTINGS",
          count: opts.short ? Math.max(3, members.length) : members.length,
        });
        const seats = [
          first,
          ...members.slice(1).map((m) => room.claim(m.name)),
        ];
        room.save();
        return { code, seats };
      } catch (e) {
        rooms.delete(code);
        rmSync(join(directory, code + ".json"), { force: true });
        throw e;
      }
    },
    join(code, name) {
      const room = rooms.get(code);
      if (!room) return null;
      const seat = room.claim(name);
      room.save();
      return seat;
    },
    result(code) {
      const s = rooms.get(code)?.file.state;
      return s?.phase === "FINISHED"
        ? { finished: true, ranking: s.players.map((_, i) => i) }
        : null;
    },
  };
}
