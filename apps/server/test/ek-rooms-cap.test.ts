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

async function disconnectWhilePlaying(open: Awaited<ReturnType<typeof setup>>["open"]) {
  const { s, r } = await open("保座玩家");
  expect(r.ok).toBe(true);
  const act = (version: number, command: object) =>
    s.timeout(2000).emitWithAck("ek:act", { code: r.code, version, command });
  const added = await act(r.snapshot.version, { type: "ADD_BOT" });
  expect(added.ok).toBe(true);
  const started = await act(added.snapshot.version, {
    type: "START", options: { edition: "original", starter: 0 },
  });
  expect(started.snapshot.phase).toBe("playing");
  s.disconnect();
  await wait(100);
  return { code: r.code, token: r.token, cards: started.snapshot.privateZone.cards };
}

it("满房先腾空候场，保留刚断线的进行中牌桌及手牌", async () => {
  const { store, open } = await setup(2);
  const playing = await disconnectWhilePlaying(open);
  const waiting = await open("空候场");
  waiting.s.disconnect();
  await wait(100);
  const newcomer = await open("新房主");
  expect(newcomer.r.ok).toBe(true);
  expect(store.rooms.has(waiting.r.code)).toBe(false);
  const room = store.rooms.get(playing.code);
  expect(room?.phase).toBe("playing");
  expect(room?.view(playing.token).privateZone?.cards).toEqual(playing.cards);
  expect(store.rooms.size).toBe(2);
});

it("没有可腾的席位时，满房不删除暂离保座的对局", async () => {
  const { store, open } = await setup(1);
  const playing = await disconnectWhilePlaying(open);
  const newcomer = await open("新房主");
  expect(newcomer.r.ok).toBe(false);
  expect(newcomer.r.error).toBe("房间已满，请稍后再开");
  expect(store.rooms.get(playing.code)?.phase).toBe("playing");
});
