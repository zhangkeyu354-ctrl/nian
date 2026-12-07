import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DCRoom } from "../src/dc-rooms.ts";
import { createDC } from "../../../packages/decrypto/src/index.ts";

// 线上 bug：上一阶段留下的过期截止时间没清掉，新一轮一开始就被当成超时，线索全空、整轮被跳过。
describe("截码战旧截止时间", () => {
  it("新一轮没人交线索时不会被立即超时", () => {
    const players = ["a", "b", "c", "d"].map((name, i) => ({ name, team: (i % 2) as 0 | 1 }));
    const state = createDC(players, { seed: 1 });
    const now = 1_000_000;
    const room = new DCRoom(({
      schema: 1, game: "decrypto", code: "ABCD", version: 1, settings: {} as never, players: [], state, seq: {},
      deadline: now - 5000, deadlineKey: "", createdAt: now, updatedAt: now,
    }) as never, mkdtempSync(join(tmpdir(), "dc-")), { clock: () => now });
    for (let i = 0; i < 5; i++) room.tick(now + i * 1000);
    expect(room.file.state!.phase).toBe("CLUE");
    expect(room.file.state!.clues).toEqual([null, null]);
    expect(room.file.deadline).toBeNull();
  });
});
