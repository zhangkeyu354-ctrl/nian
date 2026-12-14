import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { waitingFor } from "../../../packages/presages/src/index.ts";
import { PSRoom } from "../src/ps-rooms.ts";

const dirs: string[] = [];
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "ps-afk-"));
  dirs.push(dir);
  const room = PSRoom.create("PS23", dir, { allowFixedSeed: true });
  const c0 = room.claim("房主甲");
  const c1 = room.claim("玩家乙");
  const c2 = room.claim("玩家丙");
  const c3 = room.claim("玩家丁");
  const tokens = [c0.token, c1.token, c2.token, c3.token];
  const seqs = [0, 0, 0, 0];
  const act = (i: number, a: Parameters<PSRoom["action"]>[3], now = Date.now()) => {
    const r = room.action(tokens[i], room.file.version, seqs[i] + 1, a, now);
    seqs[i]++;
    return r;
  };
  for (let i = 0; i < 4; i++) act(i, { type: "READY" });
  act(0, { type: "START", seed: 42 });
  return { room, tokens, seqs, act };
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe("奥秘小队挂机托管", () => {
  it("1. 房主直接让人机接替", () => {
    const { room, tokens, act } = setup();
    act(0, { type: "TAKEOVER", seat: 1 });
    expect(room.file.players[1].bot).toBe(true);
    expect(room.me(tokens[1])).toBeUndefined();
    expect(room.isKicked(tokens[1])).toBe(true);
    expect(room.snapshot(tokens[1]).kicked).toBe(true);
  });

  it("2. 非房主发起投票，过半后生效", () => {
    const { room, act } = setup();
    act(1, { type: "VOTE_KICK", seat: 3 }, 1000);
    expect(room.file.vote?.yes).toEqual([1]);
    act(2, { type: "VOTE_KICK", seat: 3 }, 2000);
    expect(room.file.players[3].bot).toBe(true);
    expect(room.file.vote).toBeNull();
  });

  it("3. 房主被接替后，房主交给第一个真人", () => {
    const { room, act } = setup();
    act(1, { type: "VOTE_KICK", seat: 0 }, 1000);
    act(2, { type: "VOTE_KICK", seat: 0 }, 2000);
    expect(room.file.players[0].bot).toBe(true);
    expect(room.hostSeat()).toBe(1);
    act(1, { type: "TAKEOVER", seat: 3 });
    expect(room.file.players[3].bot).toBe(true);
  });

  it("4. 非法操作全部被拒", () => {
    const dir = mkdtempSync(join(tmpdir(), "ps-afk-pre-"));
    dirs.push(dir);
    const pre = PSRoom.create("PS24", dir);
    const c0 = pre.claim("甲");
    pre.claim("乙");
    expect(() => pre.action(c0.token, pre.file.version, 1, { type: "TAKEOVER", seat: 1 })).toThrow("当前不能托管");

    const { room, act } = setup();
    expect(() => act(0, { type: "TAKEOVER", seat: 0 })).toThrow("不能托管这个座位");
    expect(() => act(1, { type: "TAKEOVER", seat: 2 })).toThrow("只有房主可以操作");
    act(1, { type: "VOTE_KICK", seat: 2 }, 1000);
    expect(() => act(3, { type: "VOTE_KICK", seat: 0 }, 1500)).toThrow("正在进行的托管投票");
    act(0, { type: "TAKEOVER", seat: 2 });
    expect(() => act(0, { type: "TAKEOVER", seat: 2 })).toThrow("不能托管这个座位");
  });

  it("5. 撤回 / 我还在 / 60秒过期", () => {
    const { room, act } = setup();
    act(1, { type: "VOTE_KICK", seat: 2 }, 1000);
    act(2, { type: "VOTE_NO" }, 1500);
    expect(room.file.vote).toBeNull();

    act(1, { type: "VOTE_KICK", seat: 2 }, 2000);
    act(1, { type: "VOTE_NO" }, 2500);
    expect(room.file.vote).toBeNull();

    act(1, { type: "VOTE_KICK", seat: 2 }, 3000);
    expect(room.expireVote(62_999)).toBe(false);
    expect(room.expireVote(63_000)).toBe(true);
    expect(room.file.vote).toBeNull();
  });

  it("6. 被移出者旧凭证操作被拒且不泄露手牌，重进被拒", () => {
    const { room, tokens, act } = setup();
    act(0, { type: "TAKEOVER", seat: 1 });
    expect(() => room.action(tokens[1], room.file.version, 99, { type: "NEXT_ROUND" })).toThrow("入座凭证无效");
    const snap = room.snapshot(tokens[1]);
    expect(snap.kicked).toBe(true);
    expect(snap.view).toBeNull();
    expect(() => room.claim("新人")).toThrow("对局已开始");
  });

  it("7. 人机接替后能替当前行动玩家出牌，且 REMATCH 清空 kicked 与 vote", () => {
    const { room, tokens, act } = setup();
    const cur = waitingFor(room.file.state!)[0];
    if (cur === 0) {
      act(1, { type: "VOTE_KICK", seat: 0 }, 1000);
      act(2, { type: "VOTE_KICK", seat: 0 }, 2000);
    } else {
      act(0, { type: "TAKEOVER", seat: cur });
    }
    const before = room.file.version;
    expect(room.botTick(Date.now() + 5000)).toBe(true);
    expect(room.file.version).toBeGreaterThan(before);

    room.file.state!.phase = "FINISHED";
    const hostIdx = room.hostSeat();
    act(hostIdx, { type: "REMATCH" });
    expect(room.file.kicked).toEqual([]);
    expect(room.file.vote).toBeNull();
    expect(room.isKicked(tokens[cur])).toBe(false);
  });
});
