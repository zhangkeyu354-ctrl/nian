import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import type { LvSnapshot } from "../../../packages/las-vegas/src/protocol.ts";
import { botMove, safeMove } from "../../../packages/las-vegas/src/bot.ts";
import { waiting } from "../../../packages/las-vegas/src/engine.ts";
import { attachLv, LV_OFFLINE_MS, LV_REST_MS, LV_SLOW_MS, LvRooms } from "../src/lv-rooms.ts";
import { lasVegasParty } from "../src/party-adapters/lv.ts";
import { registerPartyOwnership } from "../src/token-room-lifecycle.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "lv-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的房间。 */
function offline(names = ["甲", "乙"], bots = 0, settings = {}) {
  let now = 1_000_000; const dir = folder(), store = new LvRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1);
  room.command(made.seats[0].playerId, { type: "SETTINGS", settings }, true); room.command(made.seats[0].playerId, { type: "START" }, true);
  const ids = room.file.players.map(p => p.id), state = () => room.file.state!;
  return { store, dir, room, ids, state, auto: (seat: number) => room.command(ids[seat], botMove(state(), seat)!, true), pass: (ms: number) => { now += ms; } };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachLv(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  return { store, io, open, api: (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("lv:" + e, p) };
}
describe("拉斯维加斯房间", () => {
  it("真实连接：入座、开局、暗牌不外传、冒用座位和旧版本被拒", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), { code } = await f.api(a, "create", {}), A = await f.api(a, "claim", { code, name: "庄家" }), B = await f.api(b, "claim", { code, name: "客人" }), room = f.store.get(code)!;
    const act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true); room.file.state!.players[0].notes = [7];
    const snap = (await f.api(b, "join", { code, token: B.token })).snapshot as LvSnapshot; expect(snap.view!.deck).toEqual([]); expect(snap.view!.pools).toEqual([]); expect(snap.view!.players[0].hid).toBe(1); expect(snap.players.some(p => "token" in p)).toBe(false);
    const actor = room.file.state!.actor, [s, t] = actor ? [b, B.token] : [a, A.token]; expect((await act(actor ? a : b, t, { type: "ROLL" })).ok).toBe(false); expect((await act(s, t, { type: "ROLL" }, room.file.version - 1)).ok).toBe(false); expect((await act(s, t, { type: "ROLL" })).ok).toBe(true); expect((await f.api(await f.open(), "claim", { code, name: "迟到" })).ok).toBe(false);
  });
  it("人多了自动换到坐得下的版本；超员的版本选不了；一个人开不了局", () => {
    const store = new LvRooms(folder()), room = store.create(), first = room.claim("甲"); room.connections.set(first.playerId, 1); expect(() => room.command(first.playerId, { type: "START" }, false)).toThrow("至少要 2 个人"); room.addBots(5); expect(room.file.settings.edition).toBe("new"); expect(() => room.command(first.playerId, { type: "SETTINGS", settings: { edition: "royale" } }, false)).toThrow("最多 5 人"); room.addBots(2); expect(room.file.settings.edition).toBe("classic"); room.command(first.playerId, { type: "SETTINGS", settings: { mods: ["big", "action"] } }, false); room.command(first.playerId, { type: "START" }, false); expect(room.file.state!.opts.mods).toEqual(["action"]); expect(() => room.command(first.playerId, { type: "SETTINGS", settings: { tiles: 9 } }, false)).toThrow();
  });
  it("断线满 45 秒才由电脑代打，回来就停；没有真人在桌时不动", () => {
    const f = offline(), seat = f.state().actor; f.room.connections.delete(f.ids[seat]); f.room.tick(); expect(f.room.snapshot().wait).toMatchObject({ kind: "offline", seat }); f.pass(LV_OFFLINE_MS - 1000); expect(f.room.tick()).toBe(false); f.pass(2000); expect(f.room.tick()).toBe(true); f.room.connections.set(f.ids[seat], 1); f.pass(30_000); if (waiting(f.state())[0] === seat) expect(f.room.tick()).toBe(false); f.room.connections.clear(); f.pass(LV_OFFLINE_MS * 2); expect(f.room.tick()).toBe(false);
  });
  it("本轮结果大家点继续；有人不点，到点自动开下一轮", () => {
    const f = offline(["甲", "乙"], 1); for (let i = 0; f.state().phase !== "rest" && i < 900; i++) { const w = waiting(f.state())[0]; if (w < 2) f.auto(w); else { f.pass(30_000); f.room.tick(); } } expect(f.state().phase).toBe("rest"); f.room.tick(); expect(f.room.snapshot().wait).toMatchObject({ kind: "rest" }); f.room.command(f.ids[0], { type: "READY" }, true); expect(() => f.room.command(f.ids[0], { type: "READY" }, true)).toThrow("已经确认"); f.pass(LV_REST_MS + 1000); for (let i = 0; i < 4 && f.state().round === 1; i++) { f.room.tick(); f.pass(30_000); } expect(f.state().round).toBe(2);
  });
  it("在线但两分钟没动，同桌可以请电脑代走", () => {
    const f = offline(), seat = f.state().actor; f.room.tick(); expect(() => f.room.command(f.ids[1 - seat], { type: "TAKEOVER", seat }, true)).toThrow("等一会儿"); expect(f.room.snapshot().wait).toEqual({ kind: "slow", seat, seconds: LV_SLOW_MS / 1000 });
    f.pass(LV_SLOW_MS - 1000);
    expect(f.room.snapshot().wait?.seconds).toBe(1);
    expect(f.room.snapshot().slow).toEqual([]);
    f.pass(1001);
    expect(f.room.snapshot().wait?.seconds).toBe(0);
    expect(f.room.snapshot().slow).toEqual([seat]); f.room.command(f.ids[1 - seat], { type: "TAKEOVER", seat }, true); for (let i = 0; i < 40 && f.state().actor === seat; i++) { const w = waiting(f.state())[0]; if (w !== seat) f.room.command(f.ids[w], safeMove(f.state(), w)!, true); f.pass(30_000); f.room.tick(); } expect(f.state().actor).not.toBe(seat); f.room.tick(); expect(f.room.snapshot().players[seat].auto).toBeUndefined();
  });
  it("派对房：打完交成绩，重启能读回；补位、满员、普通入口抢不了座", async () => {
    const f = offline(["甲"], 2); for (let i = 0; f.state().phase !== "over" && i < 3000; i++) { if (waiting(f.state()).includes(0)) f.auto(0); else { f.pass(30_000); f.room.tick(); } } const end = lasVegasParty(f.store).result(f.room.code)!; expect(end.finished).toBe(true); expect(end.ranking).toHaveLength(3); expect(() => f.room.command(f.ids[0], { type: "RESTART" }, true)).toThrow("回到房间"); expect(new LvRooms(f.dir, () => 1_000_000).get(f.room.code)!.phase).toBe("over");
    const n = await network(), party = lasVegasParty(n.store), made = party.start([{ name: "甲" }, { name: "乙" }] as never, { hostIndex: 0, addBots: 0 } as never) as { code: string }; registerPartyOwnership(n.io, (game, code) => game === "lv" && code === made.code); expect((await n.api(await n.open(), "claim", { code: made.code, name: "路人" })).ok).toBe(false); for (const x of "丙丁戊己庚辛") expect(party.join!(made.code, x)).toBeTruthy(); expect(party.join!(made.code, "壬")).toBeNull();
  }, 20_000);
});
