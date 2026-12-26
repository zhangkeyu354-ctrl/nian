import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { DECKS, MODES, type Mode } from "../../../packages/halli-galli/src/data.ts";
import { verdict } from "../../../packages/halli-galli/src/engine.ts";
import type { HgSnapshot, Settings } from "../../../packages/halli-galli/src/protocol.ts";
import { attachHg, HG_GATHER_MS, HG_OFFLINE_MS, HgRooms } from "../src/hg-rooms.ts";
import { halliGalliParty } from "../src/party-adapters/hg.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "hg-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、用假钟的房间 */
function offline(names = ["甲", "乙"], bots = 0, settings: Partial<Settings> = {}) {
  const dir = folder(), store = new HgRooms(dir), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1);
  const ids = room.file.players.map(p => p.id), state = () => room.file.state!; room.tick();
  room.command(ids[0], { type: "SETTINGS", settings }, true); room.command(ids[0], { type: "START" }, true);
  const loop = setInterval(() => room.tick(), 1000); cleanup.push(() => { clearInterval(loop); room.stop(); });
  /** 把当前局面摆成明牌这几张，等下一次翻牌之前用 */
  const card = (fruit: string, n: number) => DECKS.classic.findIndex(c => c.kind === "count" && c.fruit === fruit && c.n === n);
  let id = 0; const bell = (i: number, react: number, board = state().board) => room.command(ids[i], { type: "RING", board, react, id: "r" + id++ }, true);
  return { store, dir, room, ids, state, card, bell, wait: (ms: number) => vi.advanceTimersByTime(ms) };
}
/** 甲翻一张，翻出来正好是第五个香蕉 */
function five(rtt: number[] = [], names = ["甲", "乙", "丙"]) {
  const f = offline(names, 0, { pace: "slow" }), s = f.state(); rtt.forEach((ms, i) => { for (let k = 0; k < 5; k++) f.room.heard(f.ids[i], ms); });
  const pull = (c: number) => { for (const p of s.seats) p.deck = p.deck.filter(x => x !== c); return c; }, a = pull(f.card("banana", 3)), b = pull(f.card("banana", 2)); s.seats[1].open = [a]; s.turn = 0; s.seats[0].deck.unshift(b);
  f.wait(1700); f.room.command(f.ids[0], { type: "FLIP", board: s.board }, true); f.wait(0); expect(verdict(f.state()).ok).toBe(true); return f;
}
describe("抢铃房间（假钟）", () => {
  beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); });
  it("网快的先到也要等：真快 50 毫秒的人赢，没抢到的不罚", () => {
    const f = five([40, 260, 40]), before = f.state().seats[0].deck.length; f.wait(105 + 500 + 40); f.bell(0, 500); f.wait(1); expect(f.state().locked).toBe(false);
    expect(f.room.command(f.ids[0], { type: "FLIP", board: f.state().board }, true)).toEqual({ ignored: true }); f.wait(168); f.bell(1, 450); f.wait(300);
    expect(f.state().log.findLast(e => e.k === "hit")).toMatchObject({ seat: 1 }); expect(f.state().seats[0].deck.length).toBe(before); expect(f.room.file.race!.ms).toEqual([{ seat: 1, ms: 450 }, { seat: 0, ms: 500 }]); expect(f.room.file.tally).toMatchObject([{ got: 0, bad: 0, close: 50 }, { got: 1, best: 450 }, {}]);
  });
  it("结算后迟到的铃不罚；同一个铃发两次只算一次", () => {
    const f = five(); f.wait(700); const board = f.state().board, ring = { type: "RING" as const, board, react: 595, id: "same" }; f.room.command(f.ids[2], ring, true); f.wait(300); const n = f.state().seats[2].deck.length, seq = f.state().seq;
    f.room.command(f.ids[2], ring, true); expect(f.bell(0, 800, board)).toEqual({ ignored: true }); expect(f.bell(0, 800)).toEqual({ ignored: true }); f.wait(400); expect(f.state().seats[2].deck.length).toBe(n); expect(f.state().seq).toBe(seq);
  });
  it("按错马上罚，几个人都按错只罚第一个", () => { const f = offline(["甲", "乙", "丙"]); f.wait(1700 + 3010); expect(verdict(f.state()).ok).toBe(false); f.wait(300); const board = f.state().board; f.bell(1, 200); f.bell(2, 220, board); expect(f.room.file.tally.map(t => t.bad)).toEqual([0, 1, 0]); expect(f.state().locked).toBe(true); });
  it("刚被新牌盖掉：按错的铃先到，也等一下网慢的人在旧牌上按的", () => {
    const f = five([20, 20, 300]), s = f.state(), plum = f.card("plum", 1); for (const p of s.seats) p.deck = p.deck.filter(x => x !== plum); s.seats[1].deck.unshift(plum); s.turn = 1; const old = s.board;
    f.wait(1005); f.room.command(f.ids[1], { type: "FLIP", board: old }, true); f.wait(5); expect(f.state().board).toBe(old + 1); expect(verdict(f.state()).ok).toBe(false);
    f.wait(290); f.bell(0, 170); expect(f.state().locked).toBe(false); f.wait(40); f.bell(2, 930, old); f.wait(300); expect(f.state().log.findLast(e => e.k === "hit")).toMatchObject({ seat: 2 }); expect(f.room.file.tally[0].bad).toBe(0);
  });
  it("到点替人翻，掉线 45 秒内不替他按铃，之后电脑代打，回来就还给他", () => {
    const f = offline(["甲", "乙"], 0, { ending: "all", limit: 0 }); f.wait(1700); const b = f.state().board; f.wait(2990); expect(f.state().board).toBe(b); f.wait(20); expect(f.state().board).toBe(b + 1);
    f.room.connections.delete(f.ids[1]); f.room.tick(); f.wait(HG_OFFLINE_MS - 2000); expect(f.room.file.tally[1]).toMatchObject({ got: 0, bad: 0 }); expect(f.room.snapshot().players[1].auto).toBeUndefined();
    f.wait(3000); expect(f.room.snapshot().players[1].auto).toBe(true); f.room.connections.set(f.ids[1], 1); f.room.tick(); expect(f.room.snapshot().players[1].auto).toBeUndefined();
  });
  it("全桌掉线就停，时间上限也停；人回来等一等再开始", () => {
    const f = offline(["甲", "乙"], 1); f.wait(8000); f.room.connections.clear(); f.room.tick(); const { board } = f.state(), left = f.room.snapshot().left; f.wait(600_000); expect(f.state().board).toBe(board); expect(f.room.snapshot().left).toBe(left);
    f.room.connections.set(f.ids[0], 1); f.room.tick(); expect(f.room.snapshot().waiting).toBe(true); f.wait(HG_GATHER_MS - 1500); expect(f.state().board).toBe(board); f.wait(9000); expect(f.room.snapshot().waiting).toBe(false); expect(f.state().board).toBeGreaterThan(board);
  });
  it("时间到：宣布最后一次铃，再按一次就结束", () => { const f = offline(["甲", "乙"], 2, { limit: 5 }); f.wait(301_000); for (let i = 0; i < 60 && !f.state().over; i++) f.wait(2000); expect(f.state().log.some(e => e.k === "last") || f.state().over).toBe(true); f.wait(240_000); expect(f.state().over).toBe(true); });
  it("人数超过就不能选那种玩法", () => { const f = offline(["甲", "乙", "丙", "丁", "戊"]); f.room.file.state = null; expect(() => f.room.command(f.ids[0], { type: "SETTINGS", settings: { mode: "junior" } }, true)).toThrow("小丑最多 4 个人"); });
  const all = (Object.keys(MODES) as Mode[]).flatMap(mode => [2, MODES[mode].max].flatMap(n => (["hand", "auto"] as const).map(flip => [mode, n, flip] as const)));
  it.each(all)("%s，%i 人，%s：一个真人不动，加电脑打到底，重启接得回", (mode, n, flip) => {
    const f = offline(["甲"], n - 1, { mode, flip, pace: "fast", limit: 10 }); f.wait(60_000);
    const again = new HgRooms(f.dir); expect(again.get(f.room.code)!.file.state).toEqual(f.state());
    for (let i = 0; i < 1400 && !f.state().over; i++) f.wait(1000); expect(f.state().over).toBe(true); const r = halliGalliParty(f.store).result!(f.room.code)!; expect(r.finished).toBe(true); expect([...r.ranking!].sort()).toEqual(f.room.file.players.map((_, i) => i)); expect(f.room.file.tally.some(t => t.got > 0)).toBe(true);
  });
  it("派对再来一局沿用设置", () => { const f = offline(["甲", "乙"], 1, { mode: "party", pace: "slow" }), p = halliGalliParty(f.store), made = p.start([{ name: "甲" }, { name: "乙" }] as never, { addBots: 0, hostIndex: 0, settings: p.replaySettings!(f.room.code) } as never) as { code: string }; expect(f.store.get(made.code)!.file.settings).toMatchObject({ mode: "party", pace: "slow" }); });
  it("同局面停服降版本重启后，重连仍可立即翻牌与按铃", () => {
    const f = offline(["甲"], 2, { mode: "classic", pace: "slow", ending: "last", limit: 10 });
    f.wait(1700);
    f.state().turn = 0;
    // 模拟全桌离线后从存档唤醒（进入 1200ms 缓冲窗口），在翻牌尚未落盘前停服并降低版本号
    f.room.connections.clear(); f.room.tick();
    const savedBefore = structuredClone(f.room.file);
    f.room.connections.set(f.ids[0], 1); f.room.tick();
    const board = f.state().board, turn = f.state().turn;
    expect(turn).toBe(0);
    // 玩家在 1200ms 缓冲期内请求翻牌：服务器返回 ok 并安排延迟翻牌，此时尚未落盘
    expect(f.room.command(f.ids[0], { type: "FLIP", board }, false)).toEqual({});
    expect(f.state().board).toBe(board);
    f.room.stop();
    // 写回停服前同局面存档且版本号降为 1，模拟重启读回旧版本号同局面
    savedBefore.version = 1;
    const restored = new HgRooms(f.dir);
    const r2 = restored.get(f.room.code)!;
    r2.file = structuredClone(savedBefore);
    r2.save();
    const restarted = new HgRooms(f.dir).get(f.room.code)!;
    expect(restarted.file.version).toBe(1);
    expect(restarted.file.state!.board).toBe(board);
    restarted.connections.set(f.ids[0], 1);
    restarted.tick();
    expect(restarted.command(f.ids[0], { type: "FLIP", board }, false)).toEqual({});
    f.wait(1250);
    expect(restarted.file.state!.board).toBe(board + 1);
    expect(restarted.file.version).toBe(2);
    // 重启后同局面也允许重新按铃
    expect(restarted.command(f.ids[0], { type: "RING", board: restarted.file.state!.board, react: 200, id: "after-restart" }, false)).toEqual({});
    restarted.stop();
  });
});
it("真实连接：入座、开局、测延迟；暗牌不外传；没轮到翻不了", { timeout: 15_000 }, async () => {
  const http = createServer(), io = new Server(http), store = attachHg(io, folder()); await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); }); const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); s.on("hg:ping", (m: { t: number }) => s.emit("hg:pong", m.t)); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; }, api = (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("hg:" + e, p);
  const a = await open(), b = await open(), { code } = await api(a, "create", {}), A = await api(a, "claim", { code, name: "房主" }), B = await api(b, "claim", { code, name: "客人" }), room = store.get(code)!, act = (s: Socket, token: string, action: object, version = room.file.version) => api(s, "act", { code, token, action, version });
  expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true); const s = room.file.state!, idle = [[a, A], [b, B]][1 - s.turn] as [Socket, { token: string }];
  expect(await act(idle[0], idle[1].token, { type: "FLIP", board: s.board })).toMatchObject({ ok: true, ignored: true }); expect((await act(a, B.token, { type: "FLIP", board: s.board })).ok).toBe(false);
  const snap = (await api(b, "join", { code, token: B.token })).snapshot as HgSnapshot, text = JSON.stringify(snap); expect(snap.view!.seats[0]).toEqual({ deck: 28, open: 0, top: null, out: false, score: 28 }); expect(text).not.toContain(A.token); expect(text).not.toContain(JSON.stringify(s.seats[0].deck).slice(1, 20));
  await new Promise(r => setTimeout(r, 3200)); expect(room.snapshot().players[0].signal).toBe(0); expect((await api(await open(), "claim", { code, name: "迟到" })).ok).toBe(false);
});
