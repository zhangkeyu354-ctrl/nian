import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SKRoom } from "../src/sk-rooms.ts";
import type { SKAction } from "../../../packages/shared/src/sk-protocol.ts";

/** 骷髅王挂机处理：房主让人机接替、投票过半接替、房主挂机后房主自动交接、被移出的人看到提示 */
function setup(humans = 4) {
  const r = SKRoom.create("AFKK", mkdtempSync(join(tmpdir(), "skafk-")), { allowFixedSeed: true });
  const seq: Record<string, number> = {};
  const toks: string[] = [];
  const act = (t: string, c: SKAction) => {
    const out = r.action(t, r.file.version, (seq[t] ?? 0) + 1, c);
    seq[t] = (seq[t] ?? 0) + 1;
    return out;
  };
  toks.push((r.claim("玩家0") as { token: string }).token);
  act(toks[0], { type: "SET_SETTINGS", count: humans } as SKAction);
  for (let i = 1; i < humans; i++) toks.push((r.claim("玩家" + i) as { token: string }).token);
  for (const t of toks.slice(1)) act(t, { type: "READY" } as SKAction);
  if (!r.file.players[0].ready) act(toks[0], { type: "READY" } as SKAction);
  act(toks[0], { type: "START", seed: 7 } as SKAction);
  return { r, toks, act };
}

describe("骷髅王挂机处理", () => {
  it("房主可以让人机直接接替挂机玩家，原玩家被移出", () => {
    const { r, toks, act } = setup();
    expect(r.file.state).not.toBeNull();
    act(toks[0], { type: "TAKEOVER", seat: 2 } as SKAction);
    expect(r.file.players[2].bot).toBe(true);
    expect(r.snapshot(toks[2]).kicked).toBe(true);
    expect(() => act(toks[2], { type: "BID", bid: 0 } as SKAction)).toThrow();
    // 人机会替他继续打
    let moved = false;
    for (let i = 0; i < 20 && !moved; i++) moved = r.botTick(Date.now() + 60_000) || moved;
    expect(moved).toBe(true);
  });
  it("非房主不能直接接替，只能投票；过半才生效", () => {
    const { r, toks, act } = setup(5);
    expect(() => act(toks[1], { type: "TAKEOVER", seat: 3 } as SKAction)).toThrow();
    act(toks[1], { type: "VOTE_KICK", seat: 3 } as SKAction);
    expect(r.snapshot(toks[1]).vote).toMatchObject({ target: 3, votes: 1, need: 3 });
    act(toks[2], { type: "VOTE_KICK", seat: 3 } as SKAction);
    expect(r.file.players[3].bot).toBeFalsy();
    act(toks[4], { type: "VOTE_KICK", seat: 3 } as SKAction);
    expect(r.file.players[3].bot).toBe(true);
    expect(r.snapshot(toks[1]).vote).toBeNull();
  });
  it("房主挂机被投票接替后，房主交给下一位真人", () => {
    const { r, toks, act } = setup(3);
    act(toks[1], { type: "VOTE_KICK", seat: 0 } as SKAction);
    act(toks[2], { type: "VOTE_KICK", seat: 0 } as SKAction);
    expect(r.file.players[0].bot).toBe(true);
    expect(r.snapshot(toks[1]).hostId).toBe(r.file.players[1].id);
    act(toks[1], { type: "TAKEOVER", seat: 2 } as SKAction);
    expect(r.file.players[2].bot).toBe(true);
  });
  it("不能移出自己、不能对人机投票、开局前不能用", () => {
    const { r, toks, act } = setup(3);
    expect(() => act(toks[0], { type: "TAKEOVER", seat: 0 } as SKAction)).toThrow();
    act(toks[0], { type: "TAKEOVER", seat: 1 } as SKAction);
    expect(() => act(toks[2], { type: "VOTE_KICK", seat: 1 } as SKAction)).toThrow();
    const fresh = SKRoom.create("AFKZ", mkdtempSync(join(tmpdir(), "skafk-")));
    const a = (fresh.claim("甲") as { token: string }).token;
    fresh.claim("乙");
    expect(() => fresh.action(a, fresh.file.version, 1, { type: "TAKEOVER", seat: 1 } as SKAction)).toThrow();
  });
  it("发起人可以撤回投票", () => {
    const { r, toks, act } = setup(5);
    act(toks[1], { type: "VOTE_KICK", seat: 3 } as SKAction);
    act(toks[1], { type: "VOTE_NO" } as SKAction);
    expect(r.snapshot(toks[1]).vote).toBeNull();
  });
});
