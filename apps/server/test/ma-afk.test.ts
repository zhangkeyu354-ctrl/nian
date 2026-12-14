import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MARoomStore } from "../src/ma-rooms.ts";

const dirs: string[] = [];
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "ma-afk-"));
  dirs.push(dir);
  const store = new MARoomStore(dir);
  const room = store.create();
  const t0 = room.claim("房主甲");
  const t1 = room.claim("玩家乙");
  const t2 = room.claim("玩家丙");
  const t3 = room.claim("玩家丁");
  room.lobby(t0, { type: "START" });
  const ids = room.file.players.map((p) => p.playerId);
  return { store, room, tokens: [t0, t1, t2, t3], ids };
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe("魔法运动员挂机托管", () => {
  it("1. 房主直接让人机接替", () => {
    const { room, tokens, ids } = setup();
    room.afk(tokens[0], { type: "TAKEOVER", target: ids[1] });
    expect(room.file.players[1].bot).toBe(true);
    expect(room.idByToken(tokens[1])).toBeNull();
    expect(room.isKicked(tokens[1])).toBe(true);
    expect(room.snapshot(null, Date.now(), tokens[1]).kicked).toBe(true);
  });

  it("2. 非房主发起投票，过半后生效", () => {
    const { room, tokens, ids } = setup();
    // 除被投者外 3 个真人，需要 floor(3/2)+1 = 2 票
    room.afk(tokens[1], { type: "VOTE_KICK", target: ids[3] }, 1000);
    expect(room.file.vote?.yes).toEqual([ids[1]]);
    expect(room.file.players[3].bot).toBeFalsy();
    room.afk(tokens[2], { type: "VOTE_KICK", target: ids[3] }, 2000);
    expect(room.file.players[3].bot).toBe(true);
    expect(room.file.vote).toBeNull();
  });

  it("3. 房主被接替后，房主交给第一个真人", () => {
    const { room, tokens, ids } = setup();
    room.afk(tokens[1], { type: "VOTE_KICK", target: ids[0] }, 1000);
    room.afk(tokens[2], { type: "VOTE_KICK", target: ids[0] }, 2000);
    expect(room.file.players[0].bot).toBe(true);
    expect(room.hostId()).toBe(ids[1]);
    expect(room.snapshot(ids[1]).players.find((p) => p.playerId === ids[1])?.host).toBe(true);
    // 新房主可以直接接替别人
    room.afk(tokens[1], { type: "TAKEOVER", target: ids[3] });
    expect(room.file.players[3].bot).toBe(true);
  });

  it("4. 非法操作全部被拒（踢自己/踢人机/开局前/结束后/同时第二个投票）", () => {
    const dir = mkdtempSync(join(tmpdir(), "ma-afk-pre-"));
    dirs.push(dir);
    const store = new MARoomStore(dir);
    const pre = store.create();
    const pt0 = pre.claim("甲");
    const pt1 = pre.claim("乙");
    const pids = pre.file.players.map((p) => p.playerId);
    expect(() => pre.afk(pt0, { type: "TAKEOVER", target: pids[1] })).toThrow("BAD_ACTION");

    const { room, tokens, ids } = setup();
    expect(() => room.afk(tokens[0], { type: "TAKEOVER", target: ids[0] })).toThrow("BAD_ACTION");
    expect(() => room.afk(tokens[1], { type: "TAKEOVER", target: ids[2] })).toThrow("HOST_ONLY");
    room.afk(tokens[1], { type: "VOTE_KICK", target: ids[2] }, 1000);
    expect(() => room.afk(tokens[3], { type: "VOTE_KICK", target: ids[0] }, 1500)).toThrow("VOTE_ACTIVE");
    room.afk(tokens[0], { type: "TAKEOVER", target: ids[2] });
    expect(() => room.afk(tokens[0], { type: "TAKEOVER", target: ids[2] })).toThrow("BAD_ACTION");
  });

  it("5. 撤回 / 改为不同意 / 我还在 / 60秒过期", () => {
    const { room, tokens, ids } = setup();
    room.afk(tokens[1], { type: "VOTE_KICK", target: ids[2] }, 1000);
    room.afk(tokens[2], { type: "VOTE_NO" }, 1500);
    expect(room.file.vote).toBeNull();

    room.afk(tokens[1], { type: "VOTE_KICK", target: ids[2] }, 2000);
    room.afk(tokens[1], { type: "VOTE_NO" }, 2500);
    expect(room.file.vote).toBeNull();

    room.afk(tokens[1], { type: "VOTE_KICK", target: ids[2] }, 3000);
    expect(room.expireVote(62_999)).toBe(false);
    expect(room.expireVote(63_000)).toBe(true);
    expect(room.file.vote).toBeNull();
  });

  it("6. 被移出的人用旧凭证发操作被拒，快照不泄露手牌，重进被拒", () => {
    const { room, tokens, ids } = setup();
    room.afk(tokens[0], { type: "TAKEOVER", target: ids[1] });
    expect(() => room.apply(tokens[1], room.file.commands.length, { type: "DRAFT", racer: "banana" })).toThrow("NOT_SEATED");
    expect(() => room.afk(tokens[1], { type: "VOTE_KICK", target: ids[2] })).toThrow("NOT_SEATED");
    const snap = room.snapshot(null, Date.now(), tokens[1]);
    expect(snap.kicked).toBe(true);
    expect(snap.view).toBeNull();
    expect(snap.mySeat).toBeNull();
    expect(() => room.claim("新人")).toThrow("ALREADY_STARTED");
  });

  it("7. 人机接替后能替当前行动玩家继续走，不卡死", () => {
    const { room, tokens } = setup();
    const first = room.state!.draft!.order[0];
    const firstIdx = room.file.players.findIndex((p) => p.playerId === first);
    const hostIdx = firstIdx === 0 ? 1 : 0;
    if (firstIdx === 0) {
      room.afk(tokens[1], { type: "VOTE_KICK", target: first }, 1000);
      room.afk(tokens[2], { type: "VOTE_KICK", target: first }, 2000);
    } else {
      room.afk(tokens[hostIdx], { type: "TAKEOVER", target: first });
    }
    const before = room.file.commands.length;
    expect(room.botStep()).toBe(true);
    expect(room.file.commands.length).toBe(before + 1);
  });
});
