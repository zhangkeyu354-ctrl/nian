import { randomInt } from "node:crypto";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { ArthurSettings } from "../../../../packages/shared/src/arthur/protocol.ts";
import { avalonRules, questRules } from "../arthur-engines.ts";
import { ArthurRoom, type ArthurRules } from "../arthur-rooms.ts";
import type { PartyAdapter } from "../party.ts";
import type { PartyGameSeat } from "../reclaim.ts";

type Store<S extends { phase: string }> = {
  rooms: Map<string, ArthurRoom<S>>;
  broadcast(room: ArthurRoom<S>): void;
  createPartyRoom?(): ArthurRoom<S>;
};
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function adapter<S extends { phase: string }>(
  store: Store<S>,
  directory: string,
  rules: ArthurRules<S>,
): PartyAdapter {
  const replays = new WeakMap<object, ArthurSettings>();
  function find(code: string) {
    const r = store.rooms.get(code);
    return r && r.file.party && r.rules.mode === rules.mode ? r : undefined;
  }
  function drop(r: ArthurRoom<S>) {
    // Detach from the actual store before invalidating the old seat tokens.
    store.rooms.delete(r.code);
    r.file.players = [];
    r.file.hostId = null;
    r.file.seq = {};
    r.connections.clear();
    rmSync(join(directory, r.code + ".json"), { force: true });
    store.broadcast(r);
  }
  function allocate() {
    if (store.createPartyRoom) return store.createPartyRoom();
    if (store.rooms.size >= 200) throw Error("房间数量已满");
    let code: string;
    do {
      code = Array.from(
        { length: 4 },
        () => alphabet[randomInt(alphabet.length)],
      ).join("");
    } while (
      store.rooms.has(code) ||
      existsSync(join(directory, code + ".json"))
    );
    return ArthurRoom.create(code, directory, rules);
  }
  function waitingChange(r: ArthurRoom<S>, seat: PartyGameSeat) {
    if (r.file.players.length === 1)
      return {
        returnToLobby: true,
        commit() {
          drop(r);
        },
        rollback() {},
      };
    // Stage the child change before parent persistence. Never renumber live ballot seats.
    const before = r.file;
    r.file = structuredClone(before);
    try {
      r.file.players = r.file.players.filter((p) => p.id !== seat.playerId);
      delete r.file.seq[seat.playerId];
      if (r.file.hostId === seat.playerId)
        r.file.hostId = r.file.players[0]?.id ?? null;
      r.file.epoch = ++r.file.version;
      r.save();
    } catch (e) {
      r.file = before;
      throw e;
    }
    return {
      commit() {
        r.connections.delete(seat.playerId);
        store.broadcast(r);
      },
      rollback() {
        r.file = before;
        r.save();
      },
    };
  }
  function validSeat(r: ArthurRoom<S>, seat: PartyGameSeat) {
    if (seat.game !== rules.mode || r.me(seat.token)?.id !== seat.playerId)
      throw Error("子桌座位已变更");
  }
  return {
    game: rules.mode,
    min: rules.min,
    max: 10,
    bots: false,
    start(members, opts) {
      if (
        !members.length ||
        members.length > 10 ||
        opts.addBots ||
        (!opts.short && members.length < rules.min)
      )
        throw Error("人数不符；身份推理不使用人机");
      const proof =
        opts.settings && typeof opts.settings === "object"
          ? opts.settings
          : undefined;
      const previous = proof && replays.get(proof);
      // Rule switches live on the child waiting screen. A replay accepts only the server's prior settings.
      const count = Math.max(previous?.count ?? rules.min, members.length);
      const r = allocate();
      try {
        r.file.party = true;
        r.file.settings = { ...previous, count };
        const seats = members.map((m) => r.claim(m.name));
        const index = opts.hostIndex ?? 0;
        // If the parent host is spectating, this full child table still needs a local host.
        r.file.hostId = seats[index]?.playerId ?? seats[0].playerId;
        r.save();
        store.rooms.set(r.code, r);
        if (proof) replays.delete(proof);
        return { code: r.code, seats };
      } catch (e) {
        store.rooms.delete(r.code);
        rmSync(join(directory, r.code + ".json"), { force: true });
        throw e;
      }
    },
    replaySettings(code) {
      const r = find(code);
      if (r?.file.state?.phase !== "finished") return;
      const proof = Object.freeze({});
      replays.set(proof, structuredClone(r.file.settings));
      return proof;
    },
    join(code, name) {
      const r = find(code);
      if (!r || r.file.state || r.file.players.length >= r.file.settings.count)
        return null;
      const seat = r.claim(name);
      store.broadcast(r);
      return seat;
    },
    syncHostSeat(code, id) {
      const r = find(code);
      if (
        !r ||
        !id ||
        r.file.hostId === id ||
        !r.file.players.some((p) => p.id === id)
      )
        return;
      const before = r.file;
      r.file = structuredClone(before);
      try {
        r.file.hostId = id;
        r.file.version++;
        r.save();
      } catch (e) {
        r.file = before;
        throw e;
      }
      store.broadcast(r);
    },
    prepareWaitingLeave(seat) {
      const r = find(seat.code);
      if (!r) return;
      validSeat(r, seat);
      if (r.file.state && r.file.state.phase !== "finished")
        throw Error("对局中请先暂离保留座位，或请房主带大家回房间");
      if (r.file.state) return;
      return waitingChange(r, seat);
    },
    preparePartyKick(seat, awardsRecorded) {
      const r = find(seat.code);
      if (!r) return { commit() {}, rollback() {} };
      validSeat(r, seat);
      if (r.file.state?.phase === "finished" && awardsRecorded)
        return {
          returnToLobby: true,
          commit() {
            drop(r);
          },
          rollback() {},
        };
      if (r.file.state) throw Error("对局或计分尚未结束，不能移除已入座玩家");
      return waitingChange(r, seat);
    },
    result(code) {
      const r = find(code),
        state = r?.file.state;
      if (!r || !state || state.phase !== "finished") return null;
      const points = r.file.players.map((_, i) => {
        const view = rules.view(state, i);
        return view.winner === view.private.side ? r.file.players.length : 0;
      });
      return {
        finished: true,
        ranking: points
          .map((_, i) => i)
          .sort((a, b) => points[b] - points[a] || a - b),
        points,
      };
    },
  };
}

export const avalonParty = (
  store: Store<ReturnType<typeof avalonRules.create>>,
  directory: string,
): PartyAdapter => ({
  ...adapter(store, directory, avalonRules),
  game: "avalon",
});
export const questParty = (
  store: Store<ReturnType<typeof questRules.create>>,
  directory: string,
): PartyAdapter => ({
  ...adapter(store, directory, questRules),
  game: "quest",
});
