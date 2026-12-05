import { afterEach, expect, it, vi } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as clientIo } from "socket.io-client";
import { attachDrawingParty, DRAWING_IDLE_MS, DRAWING_MAX_ROOMS } from "../src/drawing-rooms.ts";

afterEach(() => vi.restoreAllMocks());

// 玩家反馈：建房后退出、再建房就提示「绘画房间已满」。
// 没人连着的旧房间以前要占位 24 小时；现在满了会先清掉闲置房间。
it("绘画房间满了时会清掉无人闲置的旧房间，再建新房", { timeout: 20000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "dp-limit-"));
  const http = createServer();
  const io = new Server(http);
  attachDrawingParty(io, dir);
  await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
  const c = clientIo(`http://127.0.0.1:${(http.address() as { port: number }).port}`, { transports: ["websocket"] });
  const create = () => new Promise<any>((r) => c.emit("dp:create", { mode: "tp", count: 6 }, r));
  try {
    for (let i = 0; i < DRAWING_MAX_ROOMS; i++) {
      if (i && i % 20 === 0) await new Promise((r) => setTimeout(r, 1100)); // 每秒限 25 条消息
      expect((await create()).ok).toBe(true);
    }
    expect(await create()).toMatchObject({ ok: false, error: "绘画房间已满" });
    await new Promise((r) => setTimeout(r, 1100));
    const later = Date.now() + DRAWING_IDLE_MS + 60_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    expect((await create()).ok).toBe(true);
  } finally {
    c.close(); io.close(); http.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
