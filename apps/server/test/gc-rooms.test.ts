import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import type { GcSnapshot } from "../../../packages/good-cop/src/protocol.ts";
import { viewFor, waiting } from "../../../packages/good-cop/src/engine.ts";
import { botMove } from "../../../packages/good-cop/src/bot.ts";
import { attachGc, GC_LIMIT, GC_OFFLINE_MS, GcRooms } from "../src/gc-rooms.ts";
import { goodCopParty } from "../src/party-adapters/gc.ts";
import { registerPartyOwnership } from "../src/token-room-lifecycle.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "gc-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的房间。 */
function offline(names = ["甲", "乙", "丙", "丁"], bots = 0, settings = {}) {
  let now = 1_000_000; const dir = folder(), store = new GcRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1);
  const ids = room.file.players.map(p => p.id), state = () => room.file.state!, pass = (ms: number) => { now += ms; };
  room.command(ids[0], { type: "SETTINGS", settings }, true); room.command(ids[0], { type: "START" }, true);
  /** 打到 stop 成立 */
  const play = (stop: () => boolean) => { for (let i = 0; !stop() && i < 6000; i++) { const w = waiting(state()).find(x => !room.file.players[x].bot); if (w !== undefined) room.command(ids[w], botMove(viewFor(state(), w))!, true); else { pass(25_000); room.tick(); } } expect(stop()).toBe(true); };
  return { store, dir, room, ids, state, pass, play };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachGc(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  return { store, io, open, api: (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("gc:" + e, p) };
}
describe("无间风云房间", () => {
  it("真实连接：入座、开局、底细和装备不外传、冒用座位被拒", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), { code } = await f.api(a, "create", {}), A = await f.api(a, "claim", { code, name: "房主" }), B = await f.api(b, "claim", { code, name: "客人" }), room = f.store.get(code)!, act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await act(a, A.token, { type: "START" })).error).toContain("至少要 4 个人"); for (let i = 0; i < 2; i++) await act(a, A.token, { type: "ADD_BOT" }); expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "START" }, 0)).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true);
    const snap = (await f.api(b, "join", { code, token: B.token })).snapshot as GcSnapshot; expect(snap.view!.players[0].cards.every(c => c.k === null)).toBe(true); expect(snap.view!.players[0].hand).toBeNull(); expect(snap.view!.players[1].cards.every(c => c.k)).toBe(true); expect(JSON.stringify(snap)).not.toContain(A.token); expect(snap.wait).toMatchObject({ kind: "arrange", seat: -1 });
    // 两个人同时点准备，拿着旧版本号也算数
    const v = room.file.version; expect((await Promise.all([act(a, A.token, { type: "READY" }, v), act(b, B.token, { type: "READY" }, v)])).every(x => x.ok)).toBe(true); expect((await act(a, B.token, { type: "PASS" })).ok).toBe(false); expect((await f.api(await f.open(), "claim", { code, name: "迟到" })).ok).toBe(false);
  });
  it("每一步都有倒计时，到点按稳妥的走，不替人打装备", () => {
    const f = offline(); expect(f.room.snapshot().wait).toMatchObject({ kind: "arrange" }); f.pass(60_000); for (let i = 0; i < 4; i++) f.room.tick(); expect(f.state().step).toBe("act"); expect(f.room.snapshot().wait).toMatchObject({ kind: "act", seat: f.state().actor, total: GC_LIMIT.act }); const held = f.state().players.map(p => p.hand.length); f.pass(GC_LIMIT.act * 1000 - 1000); expect(f.room.tick()).toBe(false); f.pass(9000); expect(f.room.tick()).toBe(true); expect(f.state().step === "act" && f.state().turn === 1).toBe(false); f.pass(20_000); for (let i = 0; i < 5; i++) { f.room.tick(); f.pass(20_000); } expect(f.state().events.some(e => e.t === "use")).toBe(false); expect(held).toEqual([1, 1, 1, 1]);
  });
  it("断线满 45 秒由电脑代打，回来就停；没有真人在桌时停表", () => {
    const f = offline(); f.play(() => f.state().step === "act"); const seat = f.state().actor; f.room.connections.delete(f.ids[seat]); f.room.tick(); expect(f.room.snapshot().wait).toMatchObject({ kind: "offline", seat }); f.pass(GC_OFFLINE_MS - 1000); expect(f.room.tick()).toBe(false); f.pass(2000); f.room.tick(); f.pass(3000); f.room.tick(); expect(f.state().began || f.state().events.some(e => e.t === "use" || e.t === "skill")).toBe(true); expect(f.room.snapshot().players[seat].auto).toBe(true); f.room.connections.set(f.ids[seat], 1); expect(f.room.snapshot().players[seat].auto).toBeUndefined();
    f.room.connections.clear(); f.room.tick(); const v = f.room.file.version; f.pass(600_000); for (let i = 0; i < 5; i++) expect(f.room.tick()).toBe(false); f.room.connections.set(f.ids[0], 1); f.room.tick(); expect(f.room.file.version).toBe(v); expect(f.room.snapshot().wait!.seconds).toBeGreaterThan(0);
  });
  it("没有能用的装备时自动略过；勾了自动略过，不是开枪就不问", () => {
    const f = offline(["甲", "乙", "丙", "丁"]); f.play(() => f.state().step === "act"); const me = f.state().actor, other = (me + 1) % 4, third = (me + 2) % 4; f.state().players.forEach(p => { p.hand = []; }); f.state().players[other].hand = ["RiotShield"]; f.state().players[third].hand = ["Coffee"]; f.room.command(f.ids[third], { type: "HOLD", on: true }, true); f.room.command(f.ids[me], { type: "ACT", a: "inv", seat: other, at: 0 }, true); expect(waiting(f.state()).sort()).toEqual([other, third].sort()); expect(f.room.snapshot().wait!.seat).toBe(-1); for (let i = 0; i < 6; i++) { f.pass(1500); f.room.tick(); } expect(f.state().step).not.toBe("react");
  });
  it("说话有间隔，局外人和出了房的人说不了", () => { const f = offline(); f.room.command(f.ids[0], { type: "SAY", seat: 1, at: 0, k: "honest" }, true); expect(() => f.room.command(f.ids[0], { type: "SAY", seat: 1, at: 0, k: "honest" }, true)).toThrow("慢一点"); expect(() => f.room.command("x", { type: "HOLD", on: true }, true)).toThrow(); });
  it("晋升模式：勋章和晋升牌留到同一间房的下一局，派对房再来一局也带着", () => {
    const f = offline(["甲"], 4, { module: "promoted", pace: "fast" }); f.play(() => f.state().step === "over"); const before = structuredClone(f.room.file.career); expect(Object.values(before).some(c => c.medals || c.promos.length)).toBe(true); const end = goodCopParty(f.store).result(f.room.code)!; expect(end.finished).toBe(true); expect(end.ranking).toHaveLength(5);
    const next = goodCopParty(f.store).start([{ name: "甲" }], { addBots: 4, hostIndex: 0, settings: goodCopParty(f.store).replaySettings!(f.room.code) }), room = f.store.get(next.code)!; expect(room.file.settings).toMatchObject({ module: "promoted", pace: "fast" }); expect(room.file.career[next.seats[0].playerId]).toEqual(before[f.ids[0]]); room.partyHostId = next.seats[0].playerId; room.connections.set(next.seats[0].playerId, 1); room.command(next.seats[0].playerId, { type: "START" }, true); expect(room.file.state!.players[0].medals).toBe(before[f.ids[0]].medals);
    expect(new GcRooms(f.dir, () => 1_000_000).get(f.room.code)!.phase).toBe("over"); expect(() => f.room.command(f.ids[0], { type: "RESTART" }, true)).toThrow("回到房间"); f.room.command(f.ids[0], { type: "RESTART" }, false); expect(f.room.phase).toBe("lobby");
  });
  it("选项只收认识的；别的玩法不会带上不相干的开关", () => { const store = new GcRooms(folder()), room = store.create(), p = room.claim("甲"); room.connections.set(p.playerId, 1); room.addBots(3); for (const settings of [{ module: "three" }, { pace: "x" }, { smuggler: 1 }, { starterId: "nobody" }]) expect(() => room.command(p.playerId, { type: "SETTINGS", settings: settings as never }, false)).toThrow(); room.command(p.playerId, { type: "SETTINGS", settings: { smuggler: true, firstPromo: true } }, false); room.command(p.playerId, { type: "START" }, false); expect(room.file.state!.opts).toEqual({ module: "base", smuggler: false, firstPromo: false }); room.addBots(9); });
  it("房主经典限枪设置同步、不能局中改，重启存档与派对重开保留", () => {
    const dir = folder(), store = new GcRooms(dir), made = store.createParty(["甲","乙"], 0, 2), room = store.get(made.code)!;
    const [host, guest] = made.seats.map(p => p.playerId); room.partyHostId = host; room.connections.set(host, 1); room.connections.set(guest, 1);
    expect(room.snapshot().settings.classicGuns).toBe(false);
    expect(() => room.command(guest, { type: "SETTINGS", settings: { classicGuns: true } }, true)).toThrow();
    expect(() => room.command(host, { type: "SETTINGS", settings: { classicGuns: "yes" as never } }, true)).toThrow();
    room.command(host, { type: "SETTINGS", settings: { classicGuns: true } }, true);
    expect(room.snapshot().settings.classicGuns).toBe(true); room.command(host, { type: "START" }, true);
    expect(room.file.state!.opts.classicGuns).toBe(true); expect(viewFor(room.file.state!, 0).guns).toBe(2);
    expect(() => room.command(host, { type: "SETTINGS", settings: { classicGuns: false } }, true)).toThrow();
    const restored = new GcRooms(dir).get(made.code)!;
    expect(restored.file.settings.classicGuns).toBe(true); expect(viewFor(restored.file.state!, 0).guns).toBe(2);
    const replay = offline(["甲"], 3, { classicGuns: true, pace: "fast" });
    replay.play(() => replay.state().step === "over");
    const next = goodCopParty(replay.store).start([{ name: "甲" }], { addBots: 3, hostIndex: 0, settings: goodCopParty(replay.store).replaySettings!(replay.room.code) });
    expect(replay.store.get(next.code)!.file.settings.classicGuns).toBe(true);
  });
  it("派对房：普通入口抢不了座，补位到八人为止", async () => { const n = await network(), party = goodCopParty(n.store), made = party.start([{ name: "甲" }, { name: "乙" }], { hostIndex: 0, addBots: 0 }); registerPartyOwnership(n.io, (game, code) => game === "gc" && code === made.code); expect((await n.api(await n.open(), "claim", { code: made.code, name: "路人" })).ok).toBe(false); for (const x of "丙丁戊己庚辛") expect(party.join!(made.code, x)).toBeTruthy(); expect(party.join!(made.code, "壬")).toBeNull(); });
});
