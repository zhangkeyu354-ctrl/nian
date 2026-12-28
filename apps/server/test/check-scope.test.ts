import { describe, expect, it } from "vitest";
import { extraTests, gameMap, scopeOf } from "../../../scripts/lib/scope.mts";

const map = gameMap(), of = (...f: string[]) => scopeOf(f, map);
describe("改什么查什么", () => {
  it("只改公告、文档：走最短的检查", () => {
    expect(of("apps/web/src/update-notices.ts", "docs/abraca/规则.md", "AGENTS.md").level).toBe("notice");
    expect(of().level).toBe("none");
  });
  it("换封面、调大厅顺序：提醒跑大厅检查，不跑整套", () => {
    expect(of("apps/web/src/GameHall.tsx", "apps/web/public/assets/hall/un-card.webp")).toMatchObject({ level: "notice", hall: true });
  });
  it("一款游戏的画面、规则、服务器、素材都认得出是它", () => {
    for (const f of ["apps/web/src/ag/Story.tsx", "packages/agricola/src/table.ts", "apps/server/src/ag-rooms.ts", "apps/server/src/party-adapters/ag.ts", "apps/web/public/assets/agricola/a.webp"]) expect(of(f, "apps/web/src/update-notices.ts"), f).toMatchObject({ level: "game", games: ["ag"] });
    expect(of("apps/server/src/scout-offline.ts").games).toEqual(["scout"]);
    expect(of("packages/shared/src/rich-town-protocol.ts").games).toEqual(["rt"]);
    expect(of("packages/drawing-party/src/a.ts").games).toEqual(["fa", "tp"]);
    expect(of("packages/camel-up/offseason.ts", "apps/server/src/camel.ts").games).toEqual(["camel"]);
    expect(of("packages/deep-sea/table.ts", "apps/server/src/deep-sea-rooms.ts").games).toEqual(["ds"]);
  });
  it("派对房、服务器入口、公用样式、依赖、认不出来的文件：整套都查", () => {
    for (const f of ["apps/web/src/PartyShell.tsx", "apps/server/src/main.ts", "apps/web/src/style.css", "package-lock.json", "packages/shared/src/protocol.ts", "没见过的文件.ts"]) expect(of("apps/web/src/ag/Story.tsx", f).level, f).toBe("shared");
  });
  it("大厅里每一款游戏的规则包都有主，改了不会漏查", async () => {
    const { readdirSync } = await import("node:fs"), { join } = await import("node:path"), { ROOT } = await import("../../../scripts/lib/scope.mts");
    const lost = readdirSync(join(ROOT, "packages")).filter(p => !map.pack.has(p) && !["shared", "table-tools"].includes(p));
    expect(lost).toEqual([]);
  });
  it("单款游戏也带上它自己的测试和全站写法检查", () => {
    const t = extraTests(of("apps/web/src/un/Uno.tsx"), undefined, map);
    expect(t).toContain("packages/uno/test/engine.test.ts"); expect(t).toContain("apps/server/test/party-coverage.test.ts");
  });
});
