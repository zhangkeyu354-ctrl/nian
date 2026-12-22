import { describe, expect, it } from "vitest";
import { newEntries } from "../src/hm/log-diff.ts";
import type { HmLog } from "../../../packages/shared/src/hm/engine.ts";

const log = (from: number, count: number) => Array.from({ length: count }, (_, k) => ({ seatId: "a", kind: "place", cell: from + k }) as HmLog);

describe("自然和弦：新增记录", () => {
  it("平时多一条就是新增", () => expect(newEntries(log(0, 5), log(0, 6))).toEqual(log(5, 1)));
  it("满 80 条后长度不变，也能认出新增", () => expect(newEntries(log(0, 80), log(1, 80))).toEqual(log(80, 1)));
  it("内容没变不算新增", () => expect(newEntries(log(0, 80), log(0, 80))).toEqual([]));
  it("撤回和重连补一大段都不播", () => {
    expect(newEntries(log(0, 6), log(0, 4))).toBeNull();
    expect(newEntries(log(1, 80), log(0, 80))).toBeNull();
    expect(newEntries(log(0, 5), log(0, 9))).toBeNull();
  });
});
