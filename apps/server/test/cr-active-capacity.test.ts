import { expect, it } from "vitest";
import { attachCr } from "../src/cr-rooms.ts";
import { coffeeParty } from "../src/party-adapters/cr.ts";
import { capacityTable, day } from "./idle-capacity-table.ts";

it("胡闹咖啡厅满 200 间：保护尚未入座的连接和房间候场，先回收真正的空房", async () => {
  const f = await capacityTable((io, dir) => {
    const store = attachCr(io, dir, { maxRooms: 200, idleMs: day });
    return { store, adapter: coffeeParty(store) };
  });
  f.advance(60_000);
  const stale = f.store.create().code;
  while (f.store.rooms.size < 200) f.store.create();
  expect((await f.make()).ok).toBe(false);
  f.advance(11 * 60_000);
  expect((await f.make()).ok).toBe(true);
  expect(f.store.rooms.size).toBe(200);
  expect.soft(f.disk(stale)).toBe(false);
  expect.soft(f.disk(f.child)).toBe(true);
  expect.soft(f.disk(f.active)).toBe(true);
  f.advance(day + 1);
  f.store.prune();
  expect.soft(f.disk(f.child)).toBe(true);
  expect.soft(f.disk(f.active)).toBe(true);
  expect((await f.back()).ok).toBe(true);
  f.store.prune();
  expect(f.disk(f.child)).toBe(false);
}, 15_000);
