import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { CARDS } from "../../../packages/muffin-time/src/cards.ts";
import { size, viewFor, waitingFor } from "../../../packages/muffin-time/src/engine.ts";
import { safe, think } from "../../../packages/muffin-time/src/bot.ts";
import type { MtSnapshot, Settings } from "../../../packages/muffin-time/src/protocol.ts";
import { attachMt, MT_BEAT_MS, MT_LIMIT, MT_OFFLINE_MS, MtRooms } from "../src/mt-rooms.ts";
import { muffinParty } from "../src/party-adapters/mt.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "mt-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的派对房。 */
function offline(names = ["甲", "乙"], bots = 0, settings: Partial<Settings> = {}) {
  let now = 1_000_000; const dir = folder(), store = new MtRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1); const ids = room.file.players.map(p => p.id), state = () => room.file.state!;
  room.command(ids[0], { type: "SETTINGS", settings }, true); room.command(ids[0], { type: "START" }, true);
  const wait = (ms: number, by = 400) => { for (let t = 0; t < ms; t += by) { now += by; room.tick(); } };
  const play = () => { for (let k = 0; state().win === null; k++) { expect(k).toBeLessThan(9000); const s = state(), real = (i: number) => !room.file.players[i].bot, call = s.hands.findIndex((_, i) => real(i) && size(s, i) === s.goal && !s.called[i] && (!s.ask || s.ask.k === "window")), w = call >= 0 ? call : waitingFor(s).find(real); if (w === undefined) { wait(400); continue; } const v = viewFor(s, w); try { room.command(ids[w], think(v, w, () => 0)!, true); } catch { room.command(ids[w], safe(s, v, w)!, true); } } };
  return { store, dir, room, ids, state, wait, play, now: () => now };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachMt(io, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  return { store, open, api: (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("mt:" + e, p) };
}
describe("吸爆松饼房间", () => {
  it("真实连接：入座、开局、手牌和陷阱不外传", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), { code } = await f.api(a, "create", {}), A = await f.api(a, "claim", { code, name: "房主" }), B = await f.api(b, "claim", { code, name: "客人" }), room = f.store.get(code)!, act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "SETTINGS", settings: { packs: ["PIE"], live: false } })).ok).toBe(true); expect(room.file.settings.packs).toEqual(["BASE", "PIE"]); expect((await act(a, A.token, { type: "SETTINGS", settings: { packs: ["x"] } })).ok).toBe(false); expect((await act(a, A.token, { type: "START" }, 0)).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true);
    const s = room.file.state!, w = s.turn, S = [a, b], T = [A.token, B.token]; expect((await act(S[1 - w], T[1 - w], { type: "DRAW" })).error).toContain("还没轮到你"); expect((await act(S[w], T[1 - w], { type: "DRAW" })).ok).toBe(false); const t = CARDS.findIndex(c => c.id === "BASE-024"); const live = room.file.state!; for (const l of [live.deck, ...live.hands]) if (l.includes(t)) l.splice(l.indexOf(t), 1); live.hands[1 - w] = live.deck.splice(-3); live.traps[w].push({ c: t });
    const snap = (await f.api(S[1 - w], "join", { code, token: T[1 - w] })).snapshot as MtSnapshot, text = JSON.stringify(snap); expect(snap.view!.hands[1 - w]).toHaveLength(3); expect(snap.view!.hands[w]).toBeNull(); expect(snap.view!.traps[w]).toEqual([null]); expect(text).not.toContain(T[w]); expect(typeof snap.view!.deck).toBe("number"); expect((await act(S[w], T[w], { type: "DRAW" })).ok).toBe(true); expect((await f.api(await f.open(), "claim", { code, name: "迟到" })).ok).toBe(false);
  });
  it.each([[1, 1], [1, 4], [2, 6], [3, 0]])("%i 个真人加 %i 个电脑，从头打到底", { timeout: 40_000 }, (h, b) => { const f = offline(["甲", "乙", "丙"].slice(0, h), b); f.play(); const r = muffinParty(f.store).result!(f.room.code)!; expect(r.finished).toBe(true); expect(r.ranking[0]).toBe(f.state().win); expect([...r.ranking].sort((x, y) => x - y)).toEqual(f.state().hands.map((_, i) => i)); expect(f.room.phase).toBe("over"); });
  it("没人动：到点替他走，不会卡住", () => { const f = offline(["甲", "乙"], 2), r = f.state().round; f.wait(MT_LIMIT.turn * 1000 * 8, 1000); expect(f.state().round).toBeGreaterThan(r + 3); });
  it("被逼着出行动牌的人没动：到点替他打一张，不会卡住", () => {
    for (let c = 0; c < CARDS.length; c++) {
      if (CARDS[c].kind !== "action") continue; const f = offline(["甲", "乙", "丙"]), s = f.state(), w = s.turn, k = s.hands.findIndex(h => h.includes(c));
      if (k >= 0) s.hands[k].splice(s.hands[k].indexOf(c), 1); else if (s.deck.includes(c)) s.deck.splice(s.deck.indexOf(c), 1); else continue;
      s.deck.push(...s.hands[w]); s.hands[w] = [c]; s.must[w] = true; f.wait(MT_LIMIT.turn * 1000 + 3000); expect(f.state().must[w] && f.state().turn === w && !f.state().did, CARDS[c].name).toBe(false);
    }
  });
  it("掉线满 45 秒才代打，回来就停；桌上没有真人就停表", () => { const f = offline(["甲", "乙", "丙"]); f.room.connections.delete(f.ids[1]); f.wait(6000); expect(f.room.snapshot().players[1].auto).toBeUndefined(); f.wait(MT_OFFLINE_MS); expect(f.room.snapshot().players[1].auto).toBe(true); f.room.connections.set(f.ids[1], 1); expect(f.room.snapshot().players[1].auto).toBeUndefined(); f.room.connections.clear(); f.wait(400); const v = f.room.file.version; f.wait(900_000, 5000); expect(f.room.file.version).toBe(v); f.room.connections.set(f.ids[0], 1); f.wait(2000); expect(f.room.file.version).toBe(v); });
  it("全桌离线时暂停无反击的出牌演出，回来后仍能看完再结算", () => {
    const f = offline(["甲", "乙", "丙"]), s = f.state();
    s.turn = 0;
    const c = CARDS.findIndex(x => x.id === "BASE-008");
    s.deck.push(...s.hands.flat()); s.hands = s.hands.map(() => []);
    s.deck.splice(s.deck.indexOf(c), 1); s.hands[0].push(c);
    for (let i = 0; i < 3; i++) {
      const k = s.deck.findIndex(x => CARDS[x].kind === "trap");
      s.hands[1].push(...s.deck.splice(k, 1));
    }
    f.room.command(f.ids[0], { type: "PLAY", c, to: 1 }, true);
    expect(s.ask).toMatchObject({ k: "window", wait: [] });
    f.room.tick(); f.room.connections.clear(); f.wait(400);
    const v = f.room.file.version;
    f.wait(900_000, 5000); expect(f.room.file.version).toBe(v);
    f.room.connections.set(f.ids[0], 1); f.wait(400);
    f.wait(MT_BEAT_MS - 1, 1); expect(f.room.file.version).toBe(v);
    f.wait(1, 1); expect(f.room.file.version).toBe(v + 1);
    expect(f.state().hands[1]).toHaveLength(0);
  });
  it("重启接回原样；派对再来一局沿用选项", () => { const f = offline(["甲", "乙"], 1, { live: false, pace: "fast" }); f.play(); const again = new MtRooms(f.dir, f.now); expect(again.get(f.room.code)!.file.state).toEqual(f.state()); const p = muffinParty(f.store), made = p.start([{ name: "甲" }, { name: "乙" }] as never, { addBots: 1, hostIndex: 0, settings: p.replaySettings!(f.room.code) } as never) as { code: string }; expect(f.store.get(made.code)!.file.settings).toMatchObject({ live: false, pace: "fast" }); });
});
