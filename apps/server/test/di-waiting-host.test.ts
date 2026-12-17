import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { expect, it, vi } from "vitest";
import { attachDrawingImpostor } from "../src/di-rooms.ts";
import { drawingImpostorParty } from "../src/party-adapters/di.ts";

it("画里有鬼候场只在房主真正改变时写一次存档并广播", async () => {
  const dir = mkdtempSync(join(tmpdir(), "di-host-sync-"));
  const io = new Server(createServer());
  try {
    const store = attachDrawingImpostor(io, dir);
    const adapter = drawingImpostorParty(store);
    const { code, seats } = adapter.start([{ name: "甲" }, { name: "乙" }], { addBots: 0, short: true });
    const room = store.rooms.get(code)!;
    const { version, updatedAt } = room.file;
    const publish = vi.spyOn(store, "broadcast");
    const sync = (index: number) => adapter.syncWaitingHost!(code, { game: "di", code, ...seats[index] });
    sync(0);
    sync(0);
    expect(room.file).toMatchObject({ version, updatedAt, hostId: seats[0].playerId });
    expect(publish).not.toHaveBeenCalled();
    sync(1);
    sync(1);
    expect(room.file).toMatchObject({ version: version + 1, hostId: seats[1].playerId });
    expect(publish).toHaveBeenCalledTimes(1);
  } finally {
    await io.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
