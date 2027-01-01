import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { decide } from "../../../packages/sky-team/src/bot.ts";
import { options, waiting } from "../../../packages/sky-team/src/engine.ts";
import type { SkySettings, SkySnapshot } from "../../../packages/sky-team/src/protocol.ts";
import { viewFor } from "../../../packages/sky-team/src/view.ts";
import { attachSky, SKY_OFFLINE_MS, SkyRooms } from "../src/sky-rooms.ts";
import { skyTeamParty } from "../src/party-adapters/sky.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "sky-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
function offline(names = ["甲", "乙"], bots = 0, settings: Partial<SkySettings> = {}) {
  let now = 1_000_000; const dir = folder(), store = new SkyRooms(dir, () => now), made = store.createParty(names, 0, bots), room = store.get(made.code)!;
  room.partyHostId = made.seats[0].playerId; for (const s of made.seats) room.connections.set(s.playerId, 1); const state = () => room.file.state!, ids = () => room.crew();
  room.command(made.seats[0].playerId, { type: "SETTINGS", settings }, true); room.command(made.seats[0].playerId, { type: "START" }, true);
  const wait = (ms: number, by = 500) => { for (let t = 0; t < ms; t += by) { now += by; room.tick(400); } };
  const isBot = (seat: number) => !!room.file.players.find(p => p.id === ids()[seat])?.bot;
  const play = () => { for (let k = 0; !state().result; k++) { expect(k).toBeLessThan(2000); const s = state(), w = waiting(s).find(x => !isBot(x)); if (w === undefined) wait(1000); else room.command(ids()[w], decide(viewFor(s, w), w)!, true); } };
  return { store, dir, room, ids, state, wait, play, now: () => now };
}
describe("天合小队房间", () => {
  it("默认无限桌数；紧急上限不提前淘汰离线对局，重启仍能恢复", () => {
    const dir = folder(); let now = 1_000_000;
    expect(new SkyRooms(folder()).maxRooms).toBe(Infinity);
    expect(new SkyRooms(folder()).idleMs).toBe(24 * 60 * 60 * 1000);
    const store = new SkyRooms(dir, () => now, 1);
    const made = store.createParty(["甲", "乙"], 0), room = store.get(made.code)!;
    room.partyHostId = made.seats[0].playerId;
    for (const player of made.seats) room.connections.set(player.playerId, 1);
    room.command(made.seats[0].playerId, { type: "START" }, true);
    room.connections.clear();
    const before = JSON.parse(JSON.stringify(room.file.state));
    now += 11 * 60 * 1000;
    expect(() => store.create()).toThrow();
    expect(store.get(made.code)?.file.state).toEqual(before);
    const restored = new SkyRooms(dir, () => now, 1);
    expect(restored.get(made.code)?.file.state).toEqual(before);
    expect(restored.get(made.code)?.me(made.seats[0].token)?.id).toBe(made.seats[0].playerId);
    now += 24 * 60 * 60 * 1000;
    restored.prune();
    expect(restored.get(made.code)).toBeUndefined();
    expect(restored.create()).toBeTruthy();
  });
  it.each([[2, 0], [1, 1]])("%i 个真人加 %i 个电脑，从头打到底", { timeout: 30_000 }, (h, b) => { const f = offline(["甲", "乙"].slice(0, h), b); f.play(); const r = skyTeamParty(f.store).result!(f.room.code)!; expect(r.finished).toBe(true); expect(r.ranking).toHaveLength(2); expect(f.room.phase).toBe("over"); expect(f.room.file.tries["YUL-green"]).toBe(1); });
  it("快照和演出里看不到同伴的点数", () => {
    const f = offline(); const [a, b] = f.ids(); f.room.command(a, { type: "READY" }, true); f.room.command(b, { type: "READY" }, true); const p = f.room.file.players.find(x => x.id === a)!, s = f.room.snapshot(p, 0); expect(s.view!.hands[0].every(d => d.v > 0)).toBe(true); expect(s.view!.hands[1].map(d => d.v)).toEqual([0, 0, 0, 0]); for (const x of s.film!) for (const d of x.d.hands?.[1] ?? []) expect(d.v).toBe(0);
    expect(JSON.stringify(f.room.snapshot(undefined, 0).view!.hands).includes('"v":0')).toBe(true); expect(f.room.snapshot(undefined).view!.hands.flat().every(d => d.v === 0)).toBe(true);
  });
  it("掷骰前能说话，掷完就不能说", () => { const f = offline(), [a, b] = f.ids(); f.room.command(a, { type: "SAY", say: "stay" }, true); expect(f.room.snapshot().says).toEqual([{ seat: 0, k: "stay" }]); f.room.command(a, { type: "READY" }, true); f.room.command(b, { type: "READY" }, true); expect(() => f.room.command(a, { type: "SAY", say: "go1" }, true)).toThrow("掷骰以后就不能说了"); expect(() => f.room.command(a, { type: "EMOTE", emote: "漂亮" }, true)).toThrow(); });
  it("换座位：谁当机长由两个人定，能力只能选航线准许的", () => {
    const store = new SkyRooms(folder()), made = store.createParty(["甲", "乙"], 0, 0), room = store.get(made.code)!, [x, y] = made.seats.map(s => s.playerId); room.partyHostId = x; for (const q of [x, y]) room.connections.set(q, 1); expect(room.crew()).toEqual([x, y]); room.command(y, { type: "SETTINGS", settings: { pilot: y } }, true); expect(room.crew()).toEqual([y, x]);
    expect(() => room.command(y, { type: "SETTINGS", settings: { id: "PRG-green" } }, true)).toThrow(); room.command(x, { type: "SETTINGS", settings: { id: "PRG-green" } }, true); expect(room.file.settings.perks).toHaveLength(2); room.command(y, { type: "SETTINGS", settings: { perks: ["antic", "team"] } }, true); expect(room.file.settings.perks).toEqual(["antic", "team"]); expect(() => room.command(y, { type: "SETTINGS", settings: { perks: ["antic", "team", "sync"] } }, true)).toThrow();
    room.command(x, { type: "START" }, true); expect(room.file.state!.cfg).toMatchObject({ id: "PRG-green", perks: ["antic", "team"] });
  });
  it("掉线满时间才代打，回来就停", { timeout: 20_000 }, () => { const f = offline(["甲", "乙"], 0, { pace: "none" }), [a, b] = f.ids(); f.room.command(a, { type: "READY" }, true); f.room.command(b, { type: "READY" }, true); f.room.connections.delete(a); const n = f.state().hands[0].length; f.wait(SKY_OFFLINE_MS - 5000); expect(f.state().hands[0]).toHaveLength(n); f.wait(20_000); expect(f.state().hands[0].length).toBeLessThan(n); const m = f.state().hands[0].length; f.room.connections.set(a, 1); const w = waiting(f.state())[0]; if (w === 1) f.room.command(b, decide(viewFor(f.state(), 1), 1)!, true); f.wait(30_000); expect(f.state().hands[0]).toHaveLength(m); });
  it("限时航线：演出不算时间，到点没放的作废", { timeout: 20_000 }, () => { const f = offline(["甲", "乙"], 0, { id: "PBH-red" }), S = f.state(); expect(S.cfg.seconds).toBe(60); const [a, b] = f.ids(); f.room.command(a, { type: "READY" }, true); f.room.command(b, { type: "READY" }, true); const s = f.room.snapshot(); expect(s.rush!.total).toBe(60); f.wait(50_000); expect(f.state().result).toBeNull(); f.wait(30_000); expect(f.state().result).toMatchObject({ win: false, why: "empty" }); });
  it("重启接回原样；派对再来一局带着进度和选项", { timeout: 20_000 }, () => { const f = offline(["甲", "乙"], 0, { pace: "slow" }); f.play(); const again = new SkyRooms(f.dir, f.now); expect(again.get(f.room.code)!.file.state).toEqual(JSON.parse(JSON.stringify(f.state()))); const p = skyTeamParty(f.store), made = p.start([{ name: "甲" }, { name: "乙" }] as never, { addBots: 0, hostIndex: 0, settings: p.replaySettings!(f.room.code) } as never), r = f.store.get(made.code)!; expect(r.file.settings.pace).toBe("slow"); expect(r.file.tries["YUL-green"]).toBe(1); });
  it.each([0, 1])("派对候场：%i 号离开，剩下的人留着，保存失败能退回", index => {
    const f = offline(), party = skyTeamParty(f.store), made = f.store.createParty(["甲", "乙"], 0, 0), room = f.store.get(made.code)!, names = () => room.file.players.map(p => p.name), seat = { game: "sky", code: made.code, token: made.seats[index].token, playerId: made.seats[index].playerId };
    const back = party.prepareWaitingLeave!(seat)!; expect(names()).toEqual([["乙"], ["甲"]][index]); back.rollback(); expect(names()).toEqual(["甲", "乙"]);
    party.prepareWaitingLeave!(seat)!.commit(); expect(names()).toEqual([["乙"], ["甲"]][index]); expect(room.crew()).toHaveLength(1);
  });
  it("进度能存能读", () => { const f = offline(); f.room.file.cleared = ["YUL-green"]; f.play(); let kept: unknown = null; f.room.keep(p => { kept = p; return "code"; }); expect(kept).toMatchObject({ cleared: expect.arrayContaining(["YUL-green"]) }); const g = offline(["丙"], 1); g.room.file.state = null; g.room.loadProgress(JSON.parse(JSON.stringify(kept)), "code"); expect(g.room.file.cleared).toContain("YUL-green"); });
  it("真的连上：开房、入座、开局、放骰子", { timeout: 15_000 }, async () => {
    const http = createServer(), io = new Server(http); attachSky(io, folder()); await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); }); const port = (http.address() as { port: number }).port;
    const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; }, api = (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("sky:" + e, p);
    const a = await open(), b = await open(), { code } = await api(a, "create", {}), last: Record<string, SkySnapshot> = {}; a.on("sky:update", x => { last.a = x; }); b.on("sky:update", x => { last.b = x; });
    const seat = async (s: Socket, name: string) => { await api(s, "join", { code }); const { token } = await api(s, "claim", { code, name }); return (action: object) => api(s, "act", { code, token, version: last.a?.version, action }); }; const A = await seat(a, "甲"), B = await seat(b, "乙"); await new Promise(r => setTimeout(r, 120));
    expect((await B({ type: "START" })).ok).toBe(false); expect(await A({ type: "START" })).toEqual({ ok: true }); expect((await A({ type: "READY" })).ok).toBe(true); expect((await B({ type: "READY" })).ok).toBe(true); await new Promise(r => setTimeout(r, 120)); const v = last.a.view!, d = v.hands[0][0], o = options(v, 0, d.id).find(x => x.at === "axis0")!; expect((await A({ type: "PLACE", die: d.id, at: o.at, v: o.v })).ok).toBe(true); await new Promise(r => setTimeout(r, 120)); expect(last.b.view!.spots.axis0.v).toBe(d.v); expect(last.b.film!.some(x => x.e.t === "place")).toBe(true); expect((await A({ type: "PLACE", die: v.hands[0][1].id, at: "engine0" })).ok).toBe(false);
  });
});
