import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("大厅弹层层级不被底部导航遮挡", () => {
  it("打开 .hall-sheet-bg 时 .hall2 提升 z-index 高于 .hall-tabs", () => {
    const hallCss = readFileSync(resolve(__dirname, "../src/game-hall.css"), "utf8");
    const lobbyCss = readFileSync(resolve(__dirname, "../src/public-lobby.css"), "utf8");
    const tabsMatch = lobbyCss.match(/\.hall-tabs\{[^}]*z-index\s*:\s*(\d+)/);
    const sheetLiftMatch = hallCss.match(/\.hall2:has\(\.hall-sheet-bg\)\s*\{\s*z-index\s*:\s*(\d+)/);
    expect(tabsMatch).not.toBeNull();
    expect(sheetLiftMatch).not.toBeNull();
    expect(Number(sheetLiftMatch![1])).toBeGreaterThan(Number(tabsMatch![1]));
  });
});
