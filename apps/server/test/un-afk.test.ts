import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { UNRoomStore } from "../src/un-rooms.ts";

/** UNO 挂机处理：7 项核心单元测试（对照 sk-afk.test.ts） */
function setup(humans = 4) {
  const store = new UNRoomStore(mkdtempSync(join(tmpdir(), "unafk-")));
  const r = store.create();
  const toks: string[] = [];
  for (let i = 0; i < humans; i++) toks.push(r.claim("玩家" + i));
  r.lobby(toks[0], { type: "START" });
  return { r, toks };
}

describe("UNO 挂机处理", () => {
  it("1. 房主可以让人机直接接替挂机玩家，原玩家被移出，人机继续打", () => {
    const { r, toks } = setup(4);
    const turnSeat = r.state!.turn;
    const target = turnSeat === 0 ? 1 : turnSeat;
    r.apply(toks[0], { type: "TAKEOVER", seat: target, version: r.file.commands.length });
    const targetId = r.file.lineup[target];
    expect(r.file.players.find((p) => p.playerId === targetId)?.bot).toBe(true);
    expect(r.snapshot(null, Date.now(), toks[target]).kicked).toBe(true);
    expect(() => r.apply(toks[target], { type: "DRAW", version: r.file.commands.length })).toThrow();
    // 轮到被接替的人时，人机能立刻接着行动
    (r.state as { turn: number }).turn = target;
    expect(r.botTick(Date.now() + 60_000)).toBe(true);
  });

  it("2. 非房主不能直接接替，只能投票；过半才生效", () => {
    const { r, toks } = setup(5);
    expect(() => r.apply(toks[1], { type: "TAKEOVER", seat: 3, version: 0 })).toThrow();
    r.apply(toks[1], { type: "VOTE_KICK", seat: 3, version: 0 });
    expect(r.snapshot(r.idByToken(toks[1])).vote).toMatchObject({ target: 3, votes: 1, need: 3 });
    r.apply(toks[2], { type: "VOTE_KICK", seat: 3, version: 0 });
    expect(r.file.players[3].bot).toBeFalsy();
    r.apply(toks[4], { type: "VOTE_KICK", seat: 3, version: 0 });
    expect(r.file.players[3].bot).toBe(true);
    expect(r.snapshot(r.idByToken(toks[1])).vote).toBeNull();
  });

  it("3. 房主挂机被投票接替后，房主自动交给下一位真人", () => {
    const { r, toks } = setup(3);
    r.apply(toks[1], { type: "VOTE_KICK", seat: 0, version: 0 });
    r.apply(toks[2], { type: "VOTE_KICK", seat: 0, version: 0 });
    expect(r.file.players[0].bot).toBe(true);
    expect(r.hostId()).toBe(r.file.players[1].playerId);
    expect(r.snapshot(r.idByToken(toks[1])).players.find((p) => p.playerId === r.file.players[1].playerId)?.host).toBe(true);
    // 新房主可以直接让人机接替座位 2
    r.apply(toks[1], { type: "TAKEOVER", seat: 2, version: 0 });
    expect(r.file.players[2].bot).toBe(true);
  });

  it("4. 不能移出自己、不能对人机投票、开局前不能用", () => {
    const { r, toks } = setup(3);
    expect(() => r.apply(toks[0], { type: "TAKEOVER", seat: 0, version: 0 })).toThrow();
    r.apply(toks[0], { type: "TAKEOVER", seat: 1, version: 0 });
    expect(() => r.apply(toks[2], { type: "VOTE_KICK", seat: 1, version: 0 })).toThrow();
    const store = new UNRoomStore(mkdtempSync(join(tmpdir(), "unafk-")));
    const fresh = store.create();
    const a = fresh.claim("甲");
    fresh.claim("乙");
    expect(() => fresh.apply(a, { type: "TAKEOVER", seat: 1, version: 0 })).toThrow();
  });

  it("5. 发起人可以撤回投票，被投者点「我还在」立刻取消", () => {
    const { r, toks } = setup(5);
    r.apply(toks[1], { type: "VOTE_KICK", seat: 3, version: 0 });
    r.apply(toks[1], { type: "VOTE_NO", version: 0 });
    expect(r.snapshot(r.idByToken(toks[1])).vote).toBeNull();
    r.apply(toks[1], { type: "VOTE_KICK", seat: 3, version: 0 });
    r.apply(toks[3], { type: "VOTE_NO", version: 0 });
    expect(r.snapshot(r.idByToken(toks[1])).vote).toBeNull();
  });

  it("6. 被移出的人：旧凭证操作被拒、刷新仍是被移出、对局中不能重进、token 不泄露", () => {
    const { r, toks } = setup(4);
    r.apply(toks[0], { type: "TAKEOVER", seat: 2, version: 0 });
    expect(() => r.apply(toks[2], { type: "VOTE_KICK", seat: 1, version: 0 })).toThrow();
    for (let i = 0; i < 3; i++) {
      const snap = r.snapshot(null, Date.now(), toks[2]);
      expect(snap.kicked).toBe(true);
      expect(snap.view).toBeNull();
      expect(snap.mySeat).toBeNull();
    }
    expect(() => r.claim("玩家2")).toThrow();
    expect(() => r.claim("新名字")).toThrow();
    expect(JSON.stringify(r.snapshot(r.idByToken(toks[0])))).not.toContain(r.file.players[2].token!);
  });

  it("7. 本局结束→再来一局清空投票与被移出→房主移除托管人机→原玩家可重新加入", () => {
    const { r, toks } = setup(4);
    r.apply(toks[0], { type: "TAKEOVER", seat: 2, version: 0 });
    r.apply(toks[1], { type: "VOTE_KICK", seat: 0, version: 0 });
    (r.state as { phase: string }).phase = "FINISHED";
    expect(() => r.apply(toks[1], { type: "VOTE_KICK", seat: 0, version: 0 })).toThrow();
    r.lobby(toks[0], { type: "START" });
    expect(r.file.vote).toBeNull();
    expect(r.file.kicked).toEqual([]);
    expect(r.file.players[2].bot).toBe(true);
    // 下一局结束后移除托管人机，原玩家可重新加入
    (r.state as { phase: string }).phase = "FINISHED";
    r.lobby(toks[0], { type: "REMOVE_BOT", playerId: r.file.players[2].playerId });
    const backTok = r.claim("玩家2");
    expect(r.snapshot(r.idByToken(backTok), Date.now(), backTok).kicked).toBeFalsy();
    expect(r.snapshot(r.idByToken(backTok), Date.now(), backTok).mySeat).not.toBeNull();
    // 旧凭证不会顶掉新座位，也不再显示被移出
    expect(r.snapshot(null, Date.now(), toks[2]).mySeat).toBeNull();
    expect(r.snapshot(null, Date.now(), toks[2]).kicked).toBeFalsy();
  });
});
