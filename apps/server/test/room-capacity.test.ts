import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { attachSplendor } from "../src/gm-rooms.ts";
import { attachSplendorDuel } from "../src/sd-rooms.ts";
import { attachUno } from "../src/un-rooms.ts";
import { unoParty } from "../src/party-adapters/un.ts";
import { attachParty } from "../src/party.ts";
import { splendorParty } from "../src/party-adapters/gm.ts";
import { splendorDuelParty } from "../src/party-adapters/sd.ts";

const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => { for (const clean of cleanups.splice(0).reverse()) await clean(); });
const minutes = (n: number) => n * 60_000;
const cases = [
  { game: "gm", attach: (io: Server, dir: string, maxRooms: number) => {
    const store = attachSplendor(io, dir, { maxRooms, idleMs: minutes(1440) });
    return { store, adapter: splendorParty(store) };
  }},
  { game: "sd", attach: (io: Server, dir: string, maxRooms: number) => {
    const store = attachSplendorDuel(io, dir, { maxRooms, idleMs: minutes(1440) });
    return { store, adapter: splendorDuelParty(store) };
  }},
  { game: "un", attach: (io: Server, dir: string, maxRooms: number) => {
    const store = attachUno(io, dir, { maxRooms, idleMs: minutes(1440) });
    return { store, adapter: unoParty(store) };
  }},
] as const;

describe.each(cases)("$game 房间容量", ({ game, attach }) => {
  async function fixture(maxRooms: number) {
    const dir = mkdtempSync(join(tmpdir(), "splendor-cap-"));
    cleanups.push(() => rmSync(dir, { force: true, recursive: true }));
    const http = createServer(), io = new Server(http), gameDir = join(dir, "game");
    const { store, adapter } = attach(io, gameDir, maxRooms);
    attachParty(io, join(dir, "party"), [adapter]);
    cleanups.push(async () => { await io.close(); });
    await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
    const port = (http.address() as { port: number }).port;
    const open = async () => {
      const s = connect(`http://127.0.0.1:${port}`, { transports: ["websocket"], reconnection: false });
      cleanups.push(() => { s.disconnect(); });
      await new Promise<void>((resolve, reject) => { s.once("connect", resolve); s.once("connect_error", reject); });
      return s;
    };
    const emit = (s: Socket, event: string, payload: object = {}) => s.timeout(2500).emitWithAck(event, payload);
    const party = async (s: Socket) => emit(s, "party:create", { name: "派对房主" });
    const startParty = (s: Socket, room: { code: string; token: string }) => emit(s, "party:start", { code: room.code, token: room.token, game });
    const age = (code: string, n: number) => store.touched.set(code, Date.now() - minutes(n));
    return { store, gameDir, open, emit, party, startParty, age };
  }

  it("200 间满后仅回收一间最旧的无连接房，保留在线房、派对子桌和新房", async () => {
    const f = await fixture(200), a = await f.open(), p = await f.open();
    const active = await f.emit(a, game + ":create");
    expect((await f.emit(a, game + ":claim", { code: active.code, name: "在线玩家" })).ok).toBe(true);
    const party = await f.party(p);
    const entering = new Promise<{ code: string; token: string }>(resolve => p.once("party:enter", resolve));
    expect((await f.startParty(p, party)).ok).toBe(true);
    const child = await entering;
    const stale = f.store.create(), alsoStale = f.store.create();
    while (f.store.rooms.size < 200) f.store.create();
    expect(await f.emit(p, game + ":create")).toMatchObject({ ok: false, code: "TOO_MANY_ROOMS" });

    f.age(active.code, 90);
    f.age(child.code, 80);
    f.age(stale.code, 40);
    f.age(alsoStale.code, 20);
    const fresh = await f.emit(p, game + ":create");
    expect(fresh.ok).toBe(true);
    expect(f.store.rooms.size).toBe(200);
    expect(f.store.rooms.has(stale.code)).toBe(false);
    expect(existsSync(join(f.gameDir, stale.code + ".json"))).toBe(false);
    expect(f.store.rooms.has(alsoStale.code)).toBe(true);
    expect(f.store.rooms.has(active.code)).toBe(true);
    expect((await f.emit(await f.open(), game + ":join", child)).ok).toBe(true);
  });

  it("派对开子桌也遵守同一上限；满房不破坏派对状态，出现废弃房后可重试", async () => {
    const f = await fixture(1), p = await f.open(), party = await f.party(p);
    const old = f.store.create();
    expect(await f.startParty(p, party)).toMatchObject({ ok: false, error: "服务器上的房间太多了，请稍后再试。" });
    expect(f.store.rooms.size).toBe(1);
    f.age(old.code, 11);
    expect((await f.startParty(p, party)).ok).toBe(true);
    expect(f.store.rooms.size).toBe(1);
    expect(f.store.rooms.has(old.code)).toBe(false);
  });
});
