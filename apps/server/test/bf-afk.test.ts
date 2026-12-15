import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CLASSES, RACES } from "../../../packages/boss-fighters/src/index.ts";
import { BFRoomStore } from "../src/bf-rooms.ts";

const dirs: string[] = [];
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "bf-afk-"));
  dirs.push(dir);
  const store = new BFRoomStore(dir);
  const room = store.create();
  const t0 = room.claim("房主甲");
  const t1 = room.claim("玩家乙");
  const t2 = room.claim("玩家丙");
  const t3 = room.claim("玩家丁");
  const tokens = [t0, t1, t2, t3];
  for (let i = 0; i < 4; i++) {
    room.lobby(tokens[i], { type: "PICK", race: RACES[i], cls: CLASSES[i % CLASSES.length] });
  }
  room.lobby(t0, { type: "START" });
  const ids = room.file.seats.map((s) => s.id);
  return { room, tokens, ids };
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe("魔王试炼挂机托管", () => {
  it("1. 房主直接让人机接替", () => {
    const { room, tokens, ids } = setup();
    room.afk(tokens[0], { type: "TAKEOVER", target: ids[1] });
    expect(room.file.seats[1].bot).toBe(true);
    expect(room.idByToken(tokens[1])).toBeNull();
    expect(room.isKicked(tokens[1])).toBe(true);
    expect(room.snapshot(null, Date.now(), tokens[1]).kicked).toBe(true);
  });

  it("2. 非房主发起投票，过半后生效", () => {
    const { room, tokens, ids } = setup();
    room.afk(tokens[1], { type: "VOTE_KICK", target: ids[3] }, 1000);
    expect(room.file.vote?.yes).toEqual([ids[1]]);
    room.afk(tokens[2], { type: "VOTE_KICK", target: ids[3] }, 2000);
    expect(room.file.seats[3].bot).toBe(true);
    expect(room.file.vote).toBeNull();
  });

  it("3. 房主被接替后，房主交给第一个真人", () => {
    const { room, tokens, ids } = setup();
    room.afk(tokens[1], { type: "VOTE_KICK", target: ids[0] }, 1000);
    room.afk(tokens[2], { type: "VOTE_KICK", target: ids[0] }, 2000);
    expect(room.file.seats[0].bot).toBe(true);
    expect(room.hostId()).toBe(ids[1]);
    room.afk(tokens[1], { type: "TAKEOVER", target: ids[3] });
    expect(room.file.seats[3].bot).toBe(true);
  });

  it("4. 非法操作全部被拒", () => {
    const dir = mkdtempSync(join(tmpdir(), "bf-afk-pre-"));
    dirs.push(dir);
    const store = new BFRoomStore(dir);
    const pre = store.create();
    const pt0 = pre.claim("甲");
    pre.claim("乙");
    const pids = pre.file.seats.map((s) => s.id);
    expect(() => pre.afk(pt0, { type: "TAKEOVER", target: pids[1] })).toThrow("BAD_ACTION");

    const { room, tokens, ids } = setup();
    expect(() => room.afk(tokens[0], { type: "TAKEOVER", target: ids[0] })).toThrow("BAD_ACTION");
    expect(() => room.afk(tokens[1], { type: "TAKEOVER", target: ids[2] })).toThrow("HOST_ONLY");
    room.afk(tokens[1], { type: "VOTE_KICK", target: ids[2] }, 1000);
    expect(() => room.afk(tokens[3], { type: "VOTE_KICK", target: ids[0] }, 1500)).toThrow("VOTE_ACTIVE");
    room.afk(tokens[0], { type: "TAKEOVER", target: ids[2] });
    expect(() => room.afk(tokens[0], { type: "TAKEOVER", target: ids[2] })).toThrow("BAD_ACTION");
  });

  it("5. 撤回 / 我还在 / 60秒过期", () => {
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

  it("6. 被移出者旧凭证操作被拒且不泄露手牌", () => {
    const { room, tokens, ids } = setup();
    room.afk(tokens[0], { type: "TAKEOVER", target: ids[1] });
    expect(() => room.apply(tokens[1], { type: "END_ACTIONS", version: room.file.commands.length })).toThrow("NOT_SEATED");
    const snap = room.snapshot(null, Date.now(), tokens[1]);
    expect(snap.kicked).toBe(true);
    expect(snap.view).toBeNull();
  });

  it("7. 人机接替后能替玩家继续行动", () => {
    const { room, tokens, ids } = setup();
    room.apply(tokens[0], { type: "CHOOSE_STARTER", starter: 1, version: room.file.commands.length });
    room.afk(tokens[0], { type: "TAKEOVER", target: ids[1] });
    const c = room.botMove();
    expect(c).not.toBeNull();
  });
});
