import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import type { MiSnapshot } from "../../../packages/miams/src/protocol.ts";
import { botMove, safeMove } from "../../../packages/miams/src/bot.ts";
import { waiting } from "../../../packages/miams/src/engine.ts";
import { attachMi, MI_CROSS_MS, MI_OFFLINE_MS, MI_SLOW_MS, MiRooms } from "../src/mi-rooms.ts";
import { miamsParty } from "../src/party-adapters/mi.ts";
import { registerPartyOwnership } from "../src/token-room-lifecycle.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "mi-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的房间。 */
function offline(names = ["甲", "乙"], bots = 0, settings = {}) {
  let now = 1_000_000; const dir = folder(), store = new MiRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1);
  room.command(made.seats[0].playerId, { type: "SETTINGS", settings }, true); room.command(made.seats[0].playerId, { type: "START" }, true);
  const ids = room.file.players.map(p => p.id), state = () => room.file.state!;
  return { store, dir, room, ids, state, auto: (seat: number) => room.command(ids[seat], botMove(state(), seat, 2)!, true), pass: (ms: number) => { now += ms; } };
}
/** 让当前玩家掷出两个叉、串完，轮到大家划叉。 */
function crossing(f: ReturnType<typeof offline>) {
  const s = f.state(), a = s.actor; f.room.command(f.ids[a], { type: "ROLL" }, true); const now = f.state(); now.dice.forEach((d, i) => { d.face = (["orange", "orange", "kiwi", "cross", "cross"] as const)[i]; }); f.room.command(f.ids[a], { type: "SCORE", rows: [0] }, true); return a;
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachMi(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  const api = (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("mi:" + e, p);
  return { store, io, open, api };
}
describe("美味水果串房间", () => {
  it("真实连接：入座、开局、牌堆不外传、冒用座位和旧版本被拒", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), { code } = await f.api(a, "create", {});
    const A = await f.api(a, "claim", { code, name: "摊主" }), B = await f.api(b, "claim", { code, name: "客人" }), room = f.store.get(code)!;
    const act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true);
    const snap = (await f.api(b, "join", { code, token: B.token })).snapshot as MiSnapshot; expect(snap.view!.deck).toEqual([]); expect(snap.view!.deckLeft).toBe(37); expect(snap.players.some(p => "token" in p)).toBe(false);
    const actor = room.file.state!.actor, [s, t] = actor ? [b, B.token] : [a, A.token]; expect((await act(actor ? a : b, t, { type: "ROLL" })).ok).toBe(false); expect((await act(s, t, { type: "ROLL" }, room.file.version - 1)).ok).toBe(false); expect((await act(s, t, { type: "ROLL" })).ok).toBe(true);
    expect((await f.api(await f.open(), "claim", { code, name: "迟到" })).ok).toBe(false);
  });
  it("几个人同时划叉，互相不作废；网络重发不会多划", async () => {
    const f = await network(), so = await Promise.all([f.open(), f.open(), f.open()]), { code } = await f.api(so[0], "create", {}), room = f.store.get(code)!, tk: string[] = []; for (const [i, s] of so.entries()) tk.push((await f.api(s, "claim", { code, name: "甲乙丙"[i] })).token);
    const act = (i: number, action: object, version = room.file.version) => f.api(so[i], "act", { code, token: tk[i], version, action }); await act(0, { type: "START" }); const a = room.file.state!.actor; await act(a, { type: "ROLL" }); room.file.state!.dice.forEach((d, i) => { d.face = (["orange", "orange", "kiwi", "cross", "cross"] as const)[i]; }); await act(a, { type: "SCORE", rows: [0] });
    const v = room.file.version, others = [0, 1, 2].filter(i => i !== a), col = (i: number) => room.file.state!.players[i].marks[3].indexOf(0), cs = others.map(col); const r = await Promise.all(others.map((i, k) => act(i, { type: "CROSS", row: 3, col: cs[k] }, v))); expect(r.map(x => x.ok)).toEqual([true, true]);
    expect((await act(others[0], { type: "CROSS", row: 3, col: cs[0] }, v)).ok).toBe(false); expect(room.file.state!.players[others[0]].pend.length).toBe(1); expect((await act(a, { type: "DONE" }, v)).ok).toBe(true);
  });
  it("一个人开局是官方单人模式：亚瑟先走，打完回到准备他就离开", () => {
    const f = offline(["甲"], 0, { solo: 2 }); expect(f.room.file.players.map(p => p.name)).toEqual(["甲", "亚瑟"]); expect(f.state().solo).toEqual({ level: 2 }); expect(f.state().actor).toBe(1);
    for (let i = 0; i < 3000 && f.state().phase !== "over"; i++) { if (waiting(f.state()).includes(0)) f.auto(0); else { f.room.tick(); f.pass(12_000); f.room.tick(); } }
    expect(f.state().phase).toBe("over"); f.room.partyHostId = null; f.room.command(f.ids[0], { type: "RESTART" }, false); expect(f.room.file.players).toHaveLength(1); expect(f.room.phase).toBe("lobby"); expect(f.room.file.settings.solo).toBe(2);
  });
  it("断线满 45 秒才由电脑代打，回来就停；没有真人在桌时不动", () => {
    const f = offline(), seat = f.state().actor; f.room.connections.delete(f.ids[seat]); f.room.tick(); expect(f.room.snapshot().wait).toMatchObject({ kind: "offline", seat }); f.pass(MI_OFFLINE_MS - 1000); expect(f.room.tick()).toBe(false); f.pass(2000); expect(f.room.tick()).toBe(true); expect(f.room.snapshot().players[seat].auto).toBe(true);
    f.room.connections.set(f.ids[seat], 1); f.pass(9000); if (f.state().actor === seat) expect(f.room.tick()).toBe(false); f.room.connections.clear(); f.pass(MI_OFFLINE_MS * 2); expect(f.room.tick()).toBe(false);
  });
  it("有人一直不划叉，60 秒后电脑代划，不卡全桌", () => {
    const f = offline(), a = crossing(f), other = 1 - a; f.room.command(f.ids[a], { type: "DONE" }, true); f.room.tick(); expect(f.room.snapshot().wait).toMatchObject({ kind: "cross", seat: other }); f.pass(MI_CROSS_MS - 1000); expect(f.room.tick()).toBe(false);
    for (let i = 0; i < 9 && f.state().actor === a; i++) { f.pass(9000); f.room.tick(); } expect(f.state().actor).toBe(other);
  });
  it("在线但两分钟没动，同桌可以请电脑代走这一回合", () => {
    const f = offline(), seat = f.state().actor; f.room.tick(); expect(() => f.room.command(f.ids[1 - seat], { type: "TAKEOVER", seat }, true)).toThrow("等一会儿"); f.pass(MI_SLOW_MS + 1); expect(f.room.snapshot().slow).toEqual([seat]); f.room.command(f.ids[1 - seat], { type: "TAKEOVER", seat }, true);
    for (let i = 0; i < 90 && f.state().actor === seat; i++) { const w = waiting(f.state()); if (w.includes(1 - seat)) f.room.command(f.ids[1 - seat], safeMove(f.state(), 1 - seat)!, true); f.pass(9000); f.room.tick(); } expect(f.state().actor).not.toBe(seat); expect(f.room.snapshot().players[seat].auto).toBeUndefined();
  });
  it("派对房：打完交成绩，重启能读回；补位、满员、普通入口抢不了座", async () => {
    const f = offline(["甲"], 2); for (let i = 0; f.state().phase !== "over" && i < 5000; i++) { if (waiting(f.state()).includes(0)) f.auto(0); else { f.pass(9000); f.room.tick(); } }
    const end = miamsParty(f.store).result(f.room.code)!; expect(end.finished).toBe(true); expect(end.ranking).toHaveLength(3); expect(() => f.room.command(f.ids[0], { type: "RESTART" }, true)).toThrow("回到房间"); expect(new MiRooms(f.dir, () => 1_000_000).get(f.room.code)!.phase).toBe("over");
    const n = await network(), party = miamsParty(n.store), made = party.start([{ name: "甲" }] as never, { hostIndex: 0, addBots: 0 } as never) as { code: string }; registerPartyOwnership(n.io, (game, code) => game === "mi" && code === made.code); expect((await n.api(await n.open(), "claim", { code: made.code, name: "路人" })).ok).toBe(false);
    for (const x of "乙丙丁戊") expect(party.join!(made.code, x)).toBeTruthy(); expect(party.join!(made.code, "己")).toBeNull(); expect(() => party.start([{ name: "甲" }] as never, { addBots: 5 } as never)).toThrow("1–5");
  }, 20_000);
});
