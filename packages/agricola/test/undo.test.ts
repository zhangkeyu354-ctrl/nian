import { describe, expect, it } from "vitest";
import { AgTable } from "../src/table.ts";

function table(seed = 1) {
  const t = AgTable.start(seed, { playerCount: 2, playerNames: ["甲", "乙"], deckIds: ["A", "B", "C", "D", "E"] });
  const seat = t.waiting()[0];
  Object.assign(t.core.state.players[seat].resources, { food: 20, wood: 20, reed: 20, clay: 20, stone: 20 });
  return { t, seat };
}
const state = (t: AgTable, seat: number) => {
  const v = t.view(seat), p = v.players[seat];
  return structuredClone({ resources: p.resources, workers: p.workers, occupationHand: p.occupationHand, occupationPlayed: p.occupationPlayed, minorHand: p.minorHand, minorPlayed: p.minorPlayed, improvements: p.improvements, rooms: p.roomTiles, fields: p.fields, startPlayer: v.players.map(x => x.startPlayer), spaces: v.spaces.map(s => ({ id: s.id, resources: s.resources, takenBy: s.takenBy })) });
};
const can = (t: AgTable, seat: number) => [t.view(seat).undo, t.view(seat).undoAll];
const choose = (t: AgTable, seat: number, value: string) => t.act(seat, { t: "choice", value });
function cardAction(t: AgTable, seat: number, space: string, card: string) {
  t.act(seat, { t: "space", id: space });
  if (space === "meeting-place") choose(t, seat, "action-improvement-1");
  expect(t.view(seat).interaction.request?.options?.find(o => o.value === card)?.disabled).not.toBe(true);
  choose(t, seat, card);
}
describe("农场主：逐步和整次撤回", () => {
  for (const [space, card, key, count] of [
    ["lessons", "E102_Acquirer", "ui.interactionChooseOccupation", 2],
    ["meeting-place", "B028_ForestryStudies", "ui.interactionChooseImprovement", 3],
  ] as const) {
    it.each([false, true])(`${space} 打牌后撤回（整次=%s），存读档之后亦可`, whole => {
      let { t, seat } = table();
      const before = state(t, seat);
      cardAction(t, seat, space, card);
      expect(t.view(seat).interaction.promptKey).toBe("ui.confirmNextPlayer");
      expect(can(t, seat)).toEqual([true, true]);
      expect(can(t, 1 - seat)).toEqual([false, false]);
      t = AgTable.load(JSON.parse(JSON.stringify(t.save())));
      t.act(seat, { t: "undo", whole });
      if (!whole) {
        expect(t.view(seat).interaction.promptKey).toBe(key);
        for (let n = 1; n < count; n++) {
          expect(t.view(seat).undo).toBe(true);
          t.act(seat, { t: "undo", whole: false });
        }
      }
      expect(t.view(seat).interaction.stateId).toBe("idle");
      expect(state(t, seat)).toEqual(before);
      expect(can(t, seat)).toEqual([false, false]);
    });
  }
  it("派人后尚未选职业，可以直接整次撤回", () => {
    const { t, seat } = table(), before = state(t, seat);
    t.act(seat, { t: "space", id: "lessons" });
    expect(t.view(seat).undoAll).toBe(true);
    t.act(seat, { t: "undo", whole: true });
    expect(state(t, seat)).toEqual(before);
  });
  it("B003 随机职业不能撤回重抽", () => {
    const { t, seat } = table(4);
    cardAction(t, seat, "meeting-place", "B003_Moonshine");
    expect(can(t, seat)).toEqual([false, false]);
    for (const whole of [false, true]) expect(() => t.act(seat, { t: "undo", whole })).toThrow();
  });
  it("已经确认交给下一位，原来的座位不能撤回", () => {
    const { t, seat } = table();
    t.act(seat, { t: "space", id: "forest" });
    choose(t, seat, "confirm");
    expect(can(t, seat)).toEqual([false, false]);
    for (const whole of [false, true]) expect(() => t.act(seat, { t: "undo", whole })).toThrow();
  });
});
