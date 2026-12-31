import { availableMemory } from "node:process";
import { statfsSync } from "node:fs";
import { getHeapStatistics } from "node:v8";
import type { Server, Socket } from "socket.io";

/** Normal production capacity is resource-based, not an accumulated per-game room count.
 * A finite override is for emergency operations only, not the default. */
export function emergencyRoomCap(value: string | undefined): number {
  const n = Number(value);
  return value && Number.isSafeInteger(n) && n > 0 ? n : Infinity;
}
type Body = { kind?: string; op?: string; type?: string; code?: unknown };
export function isRoomAllocation(namespace: string, event: unknown, body: unknown): boolean {
  if (typeof event !== "string") return false;
  const p = body && typeof body === "object" ? body as Body : {};
  if (namespace === "/clever") return event === "command" && p.op === "create";
  if (namespace === "/deep-sea") return event === "enter" && !p.code;
  if (namespace !== "/") return false;
  if (event === "camel:command") return p.kind === "enter" && p.code === "";
  if (event === "rose") return p.type === "create";
  return /^[a-z0-9-]+:create$/.test(event) || event === "party:start" || event === "party:again";
}

const MiB = 1024 * 1024;
export type ResourceSample = { available: number; heapUsed: number; heapLimit: number; availableDisk?: number };
export function resourceBlock(sample: ResourceSample): boolean {
  // Leave headroom for the existing tables, socket buffers and GC. The process
  // metric accounts for cgroups on Node 24 as well as host memory.
  return sample.available < 128 * MiB ||
    (sample.availableDisk !== undefined && sample.availableDisk < 256 * MiB) ||
    (sample.heapLimit > 0 && sample.heapLimit - sample.heapUsed < Math.min(128 * MiB, sample.heapLimit * .15));
}
export function sampleRoomResources(directory?: string): ResourceSample {
  const heap = getHeapStatistics();
  let availableDisk: number | undefined;
  if (directory) {
    // Store admission must not crash when the filesystem does not expose statfs.
    try { const fs = statfsSync(directory); availableDisk = fs.bavail * fs.bsize; } catch { /* memory guard remains available */ }
  }
  return { available: availableMemory(), heapUsed: heap.used_heap_size, heapLimit: heap.heap_size_limit, availableDisk };
}
export function createRoomAdmission({
  sample = sampleRoomResources, now = Date.now, perMinute = 30, globalPerSecond = 40,
}: { sample?: () => ResourceSample; now?: () => number; perMinute?: number; globalPerSecond?: number } = {}) {
  const byDevice = new Map<string, { at: number; count: number }>();
  let globalAt = -Infinity, globalCount = 0, lastSweep = -Infinity;
  let lastSample = -Infinity, pressure = false;
  return (key: string): string | null => {
    const t = now();
    if (t - lastSweep >= 60_000) {
      lastSweep = t;
      for (const [k, b] of byDevice) if (t - b.at >= 60_000) byDevice.delete(k);
    }
    if (t - lastSample >= 250) { lastSample = t; pressure = resourceBlock(sample()); }
    if (pressure) return "服务器目前负载较高，请稍后再开新房。已有房间仍可加入。";
    if (t - globalAt >= 1000) { globalAt = t; globalCount = 0; }
    if (globalCount >= globalPerSecond) return "开房请求过多，请稍后再试。";
    let b = byDevice.get(key);
    if (!b || t - b.at >= 60_000) { b = { at: t, count: 0 }; byDevice.set(key, b); }
    if (b.count >= perMinute) return "开房过于频繁，请稍后再试。";
    b.count++; globalCount++;
    return null;
  };
}

/** Installed before game handlers. Never runs for joins/resumes or in-game actions. */
export function installRoomAdmission(io: Server, key: (socket: Socket) => string,
  admit = createRoomAdmission()) {
  for (const name of ["/", "/clever", "/deep-sea"]) {
    io.of(name).on("connection", socket => {
      socket.use((packet, next) => {
        const [event, body] = packet;
        if (!isRoomAllocation(name, event, body)) return next();
        const error = admit(key(socket));
        if (!error) return next();
        const ack = packet[packet.length - 1];
        if (typeof ack === "function") ack({ ok: false, error, code: "SERVER_BUSY" });
        else if (event === "camel:command") socket.emit("camel:notice", error);
        // Socket.IO packet middleware: do not dispatch the rejected allocation.
      });
    });
  }
}
