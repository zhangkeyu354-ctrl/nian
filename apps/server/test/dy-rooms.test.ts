import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { choose } from "../../../packages/collect/src/bot.ts";
import { viewFor } from "../../../packages/collect/src/engine.ts";
import type { DySnapshot, Settings } from "../../../packages/collect/src/protocol.ts";
import { attachDy, DY_LIMIT, DY_OFFLINE_MS, DyRooms } from "../src/dy-rooms.ts";
import { collectParty } from "../src/party-adapters/dy.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "dy-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的派对房 */
function offline(names = ["甲", "乙"], bots = 0, settings: Partial<Settings> = {}) {
  let now = 1_000_000; const dir = folder(), store = new DyRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1); const ids = room.file.players.map(p => p.id), state = () => room.file.state!;
  room.command(ids[0], { type: "SETTINGS", settings }, true); room.command(ids[0], { type: "START" }, true);
  const wait = (ms: number, by = 300) => { for (let t = 0; t < ms; t += by) { now += by; room.tick(); } };
  const over = () => state().step === "over", play = (stop = over) => { for (let k = 0; !stop(); k++) { expect(k).toBeLessThan(6000); const s = state(), p = room.file.players[s.active]; if (!p.bot && s.step !== "round") room.command(p.id, choose(viewFor(s), s.active, () => 0), true); else wait(300); } };
  return { store, dir, room, ids, state, wait, play, now: () => now };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachDy(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  return { store, open, api: (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("dy:" + e, p) };
}
describe("小动物大眼萌房间", () => {
  it("真实连接：入座、开局、牌堆不外传、没轮到不能动、旧操作不算", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), { code } = await f.api(a, "create", {}), A = await f.api(a, "claim", { code, name: "房主" }), B = await f.api(b, "claim", { code, name: "客人" }), room = f.store.get(code)!, act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await act(b, B.token, { type: "ADD_BOT" })).ok).toBe(false); expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "SETTINGS", settings: { team: true } })).ok).toBe(true); expect((await act(a, A.token, { type: "START" })).error).toContain("4 个人"); await act(a, A.token, { type: "SETTINGS", settings: { team: false } }); expect((await act(a, A.token, { type: "SETTINGS", settings: { peacock: "是" } })).ok).toBe(false);
    expect((await act(a, A.token, { type: "SEAT", target: B.playerId ?? room.file.players[1].id, to: 0 })).ok).toBe(true); expect(room.file.players[0].name).toBe("客人"); await act(a, A.token, { type: "SEAT", target: room.file.players[0].id, to: 1 });
    expect((await act(a, A.token, { type: "START" })).ok).toBe(true); const s = room.file.state!, turn = s.active, mine = [[a, A], [b, B]][turn] as [Socket, { token: string }], other = [[a, A], [b, B]][1 - turn] as [Socket, { token: string }], go = { type: "DRAW", deck: 0, at: s.seq };
    expect((await act(other[0], other[1].token, go)).ok).toBe(false); expect((await act(mine[0], other[1].token, go)).ok).toBe(false); expect((await act(b, B.token, { type: "SAY", n: 99 })).ok).toBe(false); expect((await act(b, B.token, { type: "SAY", n: 1 })).ok).toBe(true);
    const snap = (await f.api(b, "join", { code, token: B.token })).snapshot as DySnapshot, text = JSON.stringify(snap); expect(snap.view!.decks).toEqual([32, 32]); expect(text).not.toContain(A.token); expect(text).not.toContain(JSON.stringify(s.decks[0].slice(0, 4)).slice(1, -1));
    expect((await act(mine[0], mine[1].token, go, 0)).ok).toBe(true); expect((await act(mine[0], mine[1].token, { type: "BACK", deck: 0, at: go.at })).ok).toBe(false); expect(room.file.state!.step).toBe("choose"); expect((await f.api(await f.open(), "claim", { code, name: "迟到" })).ok).toBe(false);
  });
  it.each([[{}, 2, 0], [{}, 2, 3], [{ peacock: true }, 1, 2], [{ mantis: true }, 1, 1], [{ team: true, peacock: true, mantis: true }, 2, 2]] as [Partial<Settings>, number, number][])("玩法 %o，%i 个真人加 %i 个电脑，从头打到底", { timeout: 60_000 }, (o, n, bots) => {
    const f = offline(["甲", "乙"].slice(0, n), bots, o); f.play(); const r = collectParty(f.store).result!(f.room.code)!; expect(r.finished).toBe(true); expect(r.points).toHaveLength(f.room.playerCount); expect(f.state().winners).toHaveLength(o.team ? 2 : 1); expect(collectParty(f.store).result!("ZZZZ")).toBeNull();
  });
  it("没人动：到点电脑替他走，能一直走到打完", { timeout: 60_000 }, () => { const f = offline(["甲", "乙"], 1); f.play(() => !f.room.file.players[f.state().active].bot && f.state().step === "draw"); f.wait(3000); const q = f.state().seq; f.wait(DY_LIMIT.draw * 1000 - 9000); expect(f.state().seq).toBe(q); f.wait(12_000); expect(f.state().seq).toBeGreaterThan(q); for (let i = 0; i < 600 && f.state().step !== "over"; i++) f.wait(90_000, 1500); expect(f.state().step).toBe("over"); });
  it("掉线满 45 秒才代打，回来就停；桌上没有真人就停表", () => {
    const f = offline(["甲", "乙"]); f.play(() => f.state().active === 1 && f.state().step === "draw"); f.wait(5000); f.room.connections.delete(f.ids[1]); f.wait(4000); const v = f.room.file.version; expect(f.room.snapshot().wait!.offline).toBe(1); f.wait(15_000); expect(f.room.file.version).toBe(v); f.wait(DY_OFFLINE_MS); expect(f.room.file.version).toBeGreaterThan(v); expect(f.room.snapshot().players[1].auto).toBe(true);
    f.room.connections.set(f.ids[1], 1); expect(f.room.snapshot().players[1].auto).toBeUndefined(); f.room.connections.clear(); f.wait(400); const w = f.room.file.version; f.wait(900_000, 5000); expect(f.room.file.version).toBe(w);
  });
  it("一轮打完：真人都看过就开下一轮，没人按也会自己往下走", () => {
    const f = offline(["甲", "乙"], 1);
    // 测试可瞬间提交多条合法操作，服务器仍会等积累的演出结束才开始回合倒计时。
    // 用公开的倒计时来观察演出结束；设上限，避免真实卡住时测试无限等待。
    const waitForCountdown = (f: ReturnType<typeof offline>) => {
      const round = f.state().round;
      for (let i = 0; f.room.snapshot().wait!.seconds >= DY_LIMIT.round; i++) {
        expect(i, "回合演出迟迟未完成").toBeLessThan(600);
        f.wait(300);
        expect(f.state().round).toBe(round);
      }
      const timer = f.room.snapshot().wait!;
      expect(timer.total).toBe(DY_LIMIT.round);
      expect(timer.seconds).toBe(DY_LIMIT.round - 1);
      return timer.seconds;
    };
    f.play(() => f.state().step === "round");
    const r = f.state().round;
    waitForCountdown(f);
    f.room.command(f.ids[0], { type: "READY" }, true);
    f.wait(6000); expect(f.state().round).toBe(r);
    f.room.command(f.ids[1], { type: "READY" }, true);
    f.wait(1500); expect(f.state().round).toBe(r + 1);

    f.play(() => f.state().step === "round" || f.state().step === "over");
    // 两胜即结束，随机牌局可能第2轮直接终局。即便如此，也必测一次无人确认的自动换轮。
    const timed = f.state().step === "round" ? f : offline(["甲", "乙"], 1);
    if (timed !== f) timed.play(() => timed.state().step === "round");
    const round = timed.state().round;
    const seconds = waitForCountdown(timed);
    expect(timed.state().ready).toEqual([]);
    timed.wait((seconds - 2) * 1000);
    expect(timed.state().round).toBe(round);
    expect(timed.room.snapshot().wait!.seconds).toBeGreaterThan(0);
    timed.wait(3000);
    expect(timed.state().round).toBe(round + 1);
  });
  it("重启接回原样；派对再来一局沿用玩法", () => { const f = offline(["甲", "乙"], 1, { mantis: true, pace: "slow" }); f.play(); const again = new DyRooms(f.dir, f.now); expect(again.get(f.room.code)!.file.state).toEqual(f.state()); const p = collectParty(f.store), made = p.start([{ name: "甲" }, { name: "乙" }] as never, { addBots: 1, hostIndex: 0, settings: p.replaySettings!(f.room.code) } as never) as { code: string }; expect(f.store.get(made.code)!.file.settings).toMatchObject({ mantis: true, pace: "slow" }); });
});
