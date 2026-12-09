import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SCRoom } from "../src/sc-rooms.ts";

describe("幸运四叶草断线跳过", () => {
  it("只允许房主在玩家断线 60 秒后跳过；重连者不能跳过", () => {
    const dir = mkdtempSync(join(tmpdir(), "sc-skip-"));
    try {
      const room = SCRoom.create("ABCD", dir, { allowFixedSeed: true });
      const seats = ["甲", "乙", "丙"].map((name) => room.claim(name));
      const act = (seat: number, action: Parameters<SCRoom["action"]>[2], now = 100_000) =>
        room.action(seats[seat].token, room.file.seq[seats[seat].playerId] + 1, action, now);
      for (let i = 0; i < 3; i++) act(i, { type: "READY_LOBBY" });
      act(0, { type: "START", seed: 42 });
      room.file.players[1].disconnectedAt = 100_000;
      expect(() => act(0, { type: "SKIP", target: 1 }, 159_999)).toThrow("60 秒");
      expect(() => act(2, { type: "SKIP", target: 1 }, 160_000)).toThrow("房主");
      room.connections.set(seats[1].playerId, 1);
      expect(() => act(0, { type: "SKIP", target: 1 }, 160_000)).toThrow("重新连接");
      room.connections.delete(seats[1].playerId);
      act(0, { type: "SKIP", target: 1 }, 160_000);
      expect(room.file.state?.boards[1].skipped).toBe(true);
      expect(room.snapshot(seats[1].token).view?.skipped[1]).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
