import { afterEach, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as clientIo, type Socket } from "socket.io-client";
import { attachPresages } from "../src/ps-rooms.ts";

const closers: Array<() => Promise<void>> = [];
afterEach(async () => { for (const close of closers.splice(0)) await close(); });

it("returns only the current version to an attached game client", async () => {
  const dir = mkdtempSync(join(tmpdir(), "room-version-"));
  const http = createServer();
  const io = new Server(http);
  const rooms = attachPresages(io, dir, { maxRooms: 4, idleMs: 60_000 });
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const port = (http.address() as { port: number }).port;
  const clients: Socket[] = [];
  const connect = async () => {
    const socket = clientIo(`http://127.0.0.1:${port}`, { transports: ["websocket"] });
    clients.push(socket);
    await new Promise<void>(resolve => socket.once("connect", resolve));
    return socket;
  };
  closers.push(async () => { clients.forEach(s => s.disconnect()); rooms.close(); await new Promise<void>(resolve => io.close(() => resolve())); rmSync(dir, { recursive: true, force: true }); });
  const host = await connect();
  const stranger = await connect();
  const create = await host.timeout(2000).emitWithAck("ps:create", {});
  const code = create.code as string;
  expect((await stranger.timeout(2000).emitWithAck("room:version:ps", { code })).ok).toBe(false);
  await host.timeout(2000).emitWithAck("ps:join", { code });
  const first = await host.timeout(2000).emitWithAck("room:version:ps", { code });
  expect(first).toEqual({ ok: true, version: 0 });
  await host.timeout(2000).emitWithAck("ps:claim", { code, name: "房主" });
  const second = await host.timeout(2000).emitWithAck("room:version:ps", { code });
  expect(second).toEqual({ ok: true, version: 1 });
});
