import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { edLegacyQueries } from "../src/ed/legacy-layout.ts";
import { ED_QUERIES } from "../src/ed/legacy-layout-data.ts";
function active(w: number, h: number, q: string) {
  return edLegacyQueries(w,h).split(" ").includes("q"+ED_QUERIES.indexOf(q as (typeof ED_QUERIES)[number]));
}
describe("永恒牌旧浏览器布局", () => {
  it("跟随实际游戏区尺寸，而非整个浏览器", () => {
    expect(active(390,844,"(max-width: 899px)")).toBe(true);
    expect(active(360,640,"(max-height: 690px) and (max-width: 899px)")).toBe(true);
    expect(active(664,390,"(min-width: 640px) and (min-height: 326px) and (max-height: 520px) and (min-aspect-ratio: 1.5)")).toBe(true);
    expect(active(390,664,"(min-width: 900px) and (min-height: 521px)")).toBe(false);
    expect(active(1440,900,"(min-width: 900px) and (min-height: 521px) and (min-aspect-ratio: 1.2)")).toBe(true);
  });
  it("旧版样式从当前原版样式生成，防止以后只改新版", () => {
    expect(() => execFileSync(process.execPath, ["scripts/ed-stage/legacy-css.mjs","--check"],{stdio:"pipe"})).not.toThrow();
  });
});
