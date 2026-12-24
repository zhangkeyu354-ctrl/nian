import { describe, expect, it } from "vitest";
import { spotOf } from "../src/ag/Farm.tsx";

describe("农场主：牲口住在农场哪一格", () => {
  it("单独的畜栏从编号里认出位置", () => { expect(spotOf({ id: "stable:1-2" })).toEqual({ row: 1, col: 2 }); });
  it("房间用引擎给的位置", () => { expect(spotOf({ id: "house:2-0", farmPosition: { row: 2, col: 0 } })).toEqual({ row: 2, col: 0 }); });
  it("牌上的位置不在农场上", () => { expect(spotOf({ id: "card:D124_Emissary" })).toBeNull(); });
});
