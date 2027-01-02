import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Server } from "socket.io";
import { io, type Socket } from "socket.io-client";
import { describe, expect, it } from "vitest";
import { attachUno, UNRoomStore } from "../src/un-rooms.ts";
import { attachCabo, CBRoomStore } from "../src/cb-rooms.ts";
import { attachSixNimmt, NMRoomStore } from "../src/nm-rooms.ts";
import { attachKariba, KBRoomStore } from "../src/kb-rooms.ts";
import { attachLiarsTavern, LTRoomStore } from "../src/lt-rooms.ts";
import { attachLaCuenta, LCRoomStore } from "../src/lc-rooms.ts";
import { registerPartyOwnership } from "../src/token-room-lifecycle.ts";

// Focused public protocol tests: fixture ends the current match explicitly so the
// test isolates rematch behavior; no claim that this simulates the game rules.
const games = [
  { id: "un", attach: attachUno, Store: UNRoomStore, n: 3, change: { type: "SET_RULES", rules: { mode: "flip" } }, field: "rules", expected: { mode: "flip" } },
  { id: "cb", attach: attachCabo, Store: CBRoomStore, n: 3, change: { type: "SET_RULES", rules: { penalty: 20 } }, field: "rules", expected: { penalty: 20 } },
  { id: "nm", attach: attachSixNimmt, Store: NMRoomStore, n: 4, change: { type: "SET_VARIANT", variant: "expert" }, field: "variant", expected: "expert" },
  { id: "kb", attach: attachKariba, Store: KBRoomStore, n: 4, change: { type: "SET_MODE", mode: "team" }, field: "mode", expected: "team" },
  { id: "lt", attach: attachLiarsTavern, Store: LTRoomStore, n: 4, change: { type: "SET_MODE", mode: "dice" }, field: "mode", expected: "dice" },
  { id: "lc", attach: attachLaCuenta, Store: LCRoomStore, n: 3, change: { type: "SET_RULES", rules: { blind: true } }, field: "rules", expected: { blind: true } },
] as const;
type Ack = { ok: boolean; code?: string; token?: string; error?: string; snapshot?: any };
const request = (s: Socket, name: string, data: object) => new Promise<Ack>((resolve, reject) => s.timeout(4000).emit(name, data, (error: Error | null, ack: Ack) => error ? reject(error) : resolve(ack)));
describe("设置较多的普通房：整场结束后回原房间", () => {
  for (const g of games) it(g.id + " preserves seats, permits host reconfiguration, rejects early/stale/party requests", async () => {
    const dir = mkdtempSync(join(tmpdir(), g.id + "-reopen-")), http = createServer(), server = new Server(http), store = g.attach(server, dir, { maxRooms: 50, idleMs: 60_000 });
    const sockets: Socket[] = [];
    try {
      await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
      const url = "http://127.0.0.1:" + (http.address() as AddressInfo).port;
      const open = async () => { const s = io(url, { forceNew: true, transports: ["websocket"] }); sockets.push(s); await new Promise<void>(resolve => s.once("connect", resolve)); return s; };
      const r = store.create(), code = r.code;
      const tok: string[] = [];
      for (let i = 0; i < g.n; i++) {
        const s = await open();
        const claim = await request(s, g.id + ":claim", { code, name: "玩家" + i });
        expect(claim.ok).toBe(true); tok.push(claim.token!);
      }
      const move = (i: number, action: object) => request(sockets[i], g.id + ":lobby", { code, token: tok[i], action });
      expect((await move(0, { type: "START" })).ok).toBe(true);
      const counter = g.id === "kb" ? "round" : "match";
      const match = (r.file as unknown as Record<string, number>)[counter];
      const reopen = { type: "REOPEN", [counter]: match };
      const people = structuredClone(r.file.players);
      expect((await move(0, reopen)).ok).toBe(false);
      expect(r.file.stage).toBe("game");
      r.state!.phase = "FINISHED";
      expect((await move(1, reopen)).ok).toBe(false);
      expect((await move(0, { ...reopen, [counter]: match - 1 })).ok).toBe(false);
      registerPartyOwnership(server, (game, roomCode) => game === g.id && roomCode === code);
      expect((await move(0, reopen)).ok).toBe(false);
      registerPartyOwnership(server, () => false);
      const updates = sockets.map(s => new Promise<any>(resolve => {
        const handler = (snap: any) => { if (snap.stage === "lobby") { s.off(g.id + ":update", handler); resolve(snap); } };
        s.on(g.id + ":update", handler);
      }));
      expect((await move(0, reopen)).ok).toBe(true);
      expect(r.state).toBeNull(); expect(r.file.stage).toBe("lobby"); expect(r.file.players).toEqual(people);
      const received = await Promise.all(updates);
      expect(received.map(s => s.code)).toEqual(Array(g.n).fill(code));
      expect(received.map(s => s.mySeat)).toEqual(people.map(p => p.playerId));
      expect((await move(0, reopen)).ok).toBe(false);
      expect((await move(1, g.change)).ok).toBe(false);
      expect((await move(0, g.change)).ok).toBe(true);
      const guest = sockets[1]; guest.disconnect();
      const fresh = await open();
      const joined = await request(fresh, g.id + ":join", { code, token: tok[1] });
      expect(joined.snapshot?.mySeat).toBe(people[1].playerId);
      expect(joined.snapshot?.stage).toBe("lobby");
      const restored = new g.Store(dir).rooms.get(code)!;
      expect(restored.state).toBeNull(); expect(restored.file.players).toEqual(people);
      const value = (restored.file as unknown as Record<string, unknown>)[g.field];
      if (typeof g.expected === "object") expect(value).toMatchObject(g.expected); else expect(value).toBe(g.expected);
      expect((await move(0, { type: "START" })).ok).toBe(true);
      expect(r.state).not.toBeNull();
      expect((r.file as unknown as Record<string, number>)[counter]).toBe(match + 1);
      expect(r.file.players).toEqual(people);
      expect((await move(0, reopen)).ok).toBe(false);
      const saved = JSON.parse(readFileSync(join(dir, code + ".json"), "utf8"));
      expect(saved.stage).toBe("game");
    } finally {
      for (const s of sockets) s.disconnect();
      await new Promise<void>(resolve => server.close(() => resolve()));
      rmSync(dir, { recursive: true, force: true });
    }
  }, 15000);
});
