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

it("派对子桌保留已结束赛果，普通房可以按原动作重开", () => {
  const r = new RRRoom({ game: "reflex-race", code: "ABCD", createdAt: "", stage: "lobby", hostId: null, players: [], target: 3, round: 0, seed: 1, startedAt: 0, lineup: [], commands: [] });
  const host = r.claim("测试房主");
  const player = r.claim("测试玩家");
  r.lobby(host, { type: "ADD_BOT" });
  let at = 1_000_000;
  r.lobby(host, { type: "START" }, at, true);
  for (let i = 0; i < 20000 && r.state?.phase !== "over"; i++) {
    at += 50;
    r.botTick(at);
    r.tick(at);
  }
  expect(r.state?.phase).toBe("over");
  const before = structuredClone(r.file);
  for (const type of ["START", "NEXT"] as const) {
    expect(() => r.lobby(host, { type }, at, true)).toThrow("RR_PARTY_REMATCH");
    expect(r.file).toEqual(before);
  }
  expect(() => r.lobby(player, { type: "START" }, at, true)).toThrow("HOST_ONLY");
  r.lobby(host, { type: "START" }, at);
  expect(r.file.round).toBe(before.round + 1);
  expect(r.state?.phase).not.toBe("over");
});
