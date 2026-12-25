import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { viewFor, waiting, type Move } from "../../../packages/petiquette/src/engine.ts";
import { botMove, choose } from "../../../packages/petiquette/src/bot.ts";
import { PACE, type PqSettings, type PqSnapshot } from "../../../packages/petiquette/src/protocol.ts";
import { attachPq, PQ_OFFLINE_MS, PqRooms } from "../src/pq-rooms.ts";
import { petiquetteParty } from "../src/party-adapters/pq.ts";
import { registerPartyOwnership } from "../src/token-room-lifecycle.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "pq-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; }, rnd = (n: number) => Math.floor(Math.random() * n);
/** 不经网络、手动拨钟的房间。 */
function offline(names = ["甲", "乙", "丙"], bots = 0, settings: Partial<PqSettings> = {}) {
  let now = 1_000_000; const dir = folder(), store = new PqRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1);
  const ids = room.file.players.map(p => p.id), state = () => room.file.state!, pass = (ms: number) => { now += ms; return room.tick(); };
  room.command(ids[0], { type: "SETTINGS", settings: { starterId: ids[0], ...settings } }, true); room.command(ids[0], { type: "START" }, true); room.snapshot();
  const move = (i: number, m: Move) => room.command(ids[i], m, true), card = () => choose(state().line, rnd);
  /** 真人都用电脑的走法，打到 stop 成立 */
  const play = (stop: () => boolean) => { for (let k = 0; !stop() && k < 4000; k++) { const s = state(), w = waiting(s), i = w.find(x => !room.file.players[x].bot), m = i === undefined ? null : botMove(viewFor(s, i), i, rnd); if (m) move(i!, m); else { const g = s.phase === "team" ? s.ideas.findIndex((c, x) => c === null && x !== s.lead && !room.file.players[x].bot) : -1; if (g >= 0) move(g, botMove(viewFor(s, g), g, rnd)!); else pass(1500); } } expect(stop()).toBe(true); };
  return { store, dir, room, ids, state, pass, move, card, play };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachPq(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  return { store, io, open, api: (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("pq:" + e, p) };
}
describe("动物礼仪师房间", () => {
  it("真实连接：选牌不外传、同时交牌不冲突、上一轮的操作和冒用座位被拒", async () => {
    const f = await network(), s = [await f.open(), await f.open(), await f.open()], { code } = await f.api(s[0], "create", {}), T: string[] = []; for (const [i, x] of s.entries()) T.push((await f.api(x, "claim", { code, name: "玩家" + i })).token);
    const room = f.store.get(code)!, act = (i: number, action: object, extra: object = { version: room.file.version, at: room.at() }) => f.api(s[i], "act", { code, token: T[i], action, ...extra });
    expect((await act(1, { type: "START" })).ok).toBe(false); expect((await act(0, { type: "START" }, { version: 0 })).ok).toBe(false); expect((await act(0, { type: "START" })).ok).toBe(true);
    const at = room.at(), card = choose(room.file.state!.line, rnd); expect((await act(0, { type: "PICK", card }, { at })).ok).toBe(true);
    const snap = (await f.api(s[1], "join", { code, token: T[1] })).snapshot as PqSnapshot; expect(snap.view!.picks[0]).toBeNull(); expect(snap.view!.done[0]).toBe(true); expect(JSON.stringify(snap)).not.toContain('"deck"'); expect(JSON.stringify(snap)).not.toContain(T[0]);
    expect((await Promise.all([act(1, { type: "PICK", card }, { at }), act(2, { type: "PICK", card }, { at })])).every(x => x.ok)).toBe(true); expect(room.phase).toBe("show"); expect(room.file.state!.score).toEqual([1, 1, 1]);
    for (const i of [0, 1, 2]) await act(i, { type: "NEXT" }, { at }); expect(room.file.state!.round).toBe(2); expect((await act(0, { type: "PICK", card }, { at })).error).toContain("桌面已更新");
    expect((await f.api(s[0], "act", { code, token: T[1], at: room.at(), action: { type: "PICK", card } })).ok).toBe(false); expect((await f.api(await f.open(), "claim", { code, name: "迟到" })).ok).toBe(false);
  });
  it("到点不替人猜，算没挂；演出没播完不走字", () => { const f = offline(), c = f.room.snapshot().clock!; expect(c.seconds).toBe(PACE.normal); expect(c.hold).toBeGreaterThan(2000); f.move(0, { type: "PICK", card: f.card() }); f.pass(c.hold + PACE.normal * 1000 - 500); expect(f.state().phase).toBe("think"); f.pass(600); expect(f.state().phase).toBe("show"); expect(f.state().picks.slice(1)).toEqual([null, null]); f.pass(10); f.pass(90_000); expect(f.state().round).toBe(2); });
  it("掉线满 45 秒先不等他，回来还能接着选；全桌都不在时停表", () => {
    const f = offline(); f.pass(5000); f.room.connections.delete(f.ids[2]); f.pass(100); f.pass(PQ_OFFLINE_MS - 1000); expect(f.state().done[2]).toBe(false); f.pass(1500); expect(f.state().done[2]).toBe(true); expect(f.room.snapshot().players[2].away).toBe(true); expect(f.state().phase).toBe("think"); f.room.connections.set(f.ids[2], 1); const c = f.card(); f.move(2, { type: "PICK", card: c }); expect(f.state().picks[2]).toBe(c);
    f.room.connections.clear(); f.pass(10); const left = f.room.snapshot().clock!.seconds; expect(f.pass(900_000)).toBe(false); expect(f.state().phase).toBe("think"); f.room.connections.set(f.ids[0], 1); f.pass(10); expect(f.room.snapshot().clock!.seconds).toBeGreaterThanOrEqual(Math.max(25, left) - 1); expect(f.state().done).toEqual([false, false, true]);
  });
  it("两个人自动用一起猜；主答的人掉线就换人；拿笔的人掉线笔交给别人", () => {
    const two = offline(["甲", "乙"]); expect(two.state()).toMatchObject({ mode: "coop", rounds: 2 }); two.play(() => two.state().phase === "over");
    const f = offline(["甲", "乙", "丙", "丁"], 0, { mode: "coop", rounds: 6 }); expect(f.state().rounds).toBe(6); f.room.connections.delete(f.ids[0]); f.pass(100); f.pass(PQ_OFFLINE_MS + 100); f.pass(100); expect(f.state().lead).toBe(1); f.move(1, { type: "PICK", card: f.card() }); expect(f.state().pen).toBe(2); expect(() => f.move(2, { type: "PEN", seat: 0 })).toThrow("不在"); f.room.connections.delete(f.ids[2]); f.pass(100); f.pass(PQ_OFFLINE_MS + 100); expect(f.state().pen).toBe(3); expect(f.state().phase).toBe("team");
  });
  it("一个人带电脑能打完两种玩法，派对房拿得到结果；存盘重开还在", () => { for (const mode of ["versus", "coop"] as const) { const f = offline(["甲"], 4, { mode, pace: "fast" }); f.play(() => f.room.phase === "over"); const party = petiquetteParty(f.store), end = party.result(f.room.code)!; expect(end.finished).toBe(true); expect(end.ranking).toHaveLength(5); expect(new PqRooms(f.dir, () => 1_000_000).get(f.room.code)!.phase).toBe("over"); const next = party.start([{ name: "甲" }], { addBots: 2, hostIndex: 0, settings: party.replaySettings!(f.room.code) }); expect(f.store.get(next.code)!.file.settings).toMatchObject({ mode, pace: "fast", starterId: null }); expect(() => f.room.command(f.ids[0], { type: "RESTART" }, true)).toThrow("回到房间"); f.room.command(f.ids[0], { type: "RESTART" }, false); expect(f.room.phase).toBe("lobby"); } });
  it("选项只收认识的，乱来的操作被拒", () => { const store = new PqRooms(folder()), room = store.create(), p = room.claim("甲"); for (const settings of [{ mode: "x" }, { rounds: 10 }, { rounds: 1.5 }, { pace: "toString" }, { starterId: "nobody" }]) expect(() => room.command(p.playerId, { type: "SETTINGS", settings: settings as never }, false)).toThrow(); const f = offline(); for (const a of [{ type: "PICK", card: 99 }, { type: "PICK" }, { type: "NEXT" }, { type: "HACK" }, null]) expect(() => f.room.command(f.ids[0], a as never, true)).toThrow(); });
  it("派对房：普通入口抢不了座，补位到六人为止", async () => { const n = await network(), party = petiquetteParty(n.store), made = party.start([{ name: "甲" }, { name: "乙" }], { hostIndex: 0, addBots: 0 }); registerPartyOwnership(n.io, (game, code) => game === "pq" && code === made.code); expect((await n.api(await n.open(), "claim", { code: made.code, name: "路人" })).ok).toBe(false); for (const x of "丙丁戊己") expect(party.join!(made.code, x)).toBeTruthy(); expect(party.join!(made.code, "庚")).toBeNull(); });
});
