import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { BARoom, type BAFile } from "../src/ba-rooms.ts";

const dirs: string[] = [];
function makeRoom() {
  const dir = mkdtempSync(join(tmpdir(), "ba-afk-"));
  dirs.push(dir);
  const r = BARoom.create("BA22", dir);
  const tokens = Array.from({ length: 4 }, (_, i) => r.claim(`玩家${i + 1}`).token);
  tokens.forEach((tok, i) => r.ready(tok, true, `r-${i}`));
  return { r, tokens };
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe("双黑A五十K 挂机接替与投票", () => {
  it("1. 房主直接让人机接替，旧凭证失效；被托管座位先手空牌墩时人机实际出合法牌并推进回合", () => {
    const { r, tokens } = makeRoom();
    const target = r.file.round!.currentActor!;
    const oldTok = tokens[target];
    if (target === 0) {
      r.afk(tokens[1], { type: "VOTE_KICK", seat: 0 }, 1000);
      r.afk(tokens[2], { type: "VOTE_KICK", seat: 0 }, 2000);
    } else {
      r.afk(tokens[0], { type: "TAKEOVER", seat: target });
    }
    expect(r.file.players[target].bot).toBe(true);
    expect(r.file.players[target].token).not.toBe(oldTok);
    expect(() => r.act(oldTok, { roundId: r.file.roundId, actionId: "x", expectedVersion: r.file.version, turnId: r.file.round!.turnId, action: { kind: "PASS" } })).toThrow("invalid seat token");
    // 固定前提：被托管座位轮到先手且桌面无牌
    expect(r.file.round!.currentActor).toBe(target);
    expect(r.file.round!.lastPlay).toBeNull();
    const beforeTurn = r.file.round!.turnId;
    const beforeHand = r.file.round!.hands[target].length;
    expect(r.tick(Date.now())).toBe(true);
    expect(r.file.round!.lastPlay).not.toBeNull();
    expect(r.file.round!.lastPlay!.actor).toBe(target);
    expect(r.file.round!.lastPlay!.cards.length).toBeGreaterThan(0);
    expect(r.file.round!.hands[target].length).toBeLessThan(beforeHand);
    expect(r.file.round!.turnId).toBeGreaterThan(beforeTurn);
    expect(r.file.round!.currentActor).not.toBe(target);
  });

  it("2. 非房主发起投票，过半后生效", () => {
    const { r, tokens } = makeRoom();
    r.afk(tokens[1], { type: "VOTE_KICK", seat: 2 }, 1000);
    expect(r.file.vote?.need).toBe(2);
    expect(r.file.vote?.yes).toEqual([1]);
    expect(r.file.players[2].bot).toBeFalsy();
    r.afk(tokens[3], { type: "VOTE_KICK", seat: 2 }, 2000);
    expect(r.file.players[2].bot).toBe(true);
    expect(r.file.vote).toBeNull();
  });

  it("3. 房主被接替后，房主自动移交第一个真人", () => {
    const { r, tokens } = makeRoom();
    r.afk(tokens[1], { type: "VOTE_KICK", seat: 0 }, 1000);
    r.afk(tokens[2], { type: "VOTE_KICK", seat: 0 }, 2000);
    expect(r.file.players[0].bot).toBe(true);
    expect(r.hostId()).toBe(r.file.players[1].id);
    expect(r.snapshot(tokens[1]).hostId).toBe(r.file.players[1].id);
    r.afk(tokens[1], { type: "TAKEOVER", seat: 3 });
    expect(r.file.players[3].bot).toBe(true);
  });

  it("4. 非法操作被拒（踢自己、踢人机、非房主直接接替、开局前、并发投票）", () => {
    const dir = mkdtempSync(join(tmpdir(), "ba-afk-pre-"));
    dirs.push(dir);
    const pre = BARoom.create("BA33", dir);
    const t0 = pre.claim("甲").token;
    const t1 = pre.claim("乙").token;
    expect(() => pre.afk(t0, { type: "TAKEOVER", seat: 1 })).toThrow("not in game");
    expect(() => pre.afk(t1, { type: "VOTE_KICK", seat: 0 })).toThrow("not in game");

    const { r, tokens } = makeRoom();
    expect(() => r.afk(tokens[0], { type: "TAKEOVER", seat: 0 })).toThrow();
    expect(() => r.afk(tokens[1], { type: "TAKEOVER", seat: 2 })).toThrow("host only");
    expect(() => r.afk(tokens[1], { type: "VOTE_KICK", seat: 1 })).toThrow();

    r.afk(tokens[1], { type: "VOTE_KICK", seat: 2 }, 1000);
    expect(() => r.afk(tokens[3], { type: "VOTE_KICK", seat: 0 }, 1500)).toThrow("vote busy");

    r.afk(tokens[0], { type: "TAKEOVER", seat: 2 });
    expect(() => r.afk(tokens[1], { type: "VOTE_KICK", seat: 2 })).toThrow("bot");
  });

  it("5. 发起人撤回、被投者点「我还在」、60 秒超时过期", () => {
    const { r, tokens } = makeRoom();
    r.afk(tokens[1], { type: "VOTE_KICK", seat: 2 }, 1000);
    r.afk(tokens[1], { type: "VOTE_NO" }, 1500);
    expect(r.file.vote).toBeNull();

    r.afk(tokens[1], { type: "VOTE_KICK", seat: 2 }, 2000);
    r.afk(tokens[2], { type: "VOTE_NO" }, 2500);
    expect(r.file.vote).toBeNull();

    r.afk(tokens[1], { type: "VOTE_KICK", seat: 2 }, 3000);
    expect(r.snapshot(tokens[1], 64_000).vote).toBeNull();
  });

  it("6. 被移出的人带旧凭证拿到 kicked 快照且无手牌，快照不泄露人机 token", () => {
    const { r, tokens } = makeRoom();
    const oldTok = tokens[2];
    r.afk(tokens[0], { type: "TAKEOVER", seat: 2 });
    const ks = r.snapshot(oldTok);
    expect(ks.kicked).toBe(true);
    expect(ks.self).toBeNull();
    expect(ks.round).toBeNull();
    const hostSnap = r.snapshot(tokens[0]);
    expect(JSON.stringify(hostSnap)).not.toContain(r.file.players[2].token);
  });

  it("7. 跨阶段：结算页、下一局及服务重启后，被托管者旧凭证始终显示已被移出且不能操作", () => {
    const { r, tokens } = makeRoom();
    const oldTok = tokens[2];
    r.afk(tokens[0], { type: "TAKEOVER", seat: 2 });

    // 结算页
    r.file.phase = "RESULT";
    r.file.players[2].ready = true;
    r.save();
    const resSnap = r.snapshot(oldTok);
    expect(resSnap.kicked).toBe(true);
    expect(resSnap.self).toBeNull();
    expect(resSnap.round).toBeNull();

    // 下一局
    r.ready(tokens[0], true, "n0");
    r.ready(tokens[1], true, "n1");
    r.ready(tokens[3], true, "n3");
    expect(r.file.phase).toBe("PLAY");
    const nextSnap = r.snapshot(oldTok);
    expect(nextSnap.kicked).toBe(true);
    expect(nextSnap.self).toBeNull();
    expect(nextSnap.round).toBeNull();
    expect(() => r.act(oldTok, { roundId: r.file.roundId, actionId: "after-next", expectedVersion: r.file.version, turnId: r.file.round!.turnId, action: { kind: "PASS" } })).toThrow("invalid seat token");

    // 服务重启后从 JSON 恢复
    const raw = JSON.parse(readFileSync(join(r.directory, `${r.file.code}.json`), "utf8")) as BAFile;
    const restored = new BARoom(raw, r.directory);
    expect(restored.isKicked(oldTok)).toBe(true);
    const restartSnap = restored.snapshot(oldTok);
    expect(restartSnap.kicked).toBe(true);
    expect(restartSnap.self).toBeNull();
    expect(restartSnap.round).toBeNull();
    expect(() => restored.act(oldTok, { roundId: restored.file.roundId, actionId: "after-restart", expectedVersion: restored.file.version, turnId: restored.file.round!.turnId, action: { kind: "PASS" } })).toThrow("invalid seat token");
  });
});
