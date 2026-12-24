import { RETURN_MS } from "../src/empty-table.ts";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LTRoom, LTRoomStore } from "../src/lt-rooms.ts";

const dirs: string[] = [];
function makeRoom(n = 4) {
  const dir = mkdtempSync(join(tmpdir(), "lt-afk-"));
  dirs.push(dir);
  const store = new LTRoomStore(dir);
  // 房主固定是建房的人（最早入座者）。洗座是随机的，这里重开到建房者恰好坐 0 号位，
  // 让下面「tokens[0] 是房主」的用例保持成立。
  let r = store.create();
  for (let attempt = 0; ; attempt++) {
    const rawTokens = Array.from({ length: n }, (_, i) => r.claim(`玩家${i + 1}`));
    r.lobby(rawTokens[0], { type: "START" });
    if (r.file.lineup[0] === r.file.players[0].playerId || attempt > 200) break;
    r = store.create();
  }
  // 按开局洗牌后的 lineup 顺序排列 token，tokens[seat] 对应座位 seat
  const tokens = r.file.lineup.map((id) => r.file.players.find((p) => p.playerId === id)!.token!);
  const playerAt = (seat: number) => r.file.players.find((p) => p.playerId === r.file.lineup[seat])!;
  return { r, tokens, playerAt };
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe("骗子酒馆 挂机接替与投票", () => {
  it("1. 房主直接让人机接替，旧凭证失效，轮到他时人机能接着走", () => {
    const { r, tokens, playerAt } = makeRoom(4);
    const oldTok = tokens[1];
    r.lobby(tokens[0], { type: "TAKEOVER", seat: 1 });
    expect(playerAt(1).bot).toBe(true);
    expect(playerAt(1).token).not.toBe(oldTok);
    expect(r.idByToken(oldTok)).toBeNull();
    expect(() => r.apply(oldTok, { type: "CALL", version: r.file.commands.length })).toThrow("NOT_SEATED");
    // 强制轮到被接替的人，人机必须能立刻行动
    (r.state as { turn: number }).turn = 1;
    expect(r.botTick(Date.now())).toBe(true);
  });

  it("2. 非房主发起投票，过半后生效", () => {
    const { r, tokens, playerAt } = makeRoom(4);
    r.lobby(tokens[1], { type: "VOTE_KICK", seat: 2 }, 1000);
    expect(r.file.vote?.need).toBe(2);
    expect(r.file.vote?.yes).toEqual([1]);
    expect(playerAt(2).bot).toBeFalsy();
    r.lobby(tokens[3], { type: "VOTE_KICK", seat: 2 }, 2000);
    expect(playerAt(2).bot).toBe(true);
    expect(r.file.vote).toBeNull();
  });

  it("3. 房主被接替后，房主自动移交第一个真人", () => {
    const { r, tokens, playerAt } = makeRoom(4);
    r.lobby(tokens[1], { type: "VOTE_KICK", seat: 0 }, 1000);
    r.lobby(tokens[2], { type: "VOTE_KICK", seat: 0 }, 2000);
    expect(playerAt(0).bot).toBe(true);
    const nextHost = r.file.players.find((p) => !p.bot)!.playerId;
    expect(r.hostId()).toBe(nextHost);
    const hs = r.file.lineup.indexOf(nextHost);
    const other = [1, 2, 3].find((x) => x !== hs)!;
    const snap1 = r.snapshot(nextHost);
    expect(snap1.players.find((p) => p.playerId === nextHost)?.host).toBe(true);
    expect(snap1.players.find((p) => p.playerId === playerAt(0).playerId)?.host).toBe(false);
    r.lobby(tokens[hs], { type: "TAKEOVER", seat: other });
    expect(playerAt(other).bot).toBe(true);
  });

  it("4. 非法操作被拒（踢自己、踢人机、非房主直接接替、开局前、并发投票）", () => {
    const dir = mkdtempSync(join(tmpdir(), "lt-afk-pre-"));
    dirs.push(dir);
    const pre = new LTRoomStore(dir).create();
    const t0 = pre.claim("甲");
    const t1 = pre.claim("乙");
    expect(() => pre.lobby(t0, { type: "TAKEOVER", seat: 1 })).toThrow("NOT_STARTED");
    expect(() => pre.lobby(t1, { type: "VOTE_KICK", seat: 0 })).toThrow("NOT_STARTED");

    const { r, tokens } = makeRoom(4);
    expect(() => r.lobby(tokens[0], { type: "TAKEOVER", seat: 0 })).toThrow("BAD_ACTION");
    expect(() => r.lobby(tokens[1], { type: "TAKEOVER", seat: 2 })).toThrow("HOST_ONLY");
    expect(() => r.lobby(tokens[1], { type: "VOTE_KICK", seat: 1 })).toThrow("BAD_ACTION");

    r.lobby(tokens[1], { type: "VOTE_KICK", seat: 2 }, 1000);
    expect(() => r.lobby(tokens[3], { type: "VOTE_KICK", seat: 0 }, 1500)).toThrow("VOTE_BUSY");

    r.lobby(tokens[0], { type: "TAKEOVER", seat: 2 });
    expect(() => r.lobby(tokens[1], { type: "VOTE_KICK", seat: 2 })).toThrow("BAD_ACTION");
  });

  it("5. 发起人撤回、被投者点「我还在」、60 秒超时过期", () => {
    const { r, tokens, playerAt } = makeRoom(4);
    r.lobby(tokens[1], { type: "VOTE_KICK", seat: 2 }, 1000);
    r.lobby(tokens[1], { type: "VOTE_NO" }, 1500);
    expect(r.file.vote).toBeNull();

    r.lobby(tokens[1], { type: "VOTE_KICK", seat: 2 }, 2000);
    r.lobby(tokens[2], { type: "VOTE_NO" }, 2500);
    expect(r.file.vote).toBeNull();

    r.lobby(tokens[1], { type: "VOTE_KICK", seat: 2 }, 3000);
    expect(r.snapshot(playerAt(1).playerId, 64_000).vote).toBeNull();
  });

  it("6. 被移出的人带旧凭证拿到 kicked 快照且无手牌，快照不泄露人机 token", () => {
    const { r, tokens, playerAt } = makeRoom(4);
    const oldTok = tokens[2];
    r.lobby(tokens[0], { type: "TAKEOVER", seat: 2 });
    const ks = r.snapshot(null, Date.now(), oldTok);
    expect(ks.kicked).toBe(true);
    expect(ks.mySeat).toBeNull();
    expect(ks.view).toBeNull();
    const hostSnap = r.snapshot(playerAt(0).playerId);
    expect(JSON.stringify(hostSnap)).not.toContain(playerAt(2).token!);
  });

  it("7. 终局后清空 kicked，移除托管人机后原玩家可重新加入下一局", () => {
    const { r, tokens, playerAt } = makeRoom(4);
    const oldTok = tokens[2];
    r.lobby(tokens[0], { type: "TAKEOVER", seat: 2 });
    (r.state as { phase: string }).phase = "FINISHED";
    const botId = playerAt(2).playerId;
    r.lobby(tokens[0], { type: "REMOVE_BOT", playerId: botId });
    const newTok = r.claim("回归玩家");
    r.lobby(tokens[0], { type: "START" });
    expect(r.file.kicked).toEqual([]);
    expect(r.snapshot(null, Date.now(), oldTok).kicked).toBeUndefined();
    expect(r.idByToken(newTok)).toBeTruthy();
  });
});

describe("全桌掉线再陆续回来", () => {
  it("骗子酒馆：先回来的人不会触发代打，这一步至少再留 25 秒，重启后也还在", () => {
    const store = new LTRoomStore(mkdtempSync(join(tmpdir(), "lt-back-"))), r = store.create(), tokens = ["甲", "乙"].map(n => r.claim(n)); r.lobby(tokens[0]!, { type: "START" });
    const ids = tokens.map(t => r.idByToken(t)!), now = r.state!.deadline! + 60_000;
    expect(r.present).toBe(false); ids.forEach(id => { r.connections.set(id, 0); r.awaySince.set(id, now - 90_000); }); expect(r.present).toBe(false);
    r.awaySince.delete(ids[0]!); expect(r.welcomeBack(now)).toBe(true); r.connections.set(ids[0]!, 1); expect(r.present).toBe(true);
    expect(r.tick(now + RETURN_MS - 1)).toBe(false); expect(r.botTick(now + RETURN_MS - 1)).toBe(false); expect(r.file.commands).toHaveLength(0);
    const again = new LTRoom(structuredClone(r.file)); expect(again.state!.deadline).toBe(now + RETURN_MS);
    const { deadlineHold: _, ...old } = structuredClone(r.file); expect(new LTRoom(old).state!.deadline).toBe(now - 60_000);
    expect(r.tick(now + RETURN_MS)).toBe(true); expect(new LTRoom(structuredClone(r.file)).state!.deadline).toBe(r.state!.deadline);
  });
});
