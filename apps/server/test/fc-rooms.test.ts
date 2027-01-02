import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { attachFc, fcResult, FcRooms } from "../src/fc-rooms.ts";
import { actors } from "../../../packages/first-contact/src/engine.ts";
import type { FcSnapshot } from "../../../packages/first-contact/src/protocol.ts";

const stops: (() => void)[] = []; afterEach(() => { for (const s of stops.splice(0)) s(); });
const dir = () => mkdtempSync(join(tmpdir(), "fc-"));
function seated(n = 4) {
  let now = 1_000_000; const store = new FcRooms(dir(), () => now), room = store.create(), seats = ["麦芽", "葡萄", "小河", "石头", "云朵"].slice(0, n).map(x => room.claim(x)); for (const s of seats) room.connections.set(s.playerId, 1);
  return { store, room, seats, state: () => room.file.state!, tick: (ms: number) => { for (let t = 0; t < ms; t += 100) { now += 100; room.tick(); } }, go: (i: number, action: object) => room.command(seats[i].playerId, action as never, false) };
}
/** 前两个当外星人，后两个当地球人，走到提问 */
function table(set: object = {}) { const t = seated(); for (const i of [0, 1]) t.go(i, { type: "WISH", side: "alien" }); for (const i of [2, 3]) t.go(i, { type: "WISH", side: "human" }); t.go(0, { type: "SETTINGS", settings: { zero: false, aliens: 2, ...set } }); t.go(0, { type: "START" }); t.tick(3400); expect(t.state().phase).toBe("teach"); return t; }

describe("第一类接触房间", () => {
  it("整局结束后返回同一房间，保留玩家、身份意向，并允许房主调整下一局设置", () => {
    const t = table();
    const code = t.room.code, match = t.room.file.match;
    const players = structuredClone(t.room.file.players);
    expect(() => t.go(0, { type: "LOBBY" })).toThrow();
    t.state().phase = "over";
    expect(() => t.go(1, { type: "LOBBY" })).toThrow();
    t.go(0, { type: "LOBBY" });
    expect(t.room.file.state).toBeNull();
    expect(t.room.file.players).toEqual(players);
    expect(t.room.file.match).toBe(match);
    expect(t.room.code).toBe(code);
    t.go(0, { type: "SETTINGS", settings: { clock: 150 } });
    expect(t.room.file.settings.clock).toBe(150);
    t.go(0, { type: "START" });
    expect(t.room.file.match).toBe(match + 1);
  });
  it("人不够不能开，只有房主能改，开局后不能换边，想当哪边就当哪边", () => {
    const one = seated(1); expect(() => one.go(0, { type: "START" })).toThrow("还差 1 个人"); const t = table(); expect(t.state().aliens.slice().sort()).toEqual([0, 1]); expect(() => t.go(1, { type: "SETTINGS", settings: { hard: true } })).toThrow(); expect(() => t.go(2, { type: "WISH", side: "alien" })).toThrow();
  });
  it("没轮到不能动；到时间就往下走；重启后接着原来那一步", () => {
    const t = table(), who = actors(t.state())[0]; expect(() => t.go(who === 2 ? 3 : 2, { type: "TEACH", cells: [0, 1] })).toThrow("现在不用你操作"); t.go(who, { type: "TEACH", cells: [0, 1] }); expect(t.state().phase).toBe("reply"); t.go(0, { type: "REPLY", word: 3 }); t.tick(91_000); expect(t.state().phase).not.toBe("reply"); const e = t.state().log[0]; expect(e.kind === "teach" && e.replies.length).toBe(1);
    const again = new FcRooms(t.store.directory, t.store.now).get(t.room.code)!; expect(again.file.state).toEqual(t.room.file.state);
  });
  it("旧存档缺新选项也能读回来", () => {
    const t = table(), file = join(t.store.directory, t.room.code + ".json"), raw = JSON.parse(readFileSync(file, "utf8")); delete raw.settings.tidy; delete raw.left; writeFileSync(file, JSON.stringify(raw)); const r = new FcRooms(t.store.directory, t.store.now).get(t.room.code)!; expect(r.file.settings.tidy).toBe("erase"); expect(r.file.state!.phase).toBe("teach");
  });
  it("演出时在场的真人都点了看完就往下走；记笔记不改计时", () => {
    const t = table(), who = actors(t.state())[0]; t.go(who, { type: "TEACH", cells: [0, 1] }); for (const i of [0, 1]) t.go(i, { type: "REPLY", word: 3 }); expect(t.state().phase).toBe("learn"); t.tick(1000); const left = t.room.snapshot().left!; t.go(2, { type: "NOTE", word: 3, glyph: t.state().tongue[3], on: true }); expect(t.room.snapshot().left!).toBe(left); for (const i of [0, 1, 2]) t.go(i, { type: "READY" }); expect(t.state().phase).toBe("learn"); t.go(3, { type: "READY" }); expect(t.state().phase).toBe("teach");
  });
  it("礼物同时揭开：没交齐之前，谁也不知道别人送了什么", () => {
    const t = table(); while (t.state().phase !== "say") { const w = actors(t.state())[0]; if (t.state().phase === "teach") t.go(w, { type: "TEACH", cells: [0, 1] }); else if (t.state().phase === "reply") t.go(w, { type: "REPLY", word: 3 }); else t.tick(500); }
    t.go(actors(t.state())[0], { type: "SAY", words: [{ word: 1 }, { word: 4, not: true }] }); t.go(2, { type: "GIVE", cell: 17 }); for (const i of [0, 1, 3]) { const v = t.room.snapshot(t.room.file.players[i]).view!; expect(v.vote).toBe(null); expect(v.voted[2]).toBe(true); expect(JSON.stringify(v)).not.toContain('"votes"'); expect(v.gifts).toEqual([]); } t.go(3, { type: "GIVE", cell: 17 }); expect(t.state().phase).toBe("reveal"); expect(t.state().gifts.length).toBe(2);
  });
  it("掉线 45 秒电脑接手，回来马上还；全桌都走了就停表", () => {
    const t = table({ clock: 0 }), id = t.seats[1].playerId; t.room.connections.delete(id); t.tick(44_000); expect(t.room.snapshot().players[1].auto).toBe(false); t.tick(3000); expect(t.room.snapshot().players[1].auto).toBe(true); t.room.connections.set(id, 1); t.tick(200); expect(t.room.snapshot().players[1].auto).toBe(false);
    const at = t.state().step; t.room.connections.clear(); t.tick(90_000); expect(t.state().step - at).toBeLessThan(2); expect(t.room.snapshot().waiting).toBe(true);
  });
  for (const n of [2, 3, 5, 7]) it(`电脑打完一整局（${n} 人），算得出名次`, () => { const t = seated(1); for (let i = 1; i < n; i++) t.go(0, { type: "ADD_BOT" }); t.go(0, { type: "SETTINGS", settings: { clock: 60 } }); t.go(0, { type: "START" }); for (let i = 0; i < 900 && !fcResult(t.room); i++) t.tick(4000); const r = fcResult(t.room)!; expect(r.ranking.length).toBe(n); if (n > 3) { expect(r.winners.length).toBeGreaterThan(0); expect(r.winners).toContain(r.ranking[0]); } }, 60_000);
  it("真连接：地球人和旁观的收到的每一条消息，都没有需求图、语言表和别人的笔记", async () => {
    const http = createServer(), server = new Server(http), store = attachFc(server, dir()); await new Promise<void>(r => http.listen(0, "127.0.0.1", r)); stops.push(() => { void server.close(); http.close(); });
    const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`, code = store.create().code, all: { who: number; s: FcSnapshot; raw: string }[] = [], sockets: Socket[] = [], tokens: string[] = [];
    const call = (s: Socket, e: string, d: object) => new Promise<{ ok: boolean; error?: string; token?: string }>(r => s.emit(e, d, r)), state = () => store.get(code)!.file.state!, until = async (p: string) => { for (let i = 0; i < 200 && state().phase !== p; i++) await new Promise(r => setTimeout(r, 50)); expect(state().phase).toBe(p); };
    for (let i = 0; i < 5; i++) { const s = io(url, { transports: ["websocket"], forceNew: true }); stops.push(() => { s.disconnect(); }); s.on("fc:update", (m: FcSnapshot) => all.push({ who: i, s: m, raw: JSON.stringify(m) })); await new Promise<void>(r => s.once("connect", () => r())); sockets.push(s); await call(s, "fc:join", { code }); if (i < 4) tokens.push((await call(s, "fc:claim", { code, name: "客" + i })).token!); }
    const act = (i: number, action: object) => call(sockets[i], "fc:act", { code, token: tokens[i], version: store.get(code)!.file.version, step: store.get(code)!.file.state?.step, action });
    for (let i = 0; i < 4; i++) expect((await act(i, { type: "WISH", side: i < 2 ? "alien" : "human" })).ok).toBe(true); await act(0, { type: "SETTINGS", settings: { zero: false } }); expect((await act(0, { type: "START" })).ok).toBe(true); await until("teach");
    while (state().phase !== "say") { const w = actors(state()); if (state().phase === "teach") expect((await act(w[0], { type: "TEACH", cells: [2, 7] })).ok).toBe(true); else if (state().phase === "reply") expect((await Promise.all([act(0, { type: "REPLY", word: 5 }), act(1, { type: "REPLY", word: 6 })])).every(x => x.ok)).toBe(true); else { expect((await act(2, { type: "NOTE", word: 11, glyph: 8, on: true })).ok).toBe(true); for (let i = 0; i < 4; i++) await act(i, { type: "READY" }); } }
    const wish = () => { const s = state(), c = (s.roles[s.aliens[s.turn]] as { color: string }).color.toUpperCase(); return [...s.goal].findIndex((g, i) => g === c && !s.taken[i]); };
    expect((await act(actors(state())[0], { type: "SAY", words: [{ word: 5 }], cell: 99 })).ok).toBe(false);
    expect((await act(actors(state())[0], { type: "SAY", words: [{ word: 5 }], cell: wish() })).ok).toBe(true); expect((await Promise.all([act(2, { type: "GIVE", cell: 3 }), act(3, { type: "GIVE", cell: 4 })])).every(x => x.ok)).toBe(true); await until("reveal"); await new Promise(r => setTimeout(r, 80));
    const s0 = state(), goal = s0.goal, tongue = JSON.stringify(s0.tongue); let seen = 0;
    for (const { who, s, raw } of all) { expect(raw).not.toMatch(/"token"|"minds"|"votes"|"blackSeen"|"aim"|"heard"/); for (const t of tokens) expect(raw).not.toContain(t); if (!s.view) continue; seen++; expect(s.view.notes).toBe(null); if (who < 2) { expect(s.view.goal).toBe(goal); expect(s.view.mine).toBe(null); } else { expect(raw).not.toContain(goal); expect(raw).not.toContain(tongue); expect(s.view.picks).toBe(null); if (who !== 2) expect(s.view.mine?.[11] ?? []).toEqual([]); } }
    expect(seen).toBeGreaterThan(20); expect((await call(sockets[1], "fc:act", { code, token: tokens[1], step: -5, action: { type: "REPLY", word: 1 } })).ok).toBe(false);
  }, 30_000);
});
