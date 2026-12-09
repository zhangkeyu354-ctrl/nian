import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Server } from "socket.io";
import { io as clientIo, type Socket } from "socket.io-client";
import { attachCrimeScene } from "../src/cs-sockets.ts";
import { CS_EVENTS } from "../../../packages/shared/src/cs-protocol.ts";

describe("犯罪现场真实联机协议", () => {
  let cleanup: (() => Promise<void>) | null = null;
  afterEach(async () => { await cleanup?.(); cleanup = null; });

  it.each([4, 6])("%i 人建房及夜晚按身份过滤快照", async (count) => {
    const dir = mkdtempSync(join(tmpdir(), "cs-socket-"));
    const http = createServer();
    const io = new Server(http, { cors: { origin: "*" } });
    attachCrimeScene(io, dir, { maxRooms: 10, idleMs: 60_000 });
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
    const sockets: Socket[] = [];
    cleanup = async () => {
      sockets.forEach((socket) => socket.disconnect());
      await new Promise<void>((resolve) => io.close(() => resolve()));
      rmSync(dir, { recursive: true, force: true });
    };
    const connect = async () => {
      const socket = clientIo(url, { transports: ["websocket"], reconnection: false });
      sockets.push(socket);
      await new Promise<void>((resolve) => socket.once("connect", resolve));
      return socket;
    };
    const send = <T>(socket: Socket, event: string, data: object) => new Promise<T>((resolve) => socket.emit(event, data, resolve));
    const host = await connect();
    const created = await send<{ ok: boolean; code: string }>(host, CS_EVENTS.create, {});
    expect(created.ok).toBe(true);
    const clients = [host, ...await Promise.all(Array.from({ length: count - 1 }, connect))];
    const tokens: string[] = [];
    for (let i = 0; i < count; i++) {
      const result = await send<{ ok: boolean; token: string }>(clients[i], CS_EVENTS.claim, { code: created.code, name: `玩家${i}` });
      expect(result.ok).toBe(true);
      tokens.push(result.token);
    }
    const started = await send<{ ok: boolean }>(host, CS_EVENTS.lobby, { code: created.code, token: tokens[0], action: { type: "start" } });
    expect(started.ok).toBe(true);
    const snapshots = await Promise.all(clients.map((socket, i) => send<{ ok: boolean; snapshot: { view: { myRole: string; roles?: unknown; answer?: unknown } } }>(socket, CS_EVENTS.join, { code: created.code, token: tokens[i] })));
    expect(snapshots[0].snapshot.view.myRole).toBe("forensic");
    for (const snapshot of snapshots) {
      expect(snapshot.snapshot.view.roles).toBeUndefined();
      expect(snapshot.snapshot.view.answer).toBeUndefined();
    }
    expect(snapshots.filter((x) => x.snapshot.view.myRole === "killer")).toHaveLength(1);
    const night = await send<{ ok: boolean }>(host, CS_EVENTS.command, { code: created.code, token: tokens[0], command: { type: "start", seat: 99, location: "location-1" } });
    expect(night.ok).toBe(true);
    const nightViews = await Promise.all(clients.map((socket, i) => send<{ snapshot: { view: { myRole: string; players: { clues: string[]; means: string[] }[]; answer?: unknown; roles?: unknown } } }>(socket, CS_EVENTS.join, { code: created.code, token: tokens[i] })));
    const killerSeat = nightViews.findIndex((item) => item.snapshot.view.myRole === "killer");
    const killerCards = nightViews[killerSeat].snapshot.view.players[killerSeat];
    const accomplice = nightViews.findIndex((item) => item.snapshot.view.myRole === "accomplice");
    const observer = nightViews.findIndex((item) => item.snapshot.view.myRole === "investigator");
    const assist = (seat: number, action: object, token = tokens[seat]) => send<{ ok: boolean }>(clients[seat], CS_EVENTS.nightAssist, { code: created.code, token, action });
    const privateText = "仅凶手和帮凶";
    const publicUpdates: unknown[] = [];
    clients.forEach((client, seat) => {
      if (seat !== killerSeat && seat !== accomplice) client.on(CS_EVENTS.update, (update) => publicUpdates.push(update));
    });
    expect((await assist(observer, { type: "message", text: privateText })).ok).toBe(false);
    if (accomplice >= 0) {
      expect((await assist(observer, { type: "message", text: privateText }, tokens[killerSeat])).ok).toBe(false);
      expect((await assist(accomplice, { type: "message", text: "字".repeat(101) })).ok).toBe(false);
      expect((await assist(accomplice, { type: "pick", kind: "means", card: "不存在的牌" })).ok).toBe(false);
      const seen = new Promise<any>((resolve) => clients[killerSeat].once(CS_EVENTS.update, resolve));
      expect((await assist(accomplice, { type: "message", text: privateText, role: "killer" })).ok).toBe(true);
      expect((await seen).nightAssist.messages).toEqual([{ id: 1, role: "accomplice", text: privateText }]);
      const suggestion = { type: "pick", kind: "clue", card: killerCards.clues[1] };
      expect((await assist(accomplice, suggestion)).ok).toBe(true);
      expect((await assist(accomplice, suggestion)).ok).toBe(true);
      const selected = { type: "pick", kind: "clue", card: killerCards.clues[0] };
      expect((await assist(killerSeat, selected)).ok).toBe(true);
      const helperSnap = await send<{ snapshot: { nightAssist: { selected: object; recommended: object; version?: number }; chat: unknown[] } }>(clients[accomplice], CS_EVENTS.join, { code: created.code, token: tokens[accomplice] });
      expect(helperSnap.snapshot.nightAssist.selected).toEqual({ clue: selected.card });
      expect(helperSnap.snapshot.nightAssist.recommended).toEqual({});
      expect(helperSnap.snapshot.chat).toEqual([]);
      expect((await assist(accomplice, suggestion)).ok).toBe(true);
      const forged = await send<{ ok: boolean }>(clients[accomplice], CS_EVENTS.command, { code: created.code, token: tokens[accomplice], command: { type: "choose", seat: killerSeat, clue: suggestion.card, means: killerCards.means[0] } });
      expect(forged.ok).toBe(false);
    } else expect((await assist(killerSeat, { type: "message", text: privateText })).ok).toBe(false);
    expect(publicUpdates).toEqual([]);
    const chosen = await send<{ ok: boolean }>(clients[killerSeat], CS_EVENTS.command, { code: created.code, token: tokens[killerSeat], command: { type: "choose", seat: 0, clue: killerCards.clues[0], means: killerCards.means[0] } });
    expect(chosen.ok).toBe(true);
    const after = await Promise.all(clients.map((socket, i) => send<{ snapshot: { view: { myRole: string; answer?: unknown; roles?: unknown } } }>(socket, CS_EVENTS.join, { code: created.code, token: tokens[i] })));
    expect(after[0].snapshot.view.answer).toBeUndefined();
    expect(after[killerSeat].snapshot.view.answer).toBeDefined();
    expect(publicUpdates).toEqual([]);
    if (accomplice >= 0) {
      expect(after[accomplice].snapshot.view.answer).toEqual({ owner: killerSeat, clue: killerCards.clues[0], means: killerCards.means[0] });
      expect((await assist(accomplice, { type: "message", text: privateText })).ok).toBe(false);
    }
    for (const [seat, response] of after.entries()) {
      expect(response.snapshot).not.toHaveProperty("nightAssist");
      expect(JSON.stringify(response)).not.toContain(privateText);
      if (seat !== killerSeat && seat !== accomplice) expect(response.snapshot.view.answer).toBeUndefined();
    }
    for (let i = 1; i < count; i++) if (i !== killerSeat && i !== accomplice) {
      expect(after[i].snapshot.view.answer).toBeUndefined();
      expect(after[i].snapshot.view.roles).toBeUndefined();
    }
  });
});
