import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { BASE, viewFor, waiting } from "../../../packages/take-time/src/engine.ts";
import { botMove } from "../../../packages/take-time/src/bot.ts";
import type { TtSnapshot } from "../../../packages/take-time/src/protocol.ts";
import { attachTt, TT_BOT_MS, TT_FIRST_MS, TT_LIMIT, TT_OFFLINE_MS, TtRooms } from "../src/tt-rooms.ts";
import { takeTimeParty } from "../src/party-adapters/tt.ts";
import { registerPartyOwnership } from "../src/token-room-lifecycle.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "tt-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的派对房。 */
function offline(names = ["甲", "乙"], bots = 0, start = true) {
  let now = 1_000_000; const dir = folder(), store = new TtRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1);
  const ids = room.file.players.map(p => p.id), state = () => room.file.state!, pass = (ms: number) => { now += ms; };
  if (start) room.command(ids[0], { type: "START" }, true);
  const look = () => { for (const id of ids) if (!state().looked[ids.indexOf(id)] && !room.file.players[ids.indexOf(id)].bot) room.command(id, { type: "LOOK" }, true); };
  /** 真人按电脑的办法放，打到结束 */
  const play = () => { look(); for (let i = 0; state().step !== "over"; i++) { expect(i).toBeLessThan(400); const w = waiting(state()).find(x => !room.file.players[x].bot); if (w !== undefined) room.command(ids[w], botMove(viewFor(state(), w), w, n => i % n, 3, 60)!.move, true); else { pass(4000); room.tick(); } } };
  return { store, dir, room, ids, state, pass, look, play };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachTt(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  return { store, io, open, api: (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("tt:" + e, p) };
}
describe("时序谜局房间", () => {
  it("真实连接：入座、开局、手牌和暗放的点数不外传、冒用座位被拒", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), { code } = await f.api(a, "create", {}), A = await f.api(a, "claim", { code, name: "房主" }), B = await f.api(b, "claim", { code, name: "客人" }), room = f.store.get(code)!, act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "START" }, 0)).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true);
    expect((await act(a, B.token, { type: "LOOK" })).ok).toBe(false); const v = room.file.version; expect((await Promise.all([act(a, A.token, { type: "SAY", text: "前面放小" }, v), act(b, B.token, { type: "PLAN", at: 0, v: 5 }, v)])).every(x => x.ok)).toBe(true);
    await act(a, A.token, { type: "LOOK" }); expect((await act(a, A.token, { type: "SAY", text: "我有 12" })).error).toContain("看过牌"); await act(b, B.token, { type: "LOOK" }); const card = room.file.state!.hands[0][0]; expect((await act(a, A.token, { type: "PLAY", card, at: 0, up: false })).ok).toBe(true);
    const snap = (await f.api(b, "join", { code, token: B.token })).snapshot as TtSnapshot, text = JSON.stringify(snap); expect(snap.view!.placed[0].v).toBeNull(); expect(snap.view!.hand).toEqual(room.file.state!.hands[1]); expect(text).not.toContain(A.token); expect(text).not.toContain('"hands"'); expect(text).not.toContain('"deck":['); expect(snap.wait).toMatchObject({ kind: "play", seat: 1 });
    expect(((await f.api(await f.open(), "join", { code })).snapshot as TtSnapshot).view!.hand).toBeNull(); expect((await f.api(await f.open(), "claim", { code, name: "迟到" })).ok).toBe(false);
  });
  it("过关记进度、开下一关；没过再来一次多一次明放，最多加三次", () => {
    const f = offline(["甲", "乙"], 1); expect(() => f.room.command(f.ids[0], { type: "NEXT" }, true)).toThrow(); for (let k = 0; k < 5; k++) { const before = f.room.file.bonus; f.play(); const r = f.state().result!; expect(f.room.file.book.tried["1-1"]).toBe(k + 1); expect(f.room.file.bonus).toBe(r.pass ? 0 : Math.min(3, before + 1)); expect(f.state().bonus).toBe(before); expect(() => f.room.command(f.ids[1], { type: "RETRY" }, true)).toThrow("等房主"); f.room.command(f.ids[0], { type: "RETRY" }, true); }
    f.play(); f.room.command(f.ids[0], { type: "NEXT" }, true); expect(f.state().clock).toBe("1-2"); expect(f.state().bonus).toBe(0); f.play(); expect(() => f.room.command(f.ids[0], { type: "SETTINGS", settings: { clock: "3-1" } }, true)).toThrow("前一关"); f.room.command(f.ids[0], { type: "SETTINGS", settings: { clock: "1-3" } }, true); expect(f.state()).toMatchObject({ clock: "1-3", step: "talk" });
  });
  it("商量到点都算看过牌；放牌到点替他放一张；电脑等真人看了牌才看", () => {
    const f = offline(["甲", "乙"], 1); f.pass(3000); f.room.tick(); expect(f.room.snapshot().wait).toMatchObject({ kind: "talk", seat: -1, total: TT_LIMIT.talk }); f.pass(60_000); f.room.tick(); expect(f.state().looked).toEqual([false, false, false]); f.pass(TT_LIMIT.talk * 1000); for (let i = 0; i < 3; i++) f.room.tick(); expect(f.state().step).toBe("place"); f.room.tick(); f.pass(500); f.room.tick(); f.pass(TT_FIRST_MS - 2000); f.room.tick(); expect(f.state().placed).toHaveLength(0); f.pass(4000); f.room.tick(); expect(f.state().placed).toHaveLength(1);
    while (f.state().turn === 2) { f.pass(TT_BOT_MS + 3000); f.room.tick(); f.pass(TT_BOT_MS + 3000); f.room.tick(); } const n = f.state().placed.length; f.room.tick(); f.pass(TT_LIMIT.play * 1000 - 3000); f.room.tick(); expect(f.state().placed).toHaveLength(n); f.pass(8000); f.room.tick(); expect(f.state().placed.length).toBe(n + 1);
  });
  it("断线满 45 秒由电脑代放，回来就停；没有真人在桌时停表", () => {
    const f = offline(["甲", "乙", "丙"]); f.look(); const card = f.state().hands[0][0]; f.room.command(f.ids[0], { type: "PLAY", card, at: 0, up: false }, true); f.room.connections.delete(f.ids[1]); f.pass(1500); f.room.tick(); expect(f.room.snapshot().wait).toMatchObject({ kind: "offline", seat: 1 }); f.pass(TT_OFFLINE_MS - 5000); f.room.tick(); expect(f.state().placed).toHaveLength(1); f.pass(6000); f.room.tick(); f.pass(4000); f.room.tick(); expect(f.state().placed).toHaveLength(2); expect(f.room.snapshot().players[1].auto).toBe(true); f.room.connections.set(f.ids[1], 1); expect(f.room.snapshot().players[1].auto).toBeUndefined();
    f.room.connections.clear(); f.room.tick(); const v = f.room.file.version; f.pass(900_000); for (let i = 0; i < 5; i++) expect(f.room.tick()).toBe(false); f.room.connections.set(f.ids[0], 1); f.room.tick(); expect(f.room.file.version).toBe(v); expect(f.room.snapshot().wait!.seconds).toBeGreaterThan(0);
  });
  it("派对房：打完一关不算结束，点结束才记分；再来一局接着往下打", () => {
    const f = offline(["甲", "乙"], 1), party = takeTimeParty(f.store); f.play(); expect(f.room.phase).toBe("review"); expect(party.result(f.room.code)).toBeNull(); f.room.file.won = ["1-1", "1-2", "1-3", "1-4"]; f.room.command(f.ids[0], { type: "FINISH" }, true); expect(f.room.phase).toBe("over"); expect(party.result(f.room.code)).toEqual({ finished: true, ranking: [0, 1, 2], points: [3, 3, 3] }); expect(() => f.room.command(f.ids[0], { type: "NEXT" }, true)).toThrow("已经结束");
    const again = party.start([{ name: "甲" }, { name: "乙" }], { hostIndex: 0, addBots: 0, settings: party.replaySettings!(f.room.code) }), room = f.store.get(again.code)!; expect(room.file.book).toEqual(f.room.file.book); expect(room.file.settings.clock).toBe(f.state().result!.pass ? "1-2" : "1-1"); expect(new TtRooms(f.dir, () => 1_000_000).get(f.room.code)!.phase).not.toBe("lobby");
  });
  it("看结果时房主掉线，别人也能往下走", () => { const f = offline(["甲", "乙"]); f.play(); f.room.connections.delete(f.ids[0]); f.room.command(f.ids[1], { type: "RETRY" }, true); expect(f.state().step).toBe("talk"); });
  it("选项只收认识的；带进来的进度能开后面的关", () => {
    const store = new TtRooms(folder()), room = store.create(), p = room.claim("甲"); room.connections.set(p.playerId, 1); expect(() => room.command(p.playerId, { type: "START" }, false)).toThrow("至少要 2 个人"); for (const settings of [{ clock: "9-9" }, { clock: "constructor" }, { pace: "x" }, { free: 1 }, { tokens: ["span"] }, { clock: "2-1" }]) expect(() => room.command(p.playerId, { type: "SETTINGS", settings: settings as never }, false)).toThrow();
    room.command(p.playerId, { type: "BOOK", book: { tried: Object.fromEntries(BASE.map(x => [x, 1])), done: {} } }, false); room.command(p.playerId, { type: "SETTINGS", settings: { clock: "8-1", tokens: ["span", "axis"] } }, false); expect(room.file.settings).toMatchObject({ clock: "8-1", tokens: ["span"] }); room.command(p.playerId, { type: "SETTINGS", settings: { free: true, clock: "10-4" } }, false); expect(room.file.settings.clock).toBe("10-4"); for (let i = 0; i < 3; i++) room.command(p.playerId, { type: "ADD_BOT" }, false); expect(() => room.command(p.playerId, { type: "ADD_BOT" }, false)).toThrow("已满");
  });
  it("派对房：普通入口抢不了座，补位到四人为止", async () => { const n = await network(), party = takeTimeParty(n.store), made = party.start([{ name: "甲" }, { name: "乙" }], { hostIndex: 0, addBots: 0 }); registerPartyOwnership(n.io, (game, code) => game === "tt" && code === made.code); expect((await n.api(await n.open(), "claim", { code: made.code, name: "路人" })).ok).toBe(false); for (const x of "丙丁") expect(party.join!(made.code, x)).toBeTruthy(); expect(party.join!(made.code, "戊")).toBeNull(); });
});
