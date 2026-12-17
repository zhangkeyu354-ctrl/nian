import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { TCRoom } from "../src/tc-rooms.ts";
import { botMove } from "../../../packages/tucano/src/bot.ts";
import type { TCAction } from "../../../packages/shared/src/tc-protocol.ts";

it("巨嘴鸟派对子桌保留已结束赛果，普通房的房主仍能复用原房号重开", () => {
  const dir = mkdtempSync(join(tmpdir(), "tc-party-rematch-"));
  try {
    const room = TCRoom.create("TC22", dir, { allowFixedSeed: true });
    const first = room.claim("测试房主"), second = room.claim("测试玩家");
    const seats = [first, second];
    const act = (seat: typeof first, action: TCAction, partyManaged = false) =>
      room.action(seat.token, room.file.version, (room.file.seq[seat.playerId] ?? 0) + 1, action, Date.now(), partyManaged);
    act(first, { type: "SET_SETTINGS", count: 2 });
    for (const s of seats) act(s, { type: "READY" });
    act(first, { type: "START", seed: 42 });
    for (let i = 0; i < 90 && room.file.state?.phase !== "FINISHED"; i++) {
      const state = room.file.state!;
      const { actor, ...action } = botMove(state, state.turn);
      act(seats[actor], action);
    }
    expect(room.file.state?.phase).toBe("FINISHED");
    expect(room.file.state?.takes).toBe(24);
    const before = structuredClone(room.file);
    expect(() => act(second, { type: "REMATCH" }, true)).toThrow("只有房主可以操作");
    expect(() => act(first, { type: "REMATCH" }, true)).toThrow("请用派对房的「同一批人再来」。");
    expect(room.file).toEqual(before);
    expect(act(first, { type: "REMATCH" })).toEqual({ changed: true });
    expect(room.file.code).toBe(before.code);
    expect(room.file.players.map(x => x.id)).toEqual(before.players.map(x => x.id));
    expect(room.file.state).toBeNull();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
