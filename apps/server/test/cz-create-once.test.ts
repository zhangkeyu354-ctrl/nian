import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CzRoomStore } from "../src/cz-rooms.ts";
describe("猜字解底｜大厅直开", () => {
  it("握手超时后重试沿用同一房；另一请求不可超过上限；销毁后不返回过期房", () => {
    const dir=mkdtempSync(join(tmpdir(), "cz-create-"));
    try {
      const store=new CzRoomStore(dir);
      const open=(key:unknown) => store.createOnce(key, 1, () => {});
      const first=open("a".repeat(32));
      expect(open("a".repeat(32))).toBe(first);
      expect(store.rooms.size).toBe(1);
      expect(first.snapshot(null).mySeat).toBeNull();
      expect(() => open("b".repeat(32))).toThrow("房间数量已满");
      expect(() => open("bad-id")).toThrow("开房标识无效");
      store.remove(first);
      const next=open("a".repeat(32));
      expect(next).not.toBe(first);
      store.remove(next);
      expect(open(undefined)).toBeDefined();
    } finally { rmSync(dir, {recursive:true,force:true}); }
  });
});
