import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { PartyStore } from "../src/party.ts";

it("派对无人可接任时不续期，最后一次活动满两小时后同时清理内存、聊天和存档", () => {
  const dir = mkdtempSync(join(tmpdir(), "party-expiry-"));
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    const store = new PartyStore(dir, new Map());
    const { room, member } = store.create("房主");
    const save = join(dir, room.code + ".json");
    member.online = false;
    member.offlineAt = Date.now();
    store.save(room);
    store.chats.set(room.code, []);
    const { updatedAt, version } = room;
    const limit = 2 * 60 * 60_000;
    for (const elapsed of [60_000, 65_000, limit - 1]) {
      vi.setSystemTime(updatedAt + elapsed);
      store.prune();
      expect(store.get(room.code)).toMatchObject({ hostId: member.id, updatedAt, version });
      expect(existsSync(save)).toBe(true);
    }
    vi.setSystemTime(updatedAt + limit);
    store.prune();
    expect(store.rooms.has(room.code)).toBe(false);
    expect(store.chats.has(room.code)).toBe(false);
    expect(existsSync(save)).toBe(false);
  } finally {
    vi.useRealTimers();
    rmSync(dir, { recursive: true, force: true });
  }
});

it("房主掉线后先无人接任，后来有玩家连上，仍能交接且不重复保存", () => {
  const dir = mkdtempSync(join(tmpdir(), "party-transfer-"));
  try {
    const store = new PartyStore(dir, new Map());
    const { room, member } = store.create("甲");
    const other = store.member("乙");
    other.seat = 1;
    room.members.push(other);
    const t = Date.now();
    member.online = other.online = false;
    member.offlineAt = other.offlineAt = t;
    store.save(room);
    const v = room.version!;
    store.prune(t + 60_000);
    expect(room.hostId).toBe(member.id);
    other.online = true;
    delete other.offlineAt;
    store.prune(t + 65_000);
    store.prune(t + 70_000);
    expect(room.hostId).toBe(other.id);
    expect(room.version).toBe(v + 1);
    expect(new PartyStore(dir, new Map()).get(room.code).hostId).toBe(other.id);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
