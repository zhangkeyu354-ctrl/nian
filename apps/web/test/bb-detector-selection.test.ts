import { describe, expect, it } from "vitest";
import { makePlan, NONE } from "../src/bb/plan.ts";
import { setup, viewFor, type Wire } from "../../../packages/bomb-busters/src/engine.ts";

const make = () => {
  const s = setup(3, { mission: 4, captain: 0 }, () => 0);
  const wire = (id: number, c: Wire["c"], v: number): Wire => ({ id, c, v, tags: [] });
  s.players.forEach((p,i) => { p.stands = [i]; });
  s.stands = [
    { seat: 0, side: [], links: [], wires: [wire(10, "y", 1.1), wire(11, "b", 2)] },
    { seat: 1, side: [], links: [], wires: [wire(20, "y", 7.1), wire(21, "b", 2)] },
    { seat: 2, side: [], links: [], wires: [wire(30, "b", 3)] },
  ];
  Object.assign(s, { step: "turn", queue: [], ask: null, doer: 0, actor: 0, yellows: 2 });
  return viewFor(s, 0);
};
describe("未确认探测时的选牌", () => {
  it("普通模式里选中的黄线不会变成双头提交；换回普通剪线仍可用", () => {
    const v = make(), picked = { ...NONE, own: [10], their: [20, 21] }, nm = String;
    const tool = makePlan(v, { k: "cut", with: "double" }, picked, nm);
    expect(tool?.own?.has(10)).toBe(false); expect(tool?.move).toBeNull(); expect(tool?.back).toBe(true);
    expect(makePlan(v, null, { ...picked, their: [20] }, nm)?.move).toMatchObject({ type: "CUT", own: 10, at: [20] });
    expect(makePlan(v, { k: "cut", with: "double" }, { ...picked, own: [11] }, nm)?.move).toMatchObject({ type: "CUT", with: "double", own: 11 });
  });
});
