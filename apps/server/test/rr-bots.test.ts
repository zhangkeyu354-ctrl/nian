import { describe, it, expect } from "vitest";
import { RRRoom } from "../src/rr-rooms.ts";

describe("眼疾手快人机", () => {
  it("1 人 + 2 人机能自己打到有人获胜", () => {
    const r = new RRRoom({ game: "reflex-race", code: "ABCD", createdAt: "", stage: "lobby", hostId: null, players: [], target: 3, round: 0, seed: 1, startedAt: 0, lineup: [], commands: [] });
    const tok = r.claim("我");
    r.lobby(tok, { type: "ADD_BOT" });
    r.lobby(tok, { type: "ADD_BOT" });
    let t = 1_000_000;
    r.lobby(tok, { type: "START" }, t);
    for (let i = 0; i < 20000 && r.state!.phase !== "over"; i++) {
      t += 50;
      r.botTick(t);
      r.tick(t);
    }
    expect(r.state!.phase).toBe("over");
    expect(r.file.players.find((p) => p.playerId === r.state!.winner)?.bot).toBe(true);
    // 存档重放一致
    expect(new RRRoom(structuredClone(r.file)).state!.winner).toBe(r.state!.winner);
  });
});
