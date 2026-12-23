import { CrimeSceneRoomStore } from "../cs-rooms.ts";
import { ACCUSE_MS, FINAL_MS } from "../../../../packages/crime-scene/src/show.ts";
import type { PartyAdapter } from "../party.ts";
export function crimeSceneParty(store: CrimeSceneRoomStore): PartyAdapter {
  return { game: "cs", min: 4, max: 12, bots: false,
    start(members, opts) {
      if (opts.addBots || (!opts.short && members.length < 4) || members.length > 12) throw Error("犯罪现场需要 4–12 人");
      const room = store.create();
      try {
        const seats = members.map(m => { const token = room.claim(m.name); return { token, playerId: room.file.players.find(p => p.token === token)!.id }; });
        if (!opts.short) room.start(seats[0].token, Date.now()); store.save(room);
        return { code: room.file.code, seats };
      } catch (e) { store.rooms.delete(room.file.code); throw e; }
    },
    join(code, name) { const room = store.rooms.get(code); if (!room) return null; const token = room.claim(name); store.save(room); return { token, playerId: room.file.players.find(p => p.token === token)!.id }; },
    result(code) {
      const state = store.rooms.get(code)?.file.state;
      // 等指认和结案的演出放完，再让派对房弹总结算
      const last = state?.log.at(-1);
      if (state?.phase !== "result" || (last && Date.now() < last.at + FINAL_MS + (last.guess ? ACCUSE_MS : 0))) return null;
      const won = (seat: number) => (state.winner === "evil") === ["killer", "accomplice"].includes(state.roles[seat]);
      return { finished: true, ranking: state.roles.map((_, i) => i).sort((a, b) => Number(won(b)) - Number(won(a))), points: state.roles.map((_, i) => won(i) ? state.roles.length : 0) };
    },
  };
}
