import type { PartyAdapter } from "../party.ts";
import type { Room } from "../rose.ts";
import { cutName } from "../name.ts";
import { randomInt, randomUUID } from "node:crypto";
import { deal, blood } from "../../../../packages/rose/game.ts";
export function roseParty({
  load,
  fresh,
  save,
  publish,
}: {
  load: (code: string) => Room | undefined;
  fresh: () => string;
  save: (room: Room) => void;
  publish: (room: Room) => void;
}): PartyAdapter {
  return {
    game: "rose",
    min: 5,
    max: 10,
    bots: true,
    start(members, opts) {
      const n = members.length + opts.addBots;
      if (
        !members.length ||
        n > 10 ||
        (!opts.short && n < 5) ||
        !Number.isInteger(opts.addBots) ||
        opts.addBots < 0
      )
        throw Error("需要 5 至 10 人");
      const players = members.map((m) => ({
        name: cutName(m.name, 12),
        bot: false,
        token: randomUUID() as string,
      }));
      const seats = players.map((p, i) => ({
        playerId: String(i),
        token: p.token,
      }));
      while (players.length < n)
        players.push({
          name: "人偶" + (players.length + 1),
          token: "",
          bot: true,
        });
      const code = fresh();
      const r: Room = {
        party: true,
        host: opts.hostIndex ?? 0,
        players,
        code,
        v: 1,
        chat: [],
        state: opts.short ? undefined : deal(n, randomInt),
      };
      save(r);
      return { code, seats };
    },
    join(code, name) {
      const r = load(code);
      if (!r?.party || r.state || r.players.length >= 10) return null;
      const token = randomUUID(),
        playerId = String(r.players.length);
      r.players.push({ name: cutName(name, 12), token, bot: false });
      r.v++;
      save(r);
      publish(r);
      return { token, playerId };
    },
    syncWaitingHost(code, seat) {
      const r = load(code);
      if (!r?.party || r.state) return;
      const i = r.players.findIndex((p) => p.token === seat.token && !p.bot);
      if (i >= 0 && r.host !== i) {
        r.host = i;
        r.v++;
        save(r);
        publish(r);
      }
    },
    result(code) {
      const s = load(code)?.state;
      if (s?.phase !== "终局") return null;
      const points = s.players.map((p) =>
        blood(p.role) === (s.win === "血刃") ? s.players.length : 0,
      );
      return {
        finished: true,
        points,
        ranking: [...s.seats].sort((a, b) => points[b] - points[a]),
      };
    },
  };
}
