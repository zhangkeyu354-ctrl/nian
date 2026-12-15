import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CBRoom, CBRoomStore, CB_MAX_PLAYERS } from "../src/cb-rooms.ts";

const dirs: string[] = [];
function makeRoom(n = 4) {
  const dir = mkdtempSync(join(tmpdir(), "cb-afk-"));
  dirs.push(dir);
  const store = new CBRoomStore(dir);
  const r = store.create();
  const tokens = Array.from({ length: n }, (_, i) => r.claim(`玩家${i + 1}`));
  r.lobby(tokens[0], { type: "START" });
  return { r, tokens };
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe("卡波 挂机接替与投票", () => {
  it("1. 房主直接让人机接替，旧凭证失效，人机能接着走", () => {
    const { r, tokens } = makeRoom(4);
    const oldTok = tokens[1];
    r.lobby(tokens[0], { type: "TAKEOVER", seat: 1 });
    expect(r.file.players[1].bot).toBe(true);
    expect(r.file.players[1].token).not.toBe(oldTok);
    expect(r.idByToken(oldTok)).toBeNull();
    expect(() => r.apply(oldTok, { type: "LOOK", idx: [0, 1], version: r.file.commands.length })).toThrow("NOT_SEATED");
    // 卡波开局处于 LOOK 阶段，人机 seat 1 应该能立刻执行 LOOK
    expect(r.botTick(Date.now() + 5000)).toBe(true);
  });

  it("2. 非房主发起投票，过半后生效", () => {
    const { r, tokens } = makeRoom(4);
    // 4 人局投 1 人，其余 3 真人，need = floor(3/2)+1 = 2
    r.lobby(tokens[1], { type: "VOTE_KICK", seat: 2 }, 1000);
    expect(r.file.vote?.need).toBe(2);
    expect(r.file.vote?.yes).toEqual([1]);
    expect(r.file.players[2].bot).toBeFalsy();
    r.lobby(tokens[3], { type: "VOTE_KICK", seat: 2 }, 2000);
    expect(r.file.players[2].bot).toBe(true);
    expect(r.file.vote).toBeNull();
  });

  it("3. 房主被接替后，房主自动移交第一个真人", () => {
    const { r, tokens } = makeRoom(4);
    r.lobby(tokens[1], { type: "VOTE_KICK", seat: 0 }, 1000);
    r.lobby(tokens[2], { type: "VOTE_KICK", seat: 0 }, 2000);
    expect(r.file.players[0].bot).toBe(true);
    expect(r.hostId()).toBe(r.file.players[1].playerId);
    const snap1 = r.snapshot(r.file.players[1].playerId);
    expect(snap1.players[1].host).toBe(true);
    expect(snap1.players[0].host).toBe(false);
    // 新房主可以直接接替别人
    r.lobby(tokens[1], { type: "TAKEOVER", seat: 3 });
    expect(r.file.players[3].bot).toBe(true);
  });

  it("4. 非法操作被拒（踢自己、踢人机、非房主直接接替、开局前、并发投票）", () => {
    const dir = mkdtempSync(join(tmpdir(), "cb-afk-pre-"));
    dirs.push(dir);
    const pre = new CBRoomStore(dir).create();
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
    const { r, tokens } = makeRoom(4);
    r.lobby(tokens[1], { type: "VOTE_KICK", seat: 2 }, 1000);
    r.lobby(tokens[1], { type: "VOTE_NO" }, 1500);
    expect(r.file.vote).toBeNull();

    r.lobby(tokens[1], { type: "VOTE_KICK", seat: 2 }, 2000);
    r.lobby(tokens[2], { type: "VOTE_NO" }, 2500);
    expect(r.file.vote).toBeNull();

    r.lobby(tokens[1], { type: "VOTE_KICK", seat: 2 }, 3000);
    expect(r.snapshot(r.file.players[1].playerId, 64_000).vote).toBeNull();
  });

  it("6. 被移出的人带旧凭证拿到 kicked 快照且无手牌，快照不泄露人机 token", () => {
    const { r, tokens } = makeRoom(4);
    const oldTok = tokens[2];
    r.lobby(tokens[0], { type: "TAKEOVER", seat: 2 });
    const ks = r.snapshot(null, Date.now(), oldTok);
    expect(ks.kicked).toBe(true);
    expect(ks.mySeat).toBeNull();
    expect(ks.view).toBeNull();
    // 任何人的快照都不能包含人机 token
    const hostSnap = r.snapshot(r.file.players[0].playerId);
    expect(JSON.stringify(hostSnap)).not.toContain(r.file.players[2].token!);
  });

  it("7. 满房终局释放托管位，重启后旧凭证仍无效、原玩家可同房重新加入", () => {
    const { r, tokens } = makeRoom(CB_MAX_PLAYERS);
    const code = r.code;
    const hostId = r.hostId()!;
    r.file.wins[hostId] = 2;
    const oldTok = tokens[2];
    r.lobby(tokens[0], { type: "TAKEOVER", seat: 2 });
    // 模拟终局
    (r.state as { phase: string }).phase = "FINISHED";
    expect(r.hasTakenOverToken(oldTok)).toBe(true);
    expect(r.snapshot(null, Date.now(), oldTok).kicked).toBeUndefined();
    expect(() => r.claim("玩家3")).toThrow("ROOM_FULL");
    // 移除托管人机
    const botId = r.file.players[2].playerId;
    r.lobby(tokens[0], { type: "REMOVE_BOT", playerId: botId });
    expect(r.file.stage).toBe("lobby");
    expect(r.state).toBeNull();
    const restored = new CBRoom(JSON.parse(JSON.stringify(r.file)));
    expect(restored.code).toBe(code);
    expect(restored.file.wins[hostId]).toBe(2);
    expect(restored.hasTakenOverToken(oldTok)).toBe(true);
    expect(restored.idByToken(oldTok)).toBeNull();
    const newTok = restored.claim("玩家3");
    restored.lobby(tokens[0], { type: "START" });
    expect(restored.file.kicked).toEqual([]);
    expect(restored.snapshot(null, Date.now(), oldTok).kicked).toBeUndefined();
    expect(restored.hasTakenOverToken(oldTok)).toBe(true);
    expect(restored.idByToken(oldTok)).toBeNull();
    expect(restored.idByToken(newTok)).toBeTruthy();
  });
});
