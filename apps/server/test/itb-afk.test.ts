import { describe, expect, it } from "vitest";
import { createGame } from "../../../packages/im-the-boss/src/index.ts";
import { itbApplyAfk, itbExpireVote, itbHostId, itbIsKicked, type Room } from "../src/itb-rooms.ts";

function setup(): Room {
  const players = [
    { id: "p0", name: "房主甲", token: "tok0", ready: true },
    { id: "p1", name: "玩家乙", token: "tok1", ready: true },
    { id: "p2", name: "玩家丙", token: "tok2", ready: true },
    { id: "p3", name: "玩家丁", token: "tok3", ready: true },
  ];
  return {
    code: "ITB23",
    host: "p0",
    players,
    state: createGame(players.map(p => ({ id: p.id, name: p.name })), 42),
    version: 1,
    receipts: {},
    updated: Date.now(),
  };
}

describe("我是大老板挂机托管", () => {
  it("1. 房主直接让人机接替", () => {
    const r = setup();
    itbApplyAfk(r, "tok0", { type: "TAKEOVER", target: "p1" });
    expect(r.players[1].bot).toBe(true);
    expect(r.players[1].token).not.toBe("tok1");
    expect(itbIsKicked(r, "tok1")).toBe(true);
  });

  it("2. 非房主发起投票，过半后生效", () => {
    const r = setup();
    itbApplyAfk(r, "tok1", { type: "VOTE_KICK", target: "p3" }, 1000);
    expect(r.vote?.yes).toEqual(["p1"]);
    itbApplyAfk(r, "tok2", { type: "VOTE_KICK", target: "p3" }, 2000);
    expect(r.players[3].bot).toBe(true);
    expect(r.vote).toBeNull();
  });

  it("3. 房主被接替后，房主交给第一个真人", () => {
    const r = setup();
    itbApplyAfk(r, "tok1", { type: "VOTE_KICK", target: "p0" }, 1000);
    itbApplyAfk(r, "tok2", { type: "VOTE_KICK", target: "p0" }, 2000);
    expect(r.players[0].bot).toBe(true);
    expect(itbHostId(r)).toBe("p1");
    expect(r.host).toBe("p1");
    itbApplyAfk(r, "tok1", { type: "TAKEOVER", target: "p3" });
    expect(r.players[3].bot).toBe(true);
  });

  it("4. 非法操作全部被拒", () => {
    const pre = setup();
    pre.state = null;
    expect(() => itbApplyAfk(pre, "tok0", { type: "TAKEOVER", target: "p1" })).toThrow("当前不能托管");

    const r = setup();
    expect(() => itbApplyAfk(r, "tok0", { type: "TAKEOVER", target: "p0" })).toThrow("不能托管自己");
    expect(() => itbApplyAfk(r, "tok1", { type: "TAKEOVER", target: "p2" })).toThrow("只有房主可以操作");
    itbApplyAfk(r, "tok1", { type: "VOTE_KICK", target: "p2" }, 1000);
    expect(() => itbApplyAfk(r, "tok3", { type: "VOTE_KICK", target: "p0" }, 1500)).toThrow("正在进行的托管投票");
    itbApplyAfk(r, "tok0", { type: "TAKEOVER", target: "p2" });
    expect(() => itbApplyAfk(r, "tok0", { type: "TAKEOVER", target: "p2" })).toThrow("不能托管");
  });

  it("5. 撤回 / 我还在 / 60秒过期", () => {
    const r = setup();
    itbApplyAfk(r, "tok1", { type: "VOTE_KICK", target: "p2" }, 1000);
    itbApplyAfk(r, "tok2", { type: "VOTE_NO" }, 1500);
    expect(r.vote).toBeNull();

    itbApplyAfk(r, "tok1", { type: "VOTE_KICK", target: "p2" }, 2000);
    itbApplyAfk(r, "tok1", { type: "VOTE_NO" }, 2500);
    expect(r.vote).toBeNull();

    itbApplyAfk(r, "tok1", { type: "VOTE_KICK", target: "p2" }, 3000);
    expect(itbExpireVote(r, 62_999)).toBe(false);
    expect(itbExpireVote(r, 63_000)).toBe(true);
    expect(r.vote).toBeNull();
  });

  it("6. 被移出者旧凭证操作被拒", () => {
    const r = setup();
    itbApplyAfk(r, "tok0", { type: "TAKEOVER", target: "p1" });
    expect(() => itbApplyAfk(r, "tok1", { type: "VOTE_KICK", target: "p2" })).toThrow("座位凭证无效");
  });

  it("7. 终局后不能托管", () => {
    const r = setup();
    r.state!.phase = "finished";
    expect(() => itbApplyAfk(r, "tok0", { type: "TAKEOVER", target: "p1" })).toThrow("当前不能托管");
  });
});
