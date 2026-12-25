import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import type { BbSnapshot } from "../../../packages/bomb-busters/src/protocol.ts";
import { mission, viewFor, waiting } from "../../../packages/bomb-busters/src/engine.ts";
import { botMove } from "../../../packages/bomb-busters/src/bot.ts";
import { attachBb, BB_LIMIT, BB_OFFLINE_MS, BbRooms } from "../src/bb-rooms.ts";
import { bombBustersParty } from "../src/party-adapters/bb.ts";
import { registerPartyOwnership } from "../src/token-room-lifecycle.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "bb-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return join(dir, "rooms"); };
/** 不经网络、手动拨钟的房间。 */
function offline(names = ["甲", "乙", "丙"], bots = 0, settings = {}) {
  let now = 1_000_000; const dir = folder(), store = new BbRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1);
  const ids = room.file.players.map(p => p.id), state = () => room.file.state!, pass = (ms: number) => { now += ms; };
  room.command(ids[0], { type: "SETTINGS", settings }, true); room.command(ids[0], { type: "START" }, true);
  /** 打到 stop 成立 */
  const play = (stop: () => boolean) => { for (let i = 0; !stop() && i < 6000; i++) { const w = waiting(state()).find(x => !room.file.players[x].bot); const m = w === undefined ? null : botMove(viewFor(state(), w), n => Math.floor(Math.random() * n)); if (m) room.command(ids[w!], m, true); else { pass(25_000); room.tick(); } } expect(stop()).toBe(true); };
  return { store, dir, room, ids, state, pass, play };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachBb(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  return { store, io, open, api: (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("bb:" + e, p) };
}
describe("炸弹克星房间", () => {
  it("真实连接：入座、开局、别人的线不外传、冒用座位被拒", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), { code } = await f.api(a, "create", {}), A = await f.api(a, "claim", { code, name: "房主" }), room = f.store.get(code)!, act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await act(a, A.token, { type: "START" })).error).toContain("至少要 2 个人"); const B = await f.api(b, "claim", { code, name: "客人" }); expect((await act(b, B.token, { type: "START" })).ok).toBe(false);
    for (const [bad, why] of [[{ mission: 19 }, "没有这一关"], [{ mission: "3" }, "没有这一关"], [{ pace: "x" }, "节奏"], [{ years: -1 }, "年数"], [{ captainId: "nobody" }, "队长"]] as const) expect((await act(a, A.token, { type: "SETTINGS", settings: bad })).error).toContain(why);
    await act(a, A.token, { type: "SETTINGS", settings: { mission: 34 } }); expect((await act(a, A.token, { type: "START" })).error).toContain("至少要 3 个人"); await act(a, A.token, { type: "SETTINGS", settings: { mission: 4 } }); expect((await act(a, A.token, { type: "START" }, 0)).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true);
    const snap = (await f.api(b, "join", { code, token: B.token })).snapshot as BbSnapshot; expect(snap.view!.stands.every(x => x.wires.every(w => (w.c !== undefined) === (x.seat === 1)))).toBe(true); expect(JSON.stringify(snap)).not.toContain(A.token); expect(JSON.stringify(snap)).not.toContain('"pile"');
    const v = room.file.version; expect((await Promise.all([act(a, A.token, { type: "READY" }, v), act(b, B.token, { type: "READY" }, v)])).every(x => x.ok)).toBe(true); expect((await act(b, A.token, { type: "PASS" })).ok).toBe(false); expect((await act(a, A.token, { type: "TIMEUP" })).ok).toBe(false); expect((await f.api(await f.open(), "claim", { code, name: "迟到" })).ok).toBe(false);
    expect((await act(a, A.token, { type: "EMOTE", emote: "赞" })).ok).toBe(true); expect((await act(a, A.token, { type: "EMOTE", emote: "赞" })).error).toContain("慢一点"); expect(((await f.api(b, "join", { code, token: B.token })).snapshot as BbSnapshot).players[0].emote?.k).toBe("赞");
  });
  it("每一步都有倒计时，到点替人走，不动装备", () => {
    const f = offline(["甲", "乙", "丙"], 0, { mission: 4 }); expect(f.room.snapshot().wait).toMatchObject({ kind: "brief", seat: -1 }); f.pass(BB_LIMIT.brief * 1000 + 3000); for (let i = 0; i < 3; i++) f.room.tick(); expect(f.state().ask?.k).toBe("hint");
    for (let i = 0; i < 400 && f.state().step !== "over"; i++) { f.pass(140_000); f.room.tick(); } expect(f.state().step).toBe("over"); expect(f.state().players.every(p => !p.used)).toBe(true); expect(f.state().gear.every(g => !g.used || g.id === "Y")).toBe(true);
  });
  it("断线满 45 秒由电脑代打，回来就停；没有真人在桌时停表", () => {
    const f = offline(["甲", "乙", "丙"], 0, { mission: 4 }); f.play(() => f.state().step === "turn" && !f.state().ask); const seat = f.state().doer; f.pass(20_000); f.room.connections.delete(f.ids[seat]); f.room.tick(); expect(f.room.snapshot().wait).toMatchObject({ kind: "offline", seat }); f.pass(BB_OFFLINE_MS - 1000); expect(f.room.tick()).toBe(false); f.pass(2000); f.room.tick(); f.pass(4000); expect(f.room.tick()).toBe(true); expect(f.room.snapshot().players[seat].auto).toBe(true);
    f.room.connections.clear(); f.room.tick(); const v = f.room.file.version; f.pass(600_000); for (let i = 0; i < 5; i++) expect(f.room.tick()).toBe(false); f.room.connections.set(f.ids[0], 1); f.room.tick(); expect(f.room.file.version).toBe(v); expect(f.room.snapshot().wait!.seconds).toBeGreaterThan(0);
  });
  it("限时关：没人在桌不走表，到点爆炸；没有单步倒计时", () => {
    const f = offline(["甲", "乙", "丙"], 0, { mission: 10 }); f.play(() => f.state().step === "free"); f.room.tick(); const left = f.room.file.clock!; expect(left).toBeGreaterThan(890_000); expect(f.room.snapshot().wait).toMatchObject({ kind: "free", total: 0 });
    f.room.connections.clear(); f.pass(60_000); f.room.tick(); expect(f.room.file.clock).toBe(left); f.ids.forEach(id => f.room.connections.set(id, 1)); for (let i = 0; i < 1000 && f.state().step !== "over"; i++) { f.pass(1000); f.room.tick(); } expect(f.state().result).toMatchObject({ win: false, why: "time" });
  });
  it("谁来剪、没有咖啡的早上：电脑会自己抢，全是电脑也打得完", () => { for (const m of [10, 45]) { const f = offline(["甲"], 3, { mission: m }); f.play(() => f.state().step === "over"); expect(f.state().result).not.toBeNull(); } });
  it("过关记在这桌上，队长轮着当；再来一局派对房自动到下一关", () => {
    const f = offline(["甲", "乙", "丙"], 0, { mission: 1 }); f.play(() => f.state().step === "over"); const lead = f.room.file.lead; f.state().result = { win: true, why: "win" }; f.room.file.cleared = [1]; expect(bombBustersParty(f.store).result(f.room.code)!.points).toEqual([3, 3, 3]);
    const p = bombBustersParty(f.store), next = p.start([{ name: "甲" }, { name: "乙" }, { name: "丙" }], { addBots: 0, hostIndex: 0, settings: p.replaySettings!(f.room.code) }), room = f.store.get(next.code)!; expect(room.file).toMatchObject({ settings: { mission: 2 }, cleared: [1] }); for (const s of next.seats) room.connections.set(s.playerId, 1); room.partyHostId = next.seats[0].playerId; room.command(next.seats[0].playerId, { type: "START" }, true); expect(room.file.state!.captain).toBe((f.ids.indexOf(lead!) + 1) % 3);
    expect(new BbRooms(f.dir, () => 1_000_000).get(f.room.code)!.phase).toBe("over"); expect(() => f.room.command(f.ids[0], { type: "NEXT" }, true)).toThrow("回到房间"); f.room.command(f.ids[0], { type: "NEXT" }, false); expect(f.room.file.settings.mission).toBe(2); expect(f.state().step).toBe("brief"); expect(() => f.room.loadProgress(f.room.progress())).toThrow("开局以后"); expect(f.room.progress()).toEqual({ mission: 2, cleared: [1], tries: { 1: 1, 2: 1 } });
  });
  it("派对房：普通入口抢不了座，补位到五人为止", async () => { const n = await network(), party = bombBustersParty(n.store), made = party.start([{ name: "甲" }, { name: "乙" }], { hostIndex: 0, addBots: 0 }); registerPartyOwnership(n.io, (game, code) => game === "bb" && code === made.code); expect((await n.api(await n.open(), "claim", { code: made.code, name: "丙" })).error).toContain("请从房间进入"); for (const x of ["丙", "丁", "戊"]) expect(party.join!(made.code, x)).not.toBeNull(); expect(party.join!(made.code, "己")).toBeNull(); expect(() => party.start([{ name: "甲" }], { hostIndex: 0, addBots: 5 })).toThrow("2–5"); });
  it("关卡存档：打完一局自动存，换个房间按人或按存档码接着打，派对房再来一局还是同一份", async () => {
    const n = await network(), cookie = "zl_d=" + "a".repeat(24) + ".2026-12-01", port = (n.io.httpServer as unknown as { address(): { port: number } }).address().port;
    const open = async (extraHeaders: Record<string, string>) => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"], extraHeaders }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>(res => s.once("connect", res)); return s; };
    const ask = (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("saves:" + e, { game: "bb", ...p }), seat = async (s: Socket) => { const { code } = await n.api(s, "create", {}), { token } = await n.api(s, "claim", { code, name: "甲" }); return { code, token, room: n.store.get(code)! }; };
    const a = await open({ cookie }), one = await seat(a); await n.api(a, "act", { code: one.code, token: one.token, version: one.room.file.version, action: { type: "ADD_BOT" } });
    expect((await ask(a, "list", { code: one.code })).saves).toEqual([]);
    expect(await n.api(a, "act", { code: one.code, token: one.token, version: one.room.file.version, action: { type: "START" } })).toMatchObject({ ok: true });
    const f = one.room.file; f.state!.step = "over"; f.state!.result = { win: true, why: "win" }; f.cleared = [1]; n.store.onPartyHostChanged!(one.room); const saved = f.saveCode!; expect(saved).toMatch(/^[A-Z0-9]{6}$/); expect(one.room.snapshot().saveCode).toBe(saved);
    const b = await open({ cookie }), two = await seat(b), list = await ask(b, "list", { code: two.code }); expect(list).toMatchObject({ ok: true, host: true, open: true, saves: [{ code: saved, title: "接下来：第 2 关 " + mission(2).name, detail: "拆成过 1 关" }] });
    expect(await ask(b, "load", { code: two.code, id: list.saves[0].id })).toEqual({ ok: true }); expect(two.room.file).toMatchObject({ settings: { mission: 2 }, cleared: [1], saveCode: saved, hostId: two.room.file.players[0].id });
    const c = await open({}), three = await seat(c); expect((await ask(c, "list", { code: three.code })).saves).toEqual([]); expect(await ask(c, "load", { code: three.code, saveCode: saved.toLowerCase() })).toEqual({ ok: true }); expect(three.room.file.cleared).toEqual([1]);
    three.room.addBots(1); three.room.command(three.room.file.players[0].id, { type: "START" }, false); three.room.file.state!.step = "over"; three.room.file.state!.result = { win: false, why: "red" } as never; n.store.onPartyHostChanged!(three.room);
    const party = bombBustersParty(n.store), next = party.start([{ name: "甲" }], { hostIndex: 0, addBots: 1, settings: party.replaySettings!(three.code) }), four = n.store.get(next.code)!; expect(four.file.saveCode).toBe(saved); expect(n.store.saves!.bound(`bb:${four.code}:${four.file.createdAt}`)?.code).toBe(saved);
    expect(() => four.loadProgress({ mission: 999, cleared: [] })).toThrow("读不出来");
  });
});
