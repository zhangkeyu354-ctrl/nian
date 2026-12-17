import type { PartyAdapter } from "../party.ts";
import { defaultSettings, type DIStore } from "../di-rooms.ts";

export function drawingImpostorParty(store: DIStore): PartyAdapter {
  return {
    game: "di", min: 3, max: 12, bots: false,
    start(members, options) {
      if (members.length < 1 || members.length > 12 || options.addBots) throw Error("画里有鬼需要真人入座");
      const r = store.create({ ...defaultSettings }, true);
      try {
        const slots = members.map(m => r.claim(m.name));
        r.file.hostId = slots[options.hostIndex ?? 0]?.id ?? slots[0]!.id;
        r.save();
        return { code: r.code, seats: slots.map(p => ({ token: p.token, playerId: p.id })) };
      } catch (e) {
        store.rooms.delete(r.code);
        r.remove();
        throw e;
      }
    },
    join(code, name) {
      const r = store.rooms.get(code);
      if (!r || r.file.game) return null;
      const p = r.claim(name);
      store.broadcast(r);
      return { token: p.token, playerId: p.id };
    },
    syncWaitingHost(code, seat) {
      const r = store.rooms.get(code);
      if (!r || r.file.game || r.file.hostId === seat.playerId || !r.file.players.some(p => p.id === seat.playerId)) return;
      r.file.hostId = seat.playerId;
      r.save();
      store.broadcast(r);
    },
    result(code) {
      const r = store.rooms.get(code), m = r?.file.game;
      if (m?.phase !== "RESULT" || !r) return null;
      const points = r.file.players.map(p => m.winner && m.actors[p.id]?.role === m.winner ? 1 : 0);
      return { finished: true, ranking: points.map((_, i) => i).sort((a, b) => points[b]! - points[a]!), points };
    },
  };
}
