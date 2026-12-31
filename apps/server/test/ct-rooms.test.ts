import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { answer, think } from "../../../packages/catan/src/bot.ts";
import { waiting } from "../../../packages/catan/src/engine.ts";
import type { CtSnapshot, Settings } from "../../../packages/catan/src/protocol.ts";
import { attachCt, CT_LIMIT, CT_OFFLINE_MS, CtRooms } from "../src/ct-rooms.ts";
import { catanParty } from "../src/party-adapters/ct.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "ct-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的派对房。 */
function offline(names = ["甲", "乙", "丙"], bots = 0, settings: Partial<Settings> = {}) {
  let now = 1_000_000; const dir = folder(), store = new CtRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1); const ids = room.file.players.map(p => p.id), state = () => room.file.state!;
  room.command(ids[0], { type: "SETTINGS", settings }, true); room.command(ids[0], { type: "START" }, true);
  const wait = (ms: number, by = 400) => { for (let t = 0; t < ms; t += by) { now += by; room.tick(); } };
  const play = () => { for (let k = 0; state().win === null; k++) { expect(k).toBeLessThan(20000); const s = state(), o = s.offer, asked = o ? s.players.findIndex((_, i) => i !== o.by && o.ans[i] === null && !room.file.players[i].bot) : -1, w = waiting(s)[0]; if (asked >= 0) room.command(ids[asked], answer(s, asked)!, true); else if (room.file.players[w].bot || o) wait(400); else room.command(ids[w], think(s, w, () => 0)!, true); if (o && !room.file.players[w].bot && state().offer === o) room.command(ids[w], { type: "CANCEL" }, true); } };
  return { store, dir, room, ids, state, wait, play, now: () => now };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachCt(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  return { store, open, api: (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("ct:" + e, p) };
}
describe("卡坦岛房间", () => {
  it("真实连接：入座、开局、别人的手牌不外传", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), { code } = await f.api(a, "create", {}), A = await f.api(a, "claim", { code, name: "房主" }), B = await f.api(b, "claim", { code, name: "客人" }), room = f.store.get(code)!, act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "SETTINGS", settings: { map: "SF1" } })).ok).toBe(true); expect((await act(a, A.token, { type: "START" })).error).toMatch(/3 个人/); expect((await act(a, A.token, { type: "SETTINGS", settings: { map: "base" } })).ok).toBe(true); expect((await act(a, A.token, { type: "ADD_BOT" })).ok).toBe(true); for (const bad of [{ goal: 99 }, { random: 1 }, { pace: "x" }]) expect((await act(a, A.token, { type: "SETTINGS", settings: bad })).ok).toBe(false);
    expect((await act(a, A.token, { type: "SETTINGS", settings: { goal: 8 } })).ok).toBe(true); expect((await act(a, A.token, { type: "START" }, 0)).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true);
    const s = room.file.state!; s.players[0].res = [3, 0, 0, 0, 0]; s.players[0].dev = [{ k: "vp", t: 0 }]; const v = ((await f.api(b, "join", { code, token: B.token })).snapshot as CtSnapshot).view!; expect([v.opts.goal, v.seats[0].cards, v.seats[0].dev, v.me]).toEqual([8, 3, 1, 1]); expect(JSON.stringify(v)).not.toMatch(/"vp"/); expect(v.res).toEqual(s.players[1].res);
    const w = s.turn === 0 ? 1 : 0; expect((await act([a, b][w], [A.token, B.token][w], { type: "SETTLE", v: 0 })).ok).toBe(false);
  });
  it.each([[2, 0], [1, 2], [3, 0], [2, 4]])("%i 个真人加 %i 个电脑，从头打到底", { timeout: 60_000 }, (h, b) => { const f = offline(["甲", "乙", "丙"].slice(0, h), b, { goal: 8 }); f.play(); const r = catanParty(f.store).result!(f.room.code)!; expect(r.finished).toBe(true); expect(f.room.snapshot().view!.end!.score[f.state().win!]).toBeGreaterThanOrEqual(8); });
  it("派对两个人也能开", () => { const f = offline(["甲", "乙"]), p = catanParty(f.store), two = p.start([{ name: "甲" }] as Parameters<typeof p.start>[0], { addBots: 1 } as Parameters<typeof p.start>[1]); expect(f.store.get(two.code)!.file.players.length).toBe(2); expect(() => p.start([{ name: "甲" }] as Parameters<typeof p.start>[0], { addBots: 0 } as Parameters<typeof p.start>[1])).toThrow(); });
  it("没人动：到点替他走，不会卡住", () => { const f = offline(), n = f.state().asks; f.wait((CT_LIMIT.setup + 10) * 1000 * 3, 1000); expect(f.state().asks).toBeGreaterThanOrEqual(n + 3); });
  it("掉线满 45 秒才代打，回来就停；桌上没有真人就停表", () => {
    const f = offline(); f.room.connections.delete(f.ids[1]); f.wait(6000); expect(f.room.snapshot().players[1].auto).toBeUndefined(); f.wait(CT_OFFLINE_MS); expect(f.room.snapshot().players[1].auto).toBe(true); f.room.connections.set(f.ids[1], 1); f.wait(400); expect(f.room.snapshot().players[1].auto).toBeUndefined();
    for (const id of f.ids) f.room.connections.delete(id); const n = f.state().asks; f.wait(600_000, 5000); expect(f.state().asks).toBe(n);
  });
  it("重启接回原样；派对再来一局沿用选项", () => { const f = offline(["甲", "乙", "丙"], 0, { goal: 12, pace: "fast" }); f.wait(200_000, 1000); const again = new CtRooms(f.dir, f.now); expect(again.get(f.room.code)!.file.state).toEqual(JSON.parse(JSON.stringify(f.state()))); const p = catanParty(f.store), next = p.start([{ name: "甲" }, { name: "乙" }, { name: "丙" }] as never, { addBots: 0, settings: p.replaySettings!(f.room.code) } as never); expect(f.store.get(next.code)!.file.settings).toMatchObject({ goal: 12, pace: "fast" }); });
  it("城市与骑士：只有配得上的图能加，换图自动去掉；三个电脑能打到底", { timeout: 60_000 }, () => {
    const f = offline(["甲"], 3, { ck: true }); expect([!!f.state().ck, f.state().opts.goal, f.state().bank.length]).toEqual([true, 13, 8]); f.play(); expect(f.state().win).not.toBeNull();
    const made = f.store.createParty(["甲"], 0, 3), room = f.store.get(made.code)!, id = made.seats[0].playerId, set = (settings: Partial<Settings>) => room.command(id, { type: "SETTINGS", settings }, true); room.partyHostId = id; room.connections.set(id, 1);
    set({ map: "SF1", ck: true }); expect(room.file.settings.ck).toBe(true); set({ map: "SF3" }); expect(room.file.settings.ck).toBe(false); expect(() => set({ ck: true })).toThrow(/不能加/); set({ map: "SF4", ck: true }); room.command(id, { type: "START" }, true); expect(room.file.state!.opts.goal).toBe(16);
  });
});
