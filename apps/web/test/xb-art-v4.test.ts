import { it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { TOPICS } from "../../../packages/xiabaiwang/src/topics.ts";
const dir = "apps/web/public/assets/xiabaiwang-v4/";
it("录音室、头像、字体总共小于 1MB，图片都是 WebP", () => {
  const names = readdirSync(dir).filter((n) => /\.(webp|woff2)$/.test(n));
  expect(names.filter((n) => n.startsWith("host-"))).toHaveLength(10);
  expect(names.reduce((n, f) => n + statSync(dir + f).size, 0)).toBeLessThan(1_000_000);
  for (const n of names.filter((n) => n.endsWith("webp"))) expect(readFileSync(dir + n).subarray(8, 12).toString()).toBe("WEBP");
});
it("有题目可用，标题字体文件在", () => {
  expect(TOPICS.length).toBeGreaterThan(0);
  expect(statSync(dir + "radio-display.woff2").size).toBeLessThan(300_000);
});
