import { describe, expect, it } from "vitest";
import { DOGS, createSP, type PlayerState, type TrickId } from "../../../packages/spots/src/index.ts";
import { keep, mayDiscard, move, problem, slotOn, type PlaceStep } from "../src/sp/placing.ts";

const card = (slots: number[]) => DOGS.findIndex((d) => d.slots.join() === slots.join()) + 1;
const player = (dogs: number[][], yard: number[] = []): PlayerState => {
  const p = structuredClone(createSP(["A", "B"], { seed: 1 }).players[0]);
  p.dogs = dogs.map((s) => ({ card: card(s), dice: s.map(() => null), scored: false }));
  p.yard = yard;
  return p;
};
const step = (trick: TrickId, dice: number[]) => ({ kind: "PLACE", trick, dice, rerolled: 0 }) as unknown as PlaceStep;
const [d1, d2] = [DOGS.find((d) => new Set(d.slots).size === d.slots.length && d.slots.length >= 3)!, DOGS.find((d) => d.slots.length >= 2)!];

describe("狗运当骰摆骰子", () => {
  it("把骰子放到已经占着的格子，原来那颗自己让开", () => {
    const p = player([d1.slots]), x = d1.slots[0], st = step("walk", [x, x]);
    const spot = { dog: 0, slot: 0 };
    const ts = move(p, st, [spot, "yard"], 1, spot);
    expect(ts[1]).toEqual(spot);
    expect(ts[0]).toBe("yard");
  });
  it("捡球只能要一种点数，点另一种就整组换过去", () => {
    const p = player([d2.slots]), st = step("fetch", [1, 1, 2, 3, 3, 3, 4, 5]);
    const ts = keep(p, st, st.dice.map((x) => (x === 1 ? "yard" : "discard")), 3);
    expect(ts.map((t) => t !== "discard")).toEqual([false, false, false, true, true, true, false, false]);
    expect(problem(p, st, ts)).toBe("");
  });
  it("打猎一直只留两颗", () => {
    const p = player([d2.slots]), st = step("hunt", [1, 2, 3]);
    const ts = keep(p, st, ["yard", "yard", "discard"], 2);
    expect(ts.filter((t) => t !== "discard")).toHaveLength(2);
    expect(ts[2]).not.toBe("discard");
  });
  it("寻宝没凑到 8 点会说现在几点", () => {
    const p = player([d2.slots]), st = step("search", [2, 6, 1]);
    expect(problem(p, st, ["yard", "discard", "discard"])).toContain("现在 2 点");
  });
  it("没有对得上的格子就放不上去；散步不能弃骰", () => {
    const p = player([d1.slots]), none = [1, 2, 3, 4, 5, 6].find((x) => !d1.slots.includes(x))!;
    expect(slotOn(p, step("walk", [none]), ["yard"], 0, 0)).toBeNull();
    expect(mayDiscard(p, step("walk", [1]), 0)).toBe(false);
  });
});
