import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FVRoom } from "../src/fv-rooms.ts";

const dirs: string[] = [];
function makeRoom(n = 4) {
  const dir = mkdtempSync(join(tmpdir(), "fv-afk-"));
  dirs.push(dir);
  const r = FVRoom.create("FV22", dir, { allowFixedSeed: true });
  const tokens: string[] = [];
  const seqs = new Map<string, number>();
  const act = (tok: string, action: any, now = Date.now()) => {
    const next = (seqs.get(tok) ?? 0) + 1;
    const res = r.action(tok, r.file.version, next, action, now);
    seqs.set(tok, next);
    return res;
  };
  const c0 = r.claim("玩家1");
  tokens.push(c0.token);
  if (n !== 4) act(c0.token, { type: "SET_COUNT", count: n });
  for (let i = 1; i < n; i++) tokens.push(r.claim(`玩家${i + 1}`).token);
  for (const tok of tokens) act(tok, { type: "READY" });
  act(tokens[0], { type: "START", seed: 42 });
  return { r, tokens, act };
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe("Flip 7 复仇版挂机接替与投票", () => {
  it("1. 房主直接让人机接替，旧凭证失效，轮到他时人机能接着走", () => {
    const { r, tokens, act } = makeRoom(4);
    const oldTok = tokens[1];
    act(tokens[0], { type: "TAKEOVER", seat: 1 });
    expect(r.file.players[1].bot).toBe(true);
    expect(r.file.players[1].token).not.toBe(oldTok);
    expect(r.me(oldTok)).toBeUndefined();
    expect(() => act(oldTok, { type: "HIT" })).toThrow("入座凭证无效");
    // 让 seat 1 行动（Flip 7 复仇版开局是轮流要牌/停牌，botTick 会替当前轮到的人机行动）
    r.file.updatedAt = Date.now() - 5000;
    r.showUntil = 0; // 发牌演出已播完
    // 把 seat 0 也接替或者直接让当前等待的人是人机
    if (r.file.state!.turn !== 1) act(tokens[0], { type: "TAKEOVER", seat: r.file.state!.turn === 0 ? 2 : r.file.state!.turn });
    (r.file.state as { turn: number }).turn = 1;
    r.file.updatedAt = Date.now() - 5000;
    r.showUntil = 0; // 发牌演出已播完
    expect(r.botTick(Date.now())).toBe(true);
  });

  it("2. 非房主发起投票，过半后生效", () => {
    const { r, tokens, act } = makeRoom(4);
    act(tokens[1], { type: "VOTE_KICK", seat: 2 }, 1000);
    expect(r.file.vote?.need).toBe(2);
    expect(r.file.vote?.yes).toEqual([1]);
    expect(r.file.players[2].bot).toBeFalsy();
    act(tokens[3], { type: "VOTE_KICK", seat: 2 }, 2000);
    expect(r.file.players[2].bot).toBe(true);
    expect(r.file.vote).toBeNull();
  });

  it("3. 房主被接替后，房主自动移交第一个真人", () => {
    const { r, tokens, act } = makeRoom(4);
    act(tokens[1], { type: "VOTE_KICK", seat: 0 }, 1000);
    act(tokens[2], { type: "VOTE_KICK", seat: 0 }, 2000);
    expect(r.file.players[0].bot).toBe(true);
    expect(r.hostId()).toBe(r.file.players[1].id);
    expect(r.snapshot(tokens[1]).hostId).toBe(r.file.players[1].id);
    act(tokens[1], { type: "TAKEOVER", seat: 3 });
    expect(r.file.players[3].bot).toBe(true);
  });

  it("4. 非法操作被拒（踢自己、踢人机、非房主直接接替、开局前、并发投票）", () => {
    const dir = mkdtempSync(join(tmpdir(), "fv-afk-pre-"));
    dirs.push(dir);
    const pre = FVRoom.create("FV33", dir);
    const t0 = pre.claim("甲").token;
    const t1 = pre.claim("乙").token;
    expect(() => pre.action(t0, pre.file.version, 1, { type: "TAKEOVER", seat: 1 })).toThrow("请先开始对局");
    expect(() => pre.action(t1, pre.file.version, 1, { type: "VOTE_KICK", seat: 0 })).toThrow("请先开始对局");

    const { r, tokens, act } = makeRoom(4);
    expect(() => act(tokens[0], { type: "TAKEOVER", seat: 0 })).toThrow();
    expect(() => act(tokens[1], { type: "TAKEOVER", seat: 2 })).toThrow("只有房主可以操作");
    expect(() => act(tokens[1], { type: "VOTE_KICK", seat: 1 })).toThrow();

    act(tokens[1], { type: "VOTE_KICK", seat: 2 }, 1000);
    expect(() => act(tokens[3], { type: "VOTE_KICK", seat: 0 }, 1500)).toThrow("进行中");

    act(tokens[0], { type: "TAKEOVER", seat: 2 });
    expect(() => act(tokens[1], { type: "VOTE_KICK", seat: 2 })).toThrow("人机");
  });

  it("5. 发起人撤回、被投者点「我还在」、60 秒超时过期", () => {
    const { r, tokens, act } = makeRoom(4);
    act(tokens[1], { type: "VOTE_KICK", seat: 2 }, 1000);
    act(tokens[1], { type: "VOTE_NO" }, 1500);
    expect(r.file.vote).toBeNull();

    act(tokens[1], { type: "VOTE_KICK", seat: 2 }, 2000);
    act(tokens[2], { type: "VOTE_NO" }, 2500);
    expect(r.file.vote).toBeNull();

    act(tokens[1], { type: "VOTE_KICK", seat: 2 }, 3000);
    expect(r.snapshot(tokens[1], 64_000).vote).toBeNull();
  });

  it("6. 被移出的人带旧凭证拿到 kicked 快照且无手牌，快照不泄露人机 token", () => {
    const { r, tokens, act } = makeRoom(4);
    const oldTok = tokens[2];
    act(tokens[0], { type: "TAKEOVER", seat: 2 });
    const ks = r.snapshot(oldTok);
    expect(ks.kicked).toBe(true);
    expect(ks.mySeat).toBeNull();
    expect(ks.view).toBeNull();
    const hostSnap = r.snapshot(tokens[0]);
    expect(JSON.stringify(hostSnap)).not.toContain(r.file.players[2].token);
  });

  it("7. 终局 REMATCH 清空 kicked，移除托管人机后原玩家可重新加入下一局", () => {
    const { r, tokens, act } = makeRoom(4);
    const oldTok = tokens[2];
    act(tokens[0], { type: "TAKEOVER", seat: 2 });
    (r.file.state as { phase: string }).phase = "FINISHED";
    act(tokens[0], { type: "REMATCH" });
    act(tokens[0], { type: "REMOVE_BOT", seat: 2 });
    const cNew = r.claim("玩家3");
    for (const p of r.file.players) p.ready = true;
    act(tokens[0], { type: "START", seed: 99 });
    expect(r.file.kicked).toEqual([]);
    expect(r.snapshot(oldTok).kicked).toBeUndefined();
    expect(r.me(cNew.token)).toBeTruthy();
  });
});
