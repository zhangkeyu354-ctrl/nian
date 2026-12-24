import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { DrawingRoom } from "../src/drawing-rooms.ts";
import { cutName } from "../src/name.ts";

it("按整个字截名字，放不下的表情整个去掉", () => {
  expect(cutName("  小明  ", 12)).toBe("小明");
  expect(cutName("一二三四五六七八九十甲😀", 12)).toBe("一二三四五六七八九十甲");
  expect(cutName("一二三四五六七八九十😀", 12)).toBe("一二三四五六七八九十😀");
  expect(cutName("一二三四五六七八👨‍👩‍👧", 12)).toBe("一二三四五六七八");
  expect(cutName("👨‍👩‍👧‍👦👨‍👩‍👧‍👦", 4)).not.toMatch(/[\ud800-\udbff]$/);
  expect(cutName("👨‍👩‍👧‍👦", 6)).not.toBe("");
  expect(cutName("   ", 12)).toBe("");
});

it("绘画派对收下派对房里超过 12 位的名字，截短后照常入座", () => {
  const room = DrawingRoom.create(mkdtempSync(join(tmpdir(), "name-")), "fa", 3, "AAAAAA");
  expect(room.claim("一二三四五六七八九十甲😀乙丙").name).toBe("一二三四五六七八九十甲");
  expect(() => room.claim("  ")).toThrow("请填写昵称");
});
