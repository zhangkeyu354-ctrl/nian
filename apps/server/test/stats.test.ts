import { describe, expect, it } from "vitest";
import { createStats, tokyoDay } from "../src/stats.ts";

describe("每日统计", () => {
  it("同一设备一天只算一次，只存汇总数字", () => {
    const s = createStats("k");
    s.countDevice("aaaaaaaaaaaaaaaaaaaaaaaa");
    s.countDevice("aaaaaaaaaaaaaaaaaaaaaaaa");
    s.countDevice("bbbbbbbbbbbbbbbbbbbbbbbb");
    const d = s._days[tokyoDay()];
    expect(d.devices).toBe(2);
    expect(JSON.stringify(s._days)).not.toContain("aaaa");
  });
  it("同一房间只算一局，在线峰值取最大", () => {
    const s = createStats("k");
    s.sample([{ game: "截码战", room: "dc:1234" }], 5);
    s.sample([{ game: "截码战", room: "dc:1234" }, { game: "UNO", room: "un:9" }], 3);
    const d = s._days[tokyoDay()];
    expect(d.rooms).toEqual({ 截码战: 1, UNO: 1 });
    expect(d.peak).toBe(5);
    expect(JSON.stringify(s._days)).not.toContain("1234");
  });
});
