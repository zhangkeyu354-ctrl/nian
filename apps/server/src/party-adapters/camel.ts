import { randomInt, randomUUID } from "node:crypto";
import type { attachCamel, Room } from "../camel.ts";
import type { PartyAdapter } from "../party.ts";
import { rankScores } from "./action.ts";
export function camelParty(
  store: ReturnType<typeof attachCamel>,
): PartyAdapter {
  function add(r: Room, name: string) {
    const token = randomUUID();
    r.tokens.push(token);
    return { token, playerId: String(r.names.push(name) - 1) };
  }
  return {
    game: "camel",
    min: 2,
    max: 10,
    bots: false,
    start(members, opts) {
      if (
        !members.length ||
        members.length > 10 ||
        opts.addBots ||
        (!opts.short && members.length < 2)
      )
        throw Error("需要 2–10 名玩家");
      let code: string;
      do {
        code = String(randomInt(100000, 1000000));
      } while (store.get(code));
      const r: Room = { party: true, names: [], tokens: [] };
      // 第二版至少 3 个人，两个人先摆好初版
      if (members.length < 3) r.rules = { edition: 1 };
      const seats = members.map((m) => add(r, m.name));
      // 先停在候场，让大家挑版本和扩展，再按开赛
      store.save(code, r);
      return { code, seats };
    },
    join(code, name) {
      const r = structuredClone(store.get(code));
      if (!r?.party || r.state || r.names.length >= 10) return null;
      const seat = add(r, name);
      store.save(code, r);
      store.broadcast(code, r);
      return seat;
    },
    result(code) {
      const s = store.get(code)?.state;
      return s?.done
        ? { finished: true, ranking: rankScores(s.players.map((p) => p.money)) }
        : null;
    },
  };
}
