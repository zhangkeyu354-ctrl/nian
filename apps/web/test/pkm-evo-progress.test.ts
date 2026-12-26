import { describe, expect, it } from "vitest";
import { evoProgress } from "../src/pkm/pkm-view.ts";
import { createPkmGame, getPkmCard, getPkmLegalActions, viewPkmGame } from "../../../packages/splendor-pokemon/src/index.ts";

const none = { red: 0, blue: 0, black: 0, pink: 0, yellow: 0 };
const START = getPkmCard("pkm-004-1"), NEXT = getPkmCard("pkm-005-1"), LAST = getPkmCard("pkm-006-1");
const evo = START.evolution!;
/** 牌桌上没有火恐龙的局面；own 是「b」预订的牌。 */
function view(own: string[] = []) {
  const s = createPkmGame(["a", "b"], { seed: 6 });
  s.market[2] = s.market[2].map(id => id && getPkmCard(id).dex === evo.toDex ? null : id);
  s.players[1]!.reserved = own;
  return { s, v: viewPkmGame(s, "b") };
}
describe("训练家板上的进化提示", () => {
  it("折扣不够时写还差几点", () => {
    expect(evoProgress(START, { ...none, [evo.color]: evo.amount - 1 }, view().v)).toEqual({ state: "short", short: 1 });
  });
  it("折扣够了但目标没出场是等出场，在牌桌上或自己预订里就是可进化", () => {
    const enough = { ...none, [evo.color]: evo.amount };
    expect(evoProgress(START, enough, view().v).state).toBe("wait");
    expect(evoProgress(START, enough, view([NEXT.id]).v).state).toBe("ready");
    const { s } = view(); s.market[2][0] = NEXT.id;
    expect(evoProgress(START, enough, viewPkmGame(s, "b")).state).toBe("ready");
  });
  it("最后一阶不再进化", () => { expect(evoProgress(LAST, none, view().v).state).toBe("final"); });
  it("和服务器判的能不能进化一致", () => {
    const s = createPkmGame(["a", "b"], { seed: 6 });
    s.market[2][0] = NEXT.id;
    const same = [START.id, "pkm-001-1", "pkm-007-1", "pkm-010-1", "pkm-013-1", "pkm-016-1", "pkm-043-1", "pkm-060-1"];
    s.players[0]!.captured = same; s.turnPlayerId = "a"; s.phase = "evolution";
    const v = viewPkmGame(s, "a"), me = v.players.find(p => p.id === "a")!;
    const shown = me.captured.filter(c => evoProgress(c, me.bonuses, v).state === "ready").map(c => c.id);
    expect(shown.sort()).toEqual([...new Set(getPkmLegalActions(s, "a")!.evolutions.map(e => e.fromId))].sort());
  });
});
