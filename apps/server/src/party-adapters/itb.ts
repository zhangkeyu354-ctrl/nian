import type { PartyAdapter } from "../party.ts";
import type { attachImTheBoss } from "../itb-rooms.ts";
import { rankScores } from "./action.ts";

/** 我是大老板：派对房直接开 3–6 人局，人数不够时可用人机补位。 */
export const imTheBossParty = (store: ReturnType<typeof attachImTheBoss>): PartyAdapter => ({
  game: "itb", min: 3, max: 6, bots: true,
  start(members, opts) {
    const total = members.length + opts.addBots;
    if (!members.length || total < 3 || total > 6) throw Error("人数不符合游戏要求（3–6 人，可加人机）");
    return store.party.create(members.map(m => m.name), opts.addBots);
  },
  result(code) {
    const r = store.party.ranking(code);
    return r ? { finished: true, ranking: rankScores(r.cash) } : null;
  },
});
