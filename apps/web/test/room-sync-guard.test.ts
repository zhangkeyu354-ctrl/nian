import { afterEach, expect, it, vi } from "vitest";
import type { Socket } from "socket.io-client";
import { roomSyncGuard } from "../src/room-sync-guard.ts";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("repairs a missed push on the next small version probe", async () => {
  vi.useFakeTimers();
  const doc = new EventTarget();
  Object.defineProperty(doc, "visibilityState", { value: "visible" });
  const win = new EventTarget() as EventTarget & { setInterval: typeof setInterval };
  win.setInterval = setInterval;
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", win);
  let remote = 1, local = 1;
  const requests: Array<{ event: string; code: string }> = [];
  const listeners = new Map<string, () => void>();
  const socket = {
    connected: true,
    timeout: () => ({ emitWithAck: async (event: string, data: { code: string }) => { requests.push({ event, code: data.code }); return { ok: true, version: remote }; } }),
    on: (event: string, fn: () => void) => { listeners.set(event, fn); },
    off: (event: string) => { listeners.delete(event); },
    onAny: vi.fn(), offAny: vi.fn(), disconnect: vi.fn(), connect: vi.fn(),
  } as unknown as Socket;
  const sync = vi.fn(async () => { local = remote; });
  const stop = roomSyncGuard(socket, "ps", () => "ABCD", () => local, sync);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(requests).toEqual([{ event: "room:version:ps", code: "ABCD" }]);
  expect(sync).not.toHaveBeenCalled();
  remote = 2; // the update push was lost
  await vi.advanceTimersByTimeAsync(5_000);
  expect(sync).toHaveBeenCalledOnce();
  expect(local).toBe(2);
  doc.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(0);
  expect(sync).toHaveBeenCalledTimes(2);
  win.dispatchEvent(new Event("online"));
  await vi.advanceTimersByTimeAsync(0);
  expect(sync).toHaveBeenCalledTimes(3);
  stop();
  await vi.advanceTimersByTimeAsync(5_000);
  expect(requests).toHaveLength(2);
});
