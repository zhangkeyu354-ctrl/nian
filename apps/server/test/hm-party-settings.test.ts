import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as clientIo, type Socket } from "socket.io-client";
import { expect, it } from "vitest";
import { attachParty } from "../src/party.ts";
import { attachHarmonies } from "../src/hm-rooms.ts";
import { harmoniesParty } from "../src/party-adapters/hm.ts";
import { hmBotStep } from "../../../packages/shared/src/hm/bot.ts";
import type { HmConfig } from "../../../packages/shared/src/hm/engine.ts";

const defaults = { side: "A", spirits: false, pulse: false, trex: false, sanctuaries: false, sprites: false } as const;
const trials = [
  { mode: "text", settings: { ...defaults, side: "C", spirits: true, pulse: true, sanctuaries: true } },
  { mode: "voice", settings: { ...defaults, side: "D", trex: true, sprites: true } },
] as const;
const emit = (socket: Socket, event: string, data: unknown) =>
  socket.timeout(2000).emitWithAck(event, data) as Promise<any>;

it.each(trials)("$mode 房设置透传至两端，回座及同班重开沿用，旧入口不传设置时默认 A", async ({ mode, settings }) => {
  const dir = mkdtempSync(join(tmpdir(), "hm-party-settings-"));
  const http = createServer(), io = new Server(http);
  const { rooms, close } = attachHarmonies(io, join(dir, "hm"), { maxRooms: 16, idleMs: 60000 });
  attachParty(io, join(dir, "party"), [harmoniesParty(rooms, join(dir, "hm"))]);
  const clients: Socket[] = [];
  try {
    await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
    const port = (http.address() as { port: number }).port;
    const make = async () => {
      const s = clientIo(`http://127.0.0.1:${port}`, { transports: ["websocket"] });
      clients.push(s);
      await new Promise<void>((resolve, reject) => {
        s.once("connect", resolve);
        s.once("connect_error", reject);
      });
      return s;
    };
    const host = await make(), guest = await make();
    const a = await emit(host, "party:create", { name: "测试房主", mode });
    const b = await emit(guest, "party:join", { code: a.code, name: "测试朋友" });
    const aa = { code: a.code, token: a.token }, bb = { code: a.code, token: b.token };
    expect(a.snapshot.mode).toBe(mode);
    expect(b.snapshot.mode).toBe(mode);
    expect((await emit(guest, "party:start", { ...bb, game: "hm", settings })).ok).toBe(false);
    expect((await emit(host, "party:start", { ...aa, game: "hm", settings })).ok).toBe(true);
    const syncChild = async (who: Socket, identity: typeof aa, expected: HmConfig) => {
      const synced = await emit(who, "party:sync", identity);
      expect(synced.snapshot.mode).toBe(mode);
      const child = await emit(who, "hm:join", { code: synced.enter.code, token: synced.enter.token });
      expect(child.snapshot).toMatchObject({ ...expected, mySeat: synced.enter.playerId });
      return { enter: synced.enter, snapshot: child.snapshot };
    };
    const fa = await syncChild(host, aa, settings), fb = await syncChild(guest, bb, settings);
    expect(fa.enter.code).toBe(fb.enter.code);
    expect(fa.enter.playerId).not.toBe(fb.enter.playerId);
    const res = await emit(host, "hm:action", { code: fa.enter.code, token: fa.enter.token,
      version: fa.snapshot.version, seq: fa.snapshot.nextSeq, action: { type: "START" } });
    expect(res.ok).toBe(true);
    expect(res.snapshot.view.config).toEqual(settings);
    const againSocket = await make();
    const recovered = await emit(againSocket, "party:join", { ...bb, name: "测试朋友" });
    expect(recovered.enter.playerId).toBe(fb.enter.playerId);
    expect((await syncChild(againSocket, bb, settings)).snapshot.view.config).toEqual(settings);
    const room = rooms.get(fa.enter.code)!;
    for (let i = 0; i < 300 && room.file.state!.phase !== "ended"; i++) {
      const s = room.file.state!, player = room.file.players[s.active];
      room.action(player.token, room.file.version, (room.file.seq[player.id] ?? 0) + 1, hmBotStep(s, () => .31));
    }
    expect(room.file.state!.phase).toBe("ended");
    expect((await emit(host, "party:again", aa)).ok).toBe(true);
    const ra = await syncChild(host, aa, settings), rb = await syncChild(againSocket, bb, settings);
    expect(ra.enter.code).toBe(rb.enter.code);
    expect(ra.enter.code).not.toBe(fa.enter.code);
    expect((await emit(host, "party:back", aa)).ok).toBe(true);
    expect((await emit(host, "party:start", { ...aa, game: "hm" })).ok).toBe(true);
    await syncChild(host, aa, defaults);
  } finally {
    close();
    clients.forEach(c => c.disconnect());
    await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  }
}, 20000);
