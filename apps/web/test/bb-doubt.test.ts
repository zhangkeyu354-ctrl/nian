import { describe, expect, it } from "vitest";
import { doubt } from "../src/bb/plan.ts";
import type { Move, View } from "../../../packages/bomb-busters/src/engine.ts";

type Tag = { k: string; v: number };
const wire = (id: number, more: object = {}) => ({ id, tags: [] as Tag[], ...more });
const view = (wires: object[]) => ({ me: 0, n: 2, stands: [{ seat: 0, wires: [wire(1, { c: "b", v: 5 })] }, { seat: 1, wires }], players: [{ stands: [0] }, { stands: [1] }] }) as unknown as View;
const cut = (at: number[], val: number, val2?: number) => ({ type: "CUT", own: 1, at, val, val2 }) as unknown as Move;
const name = (i: number) => (i ? "小李" : "你");

describe("炸弹克星：明显点错的一剪要再问一遍", () => {
  it("和提示牌对不上就问，对得上不问", () => {
    const v = view([wire(11), wire(12, { tags: [{ k: "n", v: 7 }] })]);
    expect(doubt(v, cut([12], 5), name)).toContain("5");
    expect(doubt(v, cut([12], 7), name)).toBeNull();
  });
  it("和左右已经亮出来的数排不上就问", () => {
    const v = view([wire(11), wire(12, { cut: true, c: "b", v: 6 }), wire(13)]);
    expect(doubt(v, cut([11], 9), name)).toContain("右边");
    expect(doubt(v, cut([13], 3), name)).toContain("左边");
    expect(doubt(v, cut([13], 6), name)).toBeNull();
  });
  it("报两个数时有一个说得通就不问，一次点几根也不问", () => {
    const v = view([wire(11, { cut: true, c: "b", v: 6 }), wire(12), wire(13)]);
    expect(doubt(v, cut([12], 3, 8), name)).toBeNull();
    expect(doubt(v, cut([12, 13], 3), name)).toBeNull();
  });
});
