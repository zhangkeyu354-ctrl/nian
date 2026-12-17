import { expect, it, vi } from "vitest";
import { attachBlackA510K, BARoom } from "../src/ba-rooms.ts";
import { blackAParty } from "../src/party-adapters/ba.ts";
import { capacityTable, day } from "./idle-capacity-table.ts";

it("双黑A满 200 间：仅清理到期无人房，保留旁观连接和派对桌，定时器同样生效", async () => {
  const f = await capacityTable((io, dir) => {
    const store = attachBlackA510K(io, dir, { maxRooms: 200, idleMs: day });
    return { store, adapter: blackAParty(store.rooms, dir) };
  });
  const { rooms } = f.store;
  const stale = (await f.make()).code;
  f.advance(60_000);
  for (let i = 0; rooms.size < 200; i++) {
    const code = "D" + i.toString(8).padStart(3, "0").replaceAll("0", "A").replaceAll("1", "B");
    if (rooms.has(code)) continue;
    const room = BARoom.create(code, rooms.get(stale)!.directory);
    room.save();
    rooms.set(code, room);
  }
  expect((await f.make()).ok).toBe(false);
  f.advance(day - 60_000);
  expect((await f.make()).ok).toBe(true);
  expect(rooms.size).toBe(200);
  expect(f.disk(stale)).toBe(false);
  expect(f.disk(f.child)).toBe(true);
  expect(f.disk(f.active)).toBe(true);
  expect((await f.back()).ok).toBe(true);
  vi.advanceTimersByTime(60_000);
  expect(f.disk(f.child)).toBe(false);
  expect(f.disk(f.active)).toBe(true);
  expect(rooms.size).toBe(2);
}, 15_000);
