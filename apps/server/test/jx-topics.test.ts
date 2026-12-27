import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { JXRoom } from "../src/jx-rooms.ts";
import { jinxOParty } from "../src/party-adapters/jx.ts";

const four = ["甲", "乙", "丙", "丁"].map((name) => ({ name }));
it("JinxO 题目设置：默认标准，房主能改，改人数不会冲掉，派对房和再来一局都带上", () => {
  const dir = mkdtempSync(join(tmpdir(), "jx-topics-")), rooms = new Map<string, JXRoom>(), party = jinxOParty(rooms, dir);
  try {
    const room = JXRoom.create("ABCD", dir), a = room.claim("甲"), b = room.claim("乙");
    room.action(a.token, 1, { type: "SET_SETTINGS", count: 5 });
    expect(room.file.settings.topics).toBe("standard");
    room.action(a.token, 2, { type: "SET_SETTINGS", count: 5, topics: "advanced" });
    room.action(a.token, 3, { type: "SET_SETTINGS", count: 6 });
    expect(room.file.settings).toEqual({ count: 6, topics: "advanced" });
    expect(() => room.action(a.token, 4, { type: "SET_SETTINGS", count: 6, topics: "x" as never })).toThrow("没有这种题目");
    expect(() => room.action(b.token, 1, { type: "SET_SETTINGS", count: 6, topics: "mixed" })).toThrow("只有房主");

    const plain = party.start(four, { addBots: 0 }), adv = party.start(four, { addBots: 0, settings: { topics: "advanced" } });
    expect(rooms.get(plain.code)!.file.state!.topicMode).toBe("standard");
    expect(rooms.get(adv.code)!.file.state!.card!.id).toMatch(/^jx6/);
    const again = party.start(four, { addBots: 0, settings: party.replaySettings(adv.code) });
    expect(rooms.get(again.code)!.file.state!.topicMode).toBe("advanced");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
