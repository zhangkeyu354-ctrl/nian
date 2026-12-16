import { afterEach, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as clientIo, type Socket } from "socket.io-client";
import { attachLoveLetter } from "../src/ll-rooms.ts";

const closers: Array<() => Promise<void>> = [];
afterEach(async () => { for (const close of closers.splice(0)) await close(); });
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

async function setup(hostGraceMs: number) {
  const dir = mkdtempSync(join(tmpdir(), "ll-handover-"));
  const http = createServer();
  const io = new Server(http);
  attachLoveLetter(io, dir, { maxRooms: 4, idleMs: 60_000, hostGraceMs });
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const port = (http.address() as { port: number }).port;
  const clients: Socket[] = [];
  const connect = async () => {
    const socket = clientIo(`http://127.0.0.1:${port}`, { transports: ["websocket"] });
    clients.push(socket);
    await new Promise<void>(resolve => socket.once("connect", resolve));
    return socket;
  };
  closers.push(async () => {
    clients.forEach(s => s.disconnect());
    await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  });
  return connect;
}

async function seated(connect: () => Promise<Socket>, names: string[]) {
  const sockets: Socket[] = [], tokens: string[] = [];
  const first = await connect();
  const { code } = await first.timeout(2000).emitWithAck("ll:create", {});
  for (const [i, name] of names.entries()) {
    const s = i === 0 ? first : await connect();
    await s.timeout(2000).emitWithAck("ll:join", { code });
    const r = await s.timeout(2000).emitWithAck("ll:claim", { code, name });
    expect(r.ok).toBe(true);
    sockets.push(s); tokens.push(r.token);
  }
  return { code: code as string, sockets, tokens };
}

it("普通房房主掉线超过宽限期后，房主自动交给在线玩家，并能继续开下一轮", async () => {
  const connect = await setup(300);
  const { code, sockets: [host, guest], tokens: [, gToken] } = await seated(connect, ["房主", "玩家"]);
  const join = await guest.timeout(2000).emitWithAck("ll:join", { code, token: gToken });
  expect(join.snapshot.host).toBe(0);
  const start = await host.timeout(2000).emitWithAck("ll:join", { code });
  const version = start.snapshot.version;
  host.disconnect();
  await wait(150);
  const early = await guest.timeout(2000).emitWithAck("ll:join", { code, token: gToken });
  expect(early.snapshot.host).toBe(0);
  expect(early.snapshot.players[0].online).toBe(false);
  await wait(900);
  const later = await guest.timeout(2000).emitWithAck("ll:join", { code, token: gToken });
  expect(later.snapshot.host).toBe(1);
  expect(later.snapshot.version).toBeGreaterThan(version);
  const act = await guest.timeout(2000).emitWithAck("ll:act", { code, token: gToken, version: later.snapshot.version, action: { type: "EDITION", edition: "classic" } });
  expect(act.ok).toBe(true);
  expect(act.snapshot.edition).toBe("classic");
});

it("房主在宽限期内回来，房主不变", async () => {
  const connect = await setup(1500);
  const { code, sockets: [host], tokens: [hToken, gToken] } = await seated(connect, ["房主", "玩家"]);
  host.disconnect();
  await wait(300);
  const back = await connect();
  const r = await back.timeout(2000).emitWithAck("ll:join", { code, token: hToken });
  expect(r.ok).toBe(true);
  await wait(1800);
  const g = await connect();
  const view = await g.timeout(2000).emitWithAck("ll:join", { code, token: gToken });
  expect(view.snapshot.host).toBe(0);
});
