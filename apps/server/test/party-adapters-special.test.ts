import { expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as clientIo } from "socket.io-client";
import { attachDyingMessage } from "../src/dm-rooms.ts";
import { attachBlackA510K } from "../src/ba-rooms.ts";
import { attachCrimeScene } from "../src/cs-sockets.ts";
import { attachDrawingParty } from "../src/drawing-rooms.ts";
import { attachXiabaiwang } from "../src/xb-rooms.ts";
import { attachDecrypto } from "../src/dc-rooms.ts";
import { dyingMessageParty } from "../src/party-adapters/dm.ts";
import { blackAParty } from "../src/party-adapters/ba.ts";
import { crimeSceneParty } from "../src/party-adapters/cs.ts";
import { drawingParty } from "../src/party-adapters/drawing.ts";
import { xiabaiwangParty } from "../src/party-adapters/xb.ts";
import { decryptoParty } from "../src/party-adapters/dc.ts";
import { dbdParty } from "../src/party-adapters/dbd.ts";
import { RoomStore } from "../src/rooms.ts";

const OPTIONS = { maxRooms: 10, idleMs: 60_000 };
const cases = [
  { game: "dm", setup: (io: Server, dir: string) => { const s = attachDyingMessage(io, dir, OPTIONS); return { adapter: dyingMessageParty(s.rooms, dir), close: () => {} }; }, seat: (s: any, i: number, p: any) => expect(s.mySeat).toBe(p.playerId) },
  { game: "ba", setup: (io: Server, dir: string) => { const s = attachBlackA510K(io, dir, OPTIONS); return { adapter: blackAParty(s.rooms, dir), close: s.close }; }, seat: (s: any, i: number) => expect(s.self).toBe(i) },
  { game: "cs", setup: (io: Server, dir: string) => { const s = attachCrimeScene(io, dir, OPTIONS); return { adapter: crimeSceneParty(s), close: () => {} }; }, seat: (s: any, i: number) => expect(s.mySeat).toBe(i) },
  { game: "tp", setup: (io: Server, dir: string) => { const s = attachDrawingParty(io, dir); return { adapter: drawingParty("tp", s.rooms, dir), close: () => {} }; }, seat: (s: any, i: number, p: any) => expect(s.me).toBe(p.playerId) },
  { game: "fa", setup: (io: Server, dir: string) => { const s = attachDrawingParty(io, dir); return { adapter: drawingParty("fa", s.rooms, dir), close: () => {} }; }, seat: (s: any, i: number, p: any) => expect(s.me).toBe(p.playerId) },
  { game: "xb", setup: (io: Server, dir: string) => { const s = attachXiabaiwang(io, dir, OPTIONS); return { adapter: xiabaiwangParty(s.rooms, dir), close: s.close }; }, seat: (s: any, i: number, p: any) => expect(s.me).toBe(p.playerId) },
  { game: "dc", setup: (io: Server, dir: string) => { const s = attachDecrypto(io, dir, OPTIONS); return { adapter: decryptoParty(s.rooms, dir), close: s.close }; }, seat: (s: any, i: number) => expect(s.mySeat).toBe(i) },
] as const;
for (const test of cases) it(`${test.game}: party credentials reconnect to the original game`, async () => {
  const dir = mkdtempSync(join(tmpdir(), `party-${test.game}-`)); const http = createServer(); const io = new Server(http);
  const setup = test.setup(io, dir);
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const clients: ReturnType<typeof clientIo>[] = [];
  try {
    const started = setup.adapter.start(Array.from({ length: 4 }, (_, i) => ({ name: `玩家${i}` })), { addBots: 0 });
    for (let i = 0; i < 4; i++) {
      const socket = clientIo(`http://127.0.0.1:${(http.address() as { port: number }).port}`, { transports: ["websocket"] }); clients.push(socket);
      await new Promise<void>(resolve => socket.once("connect", resolve));
      const event = test.game === "tp" || test.game === "fa" ? "dp:join" : `${test.game}:join`;
      const reply = await socket.timeout(3000).emitWithAck(event, { code: started.code, token: started.seats[i].token }) as any;
      expect(reply.ok).toBe(true);
      test.seat(reply.snapshot, i, started.seats[i]);
    }
  } finally {
    clients.forEach(c => c.disconnect()); setup.close();
    await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  }
});

it("dbd: party seats everyone and preserves side selection in the original lobby", () => {
  const dir = mkdtempSync(join(tmpdir(), "party-dbd-"));
  try {
    const store = new RoomStore(dir), adapter = dbdParty(store, dir);
    const started = adapter.start(Array.from({ length: 4 }, (_, i) => ({ name: `玩家${i}` })), { addBots: 0 });
    const room = store.rooms.get(started.code)!;
    expect(room.file.stage).toBe("lobby");
    started.seats.forEach((seat, i) => expect(room.snapshot(room.idByToken(seat.token)).mySeat).toBe(seat.playerId));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it("dbd: one party member can enter the original practice setup", () => {
  const dir = mkdtempSync(join(tmpdir(), "party-dbd-practice-"));
  try {
    const store = new RoomStore(dir), adapter = dbdParty(store, dir);
    const started = adapter.start([{ name: "单人" }], { addBots: 4 });
    const room = store.rooms.get(started.code)!;
    expect(room.file.stage).toBe("lobby");
    expect(room.snapshot(room.idByToken(started.seats[0].token)).mySeat).toBe(started.seats[0].playerId);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
