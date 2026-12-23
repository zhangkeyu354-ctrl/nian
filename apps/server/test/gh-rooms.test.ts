import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import type { GhSnapshot } from "../../../packages/grand-hotel/src/protocol.ts";
import { botMove } from "../../../packages/grand-hotel/src/bot.ts";
import { waiting } from "../../../packages/grand-hotel/src/engine.ts";
import { attachGh, GH_OFFLINE_MS, GH_REVIEW_MS, GH_SLOW_MS, GhRooms } from "../src/gh-rooms.ts";
import { grandHotelParty } from "../src/party-adapters/gh.ts";
import { registerPartyOwnership } from "../src/token-room-lifecycle.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "gh-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的房间。 */
function offline(names = ["甲", "乙"], bots = 0, settings = {}) {
  let now = 1_000_000; const dir = folder(), store = new GhRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1);
  room.command(made.seats[0].playerId, { type: "SETTINGS", settings }, true); room.command(made.seats[0].playerId, { type: "START" }, true);
  const ids = room.file.players.map(p => p.id), state = () => room.file.state!;
  const auto = (seat: number) => room.command(ids[seat], botMove(state(), seat)!, true);
  return { store, dir, room, ids, state, auto, pass: (ms: number) => { now += ms; }, untilTurn() { while (state().phase !== "turn") auto(waiting(state())[0]); } };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachGh(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  const api = (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("gh:" + e, p);
  return { store, io, open, api };
}

describe("奥地利大饭店：官方单人房间", () => {
  it("一个人开局就是单人模式：对手坐下、照指令卡走完全局，回到准备就离开", () => {
    const t = offline(["甲"], 0, { solo: 3, m1: true, m4: true }), { room, state } = t; expect(room.file.players.map(p => p.name)).toEqual(["甲", "伊丽莎白"]); expect(state().solo!.level).toBe(3); expect(state().opts.m4).toBe(false);
    expect(room.snapshot(room.file.players[0]).view!.solo!.deck.every(n => n === 0)).toBe(true);
    for (let i = 0; i < 4000 && state().phase !== "over"; i++) { const w = waiting(state()); if (w.includes(0)) t.auto(0); else { room.tick(0); t.pass(9000); room.tick(0); } }
    expect(state().phase).toBe("over"); expect(state().solo!.seen).toHaveLength(14);
    room.partyHostId = null; room.command(t.ids[0], { type: "RESTART" }, false); expect(room.file.players).toHaveLength(1); expect(room.phase).toBe("lobby");
  });
  it("难度只能选三档；加了电脑就是普通局", () => {
    const store = new GhRooms(folder(), () => 1), room = store.create(), me = room.claim("甲"); room.connections.set(me.playerId, 1);
    expect(() => room.command(me.playerId, { type: "SETTINGS", settings: { solo: 4 as 3 } }, false)).toThrow("无效"); room.command(me.playerId, { type: "ADD_BOT" }, false); room.command(me.playerId, { type: "START" }, false); expect(room.file.state!.solo).toBeUndefined();
  });
});

describe("奥地利大饭店房间", () => {
  it("真实连接：入座、开局、别人的手牌看不到、冒用座位和旧版本被拒", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), { code } = await f.api(a, "create", {});
    const A = await f.api(a, "claim", { code, name: "掌柜" }), B = await f.api(b, "claim", { code, name: "客人" }), room = f.store.get(code)!;
    const act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true);
    const snap = (await f.api(b, "join", { code, token: B.token })).snapshot as GhSnapshot;
    expect(snap.view!.players[1].hand.every(c => c > 0)).toBe(true); expect(snap.view!.players[0].hand).toEqual([0, 0, 0, 0, 0, 0]); expect(snap.view!.staffDeck.every(c => c === 0)).toBe(true); expect(snap.players.some(p => "token" in p)).toBe(false);
    const actor = waiting(room.file.state!)[0], [s, t] = actor ? [b, B.token] : [a, A.token], other = actor ? a : b;
    const move = botMove(room.file.state!, actor)!;
    expect((await act(other, t, move)).ok).toBe(false); expect((await act(s, t, move, room.file.version - 1)).ok).toBe(false); expect((await act(s, t, move)).ok).toBe(true);
    expect((await f.api(await f.open(), "claim", { code, name: "迟到" })).ok).toBe(false);
  });
  it("回合内能一步步撤回；接客翻牌后不能撤回到翻牌之前", () => {
    const f = offline(); f.untilTurn(); const seat = f.state().actor, before = structuredClone(f.state()), p = () => f.state().players[seat];
    p().todo = []; const v = f.state().dice.find(d => d.v <= 5)!.v;
    f.room.command(f.ids[seat], { type: "DIE", v }, true); expect(f.room.undoable(seat)).toBe(1); expect(f.room.undoable(1 - seat)).toBe(0);
    expect(() => f.room.command(f.ids[1 - seat], { type: "UNDO" }, true)).toThrow("撤回");
    f.room.command(f.ids[seat], { type: "UNDO" }, true); expect(f.state().dice).toEqual(before.dice); expect(p().dice).toEqual([]);
    p().money = 9; f.state().players[seat].cafe = []; f.room.command(f.ids[seat], { type: "GUEST", slot: 4 }, true); expect(f.room.undoable(seat)).toBe(0);
  });
  it("摆开局房间时各自撤回，互不影响", () => {
    const f = offline(); while (f.state().phase !== "rooms0") f.auto(waiting(f.state())[0]);
    f.auto(0); f.auto(1); const other = structuredClone(f.state().players[1]); f.room.command(f.ids[0], { type: "UNDO" }, true);
    expect(f.state().players[0].rooms.every(r => !r)).toBe(true); expect(f.state().players[1]).toEqual(other);
  });
  it("断线满 45 秒才由电脑代打，回来就停；没有真人在桌时不动", () => {
    const f = offline(); f.untilTurn(); const seat = f.state().actor; f.room.connections.delete(f.ids[seat]);
    f.room.tick(); expect(f.room.snapshot().wait).toMatchObject({ kind: "offline", seat }); f.pass(GH_OFFLINE_MS - 1000); const v = f.room.file.version; expect(f.room.tick()).toBe(false); expect(f.room.file.version).toBe(v);
    f.pass(2000); expect(f.room.tick()).toBe(true); expect(f.room.snapshot().players[seat].auto).toBe(true);
    f.room.connections.set(f.ids[seat], 1); f.pass(5000); if (f.state().actor === seat) expect(f.room.tick()).toBe(false);
    f.room.connections.clear(); f.pass(GH_OFFLINE_MS * 2); expect(f.room.tick()).toBe(false);
  });
  it("在线但三分钟没动，同桌可以请电脑代走这一回合", () => {
    const f = offline(); f.untilTurn(); const seat = f.state().actor; f.room.tick();
    expect(() => f.room.command(f.ids[1 - seat], { type: "TAKEOVER", seat }, true)).toThrow("等一会儿"); f.pass(GH_SLOW_MS + 1); expect(f.room.snapshot().slow).toEqual([seat]);
    f.room.command(f.ids[1 - seat], { type: "TAKEOVER", seat }, true); const round = f.state().round; let n = 0;
    while (f.state().actor === seat && f.state().round === round && n++ < 60) { f.pass(1000); f.room.tick(); }
    expect(f.state().actor).not.toBe(seat); expect(f.room.snapshot().players[seat].auto).toBeUndefined();
  });
  it("皇帝结算页没人点继续也会自动进入下一轮；最后一轮同样先看结算再到终局", () => {
    const f = offline(["甲"], 1, { m1: true, m2: true }); let reviews = 0, last = 0;
    for (let i = 0; f.state().phase !== "over" && i < 4000; i++) {
      if (f.state().phase === "review") { if (f.state().round !== last) { last = f.state().round; reviews++; } f.pass(GH_REVIEW_MS / 3 + 1); f.room.tick(); continue; }
      const w = waiting(f.state()); if (w.includes(0)) f.auto(0); else { f.pass(1000); f.room.tick(); }
    }
    expect(f.state().phase).toBe("over"); expect(reviews).toBe(3); expect(last).toBe(7);
    const party = grandHotelParty(f.store).result(f.room.code)!; expect(party.finished).toBe(true); expect(party.ranking).toHaveLength(2); expect(Math.max(...party.points!)).toBe(2);
    expect(() => f.room.command(f.ids[0], { type: "RESTART" }, true)).toThrow("回到房间");
    const again = new GhRooms(f.dir, () => 1_000_000); expect(again.get(f.room.code)!.phase).toBe("over");
  }, 30_000);
  it("派对房：少人先入座、补位、满员拒绝、普通入口抢不了座", async () => {
    const f = await network(), party = grandHotelParty(f.store), made = party.start([{ name: "甲" }] as never, { hostIndex: 0, addBots: 0, short: true } as never) as { code: string };
    registerPartyOwnership(f.io, (game, code) => game === "gh" && code === made.code);
    expect((await f.api(await f.open(), "claim", { code: made.code, name: "路人" })).ok).toBe(false);
    for (const n of ["乙", "丙", "丁"]) expect(party.join!(made.code, n)).toBeTruthy(); expect(party.join!(made.code, "戊")).toBeNull();
    expect(() => party.start([{ name: "甲" }] as never, { addBots: 4 } as never)).toThrow("1–4");
  });
});
