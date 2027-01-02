import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { attachBw, bwResult, BwRooms } from "../src/bw-rooms.ts";
import { actors } from "../../../packages/millions/src/engine.ts";
import type { BwSnapshot } from "../../../packages/millions/src/protocol.ts";

const stops: (() => void)[] = []; afterEach(() => { for (const s of stops.splice(0)) s(); });
const dir = () => mkdtempSync(join(tmpdir(), "bw-"));
function seated(n = 4) {
  let now = 1_000_000; const store = new BwRooms(dir(), () => now), room = store.create(), seats = ["麦芽", "葡萄", "小河", "石头", "云朵"].slice(0, n).map(x => room.claim(x)); for (const s of seats) room.connections.set(s.playerId, 1);
  return { store, room, seats, state: () => room.file.state!, tick: (ms: number) => { for (let t = 0; t < ms; t += 100) { now += 100; room.tick(); } }, go: (i: number, action: object) => room.command(seats[i].playerId, action as never, false) };
}
type Room = ReturnType<typeof seated>;
/** 走到谈判：四个人各选一个身份，再各报一次 */
function talk(t: Room) { t.go(0, { type: "START" }); t.tick(2700); const roles = ["driver", "driver", "brute", "acrobat"]; t.seats.forEach((_, i) => t.go(i, { type: "CHOOSE", roles: [roles[i]] })); t.tick(2700); while (t.state().phase === "say") t.go(actors(t.state())[0], { type: "SAID" }); expect(t.state().phase).toBe("talk"); }

describe("百万美金房间", () => {
  it("人数不对不能开；只有房主能改；旧版坐不下 9 个人", () => {
    const t = seated(2); expect(() => t.go(0, { type: "START" })).toThrow("还差 1 个人"); expect(() => t.go(1, { type: "SETTINGS", settings: { edition: "old" } })).toThrow(); for (let i = 0; i < 7; i++) t.go(0, { type: "ADD_BOT" });
    t.go(0, { type: "SETTINGS", settings: { edition: "old" } }); expect(() => t.go(0, { type: "START" })).toThrow(); t.go(0, { type: "REMOVE_BOT", target: t.room.file.players.at(-1)!.id }); t.go(0, { type: "START" }); expect(t.room.phase).toBe("play"); expect(() => t.go(0, { type: "SETTINGS", settings: { edition: "new" } })).toThrow();
  });
  it("没轮到不能动；到时间替人选；重启后接着原来那一步", () => {
    const t = seated(); t.go(0, { type: "START" }); t.tick(2700); expect(t.state().phase).toBe("choose"); t.tick(30_100); expect(t.state().phase).toBe("line"); expect(t.state().slots.length).toBe(4); t.tick(2700); const turn = actors(t.state())[0]; expect(() => t.go((turn + 1) % 4, { type: "SAID" })).toThrow("现在不用你操作");
    const again = new BwRooms(t.store.directory, t.store.now).get(t.room.code)!; expect(again.file.state).toEqual(t.room.file.state);
  });
  it("谈判时间到就亮身份；中间的表决不吃掉谈判时间", () => {
    const t = seated(); talk(t); t.tick(50_000); const left = t.room.snapshot().left!; expect(left).toBeGreaterThan(69_000); t.go(t.state().leader, { type: "VOTE" }); expect(t.state().phase).toBe("vote"); t.tick(5000);
    for (const i of actors(t.state())) t.go(i, { type: "BALLOT", yes: false }); expect(t.state().phase).toBe("talk"); expect(t.room.snapshot().left!).toBe(left); t.tick(left + 200); expect(t.state().phase).toBe("close");
  });
  it("收钱退出：钱当场到账，别人的出价一起付，时间接着走", () => {
    const t = seated(); talk(t); const s = t.state(), slot = s.slots.findIndex(x => x.who === 0), cash = [...s.cash]; t.tick(3000); const left = t.room.snapshot().left!; t.go(1, { type: "BID", slot, n: 3 }); t.go(2, { type: "BID", slot, n: 2 }); expect(t.state().cash).toEqual(cash); expect(() => t.go(0, { type: "TAKE", slot, n: 9 })).toThrow(); t.go(0, { type: "TAKE", slot, n: 5 });
    expect(t.state().slots[slot].fate).toBe("quit"); expect(t.state().cash[1]).toBe(cash[1] - 3); expect(t.state().cash[2]).toBe(cash[2] - 2); expect(t.state().cash[0]).toBe(cash[0] + 7); expect(t.room.snapshot().left!).toBe(left);
  });
  it("掉线 45 秒电脑接手，回来马上还；全桌都走了就停表", () => {
    const t = seated(); t.go(0, { type: "SETTINGS", settings: { talk: 0 } }); talk(t); const id = t.seats[1].playerId; t.room.connections.delete(id); t.tick(44_000); expect(t.room.snapshot().players[1].auto).toBe(false); t.tick(5000); expect(t.room.snapshot().players[1].auto).toBe(true); t.room.connections.set(id, 1); t.tick(200); expect(t.room.snapshot().players[1].auto).toBe(false);
    const at = t.state().step; t.room.connections.clear(); t.tick(90_000); expect(t.state().step - at).toBeLessThan(2); expect(t.room.snapshot().waiting).toBe(true);
  });
  for (const edition of ["old", "new"]) it(`电脑打完一整局（${edition}），算得出名次`, () => { const t = seated(1); for (let i = 0; i < 4; i++) t.go(0, { type: "ADD_BOT" }); t.go(0, { type: "SETTINGS", settings: { edition, talk: 60 } }); t.go(0, { type: "START" }); for (let i = 0; i < 400 && !bwResult(t.room); i++) t.tick(5000); const r = bwResult(t.room)!; expect(r.winners.length).toBeGreaterThan(0); expect(r.ranking.length).toBe(5); expect(r.winners).toContain(r.ranking[0]); }, 60_000);
  it("真连接：每个人和旁观的收到的每一条消息，都没有别人还盖着的身份", async () => {
    const http = createServer(), server = new Server(http), store = attachBw(server, dir()); await new Promise<void>(r => http.listen(0, "127.0.0.1", r)); stops.push(() => { void server.close(); http.close(); });
    const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`, code = store.create().code, all: { who: number; s: BwSnapshot; raw: string }[] = [], sockets: Socket[] = [], tokens: string[] = [];
    const call = (s: Socket, e: string, d: object) => new Promise<{ ok: boolean; error?: string; token?: string }>(r => s.emit(e, d, r)), state = () => store.get(code)!.file.state!, until = async (p: string) => { for (let i = 0; i < 200 && state().phase !== p; i++) await new Promise(r => setTimeout(r, 50)); expect(state().phase).toBe(p); };
    for (let i = 0; i < 5; i++) { const s = io(url, { transports: ["websocket"], forceNew: true }); stops.push(() => { s.disconnect(); }); s.on("bw:update", (m: BwSnapshot) => all.push({ who: i, s: m, raw: JSON.stringify(m) })); await new Promise<void>(r => s.once("connect", () => r())); sockets.push(s); await call(s, "bw:join", { code }); if (i < 4) tokens.push((await call(s, "bw:claim", { code, name: "客" + i })).token!); }
    const act = (i: number, action: object) => call(sockets[i], "bw:act", { code, token: tokens[i], version: store.get(code)!.file.version, step: store.get(code)!.file.state?.step, action });
    expect((await act(0, { type: "START" })).ok).toBe(true); await until("choose"); const roles = ["driver", "driver", "brute", "acrobat"]; for (let i = 0; i < 4; i++) expect((await act(i, { type: "CHOOSE", roles: [roles[i]] })).ok).toBe(true);
    await until("say"); while (state().phase === "say") expect((await act(actors(state())[0], { type: "SAY", slot: state().slots.findIndex(x => x.who === actors(state())[0]), role: "brute" })).ok).toBe(true);
    // 同一步里大家各点各的，不会互相挤掉
    expect((await Promise.all([0, 1, 2, 3].map(i => act(i, { type: "WORD", word: i })))).every(x => x.ok)).toBe(true); const quit = state().slots.findIndex(x => x.who === 3); expect((await act(3, { type: "QUIT", slot: quit })).ok).toBe(true); for (let i = 0; i < 3; i++) await act(i, { type: "READY", on: true }); await until("close"); await until("call"); await new Promise(r => setTimeout(r, 80));
    for (const { who, s, raw } of all) {
      expect(raw).not.toMatch(/"token"|"minds"|"deck"|"picks"/); for (const t of tokens) expect(raw).not.toContain(t); if (!s.view) continue; if (who === 4 || s.view.phase === "choose") expect(s.view.mine && who === 4).toBeFalsy();
      for (const x of s.view.slots) if (x.who !== who && ["line", "say", "talk", "vote", "close"].includes(s.view.phase)) expect(x.role).toBe(null); if (who !== 3) expect(s.view.slots.filter(x => x.fate === "quit").every(x => x.role === null)).toBe(true);
    }
    expect((await call(sockets[1], "bw:act", { code, token: tokens[1], step: -5, action: { type: "SAID" } })).ok).toBe(false);
  }, 30_000);
});
