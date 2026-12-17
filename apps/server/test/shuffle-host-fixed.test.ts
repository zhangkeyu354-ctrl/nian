// 开局洗座后，房主仍是建房的人（用户 2026-12-17 裁定）。
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { LTRoomStore } from "../src/lt-rooms.ts";
import { NMRoomStore } from "../src/nm-rooms.ts";
import { KBRoomStore } from "../src/kb-rooms.ts";

const dirs: string[] = [];
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }); });

const stores = { 骗子酒馆: LTRoomStore, 牛头王: NMRoomStore, 卡里巴湖: KBRoomStore } as const;
for (const [name, Store] of Object.entries(stores)) {
  it(`${name}：建房的人没洗到 0 号位，也仍是房主`, () => {
    const dir = mkdtempSync(join(tmpdir(), "host-fixed-"));
    dirs.push(dir);
    const store = new (Store as new (d: string) => InstanceType<typeof LTRoomStore>)(dir);
    for (let attempt = 0; attempt < 200; attempt++) {
      const r = store.create();
      const tokens = Array.from({ length: 4 }, (_, i) => r.claim(`玩家${i + 1}`));
      const creator = r.file.players[0].playerId;
      r.lobby(tokens[0], { type: "START" } as never);
      if (r.file.lineup[0] === creator) continue;
      expect(r.hostId()).toBe(creator);
      expect(r.snapshot(creator).players.find((p: { playerId: string }) => p.playerId === creator)?.host).toBe(true);
      return;
    }
    throw new Error("没洗出建房者不在 0 号位的局");
  });
}
