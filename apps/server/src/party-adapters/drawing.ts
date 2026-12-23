import { randomBytes, randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { DrawingRoom } from "../drawing-rooms.ts";
import type { PartyAdapter } from "../party.ts";
export function drawingParty(mode: "tp" | "fa", rooms: Map<string, DrawingRoom>, directory: string): PartyAdapter {
  return { game: mode, min: 3, max: 10, bots: false,
    start(members, opts) {
      if (opts.addBots || (!opts.short && members.length < 3) || members.length > 10) throw Error("绘画派对需要 3–10 人");
      let code: string; do code = randomBytes(4).toString("hex").slice(0, 6).toUpperCase().replaceAll("0", "Z").replaceAll("1", "Y"); while (rooms.has(code));
      const room = DrawingRoom.create(directory, mode, opts.short ? Math.max(3, members.length) : members.length, code); rooms.set(code, room);
      try {
        const seats = members.map(m => { const p = room.claim(m.name); return { token: p.token, playerId: p.id }; });
        const act = (token: string, type: "READY" | "START") => room.apply(room.player(token)!, { op: randomUUID(), scope: "lobby", action: { type } });
        seats.forEach(s => act(s.token, "READY")); if (!opts.short) act(seats[0].token, "START"); room.save();
        return { code, seats };
      } catch (e) { rooms.delete(code); rmSync(join(directory, code + ".json"), { force: true }); rmSync(join(directory, code + ".json.ink"), { force: true }); throw e; }
    },
    join(code, name) { const room = rooms.get(code); if (!room) return null; const p = room.claim(name); room.apply(room.player(p.token)!, { op: randomUUID(), scope: "lobby", action: { type: "READY" } }); room.save(); return { token: p.token, playerId: p.id }; },
    result(code) {
      const room = rooms.get(code), game = room?.file.game;
      if (Date.now() < (room?.showUntil ?? 0)) return null; // 等传情画意的结算演完
      if (game?.phase !== "RESULT") return null;
      const order = game.players.map((_, i) => i);
      if (mode === "fa") order.sort((a, b) => Number((game.winner === "fake") === (game.players[b].id === game.fakeId)) - Number((game.winner === "fake") === (game.players[a].id === game.fakeId)));
      return { finished: true, ranking: order };
    },
  };
}
