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
  it("被移出的人：用旧凭证操作被拒、刷新后仍看到被移出、对局中不能重新入座", () => {
    const { r, toks, act } = setup(4);
    act(toks[0], { type: "TAKEOVER", seat: 2 } as SKAction);
    // 旧凭证任何操作都被拒（包括再发起投票）
    expect(() => r.action(toks[2], r.file.version, 99, { type: "VOTE_KICK", seat: 1 } as SKAction)).toThrow();
    // 多次刷新（同一凭证重新拿快照）一直是「被移出」，拿不到手牌
    for (let i = 0; i < 3; i++) {
      const snap = r.snapshot(toks[2]);
      expect(snap.kicked).toBe(true);
      expect(snap.view).toBeNull();
      expect(snap.mySeat).toBeNull();
    }
    // 对局中用同一个名字或新名字重新入座都不行
    expect(() => r.claim("玩家2")).toThrow();
    expect(() => r.claim("新名字")).toThrow();
    // 人机座位的凭证不会泄露给任何人：快照里没有 token
    expect(JSON.stringify(r.snapshot(toks[0]))).not.toContain(r.file.players[2].token);
  });
  it("这局结束后：房主可以移除托管人机，被移出的人用房间号重新加入正常玩", () => {
    const { r, toks, act } = setup(4);
    act(toks[0], { type: "TAKEOVER", seat: 2 } as SKAction);
    act(toks[1], { type: "VOTE_KICK", seat: 0 } as SKAction); // 进行中的投票
    (r.file.state as { phase: string }).phase = "FINISHED"; // 直接跳到本局结束
    expect(() => act(toks[1], { type: "VOTE_KICK", seat: 0 } as SKAction)).toThrow(); // 结束后不能再投
    act(toks[0], { type: "REMATCH" } as SKAction);
    expect(r.file.vote).toBeNull();
    expect(r.file.players[2].bot).toBe(true); // 托管座位保留为人机
    act(toks[0], { type: "REMOVE_BOT", seat: 2 } as SKAction);
    const back = r.claim("玩家2") as { token: string };
    expect(r.snapshot(back.token).kicked).toBeFalsy();
    expect(r.snapshot(back.token).mySeat).not.toBeNull();
    // 旧凭证不会顶掉新座位；新一局后也不再显示「被移出」
    expect(r.snapshot(toks[2]).mySeat).toBeNull();
    expect(r.snapshot(toks[2]).kicked).toBeFalsy();
  });
});
