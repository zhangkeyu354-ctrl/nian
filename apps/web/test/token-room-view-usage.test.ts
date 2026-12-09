import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// 线上 bug：tokenRoomView（会带出「暂离/换座/解散房间」按钮）被误套在单张牌、单个按钮上，
// 结果拉密每张牌旁边都冒出「暂离」。它只能包整个游戏页面，不能出现在小部件函数里。
const root = join(__dirname, "../src");
const files = readdirSync(root).flatMap((d) => statSync(join(root, d)).isDirectory() ? readdirSync(join(root, d)).filter((f) => f.endsWith(".tsx")).map((f) => join(root, d, f)) : []);
describe("tokenRoomView 只包整个页面", () => {
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    if (!src.includes("tokenRoomView(")) continue;
    it(f.split("/src/")[1], () => {
      // 紧跟在 tokenRoomView( 里的内容必须是 <main / <section / <div 之类的整页容器，不能是 <button
      const bad = [...src.matchAll(/tokenRoomView\([^\n]*\n\s*<(\w+)/g)].map((m) => m[1]).filter((t) => t === "button" || t === "span" || t === "li");
      expect(bad).toEqual([]);
    });
  }
});
