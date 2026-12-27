import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { attachMq, mqResult, MqRooms } from "../src/mq-rooms.ts";
import type { MqSnapshot } from "../../../packages/mascarade/src/protocol.ts";

const stops: (() => void)[] = []; afterEach(() => { for (const s of stops.splice(0)) s(); });
const dir = () => mkdtempSync(join(tmpdir(), "mq-"));
function seated(n = 4) {
  let now = 1_000_000; const store = new MqRooms(dir(), () => now), room = store.create(), seats = ["麦芽", "葡萄", "小河", "石头", "云朵"].slice(0, n).map(x => room.claim(x)); for (const s of seats) room.connections.set(s.playerId, 1);
  return { store, room, seats, tick: (ms: number) => { for (let t = 0; t < ms; t += 100) { now += 100; room.tick(); } }, go: (i: number, action: object) => room.command(seats[i].playerId, action as never, false) };
}
const ready = (t: ReturnType<typeof seated>) => { t.go(0, { type: "START" }); t.seats.forEach((_, i) => t.go(i, { type: "READY" })); };

describe("化妆舞会房间", () => {
  it("人数和配置不对不能开；只有房主能改", () => { const t = seated(3); expect(() => t.go(0, { type: "START" })).toThrow("还差 1 个人"); expect(() => t.go(1, { type: "SETTINGS", settings: { set: "B" } })).toThrow(); t.go(0, { type: "ADD_BOT" }); t.go(0, { type: "SETTINGS", settings: { set: "B" } }); expect(t.room.file.settings.set).toBe("B"); t.go(0, { type: "START" }); expect(t.room.phase).toBe("play"); expect(() => t.go(0, { type: "SETTINGS", settings: { set: "A" } })).toThrow(); });
  it("没轮到不能动；到时间自动假换；重启后接着原来那一步", () => {
    const t = seated(); ready(t); const turn = t.room.file.state!.turn; expect(() => t.go((turn + 1) % 4, { type: "SWAP", at: turn, real: true })).toThrow("还没轮到你");
    const masks = t.room.file.state!.masks.join(); t.tick(46_800); expect(t.room.file.state!.count).toBe(1); expect(t.room.file.state!.masks.join()).toBe(masks);
    const again = new MqRooms(t.store.directory, t.store.now).get(t.room.code)!; expect(again.file.state).toEqual(t.room.file.state);
  });
  it("掉线 45 秒电脑接手，回来马上还；全桌都走了就停表", () => {
    const t = seated(); t.go(0, { type: "SETTINGS", settings: { limit: false } }); ready(t); const i = t.room.file.state!.turn, id = t.seats[i].playerId; t.room.connections.delete(id); t.tick(44_000); expect(t.room.file.state!.count).toBe(0);
    t.tick(5_000); expect(t.room.file.state!.count).toBeGreaterThan(0); expect(t.room.snapshot().players[i].auto).toBe(true); t.room.connections.set(id, 1); t.tick(200); expect(t.room.snapshot().players[i].auto).toBe(false);
    const at = t.room.file.state!.step; t.room.connections.clear(); t.tick(60_000); expect(t.room.file.state!.step - at).toBeLessThan(2); expect(t.room.snapshot().waiting).toBe(true);
  });
  it("四个电脑打完一整局，算得出名次", () => { const t = seated(1); for (let i = 0; i < 4; i++) t.go(0, { type: "ADD_BOT" }); t.go(0, { type: "START" }); for (let i = 0; i < 600 && !mqResult(t.room); i++) t.tick(5000); const r = mqResult(t.room)!; expect(r.winners.length).toBeGreaterThan(0); expect(r.ranking.length).toBe(5); expect(r.winners).toContain(r.ranking[0]); }, 60_000);
  it("真连接：每个人和旁观的收到的每一条消息，都没有不该看的面具，也看不出谁提前想好了", async () => {
    const http = createServer(), server = new Server(http), store = attachMq(server, dir()); await new Promise<void>(r => http.listen(0, "127.0.0.1", r)); stops.push(() => { void server.close(); http.close(); });
    const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`, code = store.create().code, all: { who: number; s: MqSnapshot; raw: string }[] = [], sockets: Socket[] = [], tokens: string[] = [];
    const call = (s: Socket, e: string, d: object) => new Promise<{ ok: boolean; error?: string; token?: string }>(r => s.emit(e, d, r));
    for (let i = 0; i < 5; i++) { const s = io(url, { transports: ["websocket"], forceNew: true }); stops.push(() => { s.disconnect(); }); s.on("mq:update", (m: MqSnapshot) => all.push({ who: i, s: m, raw: JSON.stringify(m) })); await new Promise<void>(r => s.once("connect", () => r())); sockets.push(s); await call(s, "mq:join", { code }); if (i < 4) tokens.push((await call(s, "mq:claim", { code, name: "客" + i })).token!); }
    const act = (i: number, action: object) => { const st = store.get(code)!.file.state; return call(sockets[i], "mq:act", { code, token: tokens[i], version: store.get(code)!.file.version, step: st?.step, count: st?.count, action }); };
    expect((await act(0, { type: "START" })).ok).toBe(true); for (let i = 0; i < 4; i++) expect((await act(i, { type: "READY" })).ok).toBe(true);
    const f = store.get(code)!.file; for (let i = 0; i < 4; i++) { const real = i % 2 > 0; expect((await act(f.state!.turn, { type: "SWAP", at: (f.state!.turn + 1) % 4, real })).ok).toBe(true); while (store.get(code)!.file.state!.phase !== "act") await new Promise(r => setTimeout(r, 50)); if (i === 3) break; }
    const me = store.get(code)!.file.state!.turn; expect((await act(me, { type: "CLAIM", role: "king" })).ok).toBe(true); await new Promise(r => setTimeout(r, 60)); const mark = all.length, other = (me + 3) % 4; expect((await act(other, { type: "PRE", deny: true })).ok).toBe(true); await new Promise(r => setTimeout(r, 60));
    expect(all.slice(mark).filter(x => x.who !== other && x.s.view!.phase === "claim")).toEqual([]);
    for (const { who, s, raw } of all) { expect(raw).not.toMatch(/"masks"|"token"|"hidden"|"minds"|"queue"/); for (const t of tokens) expect(raw).not.toContain(t); if (s.view && !["memo", "over"].includes(s.view.phase)) expect(s.view.faces.every(x => x === null)).toBe(true); if (who !== other && s.view) expect(s.view.pre).toBe(null); }
    expect((await call(sockets[1], "mq:act", { code, token: tokens[1], step: -5, count: 0, action: { type: "LOOK" } })).ok).toBe(false);
  }, 30_000);
});
