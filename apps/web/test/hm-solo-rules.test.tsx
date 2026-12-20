import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Rules } from "../src/hm/Harmonies.tsx";
import { SOLO_SUN_STEPS } from "../../../packages/shared/src/hm/engine.ts";

describe("自然和弦的单人规则说明", () => {
  it("展示换卡和太阳步骤，不显示多人胜负或平分条件", () => {
    const html = renderToStaticMarkup(<Rules config={{ side: "B" }} solo />);
    expect(html).toContain("换一张卡再结束");
    expect(html).toContain("6 枚木片移出游戏");
    expect(html).toContain(SOLO_SUN_STEPS.slice(0, 4).join("、"));
    expect(html).toContain(SOLO_SUN_STEPS.slice(4).join("、"));
    expect(html).toContain("不使用自然之灵：另加 2 个太阳");
    expect(html).not.toContain("最高者胜");
    expect(html).not.toContain("平分");
  });

  it("有霸王龙时仍解释选灵、放白方块和太阳加成的区别", () => {
    const html = renderToStaticMarkup(<Rules config={{ side: "D", trex: true, sprites: true }} solo />);
    expect(html).toContain("从两张里选一张");
    expect(html).toContain("不要求先放下白方块");
    expect(html).toContain("霸王龙也不加");
    expect(html).toContain("精灵卡");
  });

  it("已选多人时省去单人说明，未选人数的入口仍可以查到", () => {
    expect(renderToStaticMarkup(<Rules config={{ side: "A" }} solo={false} />)).not.toContain("太阳怎么算");
    expect(renderToStaticMarkup(<Rules />)).toContain("单人怎么玩");
  });
});
