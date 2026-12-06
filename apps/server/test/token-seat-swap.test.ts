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

function nextEvent<T = Record<string, unknown>>(socket: Socket, event: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(event, on); reject(Error(`Timed out waiting for ${event}`)); }, 3000);
    const on = (v: T) => { clearTimeout(timer); resolve(v); };
    socket.once(event, on);
  });
}

it("supports consented swap, rejection feedback, bot direct swap, and blocks swap after start", async () => {
  const dir = mkdtempSync(join(tmpdir(), "token-swap-"));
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
  closers.push(async () => {
    clients.forEach(s => s.disconnect());
    rooms.close();
    await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  });

  const host = await connect();
  const guest = await connect();
  const created = await host.timeout(2000).emitWithAck("ps:create", {});
  const code = created.code as string;
  await host.timeout(2000).emitWithAck("ps:join", { code });
  const hClaim = await host.timeout(2000).emitWithAck("ps:claim", { code, name: "房主" });
  const hId = hClaim.snapshot.mySeat as string;
  await guest.timeout(2000).emitWithAck("ps:join", { code });
  const gClaim = await guest.timeout(2000).emitWithAck("ps:claim", { code, name: "玩家" });
  const gId = gClaim.snapshot.mySeat as string;

  // 1. Rejection preserves order and notifies requester
  const offer1 = nextEvent<{ id: string; fromName: string }>(guest, "seat:swap-offer");
  const result1 = nextEvent<{ ok: boolean; error?: string }>(host, "seat:swap-result");
  const req1 = await host.timeout(2000).emitWithAck("seat:swap-request:ps", { code, targetId: gId });
  expect(req1.ok).toBe(true);
  expect(req1.pending).toBe(true);
  const o1 = await offer1;
  expect(o1.fromName).toBe("房主");
  await guest.timeout(2000).emitWithAck("seat:swap-decide:ps", { code, id: o1.id, allow: false });
  const r1 = await result1;
  expect(r1.ok).toBe(false);
  expect(r1.error).toContain("拒绝");

  // 2. Consent swaps seat indices
  const offer2 = nextEvent<{ id: string }>(guest, "seat:swap-offer");
  const result2 = nextEvent<{ ok: boolean }>(host, "seat:swap-result");
  await host.timeout(2000).emitWithAck("seat:swap-request:ps", { code, targetId: gId });
  const o2 = await offer2;
  await guest.timeout(2000).emitWithAck("seat:swap-decide:ps", { code, id: o2.id, allow: true });
  expect((await result2).ok).toBe(true);

  const afterSwap = await host.timeout(2000).emitWithAck("ps:join", { code, token: hClaim.token });
  expect(afterSwap.snapshot.players[0].id).toBe(gId);
  expect(afterSwap.snapshot.players[1].id).toBe(hId);

  // 3. Add bots (seat 0 is now guest) and verify bot direct swap
  const snap0 = afterSwap.snapshot;
  await guest.timeout(2000).emitWithAck("ps:action", { code, token: gClaim.token, seq: 1, version: snap0.version, action: { type: "ADD_BOT" } });
  const snap1 = (await guest.timeout(2000).emitWithAck("ps:join", { code, token: gClaim.token })).snapshot;
  const botId = snap1.players.find((p: { bot?: boolean }) => p.bot).id as string;
  const botSwap = await host.timeout(2000).emitWithAck("seat:swap-request:ps", { code, targetId: botId });
  expect(botSwap.ok).toBe(true);
  expect(botSwap.swapped).toBe(true);

  // 4. Start game and verify swap is rejected during active match
  let v = (await guest.timeout(2000).emitWithAck("ps:join", { code, token: gClaim.token })).snapshot.version;
  await guest.timeout(2000).emitWithAck("ps:action", { code, token: gClaim.token, seq: 2, version: v, action: { type: "ADD_BOT" } });
  v = (await guest.timeout(2000).emitWithAck("ps:join", { code, token: gClaim.token })).snapshot.version;
  await guest.timeout(2000).emitWithAck("ps:action", { code, token: gClaim.token, seq: 3, version: v, action: { type: "READY" } });
  v = (await host.timeout(2000).emitWithAck("ps:join", { code, token: hClaim.token })).snapshot.version;
  await host.timeout(2000).emitWithAck("ps:action", { code, token: hClaim.token, seq: 1, version: v, action: { type: "READY" } });
  v = (await guest.timeout(2000).emitWithAck("ps:join", { code, token: gClaim.token })).snapshot.version;
  await guest.timeout(2000).emitWithAck("ps:action", { code, token: gClaim.token, seq: 4, version: v, action: { type: "START" } });
  const blocked = await host.timeout(2000).emitWithAck("seat:swap-request:ps", { code, targetId: gId });
  expect(blocked.ok).toBe(false);
  expect(blocked.error).toContain("对局已开始");
});
