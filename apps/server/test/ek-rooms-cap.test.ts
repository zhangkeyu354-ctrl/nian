import { afterEach, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as clientIo, type Socket } from "socket.io-client";
import { attachEkPreview } from "../src/ek-rooms.ts";

const closers: Array<() => Promise<void>> = [];
afterEach(async () => { for (const close of closers.splice(0)) await close(); });
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

async function setup(maxRooms: number) {
  const dir = mkdtempSync(join(tmpdir(), "ek-cap-"));
  const http = createServer();
  const io = new Server(http);
  const store = attachEkPreview(io, dir, { maxRooms, idleMs: 24 * 3600_000, parentFor: () => undefined });
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const port = (http.address() as { port: number }).port;
  const clients: Socket[] = [];
  closers.push(async () => {
    clients.forEach(s => s.disconnect());
    await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  });
  const open = async (name: string) => {
    const s = clientIo(`http://127.0.0.1:${port}`, { transports: ["websocket"] });
    clients.push(s);
    await new Promise<void>(resolve => s.once("connect", resolve));
    const r = await s.timeout(2000).emitWithAck("ek:create", { name, requestId: randomBytes(24).toString("hex") });
    return { s, r };
  };
  return { store, open };
}

it("房间满了时，回收没人在线的废弃房，新房照样能开", async () => {
  const { store, open } = await setup(3);
  const first = await open("甲");
  expect(first.r.ok).toBe(true);
  await wait(20);
  await open("乙"); await open("丙");
  expect(store.rooms.size).toBe(3);
  first.s.disconnect();
  await wait(200);
  const fourth = await open("丁");
  expect(fourth.r.ok).toBe(true);
  expect(store.rooms.size).toBe(3);
  expect(store.rooms.has(first.r.code)).toBe(false);
});

it("满员且每个房都有人在线时，提示房间已满而不是报错", async () => {
  const { open } = await setup(2);
  await open("甲"); await open("乙");
  const third = await open("丙");
  expect(third.r.ok).toBe(false);
  expect(third.r.error).toBe("房间已满，请稍后再开");
});
