import { describe, it, expect } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TWRoom, TW_IMAGE_WAIT_MS, TW_PAIR_MS, TW_GRACE_MS, botPairs } from "../src/tw-rooms.ts";

describe("双胞胎人机", () => {
  it("在线真人玩家存在时：先等图片加载完再启动 90 秒倒计时，且超时兜底不卡死", () => {
    let t = 2_000_000;
    const r = TWRoom.create("EFGH", mkdtempSync(join(tmpdir(), "tw-img")), { clock: () => t });
    const { token, playerId } = r.claim("我");
    r.connections.set(playerId, 1);
    let seq = 0;
    const act = (a: any) => r.action(token, ++seq, a, t);
    act({ type: "SET_SETTINGS", count: 3 });
    act({ type: "ADD_BOT" });
    act({ type: "ADD_BOT" });
    act({ type: "READY" });
    act({ type: "START" });
    // 刚开局：倒计时尚未开始，snapshot 提示 waitingImages
    expect(r.file.deadline).toBeNull();
    expect(r.snapshot(token, t).waitingImages).toBe(true);
    // 客户端图片就绪后立即启动 90 秒倒计时
    t += 800;
    act({ type: "IMAGES_READY" });
    expect(r.file.deadline).toBe(t + TW_PAIR_MS + TW_GRACE_MS);
    expect(r.snapshot(token, t).waitingImages).toBeUndefined();

    // 再测兜底：若不发 IMAGES_READY，达到 TW_IMAGE_WAIT_MS 后 tick 自动启动倒计时
    let t2 = 3_000_000;
    const r2 = TWRoom.create("JKLM", mkdtempSync(join(tmpdir(), "tw-img2")), { clock: () => t2 });
    const c2 = r2.claim("慢网玩家");
    r2.connections.set(c2.playerId, 1);
    let seq2 = 0;
    const act2 = (a: any) => r2.action(c2.token, ++seq2, a, t2);
    act2({ type: "SET_SETTINGS", count: 3 });
    act2({ type: "ADD_BOT" });
    act2({ type: "ADD_BOT" });
    act2({ type: "READY" });
    act2({ type: "START" });
    expect(r2.file.deadline).toBeNull();
    t2 += TW_IMAGE_WAIT_MS;
    expect(r2.tick(t2)).toBe(true);
    expect(r2.file.deadline).toBe(t2 + TW_PAIR_MS + TW_GRACE_MS);
  });
  it("整批未撞图片由服务器同步延长停留，房主仍能提前揭下一组", () => {
    let t = 4_000_000;
    const r = TWRoom.create("ABCD", mkdtempSync(join(tmpdir(), "tw-reveal")), { clock: () => t });
    const tokens = [r.claim("甲").token];
    const seq = [0, 0, 0];
    const act = (seat: number, action: any) => r.action(tokens[seat], ++seq[seat], action, t);
    act(0, { type: "SET_SETTINGS", count: 3 });
    tokens.push(r.claim("乙").token, r.claim("丙").token);
    for (let i = 0; i < 3; i++) act(i, {type: "READY"});
    act(0, {type: "START"});
    const plans = [[[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]], [[0, 1], [2, 3], [4, 6], [5, 7], [8, 9]], [[0, 1], [2, 4], [3, 5], [6, 8], [7, 10]]];
    plans.forEach((pairs, seat) => { pairs.forEach(([a,b]) => act(seat, {type: "PAIR", a,b})); act(seat, {type: "SUBMIT"}); });
    t = r.file.deadline!;
    expect(r.tick(t)).toBe(true);
    const shown = r.file.state!.revealIndex;
    expect(shown).toBe(8);
    const deadline = r.file.deadline!;
    t += 5000; // 旧版本此时已经会跳过这批图片
    expect(r.tick(t)).toBe(false);
    expect(r.file.state!.revealIndex).toBe(shown);
    t = deadline - 1;
    expect(r.tick(t)).toBe(false);
    t++;
    expect(r.tick(t)).toBe(true);
    expect(r.file.state!.revealIndex).toBe(shown + 1);
    const matchDeadline = r.file.deadline!;
    expect(matchDeadline).toBeGreaterThan(t + 3000);
    act(0, {type: "REVEAL_NEXT"});
    expect(r.file.state!.revealIndex).toBe(shown + 2);
  });
  it("人机配 5 对且互不重复", () => {
    const slots = ["tw001", "tw002", "tw003", "tw004", "tw005", "tw006", "tw007", "tw008", "tw009", "tw010", "tw011"];
    const p = botPairs(slots, 42);
    expect(p.length).toBe(5);
    expect(new Set(p.flat()).size).toBe(10);
  });
  it("1 人 + 2 人机能打完 4 轮", () => {
    let t = 1_000_000;
    const r = TWRoom.create("ABCD", mkdtempSync(join(tmpdir(), "tw")), { clock: () => t });
    const { token } = r.claim("我");
    let seq = 0;
    const act = (a: any) => r.action(token, ++seq, a, t);
    act({ type: "SET_SETTINGS", count: 3 });
    act({ type: "ADD_BOT" });
    act({ type: "ADD_BOT" });
    expect(r.file.players.filter((p) => p.bot).length).toBe(2);
    act({ type: "READY" });
    act({ type: "START" });
    for (let i = 0; i < 2000 && r.file.state!.phase !== "FINISHED"; i++) {
      const st = r.file.state!;
      if (st.phase === "PAIRING" && !st.submitted[0]) {
        for (let k = 0; k < 5; k++) act({ type: "PAIR", a: k * 2, b: k * 2 + 1 });
        act({ type: "SUBMIT" });
      }
      if (st.phase === "ROUND_END" && !st.nextReady.includes(0)) act({ type: "NEXT_ROUND" });
      t += 1000;
      r.tick(t);
    }
    expect(r.file.state!.phase).toBe("FINISHED");
    expect(r.file.state!.answers.every((round) => round.every((a) => a.pairs.length === 5))).toBe(true);
  });
});
