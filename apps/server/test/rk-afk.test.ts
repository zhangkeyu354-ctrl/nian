import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { RKRoom } from "../src/rk-rooms.ts";
import { SeatReclaim } from "../src/reclaim.ts";

const dirs: string[] = [];
function makeRoom(n = 4) {
  const dir = mkdtempSync(join(tmpdir(), "rk-afk-"));
  dirs.push(dir);
  const r = RKRoom.create("RK22", dir, { allowFixedSeed: true });
  const tokens: string[] = [];
  const seqs = new Map<string, number>();
  const act = (tok: string, action: any, now = Date.now()) => {
    const next = (seqs.get(tok) ?? 0) + 1;
    seqs.set(tok, next);
    return r.action(tok, r.file.version, next, action, now);
  };
  const c0 = r.claim("玩家1");
  tokens.push(c0.token);
  act(c0.token, { type: "SET_SETTINGS", count: n });
  for (let i = 1; i < n; i++) tokens.push(r.claim(`玩家${i + 1}`).token);
  for (const tok of tokens) act(tok, { type: "READY" });
  act(tokens[0], { type: "START", seed: 42 });
  return { r, tokens, act };
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe("拉密 挂机接替与投票", () => {
  it("1. 房主直接让人机接替，旧凭证失效，轮到他时人机能接着走", () => {
    const { r, tokens, act } = makeRoom(4);
    const oldTok = tokens[1];
    act(tokens[0], { type: "TAKEOVER", seat: 1 });
    expect(r.file.players[1].bot).toBe("normal");
    expect(r.file.players[1].token).toBeNull();
    expect(r.me(oldTok)).toBeUndefined();
    expect(() => act(oldTok, { type: "DRAW" })).toThrow("入座凭证无效");
    // 强制轮到 seat 1，人机必须能行动
    (r.file.state as { current: number }).current = 1;
    r.connections.set(r.file.players[0].id, 1);
    const t0 = Date.now();
    expect(r.botTick(t0)).toBe(false); // 首次登记 botDue
    expect(r.botTick(t0 + 4000)).toBe(true); // 到点自动执行
  });

  it("2. 非房主发起投票，过半后生效", () => {
    const { r, tokens, act } = makeRoom(4);
    act(tokens[1], { type: "VOTE_KICK", seat: 2 }, 1000);
    expect(r.file.vote?.need).toBe(2);
    expect(r.file.vote?.yes).toEqual([1]);
    expect(r.file.players[2].bot).toBeUndefined();
    act(tokens[3], { type: "VOTE_KICK", seat: 2 }, 2000);
    expect(r.file.players[2].bot).toBe("normal");
    expect(r.file.vote).toBeNull();
  });

  it("3. 房主被接替后，房主自动移交第一个真人", () => {
    const { r, tokens, act } = makeRoom(4);
    act(tokens[1], { type: "VOTE_KICK", seat: 0 }, 1000);
    act(tokens[2], { type: "VOTE_KICK", seat: 0 }, 2000);
    expect(r.file.players[0].bot).toBe("normal");
    expect(r.hostId()).toBe(r.file.players[1].id);
    const snap1 = r.snapshot(tokens[1]);
    expect(snap1.hostId).toBe(r.file.players[1].id);
    act(tokens[1], { type: "TAKEOVER", seat: 3 });
    expect(r.file.players[3].bot).toBe("normal");
  });

  it("4. 非法操作被拒（踢自己、踢人机、非房主直接接替、开局前、并发投票）", () => {
    const dir = mkdtempSync(join(tmpdir(), "rk-afk-pre-"));
    dirs.push(dir);
    const pre = RKRoom.create("RK33", dir);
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
    expect(r.file.players[2].token).toBeNull();
  });

  it("7. 终局回到大厅后移除托管人机，原玩家可重新加入并开下一局", () => {
    const { r, tokens, act } = makeRoom(4);
    const oldTok = tokens[2];
    act(tokens[0], { type: "TAKEOVER", seat: 2 });
    // 回到大厅状态
    r.file.state = null;
    const botId = r.file.players[2].id;
    act(tokens[0], { type: "REMOVE_BOT", playerId: botId });
    const cNew = r.claim("玩家3");
    for (const p of r.file.players) p.ready = true;
    act(tokens[0], { type: "START", seed: 99 });
    expect(r.file.kicked).toEqual([]);
    expect(r.snapshot(oldTok).kicked).toBeUndefined();
    expect(r.me(cNew.token)).toBeTruthy();
  });

  it("8. 换设备同名认领托管座位时提示人机在打", () => {
    const { r, tokens, act } = makeRoom(4);
    act(tokens[0], { type: "TAKEOVER", seat: 2 });
    const reclaim = new SeatReclaim(
      { game: "rk", code: r.code },
      () => r.file.players.map((p) => ({ id: p.id, name: p.name, token: p.token, online: false, bot: !!p.bot })),
      () => r.hostId(),
      () => [],
      () => "unused",
    );
    expect(() => reclaim.request("玩家3", { connected: true } as any)).toThrow("这个座位现在由人机在打");
  });
});
