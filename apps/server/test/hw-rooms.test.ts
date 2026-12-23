// 画物语联机：隐私（抓每个座位收到的全部 socket 数据逐条检查）、非法请求、超时、断线重连。
import { describe, it, expect } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as clientIo, type Socket } from "socket.io-client";
import { attachHuaWuYu, HWRoom, HW_PHASE_MS, phaseMs, poolFor } from "../src/hw-rooms.ts";
import { CARD_BY_ID } from "../../../packages/hua-wu-yu/src/index.ts";
import { existsSync } from "node:fs";
import type { HWSnapshot } from "../../../packages/shared/src/hw-protocol.ts";

async function setup(n: number) {
  const dir = mkdtempSync(join(tmpdir(), "hw-"));
  const http = createServer();
  const io = new Server(http);
  let now = 1_000_000;
  const attached = attachHuaWuYu(io, dir, { maxRooms: 5, idleMs: 600_000, allowFixedSeed: true, clock: () => now, tickMs: 60_000 });
  await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(http.address() as { port: number }).port}`;
  const clients: { s: Socket; token: string; seq: number; got: string[]; last: HWSnapshot | null }[] = [];
  const ask = (s: Socket, ev: string, data: unknown) => s.timeout(3000).emitWithAck(ev, data) as Promise<any>;
  let code = "";
  for (let i = 0; i < n; i++) {
    const s = clientIo(url, { transports: ["websocket"] });
    await new Promise<void>((r) => s.once("connect", r));
    const c = { s, token: "", seq: 1, got: [] as string[], last: null as HWSnapshot | null };
    s.on("hw:update", (snap: HWSnapshot) => { c.got.push(JSON.stringify(snap)); c.last = snap; });
    if (!i) code = (await ask(s, "hw:create", {})).code;
    const claim = await ask(s, "hw:claim", { code, name: "玩家" + i });
    expect(claim.ok).toBe(true);
    c.token = claim.token;
    c.got.push(JSON.stringify(claim.snapshot));
    clients.push(c);
  }
  const act = async (i: number, action: unknown) => {
    const c = clients[i];
    const a = await ask(c.s, "hw:action", { code, token: c.token, version: 0, seq: c.seq, action });
    if (a.ok) c.seq++;
    if (a.snapshot) { c.got.push(JSON.stringify(a.snapshot)); c.last = a.snapshot; }
    return a;
  };
  const settle = () => new Promise((r) => setTimeout(r, 80));
  const close = async () => {
    clients.forEach((c) => c.s.disconnect());
    attached.close();
    await new Promise<void>((r) => io.close(() => r()));
    rmSync(dir, { recursive: true, force: true });
  };
  return { attached, clients, act, settle, close, code: () => code, room: () => attached.rooms.get(code)!, advance: (ms: number) => { now += ms; attached.tick(); } };
}

describe("画物语联机", () => {
  it("隐私：揭晓前别人的手牌、说书人的牌、归属、投票都不出现在任何人收到的数据里", async () => {
    const t = await setup(4);
    try {
      expect((await t.act(0, { type: "SET_SETTINGS", count: 4, mode: "text", target: 30 })).ok).toBe(true);
      for (let i = 0; i < 4; i++) await t.act(i, { type: "READY" });
      expect((await t.act(0, { type: "START", seed: 42 })).ok).toBe(true);
      await t.settle();
      const st = () => t.room().file.state!;
      const teller = st().storyteller;
      const others = [0, 1, 2, 3].filter((i) => i !== teller);
      const story = st().hands[teller][0];
      expect((await t.act(teller, { type: "TELL", card: story, clue: "风停了" })).ok).toBe(true);
      const subs: string[] = [];
      for (const i of others) {
        const card = st().hands[i][0];
        subs[i] = card;
        expect((await t.act(i, { type: "SUBMIT", cards: [card] })).ok).toBe(true);
      }
      await t.settle();
      expect(st().phase).toBe("VOTE");
      // 第一个人投说书人
      const storySlot = st().table.findIndex((x) => x.owner === teller);
      expect((await t.act(others[0], { type: "VOTE", slot: storySlot })).ok).toBe(true);
      await t.settle();
      // 揭晓前：逐个座位检查收到的全部数据
      const s = st();
      for (let i = 0; i < 4; i++) {
        const all = t.clients[i].got.join("\n");
        for (let j = 0; j < 4; j++) if (j !== i) for (const card of s.hands[j]) expect(all.includes(card), `座位 ${i} 看到了 ${j} 的手牌`).toBe(false);
        for (const card of s.deck.slice(0, 30)) expect(all.includes(card)).toBe(false);
        expect(all.includes('"owner"'), `座位 ${i} 看到了归属`).toBe(false);
        if (i !== teller) {
          // 摊开前不能出现说书人的牌：只看 VOTE 之前的数据
          const beforeVote = t.clients[i].got.filter((x) => !x.includes('"phase":"VOTE"')).join("\n");
          expect(beforeVote.includes(story)).toBe(false);
        }
        if (i !== others[0]) expect(t.clients[i].last!.view!.myVote).toBeNull();
      }
      // 投票只能传位置：多余字段被拒
      expect((await t.act(others[1], { type: "VOTE", slot: 0, card: story })).error).toBe("请求含不允许的字段");
      // 不能投自己
      const mine = st().table.findIndex((x) => x.owner === others[1]);
      expect((await t.act(others[1], { type: "VOTE", slot: mine })).error).toContain("不能投自己");
      // 重复投票被拒
      expect((await t.act(others[0], { type: "VOTE", slot: storySlot })).error).toContain("已经投过");
      // 投票超时：没投的当弃票，进入揭晓，之后归属公开
      t.advance(phaseMs(t.room().file.state!) + 1);
      await t.settle();
      expect(st().phase).toBe("REVEAL");
      expect(t.clients[others[2]].last!.view!.last!.table.some((x) => x.owner === teller)).toBe(true);
      expect(st().score[teller]).toBe(3);
    } finally {
      await t.close();
    }
  });

  it("出牌超时替没交的人随机交；说书超时本轮作废并换下一位", async () => {
    const t = await setup(3);
    try {
      await t.act(0, { type: "SET_SETTINGS", count: 3, mode: "voice", target: 20 });
      for (let i = 0; i < 3; i++) await t.act(i, { type: "READY" });
      await t.act(0, { type: "START", seed: 5 });
      const st = () => t.room().file.state!;
      const first = st().storyteller;
      t.advance(HW_PHASE_MS.TELL + 1);
      expect(st().phase).toBe("REVEAL");
      expect(st().log[0].kind).toBe("void");
      t.advance(phaseMs(t.room().file.state!) + 1);
      expect(st().phase).toBe("TELL");
      expect(st().storyteller).toBe((first + 1) % 3);
      const teller = st().storyteller;
      expect((await t.act(teller, { type: "TELL", card: st().hands[teller][0], clue: "" })).ok).toBe(true);
      t.advance(HW_PHASE_MS.SUBMIT + 1);
      expect(st().phase).toBe("VOTE");
      expect(st().table).toHaveLength(5);
    } finally {
      await t.close();
    }
  });

  it("只有房主能开局；生产房间不能指定种子；对局中不能改设置", () => {
    const dir = mkdtempSync(join(tmpdir(), "hw-r-"));
    try {
      const r = HWRoom.create("ABCD", dir);
      const a = r.claim("甲"), b = r.claim("乙"), c = r.claim("丙");
      r.action(a.token, 1, { type: "SET_SETTINGS", count: 3, mode: "text", target: 30 });
      expect(() => r.action(b.token, 1, { type: "SET_SETTINGS", count: 3, mode: "text", target: 30 })).toThrow("只有房主");
      expect(() => r.action(a.token, 2, { type: "SET_SETTINGS", count: 3, mode: "text", target: 25 })).toThrow("20、30 或 40");
      r.action(a.token, 2, { type: "READY" }); r.action(b.token, 1, { type: "READY" }); r.action(c.token, 1, { type: "READY" });
      expect(() => r.action(a.token, 3, { type: "START", seed: 1 })).toThrow("不能指定种子");
      r.action(a.token, 3, { type: "START" });
      expect(r.file.state!.hands.every((h) => h.length === 7)).toBe(true);
      expect(() => r.action(a.token, 4, { type: "SET_SETTINGS", count: 3, mode: "text", target: 30 })).toThrow("对局中不能");
      expect(r.file.usedCards!.length).toBe(21);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("画物语玩法设置", () => {
  it("玩法限制人数；旧设置没有玩法按经典；组队 8 人开局每人 4 张", () => {
    const dir = mkdtempSync(join(tmpdir(), "hw-v-"));
    try {
      const r = HWRoom.create("ABCE", dir);
      const host = r.claim("房主").token;
      expect(() => r.action(host, 1, { type: "SET_SETTINGS", count: 9, mode: "text", target: 30 })).toThrow("经典模式只能 3–8 人玩");
      expect(() => r.action(host, 1, { type: "SET_SETTINGS", count: 9, mode: "text", target: 30, variant: "teams" })).toThrow("组队模式只能 8、10、12 人玩");
      expect(() => r.action(host, 1, { type: "SET_SETTINGS", count: 8, mode: "text", target: 30, variant: "solo" as never })).toThrow("玩法无效");
      r.action(host, 1, { type: "SET_SETTINGS", count: 8, mode: "text", target: 30, variant: "teams" });
      // 只改人数不带玩法时保留原来的玩法
      expect(() => r.action(host, 2, { type: "SET_SETTINGS", count: 9, mode: "text", target: 30 })).toThrow("组队模式");
      const ts = [host, ...Array.from({ length: 7 }, (_, i) => r.claim("玩家" + i).token)];
      ts.forEach((t, i) => r.action(t, i === 0 ? 2 : 1, { type: "READY" }));
      r.action(host, 3, { type: "START" });
      expect(r.file.state!.variant).toBe("teams");
      expect(r.file.state!.hands.every((h) => h.length === 4)).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("12 人双票、派对也只发有插画的卡", () => {
    expect(poolFor(12, "double").every((id) => CARD_BY_ID.get(id)?.art)).toBe(true);
    expect(poolFor(12, "party").every((id) => CARD_BY_ID.get(id)?.art)).toBe(true);
  });
});

describe("画物语卡图", () => {
  it("3–8 人都只发有插画的卡，且每张都有图片文件", () => {
    for (let n = 3; n <= 8; n++) {
      const pool = poolFor(n);
      expect(pool.length).toBeGreaterThanOrEqual(n * 7);
      for (const id of pool) {
        expect(CARD_BY_ID.get(id)?.art).toBe(true);
        expect(existsSync(join(__dirname, "../../web/public/assets/hua-wu-yu/cards", `${id}-512.webp`))).toBe(true);
      }
    }
  }, 30_000); // Windows 上遍历大量图片文件较慢，默认 5 秒会超时
});
