import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { choose } from "../../../packages/wandering-towers/src/bot.ts";
import { viewFor, waiting } from "../../../packages/wandering-towers/src/engine.ts";
import { LIMIT, OFFLINE_MS } from "../../../packages/wandering-towers/src/pace.ts";
import type { Settings, WftSnapshot } from "../../../packages/wandering-towers/src/protocol.ts";
import { attachWft, WftRooms } from "../src/wft-rooms.ts";
import { wanderingTowersParty } from "../src/party-adapters/wft.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "wft-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
const zero = () => 0;
/** 不经网络、手动拨钟的派对房 */
function offline(names = ["甲", "乙", "丙"], bots = 0, settings: Partial<Settings> = {}) {
  let now = 1_000_000; const dir = folder(), store = new WftRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1); const ids = room.file.players.map(p => p.id), state = () => room.file.state!;
  room.command(ids[0], { type: "SETTINGS", settings }, true); room.command(ids[0], { type: "START" }, true);
  const wait = (ms: number, by = 300) => { for (let t = 0; t < ms; t += by) { now += by; room.tick(); } };
  const play = () => { for (let k = 0; state().step !== "over"; k++) { expect(k).toBeLessThan(40_000); const s = state(), i = waiting(s).find(x => !room.file.players[x].bot); if (i === undefined) wait(900, 900); else room.command(ids[i], { ...choose(viewFor(s, i), i, zero), at: s.seq }, true); } };
  return { store, dir, room, ids, state, wait, play, now: () => now };
}
const ALL: Partial<Settings> = { spells: "random", count: 8, packs: ["base", "tower", "mini", "promo", "pl2"], water: "mixed", hag: true, raven: true, magic: true };
describe("巫师飞塔房间", () => {
  it.each([[{}, 3, 0], [{}, 1, 0], [{ mode: "coop" }, 2, 1], [{ mode: "team", ...ALL }, 2, 2], [{ ...ALL, cast: "master", enter: "own", bothDice: "two" }, 1, 2], [{ cast: "master", fold: false }, 2, 4]] as [Partial<Settings>, number, number][])("选项 %o，%i 个真人加 %i 个电脑，从头打到底", { timeout: 60_000 }, (o, n, bots) => { const f = offline(["甲", "乙", "丙"].slice(0, n), bots, o); f.play(); expect(f.state().result).toBeTruthy(); const r = wanderingTowersParty(f.store).result!(f.room.code) as { entries?: unknown[] } | null; expect(r).toBeTruthy(); });
  it("没人动也能一直走到打完", { timeout: 60_000 }, () => { const f = offline(["甲", "乙"], 0, { pace: "fast" }); for (let i = 0; i < 2000 && f.state().step !== "over"; i++) f.wait(60_000, 1000); expect(f.state().step).toBe("over"); });
  it("演出没完不催人，也不算时间", () => { const f = offline(); const w = f.room.snapshot(f.room.file.players[0]).wait!; expect(w.hold).toBeGreaterThan(0); expect(w.left).toBe(w.hold + LIMIT.turn * 1000); const seq = f.state().seq; f.wait(w.hold + LIMIT.turn * 1000 - 1000); expect(f.state().seq).toBe(seq); f.wait(2000); expect(f.state().seq).toBeGreaterThan(seq); });
  it("慢网送来的旧操作不算数", () => { const f = offline(), i = f.state().turn, m = choose(viewFor(f.state(), i), i, zero)!; expect(() => f.room.command(f.ids[i], { ...m, at: f.state().seq - 1 }, true)).toThrow("桌面刚变过"); expect(() => f.room.command(f.ids[(i + 1) % 3], { ...m, at: f.state().seq }, true)).toThrow("还没轮到你"); });
  it("掉线满 45 秒才代打，回来就停；桌上没有真人就停表；重启原样接回", () => {
    const f = offline(), i = f.state().turn, seq = f.state().seq; f.room.connections.delete(f.ids[i]); f.wait(600); expect(f.room.snapshot().wait!.offline).toBe(i); f.wait(OFFLINE_MS - 3000); expect(f.state().seq).toBe(seq); f.wait(9000); expect(f.state().seq).toBeGreaterThan(seq); expect(f.room.snapshot().players[i].auto).toBe(true); f.room.connections.set(f.ids[i], 1); expect(f.room.snapshot().players[i].auto).toBeFalsy();
    f.room.connections.clear(); f.wait(400); const v = f.room.file.version; f.wait(900_000, 5000); expect(f.room.file.version).toBe(v); const again = new WftRooms(f.dir, f.now).get(f.room.code)!; expect(again.file.state).toEqual(JSON.parse(JSON.stringify(f.state())));
  });
  it("派对再来一局带着选项", () => { const f = offline(["甲", "乙"], 0, { water: "fountain", pace: "fast" }), p = wanderingTowersParty(f.store), made = p.start([{ name: "甲" }, { name: "乙" }] as never, { addBots: 0, hostIndex: 0, settings: p.replaySettings!(f.room.code) } as never), r = f.store.get(made.code)!; expect(r.file.settings).toMatchObject({ water: "fountain", pace: "fast" }); });
  it("真实连接：看不到别人的手牌，也看不到塔底下压着谁", async () => {
    const http = createServer(), io = new Server(http), store = attachWft(io, folder()); await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); }); const port = (http.address() as { port: number }).port;
    const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; }, api = (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("wft:" + e, p);
    const a = await open(), b = await open(), { code } = await api(a, "create", {}), A = await api(a, "claim", { code, name: "房主" }), B = await api(b, "claim", { code, name: "客人" }), room = store.get(code)!, act = (s: Socket, token: string, action: object) => api(s, "act", { code, token, version: room.file.version, action });
    expect((await act(b, B.token, { type: "SETTINGS", settings: { hag: true } })).ok).toBe(false); await act(a, A.token, { type: "SETTINGS", settings: { water: "乱写" } }); expect(room.file.settings.water).toBe("none"); expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "ADD_BOT" })).ok).toBe(true); expect((await act(a, A.token, { type: "START" })).ok).toBe(true);
    const s = room.file.state!, w = s.board.wiz.findIndex(p => p !== "in" && typeof p === "object" && p !== null && p.l === 1); if (w >= 0) { const p = s.board.wiz[w] as { s: number; l: number }; p.l = 0; }
    const snap = (await api(b, "join", { code, token: B.token })).snapshot as WftSnapshot, text = JSON.stringify(snap); expect(snap.view!.hand).toEqual(s.hands[1]); expect(snap.view).not.toHaveProperty("hands"); expect(snap.view).not.toHaveProperty("deck"); expect(snap.view!.held).toEqual([3, 3, 3]); if (w >= 0) expect(snap.view!.board.wiz[w]).toBeNull(); expect(text).not.toContain(A.token); expect((await act(b, A.token, { type: "LOBBY" })).ok).toBe(false);
  });
});
