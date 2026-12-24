import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { PARTY_FINAL_MS } from "../../../packages/agricola/src/show.ts";
import type { AgSettings, AgSnapshot } from "../../../packages/agricola/src/protocol.ts";
import { AG_BOT_MS, AG_OFFLINE_MS, AG_SLOW_MS, AgRooms, attachAg, loadAg } from "../src/ag-rooms.ts";
import { agricolaParty } from "../src/party-adapters/ag.ts";
import { registerPartyOwnership } from "../src/token-room-lifecycle.ts";

const cleanup: (() => void | Promise<void>)[] = [];
beforeAll(async () => { await loadAg(); });
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "ag-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** E 副的「长者」能在第一轮开始时先问持牌人要不要打，会抢在先手前面。测先手、代走的局不带这副。 */
const NO_ELDER: AgSettings["decks"] = ["A", "B", "C", "D"];
/** 不经网络、手动拨钟的房间。 */
function offline(names: string[], bots = 0, settings: Partial<AgSettings> = {}) {
  let now = 1_000_000; const dir = folder(), clock = () => now, store = new AgRooms(dir, clock), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1);
  room.command(made.seats[0].playerId, { t: "SETTINGS", settings: { decks: NO_ELDER, ...settings } }, true); room.command(made.seats[0].playerId, { t: "START" }, true);
  return { store, dir, room, clock, ids: made.seats.map(s => s.playerId), pass: (ms: number) => { now += ms; } };
}

describe("农场主房间", () => {
  it("选中的人先手；别人的手牌看不到；没轮到不能走", () => {
    const dir = folder(), store = new AgRooms(dir, () => 1), made = store.createParty(["甲", "乙", "丙"], 0), room = store.get(made.code)!; for (const s of made.seats) room.connections.set(s.playerId, 1);
    const ids = made.seats.map(s => s.playerId); room.command(ids[0], { t: "SETTINGS", settings: { starterId: ids[1], decks: NO_ELDER } }, false); room.command(ids[0], { t: "START" }, false);
    const snap = room.snapshot(room.file.players[0]); expect(snap.players.map(p => p.name)).toEqual(["乙", "丙", "甲"]); expect(snap.view!.players.map(p => p.name)).toEqual(["乙", "丙", "甲"]);
    expect(snap.view!.players[2].minorHand).toHaveLength(7); expect(snap.view!.players[2].minorHand).not.toContain("?"); expect(snap.view!.players[0].minorHand.every(c => c === "?")).toBe(true);
    expect(() => room.command(ids[0], { t: "space", id: "forest" }, false)).toThrow("轮到"); room.command(ids[1], { t: "space", id: "forest" }, false);
    expect(JSON.stringify(room.snapshot()).length).toBeLessThan(60_000);
  });
  it("入门玩法不发手牌", () => { const { room } = offline(["甲", "乙"], 0, { family: true, draft: 7 }), v = room.snapshot(room.file.players[0]).view!; expect(v.phase).toBe("playing"); expect(v.players.every(p => !p.minorHand.length && !p.occupationHand.length)).toBe(true); });
  it("旧版牌：只发旧版的，不和扩展一起开，一个人和牌不够时说清楚", () => {
    const { room } = offline(["甲", "乙"], 0, { old: true }), hand = room.snapshot(room.file.players[0]).view!.players.find(p => String(p.minorHand[0]) !== "?")!; expect([...hand.minorHand, ...hand.occupationHand]).toHaveLength(14);
    for (const c of [...hand.minorHand, ...hand.occupationHand]) expect(String(c)).toMatch(/^C[A-Z]{1,2}\d/);
    expect(offline(["甲", "乙"], 0, { old: true, moor: true }).room.file.settings.moor).toBe(false);
    expect(() => offline(["甲"], 0, { old: true })).toThrow("旧版牌至少要 2 个人");
    expect(() => offline(["甲", "乙", "丙", "丁", "戊"], 0, { old: true, oldDecks: ["CFL"] })).toThrow("这几副牌不够这么多人发");
  });
  it("断线 45 秒后代打，回来就停；重启后接着玩", () => {
    const f = offline(["甲", "乙"]), { room } = f, first = f.ids.indexOf(room.snapshot().players[0].id), id = f.ids[first];
    room.tick(AG_BOT_MS, true); room.connections.delete(id); room.tick(AG_BOT_MS, true); expect(room.snapshot().wait).toMatchObject({ seat: 0 }); f.pass(AG_OFFLINE_MS - 1000); expect(room.tick(AG_BOT_MS, true)).toBe(false); f.pass(2000); expect(room.tick(AG_BOT_MS, true)).toBe(true); expect(room.snapshot().players[0].auto).toBe(true);
    f.pass(5000); room.tick(AG_BOT_MS, true); room.flush(); const round = room.snapshot(room.file.players[0]).view!.log[0].n, again = new AgRooms(f.dir, f.clock).get(room.code)!;
    expect(again.file.version).toBeGreaterThan(room.file.version); expect(again.snapshot(again.file.players[0]).view!.log[0].n).toBe(round);
  });
  it("在线但三分钟没动，同桌可以请电脑代走", () => {
    const f = offline(["甲", "乙"]), { room } = f, order = room.snapshot().players.map(p => p.id); room.tick(AG_BOT_MS, true);
    expect(() => room.command(order[1], { t: "TAKEOVER", target: order[0] }, true)).toThrow("等一会儿"); f.pass(AG_SLOW_MS + 1); expect(room.snapshot().slow).toEqual([0]);
    room.command(order[1], { t: "TAKEOVER", target: order[0] }, true); for (let i = 0; i < 40 && room.snapshot().view!.actor === 0; i++) { f.pass(AG_BOT_MS + 1); room.tick(AG_BOT_MS, true); }
    expect(room.snapshot().view!.actor).toBe(1); expect(room.snapshot().players[0].auto).toBeUndefined();
  });
  it("打完整局后给出按座位的名次", () => {
    const f = offline(["甲"], 1), { room } = f; room.file.players[0].bot = true; room.humansHere = () => true;
    for (let i = 0; i < 3000 && room.phase !== "over"; i++) { f.pass(AG_BOT_MS + 1); room.tick(AG_BOT_MS, true); }
    const party = agricolaParty(f.store); expect(party.result(room.code)).toBeNull();
    const now = Date.now(), clock = vi.spyOn(Date, "now").mockReturnValue(now + PARTY_FINAL_MS + 50), end = party.result(room.code)!; clock.mockRestore(); expect(end.finished).toBe(true); expect([...end.ranking].sort()).toEqual([0, 1]);
    const v = room.snapshot().view!, top = Math.max(...v.scores!.map(x => x.total)); expect(v.scores!.find(x => x.playerName === room.file.players[end.ranking[0]].name)!.total).toBe(top); // 同分再比剩下的建材，所以只比分数，不比名字
    expect(new AgRooms(f.dir, f.clock).get(room.code)!.phase).toBe("over");
  }, 40_000);
  it("真实连接：入座、开局、冒用座位和旧版本被拒；派对房抢不了座", async () => {
    const http = createServer(), io = new Server(http), store = attachAg(io, folder()); await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
    const port = (http.address() as { port: number }).port, open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
    const api = (s: Socket, e: string, p: object) => s.timeout(4000).emitWithAck("ag:" + e, p), a = await open(), b = await open(), { code } = await api(a, "create", {});
    const A = await api(a, "claim", { code, name: "甲" }), B = await api(b, "claim", { code, name: "乙" }), room = store.get(code)!, act = (s: Socket, token: string, action: object, version = room.file.version) => api(s, "act", { code, token, version, action });
    expect((await act(b, B.token, { t: "START" })).ok).toBe(false); expect((await act(a, A.token, { t: "SETTINGS", settings: { decks: NO_ELDER } })).ok).toBe(true); expect((await act(a, A.token, { t: "START" })).ok).toBe(true);
    const snap = (await api(b, "join", { code, token: B.token })).snapshot as AgSnapshot, mine = snap.players[0].id === snap.mySeat, [s, t, o] = mine ? [b, B.token, a] : [a, A.token, b];
    expect((await act(o, t, { t: "space", id: "forest" })).ok).toBe(false); expect((await act(s, t, { t: "space", id: "forest" }, room.file.version - 1)).ok).toBe(false); expect((await act(s, t, { t: "space", id: "forest" })).ok).toBe(true);
    const made = agricolaParty(store).start([{ name: "甲" }] as never, { addBots: 0 } as never); registerPartyOwnership(io, (g, c) => g === "ag" && c === made.code);
    expect((await api(await open(), "claim", { code: made.code, name: "路人" })).ok).toBe(false); expect(store.joinParty(made.code, "丁")).toBeTruthy();
  });
});
