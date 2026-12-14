import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { BARoom } from "../src/ba-rooms.ts";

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
  it("1. 房主直接让人机接替，旧凭证失效，轮到他时人机能接着走", () => {
    const { r, tokens } = makeRoom();
    const target = r.file.round!.currentActor === 0 ? 1 : r.file.round!.currentActor!;
    const oldTok = tokens[target];
    r.afk(tokens[0], { type: "TAKEOVER", seat: target });
    expect(r.file.players[target].bot).toBe(true);
    expect(r.file.players[target].token).not.toBe(oldTok);
    expect(() => r.act(oldTok, { roundId: r.file.roundId, actionId: "x", expectedVersion: r.file.version, turnId: r.file.round!.turnId, action: { kind: "PASS" } })).toThrow("invalid seat token");
    (r.file.round as { currentActor: number }).currentActor = target;
    expect(r.tick(Date.now())).toBe(true);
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

  it("7. 下一局开始清空 kicked，旧凭证不再显示被移出", () => {
    const { r, tokens } = makeRoom();
    const oldTok = tokens[2];
    r.afk(tokens[0], { type: "TAKEOVER", seat: 2 });
    r.file.phase = "RESULT";
    r.file.players[2].ready = true;
    r.ready(tokens[0], true, "n0");
    r.ready(tokens[1], true, "n1");
    r.ready(tokens[3], true, "n3");
    expect(r.file.kicked).toEqual([]);
    expect(r.snapshot(oldTok).kicked).toBeUndefined();
  });
});
