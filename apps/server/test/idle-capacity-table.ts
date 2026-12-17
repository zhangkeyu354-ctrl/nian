import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { afterEach, expect, vi } from "vitest";
import { attachParty, type PartyAdapter } from "../src/party.ts";

const close: (() => Promise<void>)[] = [];
afterEach(async () => { vi.useRealTimers(); for (const fn of close.splice(0)) await fn(); });
export const day = 24 * 3600_000;

export async function capacityTable<T>(setup: (io: Server, dir: string) => { adapter: PartyAdapter; store: T }) {
  const dir = mkdtempSync(join(tmpdir(), "idle-cap-")), games = join(dir, "game");
  // 模拟跨日空置时，测试客户端本身不应先因跳过心跳而离线。
  const http = createServer(), io = new Server(http, { pingInterval: 2 * day }), clients: Socket[] = [];
  close.push(async () => {
    clients.forEach(s => s.disconnect());
    await io.close();
    rmSync(dir, { recursive: true, force: true });
  });
  // 只推进 Date 和指定定时任务；Socket.IO 的应答超时仍按真实时间。
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  const { adapter, store } = setup(io, games), game = adapter.game;
  attachParty(io, join(dir, "party"), [adapter]);
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const port = (http.address() as { port: number }).port;
  const open = async () => {
    const socket = connect("http://127.0.0.1:" + port, { transports: ["websocket"], reconnection: false });
    clients.push(socket);
    await new Promise<void>((resolve, reject) => { socket.once("connect", resolve); socket.once("connect_error", reject); });
    return (event: string, data: object = {}) => socket.timeout(4000).emitWithAck(event, data);
  };
  const emit = await open();
  const party = await emit("party:create", { name: "房主" });
  const owner = { code: party.code, token: party.token };
  expect((await emit("party:start", { ...owner, game })).ok).toBe(true);
  const child = (await emit("party:sync", owner)).enter.code as string;
  const make = async () => emit(game + ":create", { capacity: 4 });
  const watch = await open();
  const room = await make();
  const active = (room.code ?? room.data?.code) as string;
  expect((await watch(game + ":join", { code: active })).ok).toBe(true);
  return {
    store, make, active, child,
    disk: (code: string) => existsSync(join(games, code + ".json")),
    advance: (ms: number) => vi.setSystemTime(Date.now() + ms),
    back: () => emit("party:back", owner),
  };
}
