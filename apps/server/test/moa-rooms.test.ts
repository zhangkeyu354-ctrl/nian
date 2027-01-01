import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { choose } from "../../../packages/modern-art/src/bot.ts";
import { CARDS } from "../../../packages/modern-art/src/data.ts";
import { auto, viewFor, waiting } from "../../../packages/modern-art/src/engine.ts";
import { LIMIT, OFFLINE_MS } from "../../../packages/modern-art/src/pace.ts";
import type { MoaSnapshot, Settings } from "../../../packages/modern-art/src/protocol.ts";
import { attachMoa, MoaRooms } from "../src/moa-rooms.ts";
import { modernArtParty } from "../src/party-adapters/moa.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "moa-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
const zero = () => 0, id = (a: number, t: string, k = 0) => CARDS.filter(c => c.a === a && c.t === t)[k].id;
/** 不经网络、手动拨钟的派对房 */
function offline(names = ["甲", "乙", "丙"], bots = 0, settings: Partial<Settings> = {}) {
  let now = 1_000_000; const dir = folder(), store = new MoaRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1); const ids = room.file.players.map(p => p.id), state = () => room.file.state!;
  room.command(ids[0], { type: "SETTINGS", settings }, true); room.command(ids[0], { type: "START" }, true);
  const wait = (ms: number, by = 300) => { for (let t = 0; t < ms; t += by) { now += by; room.tick(); } };
  const play = () => { for (let k = 0; state().step !== "over"; k++) { expect(k).toBeLessThan(9000); const s = state(), i = auto(s) ? undefined : waiting(s).find(x => !room.file.players[x].bot); if (i === undefined) wait(300); else if (s.step === "season") room.command(ids[i], { type: "READY" }, true); else room.command(ids[i], choose(viewFor(s, i), i, zero), true); } };
  /** 摆好手牌，轮到 0 号 */
  const set = (hands: number[][]) => { const s = state(); s.hands = hands; s.turn = 0; s.ask = 0; s.step = "play"; };
  return { store, dir, room, ids, state, wait, play, set, now: () => now };
}
describe("现代艺术房间", () => {
  it.each([[{}, 3, 0], [{}, 1, 1], [{ ghost: true, ghostBy: "winner", split: "even", last: "sell" }, 1, 2], [{ zero: "keep", first: "host", cash: "open" }, 2, 3]] as [Partial<Settings>, number, number][])("选项 %o，%i 个真人加 %i 个电脑，从头打到底", { timeout: 60_000 }, (o, n, bots) => { const f = offline(["甲", "乙", "丙"].slice(0, n), bots, o); f.play(); const r = modernArtParty(f.store).result!(f.room.code)!; expect(r.finished).toBe(true); expect(r.points).toHaveLength(n + bots); expect(f.room.phase).toBe("over"); expect(modernArtParty(f.store).result!("ZZZZ")).toBeNull(); });
  it("没人动也能一直走到打完，不花冤枉钱", { timeout: 60_000 }, () => { const f = offline(["甲", "乙", "丙"]); for (let i = 0; i < 400 && f.state().step !== "over"; i++) f.wait(60_000, 1000); expect(f.state().step).toBe("over"); });
  it("公开拍卖：有人出价就重新数，到点落槌", () => {
    const f = offline(); f.set([[id(0, "open"), id(4, "open")], [id(4, "open", 1)], [id(4, "open", 2)]]); f.room.command(f.ids[0], { type: "PLAY", card: id(0, "open") }, true); f.wait(1800); const lot = f.state().lots; expect(f.state().step).toBe("bid");
    f.wait(10_000); f.room.command(f.ids[1], { type: "BID", n: 10, lot }, true); f.wait(6000); f.room.command(f.ids[2], { type: "BID", n: 12, lot }, true); expect(() => f.room.command(f.ids[1], { type: "BID", n: 30, lot: lot - 1 }, true)).toThrow("已经过去"); f.wait(LIMIT.hammer * 1000 - 900); expect(f.state().step).toBe("bid"); f.wait(1500); expect(f.state().lot!.result).toMatchObject({ winner: 2, price: 12 }); expect(f.state().cash).toEqual([112, 100, 88]);
  });
  it("双拍：从倒计时看不出有没有人能配", () => { for (const pair of [true, false]) { const f = offline(); f.set([[id(1, "double"), id(4, "open")], [pair ? id(1, "open") : id(4, "open", 1)], [id(4, "open", 2)]]); f.room.command(f.ids[0], { type: "PLAY", card: id(1, "double") }, true); f.wait(1800); const w = f.room.snapshot(f.room.file.players[2]); expect(w.view!.step).toBe("pair"); expect(w.wait).toMatchObject({ total: 25_000, auto: false, offline: null }); expect(w.view!.auto).toBe(null); } });
  it("掉线满 45 秒才代打，回来就停；桌上没有真人就停表；重启原样接回", () => {
    const f = offline(["甲", "乙", "丙"]); f.set([[id(0, "open"), id(4, "open")], [id(4, "open", 1)], [id(4, "open", 2)]]); f.room.connections.delete(f.ids[0]); f.wait(600); expect(f.room.snapshot().wait!.offline).toBe(0); f.wait(OFFLINE_MS - 3000); expect(f.state().step).toBe("play"); f.wait(8000); expect(f.state().step).not.toBe("play"); expect(f.room.snapshot().players[0].auto).toBe(true); f.room.connections.set(f.ids[0], 1); expect(f.room.snapshot().players[0].auto).toBeUndefined();
    f.room.connections.clear(); f.wait(400); const v = f.room.file.version; f.wait(900_000, 5000); expect(f.room.file.version).toBe(v); const again = new MoaRooms(f.dir, f.now).get(f.room.code)!; expect(again.file.state).toEqual(JSON.parse(JSON.stringify(f.state())));
  });
  it("派对再来一局带着选项；候场离开能退回", () => { const f = offline(["甲", "乙", "丙"], 0, { split: "even", pace: "fast" }), p = modernArtParty(f.store), made = p.start([{ name: "甲" }, { name: "乙" }, { name: "丙" }] as never, { addBots: 0, hostIndex: 0, settings: p.replaySettings!(f.room.code) } as never), r = f.store.get(made.code)!; expect(r.file.settings).toMatchObject({ split: "even", pace: "fast" }); const s = { game: "moa", code: made.code, token: made.seats![1].token, playerId: made.seats![1].playerId } as never, back = p.prepareWaitingLeave!(s)!; expect(r.playerCount).toBe(2); back.rollback(); expect(r.playerCount).toBe(3); });
  it("真实连接：看不到别人的手牌、现金和暗标", async () => {
    const http = createServer(), io = new Server(http), store = attachMoa(io, folder()); await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); }); const port = (http.address() as { port: number }).port;
    const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; }, api = (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("moa:" + e, p);
    const a = await open(), b = await open(), { code } = await api(a, "create", {}), A = await api(a, "claim", { code, name: "房主" }), B = await api(b, "claim", { code, name: "客人" }), room = store.get(code)!, act = (s: Socket, token: string, action: object) => api(s, "act", { code, token, version: room.file.version, action });
    expect((await act(b, B.token, { type: "SETTINGS", settings: { split: "even" } })).ok).toBe(false); expect((await act(a, A.token, { type: "SETTINGS", settings: { split: "乱写" } })).ok).toBe(false); expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "ADD_BOT" })).ok).toBe(true); expect((await act(a, A.token, { type: "START" })).ok).toBe(true);
    const s = room.file.state!, snap = (await api(b, "join", { code, token: B.token })).snapshot as MoaSnapshot, text = JSON.stringify(snap); expect(snap.view!.hand).toEqual(s.hands[1]); expect(snap.view!.cash).toEqual([null, 100, null]); for (const secret of [s.hands[0], s.hands[2], s.deck]) expect(text).not.toContain(JSON.stringify(secret).slice(1, -1)); expect(text).not.toContain(A.token); expect((await act(b, A.token, { type: "PASS" })).ok).toBe(false); expect((await api(await open(), "claim", { code, name: "迟到" })).ok).toBe(false);
  });
});
