import { expect, it, vi } from "vitest";
import { attachWitchTown } from "../src/wt-rooms.ts";
import { witchTownParty } from "../src/party-adapters/wt.ts";
import { capacityTable, day } from "./idle-capacity-table.ts";

it("女巫镇满 200 间：仅清理到期无人房，保留旁观连接和派对桌，定时器同样生效", async () => {
  const f = await capacityTable((io, dir) => {
    const store = attachWitchTown(io, dir, { maxRooms: 200, idleMs: day });
    return { store, adapter: witchTownParty(store) };
  });
  const stale = f.store.create(4);
  f.advance(60_000);
  while (f.store.size < 200) f.store.create(4);
  expect((await f.make()).ok).toBe(false);
  f.advance(day - 60_000);
  expect((await f.make()).ok).toBe(true);
  expect(f.store.size).toBe(200);
  expect(f.disk(stale)).toBe(false);
  expect(f.disk(f.child)).toBe(true);
  expect(f.disk(f.active)).toBe(true);
  expect((await f.back()).ok).toBe(true);
  vi.advanceTimersByTime(60_000);
  expect(f.disk(f.child)).toBe(false);
  expect(f.disk(f.active)).toBe(true);
  expect(f.store.size).toBe(2);
}, 15_000);
