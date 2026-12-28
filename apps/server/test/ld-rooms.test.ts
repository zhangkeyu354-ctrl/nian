import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { frontier, mapAmuletsLeft, open, waiting, type Mode } from "../../../packages/landmarks/src/engine.ts";
import type { LdAction, LdSnapshot } from "../../../packages/landmarks/src/protocol.ts";
import { attachLd, LD_OFFLINE_MS, LD_SLOW_MS, LdRooms } from "../src/ld-rooms.ts";
import { landmarksParty } from "../src/party-adapters/ld.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
// 起始词是随机抽的，给词不能和它撞字（抽到「冰淇淋」时用「淋湿」会被拒绝），所以测试里给的词用没人会抽到的生僻字
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "ld-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的房间。 */
function offline(names = ["甲", "乙", "丙"], mode: Mode = "easy") {
  let now = 1_000_000; const dir = folder(), store = new LdRooms(dir, () => now), made = store.createParty(names, 0), room = store.get(made.code)!, ids = made.seats.map(s => s.playerId);
  room.partyHostId = ids[0]; for (const id of ids) room.connections.set(id, 1);
  const act = (seat: number, a: LdAction) => room.command(ids[seat], a, true), state = () => room.file.state!;
  act(0, { type: "SETTINGS", settings: { mode } });
  const finish = () => { for (let i = 0; room.phase !== "over" && i < 40; i++) { act(waiting(state())[0], { type: "CLUE", word: String.fromCharCode(0x9100 + i * 3) }); act(waiting(state())[0], { type: "PLACE", cell: frontier(state())[0], clue: state().clue! }); } };
  return { store, dir, room, ids, act, state, finish, seats: made.seats, code: made.code, pass: (ms: number) => { now += ms; } };
}
describe("神秘导语：房间", () => {
  it("每人收到的局面不一样：只有向导有地图，存档重启后还在", () => {
    const g = offline(); g.act(0, { type: "NAV", target: g.ids[1] }); g.act(0, { type: "START" }); expect(g.state().navs).toEqual([1]);
    const hidden = (r: typeof g.room, i: number) => r.snapshot(r.file.players[i]).view!.cells.filter(c => c === null).length;
    expect([0, 1, 2].map(i => hidden(g.room, i))).toEqual([34, 0, 34]); expect(g.room.snapshot().view!.cells.filter(c => c === null)).toHaveLength(34);
    expect(JSON.stringify(g.room.snapshot(g.room.file.players[0]))).not.toContain("easy" + g.room.file.maps[0].slice(4)); g.act(1, { type: "CLUE", word: "龘靐" });
    const again = new LdRooms(g.dir, () => 1_000_000).get(g.code)!; expect(hidden(again, 1)).toBe(0); expect(again.snapshot().view!.clue).toBe("龘靐"); expect(again.file.state!.water).toBe(6);
  });
  it("对抗：分队、每队两人、向导跟着队走", () => {
    const g = offline(["甲", "乙", "丙", "丁", "戊"], "versus"); g.act(1, { type: "TEAM", target: g.ids[1], team: 0 }); expect(() => g.act(1, { type: "TEAM", target: g.ids[2], team: 1 })).toThrow(/自己/);
    g.act(0, { type: "TEAM", target: g.ids[4], team: 0 }); g.act(0, { type: "TEAM", target: g.ids[2], team: 0 }); expect(() => g.act(0, { type: "START" })).toThrow(/每队/);
    g.act(0, { type: "TEAM", target: g.ids[4], team: 1 }); g.act(0, { type: "NAV", target: g.ids[4] }); g.act(0, { type: "START" }); expect(g.state().teams).toEqual([0, 0, 0, 1, 1]); expect(g.state().navs).toEqual([0, 4]);
    expect(offline(["甲", "乙", "丙"], "versus").room.snapshot().players).toHaveLength(3); expect(() => offline(["甲", "乙", "丙"], "versus").act(0, { type: "START" })).toThrow(/4/);
  });
  it("双护身符设置只在双队候场由房主修改，换回合作后重选双队恢复官方", () => {
    const g = offline(["甲", "乙", "丙", "丁"], "versus");
    expect(g.room.snapshot().settings.amuletMode).toBe("official");
    const choose = { type: "SETTINGS", settings: { amuletMode: "double-on-island" } } as const;
    expect(() => g.act(1, choose)).toThrow(/房主/);
    g.act(0, choose); expect(g.room.snapshot().settings.amuletMode).toBe("double-on-island");
    g.act(0, { type: "SETTINGS", settings: { mode: "versus" } }); expect(g.room.snapshot().settings.amuletMode).toBe("double-on-island");
    g.act(0, { type: "SETTINGS", settings: { mode: "easy" } }); expect(g.room.snapshot().settings).toEqual({ mode: "easy" }); expect(() => g.act(0, choose)).toThrow(/仅双队/);
    g.act(0, { type: "SETTINGS", settings: { mode: "versus" } }); expect(g.room.snapshot().settings.amuletMode).toBe("official");
    expect(() => g.act(0, { type: "SETTINGS", settings: { amuletMode: "bogus" } } as never)).toThrow(/仅双队/);
    g.act(0, choose); g.act(0, { type: "START" });
    expect(g.state().cells.filter(c => c === "amulet")).toHaveLength(2); expect(g.state().got.map(x => x.amulet)).toEqual([0, 0]); expect(mapAmuletsLeft(g.state())).toBe(2);
    expect(() => g.act(0, { type: "SETTINGS", settings: { amuletMode: "official" } })).toThrow(/开局前/);
    expect(() => g.act(1, choose)).toThrow(/房主/);
    const nav = g.state().navs[0], guest = g.state().teams.findIndex((_, i) => !g.state().navs.includes(i));
    expect(g.room.snapshot(g.room.file.players[nav]).view!.cells.filter(c => c === "amulet")).toHaveLength(2);
    expect(g.room.snapshot(g.room.file.players[guest]).view!.cells.filter(c => c === null)).toHaveLength(34);
    g.act(waiting(g.state())[0], { type: "CLUE", word: "龘靐" });
    const resumed = new LdRooms(g.dir, () => 1_000_000).get(g.code)!;
    expect(resumed.file.state).toEqual(g.state()); expect(resumed.snapshot().settings.amuletMode).toBe("double-on-island"); expect(mapAmuletsLeft(resumed.file.state!)).toBe(2);
    g.act(0, { type: "QUIT" });
    g.room.partyHostId = null;
    g.room.command(g.ids[0], { type: "RESTART" }, false); g.room.command(g.ids[0], { type: "START" }, false);
    expect(g.state().got.map(x => x.amulet)).toEqual([0, 0]); expect(g.state().cells.filter(c => c === "amulet")).toHaveLength(2);
    expect(g.room.file.maps[0]).not.toBe(g.room.file.maps[1]);
  });
  it("旧候场和旧进行中存档仍用官方护身符规则", () => {
    const g = offline(["甲", "乙", "丙", "丁"], "versus");
    delete g.room.file.settings.amuletMode; g.room.save();
    const old = new LdRooms(g.dir, () => 1_000_000).get(g.code)!;
    for (const id of g.ids) old.connections.set(id, 1);
    old.command(g.ids[0], { type: "START" }, false); const s = old.file.state!;
    expect(s.amuletMode).toBe("official"); expect(s.got[1 - s.first].amulet).toBe(1); expect(s.cells.filter(c => c === "amulet")).toHaveLength(1);
    delete s.amuletMode; delete s.charmLeft; old.save();
    const again = new LdRooms(g.dir, () => 1_000_000).get(g.code)!;
    expect(again.file.state!.got[s.first].amulet).toBe(0); expect(again.file.state!.got[1 - s.first].amulet).toBe(1); expect(mapAmuletsLeft(again.file.state!)).toBe(1);
  });
  it("向导断线 45 秒后同伴才能接手地图；拍板的人太久没动可以换人", () => {
    const g = offline(); g.act(0, { type: "START" }); expect(() => g.act(1, { type: "TAKE_MAP" })).toThrow(/刚操作过/);
    g.room.connections.delete(g.ids[0]); expect(g.room.snapshot().wait).toMatchObject({ seat: 0, offline: true, seconds: 45 }); g.pass(LD_OFFLINE_MS); g.act(1, { type: "TAKE_MAP" }); expect(g.state().navs).toEqual([1]);
    g.room.connections.set(g.ids[0], 1); g.act(1, { type: "CLUE", word: "龘靐" }); expect(waiting(g.state())).toEqual([2]); expect(() => g.act(0, { type: "MARK", cell: frontier(g.state())[0] })).toThrow();
    const h = offline(); h.act(0, { type: "START" }); h.act(0, { type: "CLUE", word: "龘靐" }); h.room.snapshot(); h.pass(LD_SLOW_MS - 1000); h.act(2, { type: "MARK", cell: frontier(h.state())[0] }); h.pass(1000); h.act(2, { type: "PASS_LEAD" }); expect(waiting(h.state())).toEqual([2]);
    expect(() => h.act(2, { type: "QUIT" })).toThrow(/房主/); h.pass(LD_SLOW_MS); h.act(2, { type: "QUIT" }); expect(h.state().reason).toBe("quit");
  });
  it("打完等演出结束才给派对房结果，下一局换人当向导、不重复地图", () => {
    const g = offline(), p = landmarksParty(g.store); g.act(0, { type: "START" }); const first = g.room.file.maps[0]; expect(p.result(g.code)).toBeNull(); g.finish(); expect(p.result(g.code)).toBeNull(); g.pass(60_000);
    const r = p.result(g.code)!, won = g.state().winner === 0; expect(r.points).toEqual([0, 0, 0].map(() => won ? 3 : 0)); expect([...r.ranking].sort()).toEqual([0, 1, 2]);
    g.room.partyHostId = null; g.room.command(g.ids[0], { type: "RESTART" }, false); g.room.command(g.ids[0], { type: "START" }, false); expect(g.state().navs).toEqual([1]); expect(g.room.file.maps).toHaveLength(2); expect(g.room.file.maps[1]).not.toBe(first);
  });
  it("联网：两人入座开局，探险者的网络包里没有地图；同一个词不会扣两次水", async () => {
    const http = createServer(), io = new Server(http); attachLd(io, folder()); await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
    const port = (http.address() as { port: number }).port, last = new Map<Socket, LdSnapshot>();
    const join_ = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); s.on("ld:update", (x: LdSnapshot) => last.set(s, x)); await new Promise<void>(res => s.once("connect", res)); return s; };
    const call = (s: Socket, e: string, d: object) => new Promise<any>(res => s.emit(e, d, res)), a = await join_(), b = await join_(), { code } = await call(a, "ld:create", {});
    await call(a, "ld:join", { code }); await call(b, "ld:join", { code }); const ta = (await call(a, "ld:claim", { code, name: "甲" })).token, tb = (await call(b, "ld:claim", { code, name: "乙" })).token;
    const act = (s: Socket, token: string, action: object, version = last.get(s)!.version) => call(s, "ld:act", { code, token, version, action }), settle = () => new Promise(r => setTimeout(r, 40)); await settle();
    expect(await act(b, tb, { type: "START" })).toMatchObject({ ok: false }); expect(await act(a, ta, { type: "START" })).toMatchObject({ ok: true }); await settle();
    expect(last.get(a)!.view!.map).toBe(true); expect(last.get(b)!.view!.cells.filter(Boolean)).toEqual(["start", "start", "start"]);
    const v = last.get(a)!.version, two = await Promise.all([act(a, ta, { type: "CLUE", word: "龘靐" }, v), act(a, ta, { type: "CLUE", word: "龘靐" }, v)]); expect(two.filter(x => x.ok)).toHaveLength(1); await settle(); expect(last.get(b)!.view!.water).toBe(6);
    expect(await act(b, ta, { type: "PLACE", cell: 0 })).toMatchObject({ ok: false });
    // 别人同时在标位置，桌面版本变了，拍板照样算数；词对不上就不算
    const old = last.get(b)!.version, cell = last.get(b)!.view!.words.findIndex((_, i) => open(last.get(b)!.view!, i)); await act(b, tb, { type: "MARK", cell }); await settle(); expect(last.get(b)!.version).toBeGreaterThan(old);
    expect(await act(b, tb, { type: "PLACE", cell, clue: "别的" }, old)).toMatchObject({ ok: false }); expect(await act(b, tb, { type: "PLACE", cell, clue: "龘靐" }, old)).toMatchObject({ ok: true }); expect(await act(b, tb, { type: "PLACE", cell, clue: "龘靐" }, old)).toMatchObject({ ok: false });
  });
});
