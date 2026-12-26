import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { choose } from "../../../packages/cubirds/src/bot.ts";
import { viewFor } from "../../../packages/cubirds/src/engine.ts";
import type { FnSnapshot, Settings } from "../../../packages/cubirds/src/protocol.ts";
import { attachFn, FN_LIMIT, FN_OFFLINE_MS, FnRooms, ROBIN_NAME } from "../src/fn-rooms.ts";
import { cubirdsParty } from "../src/party-adapters/fn.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "fn-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的派对房 */
function offline(names = ["甲", "乙"], bots = 0, settings: Partial<Settings> = {}) {
  let now = 1_000_000; const dir = folder(), store = new FnRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1); const ids = room.file.players.map(p => p.id), state = () => room.file.state!;
  room.command(ids[0], { type: "SETTINGS", settings }, true); room.command(ids[0], { type: "START" }, true);
  const wait = (ms: number, by = 300) => { for (let t = 0; t < ms; t += by) { now += by; room.tick(); } };
  const over = () => state().step === "over", play = (stop = over) => { for (let k = 0; !stop(); k++) { expect(k).toBeLessThan(6000); const s = state(), p = room.file.players[s.active]; if (!p.bot && s.step !== "round" && s.step !== "robin") room.command(p.id, choose(viewFor(s, s.active), s.active, () => 0), true); else wait(300); } };
  return { store, dir, room, ids, state, wait, play, now: () => now };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachFn(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  return { store, open, api: (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("fn:" + e, p) };
}
describe("方鸟房间", () => {
  it("真实连接：入座、开局、手牌和牌堆不外传、没轮到不能动", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), { code } = await f.api(a, "create", {}), A = await f.api(a, "claim", { code, name: "房主" }), B = await f.api(b, "claim", { code, name: "客人" }), room = f.store.get(code)!, act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await act(b, B.token, { type: "ADD_BOT" })).ok).toBe(false); expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "SETTINGS", settings: { mode: "robin" } })).ok).toBe(true); expect((await act(a, A.token, { type: "START" })).error).toContain("一个人"); await act(a, A.token, { type: "SETTINGS", settings: { mode: "standard" } });
    expect((await act(a, A.token, { type: "START" }, 0)).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true); const s = room.file.state!, turn = s.active, mine = [[a, A], [b, B]][turn] as [Socket, { token: string }], other = [[a, A], [b, B]][1 - turn] as [Socket, { token: string }], kind = choose(viewFor(s, turn), turn, () => 0);
    expect((await act(other[0], other[1].token, kind)).ok).toBe(false); expect((await act(mine[0], other[1].token, kind)).ok).toBe(false); expect((await act(b, B.token, { type: "SAY", n: 99 })).ok).toBe(false); expect((await act(b, B.token, { type: "SAY", n: 1 })).ok).toBe(true);
    const snap = (await f.api(b, "join", { code, token: B.token })).snapshot as FnSnapshot, text = JSON.stringify(snap); expect(snap.view!.hand).toEqual(s.hands[1]); expect(text).not.toContain(A.token); expect(typeof snap.view!.deck).toBe("number"); expect(text).not.toContain('"hands"'); expect(text).not.toContain(JSON.stringify(s.hands[0]).slice(1, -1));
    expect((await act(mine[0], mine[1].token, kind, 0)).ok).toBe(true); expect(((await f.api(await f.open(), "join", { code })).snapshot as FnSnapshot).view!.hand).toBeNull(); expect((await f.api(await f.open(), "claim", { code, name: "迟到" })).ok).toBe(false);
  });
  it.each([[{ mode: "standard" }, 1, 1], [{ mode: "standard" }, 2, 3], [{ mode: "expert" }, 1, 2], [{ mode: "steal" }, 1, 3], [{ mode: "robin", extra: 2 }, 1, 2]] as [Partial<Settings>, number, number][])("玩法 %o，%i 个真人加 %i 个电脑，从头打到底", { timeout: 30_000 }, (o, n, bots) => {
    const f = offline(["甲", "乙"].slice(0, n), bots, o); if (o.mode === "robin") expect(f.room.file.players.map(p => p.name)).toEqual(["甲", ROBIN_NAME]); f.play(); const r = cubirdsParty(f.store).result!(f.room.code)!; expect(r.finished).toBe(true); expect(r.points).toHaveLength(f.room.playerCount); expect(Math.max(...r.points!)).toBe(f.room.playerCount); expect(cubirdsParty(f.store).result!("ZZZZ")).toBeNull();
  });
  it("没人动：到点电脑替他走，能一直走到打完", { timeout: 60_000 }, () => { const f = offline(["甲", "乙"], 1); f.play(() => !f.room.file.players[f.state().active].bot && f.state().step === "lay"); f.wait(3000); const t = f.state().turn; f.wait(FN_LIMIT.lay * 1000 - 9000); expect(f.state().turn).toBe(t); f.wait(12_000); expect(f.state().step !== "lay" || f.state().turn > t).toBe(true); for (let i = 0; i < 400 && f.state().step !== "over"; i++) f.wait(90_000, 1500); expect(f.state().step).toBe("over"); });
  it("掉线满 45 秒才代打，回来就停；桌上没有真人就停表", () => {
    const f = offline(["甲", "乙"]); f.play(() => f.state().active === 1 && f.state().step === "lay"); f.wait(5000); f.room.connections.delete(f.ids[1]); f.wait(4000); const v = f.room.file.version; expect(f.room.snapshot().wait!.offline).toBe(1); f.wait(20_000); expect(f.room.file.version).toBe(v); f.wait(FN_OFFLINE_MS); expect(f.room.file.version).toBeGreaterThan(v); expect(f.room.snapshot().players[1].auto).toBe(true);
    f.room.connections.set(f.ids[1], 1); expect(f.room.snapshot().players[1].auto).toBeUndefined(); f.room.connections.clear(); f.wait(400); const w = f.room.file.version; f.wait(900_000, 5000); expect(f.room.file.version).toBe(w); f.room.connections.set(f.ids[0], 1); f.wait(1500); expect(f.room.file.version).toBe(w);
  });
  it("重启接回原样；派对再来一局沿用玩法", () => { const f = offline(["甲", "乙"], 1, { mode: "steal", pace: "slow" }); f.play(); const again = new FnRooms(f.dir, f.now); expect(again.get(f.room.code)!.file.state).toEqual(f.state()); const p = cubirdsParty(f.store), made = p.start([{ name: "甲" }, { name: "乙" }] as never, { addBots: 1, hostIndex: 0, settings: p.replaySettings!(f.room.code) } as never) as { code: string }; expect(f.store.get(made.code)!.file.settings).toMatchObject({ mode: "steal", pace: "slow" }); });
});
