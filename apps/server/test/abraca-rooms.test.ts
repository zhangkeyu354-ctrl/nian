import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { what, type WhatState } from "../../../packages/abraca/src/what.ts";
import { who } from "../../../packages/abraca/src/who.ts";
import { AbracaRooms, attachAbraca, HOST_MS, OFFLINE_MS, REVIEW_MS, SHOW_MS } from "../src/abraca-rooms.ts";
import { abracaWhatParty, abracaWhoParty } from "../src/party-adapters/abraca.ts";
import { registerPartyOwnership } from "../src/token-room-lifecycle.ts";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => { while (cleanup.length) await cleanup.pop()!(); });
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "abraca-")); cleanup.push(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** 不经网络、手动拨钟的房间 */
function table(rules: typeof what | typeof who, names: string[], bots = 0, settings: object = {}, party = false) {
  let now = 1_000_000; const dir = folder(), store = new AbracaRooms(rules, dir, () => now), made = store.createParty(names, 0, bots, settings), room = store.get(made.code)!;
  if (party) room.partyHostId = made.seats[0]!.playerId; for (const s of made.seats) room.connections.set(s.playerId, 1);
  const ids = room.file.players.map(p => p.id); room.command(ids[0]!, { type: "START" }, party);
  return { dir, store, room, ids, state: () => room.file.state as WhatState, wait: (ms: number) => { now += ms; } };
}
async function network() {
  const http = createServer(), io = new Server(http), store = attachAbraca(io, what, folder());
  await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); cleanup.push(async () => { await io.close(); });
  const port = (http.address() as { port: number }).port;
  const open = async () => { const s = client("http://127.0.0.1:" + port, { forceNew: true, transports: ["websocket"] }); cleanup.push(() => { s.disconnect(); }); await new Promise<void>((res, rej) => { s.once("connect", res); s.once("connect_error", rej); }); return s; };
  return { store, io, open, api: (s: Socket, e: string, p: object) => s.timeout(2500).emitWithAck("ab:" + e, p) };
}

describe("出包魔法师房间", () => {
  it("真实连接：入座、重名、开局；本人和旁观都拿不到自己的石头，别人的看得到；冒用、过期、没轮到都被拒", async () => {
    const f = await network(), a = await f.open(), b = await f.open(), c = await f.open(), { code } = await f.api(a, "create", {});
    const A = await f.api(a, "claim", { code, name: "小红" }), room = f.store.get(code)!; await f.api(b, "join", { code });
    const B = await f.api(b, "claim", { code, name: "小蓝" }), act = (s: Socket, token: string, action: object, version = room.file.version) => f.api(s, "act", { code, token, version, action });
    expect((await act(b, B.token, { type: "START" })).ok).toBe(false); expect((await act(a, A.token, { type: "SETTINGS", settings: { clock: 7 } })).ok).toBe(false); expect((await act(a, A.token, { type: "START" })).ok).toBe(true);
    const mine = (await f.api(a, "join", { code, token: A.token })).snapshot, seen = (await f.api(c, "join", { code })).snapshot, s = room.file.state as WhatState;
    expect(mine.view.seats[0].stones.map((x: { n: number | null }) => x.n)).toEqual([null, null, null, null, null]); expect(mine.view.seats[1].stones.map((x: { n: number }) => x.n)).toEqual(s.seats[1]!.stones.map(x => x.n));
    expect(seen.view.seats.every((p: { stones: { n: number | null }[] }) => p.stones.every(x => x.n === null))).toBe(true); expect(JSON.stringify(mine)).not.toContain(A.token);
    const [on, off] = s.turn ? [[b, B], [a, A]] as const : [[a, A], [b, B]] as const;
    expect((await act(off[0], off[1].token, { type: "CAST", n: 8 })).error).toContain("还没轮到"); expect((await act(off[0], on[1].token, { type: "CAST", n: 8 })).ok).toBe(false);
    expect((await act(on[0], on[1].token, { type: "CAST", n: 8 }, room.file.version - 1)).error).toContain("已更新"); expect((await act(on[0], on[1].token, { type: "CAST", n: 8 })).ok).toBe(true);
    expect((await f.api(c, "claim", { code, name: "迟到" })).ok).toBe(false);
  });
  it("到时间没念就替他念一个；念对过就替他收手；不限时就一直等", () => {
    const t = table(what, ["甲", "乙"], 0, { clock: 30 }), s = t.state(); t.room.tick(); const seat = s.turn; expect(t.room.snapshot().wait).toMatchObject({ kind: "turn", seat });
    t.wait(20_000); expect(t.room.tick()).toBe(false); t.wait(20_000); expect(t.room.tick()).toBe(true); expect(t.state().log.length).toBeGreaterThan(0);
    const now = t.state(); now.log = []; now.turn = 0; now.chain = 5; t.room.file.version++; t.room.tick(); t.wait(40_000); t.room.tick(); expect(t.state().log.at(-1)).toMatchObject({ t: "end", why: "stop" });
    const free = table(what, ["甲", "乙"], 0, { clock: 0 }); free.room.tick(); free.wait(9e6); expect(free.room.tick()).toBe(false); expect(free.room.snapshot().wait).toBeNull();
  });
  it("掉线 40 秒后替他走一步，回来就不替；真人都不在就停着", () => {
    const t = table(what, ["甲", "乙"], 0, { clock: 0 }), seat = t.state().turn; t.room.connections.delete(t.ids[seat]!); t.room.tick(); expect(t.room.snapshot().wait).toMatchObject({ kind: "offline", seat });
    t.wait(OFFLINE_MS - 1000); expect(t.room.tick()).toBe(false); t.wait(2000); expect(t.room.tick()).toBe(true);
    t.room.connections.clear(); t.wait(9e6); expect(t.room.tick()).toBe(false); expect(t.room.snapshot().wait).toBeNull();
  });
  it("普通房房主掉线太久，换在线的人当；派对房不动", () => {
    const t = table(what, ["甲", "乙"], 0, { clock: 0 }); t.room.connections.delete(t.ids[0]!); t.room.tick(); t.wait(HOST_MS + 1); expect(t.room.tick()).toBe(true); expect(t.room.file.hostId).toBe(t.ids[1]);
    const p = table(what, ["甲", "乙"], 0, { clock: 0 }, true); p.room.connections.delete(p.ids[0]!); p.room.tick(); p.wait(HOST_MS + 1); p.room.tick(); expect(p.room.file.hostId).toBe(p.ids[0]);
  });
  it.each([[what, 4], [who, 5]] as const)("%#：一个真人加电脑，结算页超时自动继续，打到总结算；派对房等演出放完才出结果", (rules, bots) => {
    const t = table(rules, ["甲"], bots, { clock: 30 }, true), party = (rules === what ? abracaWhatParty : abracaWhoParty)(t.store); let reviews = 0, last = 0, n = 0;
    while (t.room.phase !== "over") { expect(++n).toBeLessThan(20_000); if (t.room.phase === "review" && t.state().round !== last) { last = t.state().round; reviews++; } t.wait(t.room.phase === "review" ? REVIEW_MS / 3 : 5000); t.room.tick(); }
    expect(reviews).toBeGreaterThan(0); expect(party.result(t.room.code)).toBeNull(); t.wait(SHOW_MS); const end = party.result(t.room.code)!; expect(end.ranking).toHaveLength(bots + 1); expect(Math.max(...end.points!)).toBe(bots + 1);
    expect(new AbracaRooms(rules, t.dir, () => 1_000_000).get(t.room.code)!.phase).toBe("over"); expect(() => t.room.command(t.ids[0]!, { type: "RESTART" }, true)).toThrow("回到房间");
  }, 60_000);
  it("电脑可加可减，满员、人不够都拦住", () => {
    const store = new AbracaRooms(who, folder()), room = store.create(), me = room.claim("甲"); room.connections.set(me.playerId, 1); const go = (a: object) => room.command(me.playerId, a as never, false);
    expect(() => go({ type: "START" })).toThrow("至少 3 人"); for (let i = 0; i < 5; i++) go({ type: "ADD_BOT" }); expect(() => go({ type: "ADD_BOT" })).toThrow("满"); expect(new Set(room.file.players.map(p => p.name)).size).toBe(6);
    go({ type: "REMOVE_BOT", target: room.file.players[1]!.id }); go({ type: "START" }); expect(room.phase).toBe("play"); expect(() => go({ type: "ADD_BOT" })).toThrow();
  });
  it("派对房：先入座再补位，设置能沿用到下一局，普通入口抢不了座", async () => {
    const f = await network(), party = abracaWhatParty(f.store), made = party.start([{ name: "甲" }], { addBots: 0, short: true, settings: { easy: true, clock: 90 } });
    registerPartyOwnership(f.io, (game, code) => game === "ab" && code === made.code); expect((await f.api(await f.open(), "claim", { code: made.code, name: "路人" })).ok).toBe(false);
    for (const n of ["乙", "乙", "丁", "戊"]) expect(party.join!(made.code, n)).toBeTruthy(); expect(party.join!(made.code, "己")).toBeNull();
    expect(party.replaySettings!(made.code)).toMatchObject({ easy: true, last: false, clock: 90 }); expect(() => party.start([{ name: "甲" }], { addBots: 5 })).toThrow("2–5");
  });
});
