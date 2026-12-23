import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("apps/web/src/az/azul.css", "utf8");
describe("花砖物语：飞砖和提示条不推动页面（反馈 #3825）", () => {
  it("飞砖的 fixed 定位不靠样式表先后顺序：.az-t 在主样式里是 relative，加载更晚时会盖掉同级的 .az-fly", () => {
    expect(css).toContain(".az-t.az-fly{position:fixed");
    expect(css).not.toMatch(/(^|[},])\.az-fly\{/m);
  });
  it("提示条占位高度固定，不用会被内容撑高的 min-height", () => {
    const rules = [...css.matchAll(/\.az-hint\{([^}]*)\}/g)].map(m => m[1]);
    expect(rules.length).toBeGreaterThan(2);
    for (const r of rules) { expect(r).toMatch(/(^|;)height:/); expect(r).not.toContain("min-height"); }
  });
});
