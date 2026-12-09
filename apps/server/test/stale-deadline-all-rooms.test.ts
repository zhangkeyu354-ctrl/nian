import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// 线上 bug（截码战跳轮；Gemini 第四轮又在 jx/md/tw/ww/fl/hd/nn 发现同类）：
// tick() 超时后只清 deadlineKey 不清 deadline，resetDeadline 遇到空 key 直接返回，
// 过期时间留着 → 下一阶段立刻被判超时，或结算页每秒空转写盘、广播、浪费流量。
const dir = join(__dirname, "../src");
describe("超时后必须清掉旧截止时间", () => {
  for (const f of readdirSync(dir).filter((f) => f.endsWith("-rooms.ts"))) {
    const src = readFileSync(join(dir, f), "utf8");
    if (!src.includes('this.file.deadlineKey = "";')) continue;
    it(f, () => {
      const lines = src.split("\n");
      lines.forEach((l, i) => {
        if (l.trim() !== 'this.file.deadlineKey = "";') return;
        const near = lines.slice(Math.max(0, i - 2), i + 3).join("\n");
        // 要么紧挨着清 deadline，要么 resetDeadline 自己在空 key 时清（dc 的写法）
        const ok = /this\.file\.deadline = null/.test(near) || /if \(!key\) \{[^}]*this\.file\.deadline = null/.test(src);
        expect(ok, `${f}:${i + 1}`).toBe(true);
      });
    });
  }
});
