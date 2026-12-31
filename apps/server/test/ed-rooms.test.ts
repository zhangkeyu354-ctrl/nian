import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { rank } from "../../../packages/eternal-decks/src/bot.ts";
import { waiting } from "../../../packages/eternal-decks/src/engine.ts";
import type { EdSettings, EdSnapshot } from "../../../packages/eternal-decks/src/protocol.ts";
import { attachEd, ED_OFFLINE_MS, EdRooms, nextLevel } from "../src/ed-rooms.ts";
import { eternalDecksParty } from "../src/party-adapters/ed.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "ed-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
function offline(names = ["甲", "乙"], bots = 0, settings: Partial<EdSettings> = {}) {
  let now = 1_000_000; const dir = folder(), store = new EdRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1); const ids = room.file.players.map(p => p.id), state = () => room.file.state!;
  room.command(ids[0], { type: "SETTINGS", settings }, true); room.command(ids[0], { type: "START" }, true);
  const wait = (ms: number, by = 1000) => { for (let t = 0; t < ms; t += by) { now += by; room.tick(undefined, 400); } };
  const play = () => { for (let k = 0; !state().result; k++) { expect(k).toBeLessThan(3000); const s = state(), w = waiting(s)[0]; if (s.step !== "first" && room.file.players[s.cfg.solo ? 0 : w].bot) wait(1000); else room.command(ids[s.cfg.solo ? 0 : w], rank(s, w)[0]?.move ?? (s.tale ? { type: "GIVEUP" } : { type: "DRAW", seat: w }), true); } };
  return { store, dir, room, ids, state, wait, play, now: () => now };
}
describe("永恒牌房间", () => {
  it.each([[2, 0], [1, 1], [3, 1], [1, 0]])("%i 个真人加 %i 个电脑，从头打到底", { timeout: 50_000 }, (h, b) => { const f = offline(["甲", "乙", "丙"].slice(0, h), b); f.play(); const r = eternalDecksParty(f.store).result!(f.room.code)!; expect(r.finished).toBe(true); expect(r.ranking).toHaveLength(h + b); expect(f.room.phase).toBe("over"); expect(!!f.state().cfg.solo).toBe(h + b === 1); });
  it("快照里看不到别人的牌，演出也不漏", () => {
    const f = offline(["甲", "乙", "丙"]); f.room.command(f.ids[1], { type: "FIRST" }, true); const s = f.state(), c = s.seats[1].hand[0]; f.room.command(f.ids[1], { type: "GIVE", card: c.id, to: 2 }, true);
    const seen = f.room.snapshot(f.room.file.players[0], 0), mine = f.room.snapshot(f.room.file.players[2], 0); expect(seen.film!.find(x => x.e.t === "give")!.e.card!.k).toBe("h"); expect(mine.film!.find(x => x.e.t === "give")!.e.card!.k).toBe("n"); for (const x of seen.film!) for (const [i, q] of (x.d.seats ?? []).entries()) if (i) expect(q.hand.every(y => y.k === "h")).toBe(true); expect(f.room.snapshot(f.room.file.players[0]).film).toBeNull();
  });
  it("掉线满时间才代打，回来就停", { timeout: 20_000 }, () => { const f = offline(["甲", "乙"], 0, { pace: "none" }); f.room.command(f.ids[1], { type: "FIRST" }, true); f.room.connections.delete(f.ids[1]); const t = f.state().turn; f.wait(ED_OFFLINE_MS - 5000); expect(f.state().turn).toBe(t); f.wait(20_000); expect(f.state().turn).toBeGreaterThan(t); });
  it("重启接回原样；派对再来一局带着进度和选项", { timeout: 40_000 }, () => { const f = offline(["甲", "乙"], 0, { pace: "slow" }); f.room.file.log = []; f.play(); const again = new EdRooms(f.dir, f.now); expect(again.get(f.room.code)!.file.state).toEqual(JSON.parse(JSON.stringify(f.state()))); const p = eternalDecksParty(f.store), made = p.start([{ name: "甲" }, { name: "乙" }] as never, { addBots: 0, hostIndex: 0, settings: p.replaySettings!(f.room.code) } as never), r = f.store.get(made.code)!; expect(r.file.settings.pace).toBe("slow"); expect(r.file.tries["A:beginner"]).toBe(1); });
  it("故事模式：输两次记 0 分往下走，进度能存能读，重启不丢", { timeout: 60_000 }, () => {
    const f = offline(["甲"], 0, { tale: true, taleLevel: "beginner" }); expect(f.state().tale!.at).toBe(0); expect(f.room.snapshot(f.room.file.players[0], 0).players.map(p => p.name)).toEqual(["阿尔法", "贝塔", "伽马"]);
    expect(() => f.room.command(f.ids[0], { type: "RESTART" }, false)).toThrow(); f.play(); const won = f.state().result!.win; if (!won) { expect(f.room.file.tale!.lost).toBe(1); f.room.command(f.ids[0], { type: "START" }, false); f.play(); }
    const t = f.room.file.tale!; expect(t.at).toBe(1); expect(t.marks).toHaveLength(1); if (!f.state().result!.win) expect(t.marks[0].total).toBe(0);
    let kept: unknown = null; f.room.keep(p => { kept = p; return "code"; }); expect(kept).toMatchObject({ story: true, tale: { at: 1 } });
    const g = offline(["乙"]); g.room.file.state = null; g.room.loadProgress(JSON.parse(JSON.stringify(kept)), "code"); expect(g.room.file.settings.tale).toBe(true); expect(g.room.file.tale).toEqual(t);
    expect(new EdRooms(f.dir, f.now).get(f.room.code)!.file.tale).toEqual(t);
    g.room.command(g.ids[0], { type: "START" }, true); expect(g.state().cfg.stage).toBe("B"); expect(g.state().tale!.at).toBe(1);
  });
  it("下一关的顺序", () => { expect(nextLevel({ stage: "P", level: "beginner" })).toEqual({ stage: "A", level: "beginner" }); expect(nextLevel({ stage: "A", level: "pro" })).toEqual({ stage: "B", level: "pro" }); expect(nextLevel({ stage: "E", level: "beginner" })).toEqual({ stage: "F", level: "expert" }); });
  it("真的连上：开房、入座、选颜色称号、开局、出牌", { timeout: 15_000 }, async () => {
    const http = createServer(), io = new Server(http); attachEd(io, folder()); await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); }); const port = (http.address() as { port: number }).port;
    const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; }, api = (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("ed:" + e, p);
    const a = await open(), b = await open(), { code } = await api(a, "create", {}), last: Record<string, EdSnapshot> = {}; a.on("ed:update", x => { last.a = x; }); b.on("ed:update", x => { last.b = x; });
    const seat = async (s: Socket, name: string) => { await api(s, "join", { code }); const { token } = await api(s, "claim", { code, name }); return (action: object) => api(s, "act", { code, token, version: last.a?.version, action }); }; const A = await seat(a, "甲"), B = await seat(b, "乙");
    expect(await B({ type: "SEAT", color: "Y", perk: "guide" })).toEqual({ ok: true }); expect((await A({ type: "SEAT", color: "Y" })).ok).toBe(false); expect(last.a.players.map(p => p.color)).toEqual(["R", "Y"]); expect((await A({ type: "START" })).ok).toBe(true); expect((await B({ type: "FIRST" })).ok).toBe(true); const c = last.b.view!.seats[1].hand[0]; expect((await B({ type: "PLAY", card: c.id, to: "river" })).ok).toBe(true); expect(last.a.view!.river).toHaveLength(1); expect(last.a.film!.some(x => x.e.t === "river")).toBe(true); expect((await B({ type: "PLAY", card: c.id, to: "river" })).error).toBe("还没轮到你");
  });
});
