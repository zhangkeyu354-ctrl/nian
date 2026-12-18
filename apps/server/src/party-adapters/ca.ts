import { CA_LIMITS } from "../../../../packages/shared/src/ca-protocol.ts";
import type { CaConfig } from "../../../../packages/shared/src/ca/engine.ts";
import type { CaStore } from "../ca-rooms.ts";
import type { PartyAdapter } from "../party.ts";

export function caParty(store: CaStore): PartyAdapter {
  // The settings for a replay can only originate from this adapter, never from a client.
  const replays = new WeakMap<object, { config: CaConfig; bots: number }>();
  const roomFor = (code: string) => {
    const r = store.rooms.get(code);
    return r?.file.party ? r : undefined;
  };
  return {
    game: "ca", ...CA_LIMITS, bots: true,
    start(members, opts) {
      const proof = opts.settings && typeof opts.settings === "object" ? opts.settings : null;
      const prior = proof ? replays.get(proof) : undefined;
      const bots = prior ? Math.min(CA_LIMITS.max - members.length, Math.max(opts.addBots, prior.bots)) : opts.addBots;
      const { room, seats } = store.create(true, members.map(m => m.name), bots, opts.hostIndex,
        prior?.config ?? { mode: "standard" }, !!prior);
      if (proof) replays.delete(proof);
      return { code: room.code, seats };
    },
    replaySettings(code) {
      const r = roomFor(code);
      if (r?.phase !== "finished") return;
      const proof = Object.freeze({});
      replays.set(proof, { config: r.file.config, bots: r.file.players.filter(s => s.bot).length });
      return proof;
    },
    join(code, name) {
      const r = roomFor(code);
      if (!r || r.phase !== "waiting" || r.file.replayOnly || r.file.players.filter(s => !s.bot).length >= CA_LIMITS.max) return null;
      const seat = r.claim(name, true);
      store.broadcast(r); return seat;
    },
    syncWaitingHost(code, seat) {
      const r = roomFor(code);
      if (r?.syncPartyHost(seat)) store.broadcast(r);
    },
    prepareWaitingLeave(seat) {
      const r = roomFor(seat.code);
      if (!r || seat.game !== "ca" || r.phase !== "waiting" || r.me(seat.token)?.id !== seat.playerId) return;
      if (r.file.players.filter(p => !p.bot).length === 1)
        return { returnToLobby: true, commit() { store.drop(r); }, rollback() {} };
      return r.prepareWaitingLeave(seat, () => store.broadcast(r));
    },
    preparePartyKick(seat, settled) {
      const r = roomFor(seat.code);
      if (!r) return { commit() {}, rollback() {} };
      if (seat.game !== "ca" || r.me(seat.token)?.id !== seat.playerId) throw Error("子桌座位已变更");
      if (r.phase === "finished" && settled) return { returnToLobby: true, commit() { store.drop(r); }, rollback() {} };
      if (r.phase !== "waiting") throw Error("对局进行中，暂不能移除已入座玩家");
      const change = this.prepareWaitingLeave!(seat);
      if (!change) throw Error("候场座位已变化");
      return change;
    },
    result(code) { return roomFor(code)?.partyResult() ?? null; },
  };
}
