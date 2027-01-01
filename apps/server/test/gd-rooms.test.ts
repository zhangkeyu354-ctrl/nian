import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { think } from "../../../packages/guandan/src/bot.ts";
import { waiting } from "../../../packages/guandan/src/engine.ts";
import type { GdSnapshot, Settings } from "../../../packages/guandan/src/protocol.ts";
import { attachGd, GD_SCORE_S, GD_OFFLINE_MS, GdRooms } from "../src/gd-rooms.ts";
import { guandanParty } from "../src/party-adapters/gd.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "gd-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的派对房。 */
function offline(names = ["甲", "乙"], bots = 2, settings: Partial<Settings> = {}) {
  let now = 1_000_000; const dir = folder(), store = new GdRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1); const ids = room.file.players.map(p => p.id), state = () => room.file.state!;
  room.command(ids[0], { type: "SETTINGS", settings }, true); room.command(ids[0], { type: "START" }, true);
  const wait = (ms: number, by = 400) => { for (let t = 0; t < ms; t += by) { now += by; room.tick(); } };
  const play = () => { for (let k = 0; state().phase !== "over"; k++) { expect(k).toBeLessThan(20000); const s = state(), w = waiting(s).find(i => !room.file.players[i].bot); if (w === undefined) wait(400); else room.command(ids[w], think(s, w, () => 0)!, true); } };
  return { store, dir, room, ids, state, wait, play, now: () => now };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachGd(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  return { store, open, api: (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("gd:" + e, p) };
}
describe("掼蛋房间", () => {
  it("真实连接：入座、换位、开局补电脑、手牌不外传", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), { code } = await f.api(a, "create", {}), A = await f.api(a, "claim", { code, name: "房主" }), B = await f.api(b, "claim", { code, name: "客人" }), room = f.store.get(code)!, act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await act(b, B.token, { type: "START" })).ok).toBe(false); for (const bad of [{ mode: "x" }, { start: 3 }, { hands: 2 }, { tribute: "x" }, { secs: 45 }]) expect((await act(a, A.token, { type: "SETTINGS", settings: bad })).ok).toBe(false);
    expect((await act(a, A.token, { type: "ADD_BOT" })).ok).toBe(true); expect((await act(a, A.token, { type: "SWAP", a: 1, b: 2 })).ok).toBe(true); expect(room.file.players[2].name).toBe("客人"); expect((await act(b, B.token, { type: "SWAP", a: 1, b: 2 })).ok).toBe(false);
    expect((await act(a, A.token, { type: "START" }, 0)).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true); const s = room.file.state!; expect(room.file.players).toHaveLength(4); expect(s.hands.map(h => h.length)).toEqual([27, 27, 27, 27]);
    const snap = (await f.api(b, "join", { code, token: B.token })).snapshot as GdSnapshot, text = JSON.stringify(snap); expect(snap.view!.hand_).toEqual(s.hands[2]); for (const i of [0, 1, 3]) expect(text).not.toContain(JSON.stringify(s.hands[i])); expect(text).not.toContain(A.token); expect(snap.view!.left).toEqual([null, null, 27, null]);
  });
  it.each([[1, 3, {}], [2, 2, { mode: "turn" }], [4, 0, { shuffle: false }], [6, 0, { mode: "six" }]] as [number, number, Partial<Settings>][])("%i 个真人加 %i 个电脑，从头打到底 %o", { timeout: 60_000 }, (h, b, o) => { const f = offline(["甲", "乙", "丙", "丁", "戊", "己"].slice(0, h), b, { hands: 1, ...o }); f.play(); const r = guandanParty(f.store).result!(f.room.code)!, n = h + b; expect(r.finished).toBe(true); expect([...r.ranking].sort()).toEqual([...Array(n).keys()]); if (o.mode !== "turn") expect(r.points!.filter(x => x === 2)).toHaveLength(n / 2); });
  it("第五个人进来自动变六人局", () => { const store = new GdRooms(folder()), made = guandanParty(store).start(["甲", "乙", "丙", "丁", "戊"].map(name => ({ name })), { addBots: 0 }); const room = store.get(made.code)!; expect(room.file.settings.mode).toBe("six"); expect(room.playerCount).toBe(5); room.leaveLobby(room.file.players[4].id); expect(room.file.settings.mode).toBe("up"); expect(room.playerCount).toBe(4); });
  it("没人动：到点替他走；连着两次就先托管，点一下接回来", () => { const f = offline(["甲", "乙", "丙", "丁"], 0); f.wait(60 * 10 * 1000, 1000); expect(f.room.snapshot().players.every(p => p.auto === "self")).toBe(true); const step = f.state().step; expect(step).toBeGreaterThan(8); f.room.command(f.ids[1], { type: "AUTO", on: false }, true); expect(f.room.snapshot().players[1].auto).toBeUndefined(); });
  it("掉线满 45 秒才代打，回来就停；桌上没有真人就停表", () => { const f = offline(["甲", "乙", "丙", "丁"], 0); f.room.connections.delete(f.ids[1]); f.wait(6000); expect(f.room.snapshot().players[1].auto).toBeUndefined(); f.wait(GD_OFFLINE_MS); expect(f.room.snapshot().players[1].auto).toBeDefined(); f.room.command(f.ids[0], { type: "AUTO", on: false }, true); f.room.connections.clear(); f.wait(400); const v = f.room.file.version; f.wait(900_000, 5000); expect(f.room.file.version).toBe(v); f.room.connections.set(f.ids[0], 1); f.wait(2000); expect(f.room.file.version).toBeLessThanOrEqual(v + 1); });
  it("限时：一手给满房主定的秒数，到点才替他走", () => { const f = offline(["甲", "乙", "丙", "丁"], 0, { secs: 30 }); f.wait(4000, 500); const step = f.state().step; expect(f.room.snapshot().wait!.total).toBe(30); f.wait(25_000, 500); expect(f.state().step).toBe(step); f.wait(6000, 500); expect(f.state().step).toBe(step + 1); });
  it("互动：扔东西和表情大家都看得到，乱扔和刷屏不行，不耽误出牌，电脑会回敬", () => {
    const f = offline(["甲", "乙"], 2), a = f.ids[0], step = f.state().step; for (const bad of [{ n: 9, to: 1 }, { n: 0, to: 0 }, { n: 0, to: 7 }, { n: 0, to: "x" }]) expect(() => f.room.command(a, { type: "TOSS", ...bad } as never, true)).toThrow("扔不到"); expect(() => f.room.command(a, { type: "FACE", n: 99 }, true)).toThrow();
    f.room.command(a, { type: "FACE", n: 2 }, true); f.room.command(a, { type: "TOSS", n: 0, to: 1 }, true); expect(f.room.snapshot().chat.map(l => [l.k, l.n, l.to])).toEqual([["face", 2, undefined], ["toss", 0, 1]]); expect(f.state().step).toBe(step);
    let ok = 1, no = 0; for (let i = 0; i < 20; i++) { f.wait(300, 300); try { f.room.command(a, { type: "TOSS", n: 1, to: 2 }, true); ok++; } catch { no++; } } expect(ok).toBe(10); expect(no).toBe(11);
    f.wait(4000); expect(f.room.snapshot().chat.some(l => f.room.file.players[l.seat].bot)).toBe(true); });
  it("重启接回原样；派对再来一局沿用选项", () => { const f = offline(["甲", "乙"], 2, { hands: 1, secs: 30, shuffle: false }); f.play(); const again = new GdRooms(f.dir, f.now); expect(again.get(f.room.code)!.file.state).toEqual(JSON.parse(JSON.stringify(f.state()))); const p = guandanParty(f.store), made = p.start([{ name: "甲" }, { name: "乙" }] as never, { addBots: 2, hostIndex: 0, settings: p.replaySettings!(f.room.code) } as never) as { code: string }; expect(f.store.get(made.code)!.file.settings).toMatchObject({ hands: 1, secs: 30, shuffle: false }); });
});
