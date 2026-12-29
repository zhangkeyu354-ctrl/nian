import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { think } from "../../../packages/mindbug/src/bot.ts";
import type { MbSnapshot, Settings } from "../../../packages/mindbug/src/protocol.ts";
import { attachMb, MB_LIMIT, MB_OFFLINE_MS, MbRooms } from "../src/mb-rooms.ts";
import { mindbugParty } from "../src/party-adapters/mb.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "mb-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的派对房。 */
function offline(names = ["甲", "乙"], bots = 0, settings: Partial<Settings> = {}) {
  let now = 1_000_000; const dir = folder(), store = new MbRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1); const ids = room.file.players.map(p => p.id), state = () => room.file.state!;
  room.command(ids[0], { type: "SETTINGS", settings }, true); room.command(ids[0], { type: "START" }, true);
  const wait = (ms: number, by = 400) => { for (let t = 0; t < ms; t += by) { now += by; room.tick(); } };
  const play = () => { for (let k = 0; state().win === null; k++) { expect(k).toBeLessThan(9000); const s = state(), w = s.ask!.who; if (room.file.players[w].bot) wait(400); else room.command(ids[w], think(s, w, () => 0)!, true); } };
  return { store, dir, room, ids, state, wait, play, now: () => now };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachMb(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  return { store, open, api: (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("mb:" + e, p) };
}
describe("夺心魔虫房间", () => {
  it("真实连接：入座、开局、手牌和牌堆不外传", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), { code } = await f.api(a, "create", {}), A = await f.api(a, "claim", { code, name: "房主" }), B = await f.api(b, "claim", { code, name: "客人" }), room = f.store.get(code)!, act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await f.api(await f.open(), "claim", { code, name: "第三个" })).ok).toBe(false); expect((await act(b, B.token, { type: "START" })).ok).toBe(false); for (const bad of [{ packs: [] }, { packs: ["x"] }, { life: 99 }, { bugs: 0 }, { pace: "x" }]) expect((await act(a, A.token, { type: "SETTINGS", settings: bad })).ok).toBe(false);
    expect((await act(a, A.token, { type: "SETTINGS", settings: { packs: ["FC"], life: 5 } })).ok).toBe(true); expect((await act(a, A.token, { type: "START" }, 0)).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true);
    const s = room.file.state!, w = s.turn, S = [a, b], T = [A.token, B.token], card = s.players[w].hand[0]; expect(s.players[0].life).toBe(5); expect(s.ids.length).toBe(48); expect((await act(S[1 - w], T[1 - w], { type: "PLAY", c: s.players[1 - w].hand[0] })).error).toContain("还没轮到你");
    const snap = (await f.api(S[1 - w], "join", { code, token: T[1 - w] })).snapshot as MbSnapshot, text = JSON.stringify(snap); expect(snap.view!.hand).toEqual(s.players[1 - w].hand); for (const c of [...s.players[w].hand, ...s.players[0].deck, ...s.players[1].deck]) expect(snap.view!.ids[c]).toBeUndefined(); expect(text).not.toContain(T[w]);
    expect((await act(S[w], T[w], { type: "PLAY", c: card })).ok).toBe(true); expect(room.file.state!.ask).toMatchObject({ k: "bug", who: 1 - w }); expect(((await f.api(S[1 - w], "join", { code, token: T[1 - w] })).snapshot as MbSnapshot).view!.ids[card]).toBe(s.ids[card]);
  });
  it.each([[1, 1], [2, 0], [1, 1]])("%i 个真人加 %i 个电脑，从头打到底", { timeout: 40_000 }, (h, b) => { const f = offline(["甲", "乙"].slice(0, h), b); f.play(); const r = mindbugParty(f.store).result!(f.room.code)!; expect(r.finished).toBe(true); expect(r.ranking[0]).toBe(f.state().win); expect(r.points![f.state().win!]).toBe(2); expect(f.room.phase).toBe("over"); });
  it("没人动：到点替他走，不会卡住", () => { const f = offline(); const n = f.state().asks; f.wait(MB_LIMIT.act * 1000 * 5, 1000); expect(f.state().asks).toBeGreaterThan(n + 3); });
  it("掉线满 45 秒才代打，回来就停；桌上没有真人就停表", () => { const f = offline(); f.room.connections.delete(f.ids[1]); f.wait(6000); expect(f.room.snapshot().players[1].auto).toBeUndefined(); f.wait(MB_OFFLINE_MS); expect(f.room.snapshot().players[1].auto).toBe(true); f.room.connections.set(f.ids[1], 1); expect(f.room.snapshot().players[1].auto).toBeUndefined(); f.room.connections.clear(); f.wait(400); const v = f.room.file.version; f.wait(900_000, 5000); expect(f.room.file.version).toBe(v); f.room.connections.set(f.ids[0], 1); f.wait(2000); expect(f.room.file.version).toBe(v); });
  it("重启接回原样；派对再来一局沿用选项", () => { const f = offline(["甲", "乙"], 0, { bugs: 3, pace: "fast" }); f.play(); const again = new MbRooms(f.dir, f.now); expect(again.get(f.room.code)!.file.state).toEqual(JSON.parse(JSON.stringify(f.state()))); const p = mindbugParty(f.store), made = p.start([{ name: "甲" }, { name: "乙" }] as never, { addBots: 0, hostIndex: 0, settings: p.replaySettings!(f.room.code) } as never) as { code: string }; expect(f.store.get(made.code)!.file.settings).toMatchObject({ bugs: 3, pace: "fast" }); });
});
