import { randomBytes } from "node:crypto";
import type { PartyAdapter } from "../party.ts";
import type { WTRoomStore } from "../wt-rooms.ts";

/** 女巫镇接入派对房：4–12 人，没有人机。派对里开房统一开 12 人容量，房主在游戏里人够了点开始。 */
export function witchTownParty(store: WTRoomStore): PartyAdapter {
  const ready = (code: string, token: string) => {
    const version = (store.snapshot(code, token) as { version: number }).version;
    store.action(code, token, { requestId: randomBytes(9).toString("base64url"), version, action: { type: "READY", ready: true } });
  };
  return {
    game: "wt", min: 4, max: 12, bots: false,
    start(members, opts) {
      if (opts.addBots) throw Error("女巫镇没有人机");
      if (!members.length || members.length > 12 || (!opts.short && members.length < 4)) throw Error("女巫镇需要 4–12 人");
      const code = store.create(12);
      const seats = members.map((m) => store.claim(code, m.name.slice(0, 24)));
      for (const seat of seats) ready(code, seat.token);
      if (!opts.short) {
        const version = (store.snapshot(code, seats[0].token) as { version: number }).version;
        store.action(code, seats[0].token, { requestId: randomBytes(9).toString("base64url"), version, action: { type: "START" } });
      }
      return { code, seats };
    },
    join(code, name) {
      if (!store.hasRoom(code)) return null;
      try { const seat = store.claim(code, name.slice(0, 24)); ready(code, seat.token); return seat; } catch { return null; }
    },
    result(code) {
      const r = store.outcome(code);
      if (!r) return null;
      const won = (id: string) => r.winners.includes(id);
      const order = r.players.map((_, i) => i).sort((a, b) => Number(won(r.players[b])) - Number(won(r.players[a])));
      return { finished: true, ranking: order, points: r.players.map((id) => (won(id) ? r.players.length : 0)) };
    },
  };
}
