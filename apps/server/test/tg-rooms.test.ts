import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { viewFor, waitingFor } from "../../../packages/the-gang/src/engine.ts";
import { chore } from "../../../packages/the-gang/src/bot.ts";
import type { TgSnapshot } from "../../../packages/the-gang/src/protocol.ts";
import type { Opts } from "../../../packages/the-gang/src/data.ts";
import { attachTg, TG_CALM_MS, TG_LIMIT, TG_OFFLINE_MS, TgRooms } from "../src/tg-rooms.ts";
import { theGangParty } from "../src/party-adapters/tg.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "tg-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的派对房。 */
function offline(names = ["甲", "乙", "丙"], bots = 0, settings: Partial<Opts> = {}) {
  let now = 1_000_000; const dir = folder(), store = new TgRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1); const ids = room.file.players.map(p => p.id), state = () => room.file.state!;
  room.command(ids[0], { type: "SETTINGS", settings }, true); room.command(ids[0], { type: "START" }, true);
  const wait = (ms: number, by = 400) => { for (let t = 0; t < ms; t += by) { now += by; room.tick(); } };
  /** 真人也照电脑的办法走，拿筹码就拿剩下的第一枚 */
  const play = (stop: () => boolean) => { for (let k = 0; !stop(); k++) { expect(k).toBeLessThan(6000); const s = state(), w = waitingFor(s).find(i => !room.file.players[i].bot); if (w !== undefined && s.step === "chips" && !s.plan && !s.task) room.command(ids[w], { type: "TAKE", round: s.round, id: s.chips[s.round].findIndex(c => c.hold === null), from: null }, true); else if (w !== undefined && s.step === "guess") room.command(ids[w], { type: "PICK", v: 9 }, true); else if (w !== undefined) { const m = chore(viewFor(s, w), w, () => 0, i => !room.file.players[i].bot); if (m) room.command(ids[w], m, true); } else if (s.step === "chips" && s.round === 4 && s.exits.some(c => c.hold === null) && !room.file.players.some(p => p.bot)) room.command(ids[s.chips[4].findIndex((_, i) => !s.exits.some(c => c.hold === i))], { type: "EXIT", id: s.exits.findIndex(c => c.hold === null), from: null }, true); else wait(400); } };
  return { store, dir, room, ids, state, wait, play, now: () => now };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachTg(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  return { store, open, api: (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("tg:" + e, p) };
}
describe("纸牌帮房间", () => {
  it("真实连接：入座、开局、手牌不外传、同一枚筹码只给先到的人", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), { code } = await f.api(a, "create", {}), A = await f.api(a, "claim", { code, name: "房主" }), B = await f.api(b, "claim", { code, name: "客人" }), room = f.store.get(code)!, act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await act(a, A.token, { type: "START" })).error).toContain("3 个人"); expect((await act(b, B.token, { type: "ADD_BOT" })).ok).toBe(false); await act(a, A.token, { type: "ADD_BOT" }); expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "START" }, 0)).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true);
    const got = await Promise.all([act(a, A.token, { type: "TAKE", round: 1, id: 0, from: null }), act(b, B.token, { type: "TAKE", round: 1, id: 0, from: null })]); expect(got.filter(x => x.ok)).toHaveLength(1); expect((await act(a, B.token, { type: "SAY", n: 0 })).ok).toBe(false); expect((await act(b, B.token, { type: "SAY", n: 99 })).ok).toBe(false); expect((await act(b, B.token, { type: "SAY", n: 1 })).ok).toBe(true);
    const snap = (await f.api(b, "join", { code, token: B.token })).snapshot as TgSnapshot, text = JSON.stringify(snap); expect(snap.view!.hand).toEqual(room.file.state!.hands[1]); expect(snap.view!.hands[0]).toBeNull(); expect(text).not.toContain(A.token); expect(text).not.toContain('"deck"'); expect(text).not.toContain('"piles"');
    expect(((await f.api(await f.open(), "join", { code })).snapshot as TgSnapshot).view!.hands.every(h => h === null)).toBe(true); expect((await f.api(await f.open(), "claim", { code, name: "迟到" })).ok).toBe(false);
  });
  it("一个真人带电脑，从头打到底；看完结果真人点了才开下一场", () => {
    const f = offline(["甲"], 3); f.play(() => f.state().step === "over" || f.state().step === "end"); f.wait(20_000); expect(f.state().step).toBe("over"); f.play(() => f.state().step === "end"); const s = f.state(), r = theGangParty(f.store).result!(f.room.code)!; expect(r.finished).toBe(true); expect(r.points).toEqual(Array(4).fill(s.wins >= s.need ? 4 : 0));
  });
  it.each([[{ level: "master", tools: true, vaults: true, jokers: true }, 5], [{ level: "adv", jokers: true, flow: "dealer1" }, 4], [{ level: "pro" }, 9], [{ flow: "vote" }, 4], [{ flow: "omaha", jokers: true }, 6]] as [Partial<Opts>, number][])("各种玩法 %o 都能打完", { timeout: 30_000 }, (o, n) => { const f = offline(["甲", "乙"], n - 2, o); f.play(() => f.state().step === "end"); expect(f.state().history.length).toBeGreaterThan(1); });
  it("没人动：到点电脑替他拿，不会卡住", { timeout: 30_000 }, () => { const f = offline(["甲", "乙", "丙"], 4, { level: "adv" }); f.wait(TG_LIMIT.chips * 1000 - 3000); expect(f.state().round).toBe(1); f.wait(20_000); expect(f.state().round).toBeGreaterThan(1); for (let i = 0; i < 60 && f.state().step !== "end"; i++) f.wait(120_000, 1000); expect(f.state().step).toBe("end"); });
  it("最后一枚筹码，电脑等真人停手一会儿再拿", () => { const f = offline(["甲"], 2); f.wait(20_000); const s = f.state(); expect(s.round).toBe(1); expect(s.chips[1].filter(c => c.hold === null).length).toBe(1); f.room.command(f.ids[0], { type: "TAKE", round: 1, id: s.chips[1].findIndex(c => c.hold !== null), from: s.chips[1].find(c => c.hold !== null)!.hold }, true); f.wait(TG_CALM_MS - 1200); expect(f.state().round).toBe(1); f.wait(12_000); expect(f.state().round).toBe(2); });
  it("掉线满 45 秒才代打，回来就停；桌上没有真人就停表", () => { const f = offline(["甲", "乙", "丙"]); f.room.connections.delete(f.ids[1]); f.wait(6000); expect(f.room.snapshot().wait!.offline).toBe(1); expect(f.state().chips[1].some(c => c.hold === 1)).toBe(false); f.wait(TG_OFFLINE_MS); expect(f.state().chips[1].some(c => c.hold === 1)).toBe(true); expect(f.room.snapshot().players[1].auto).toBe(true); f.room.connections.set(f.ids[1], 1); expect(f.room.snapshot().players[1].auto).toBeUndefined(); f.room.connections.clear(); f.wait(400); const v = f.room.file.version; f.wait(900_000, 5000); expect(f.room.file.version).toBe(v); f.room.connections.set(f.ids[0], 1); f.wait(2000); expect(f.room.file.version).toBe(v); });
  it("重启接回原样；派对再来一局沿用选项和牌堆", () => { const f = offline(["甲", "乙"], 1, { level: "adv", jokers: true }); f.play(() => f.state().step === "end"); const again = new TgRooms(f.dir, f.now); expect(again.get(f.room.code)!.file.state).toEqual(f.state()); const p = theGangParty(f.store), made = p.start([{ name: "甲" }, { name: "乙" }] as never, { addBots: 1, hostIndex: 0, settings: p.replaySettings!(f.room.code) } as never) as { code: string }, room = f.store.get(made.code)!; expect(room.file.settings).toMatchObject({ level: "adv", jokers: true }); expect(room.file.piles.goneC + room.file.piles.goneS).toBeGreaterThan(0); });
});
