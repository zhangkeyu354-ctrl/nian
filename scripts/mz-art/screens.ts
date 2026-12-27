import { chromium } from "playwright";
import { assertUiShot } from "../screenshot-check.ts";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
async function run() {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    const go = (path: string) => p.goto(pathToFileURL(resolve(path)).href);
    const shot = async (n: string) => {
      await p.waitForTimeout(570);
      await assertUiShot(p, "docs/mz/check/第一阶段/" + n + ".png");
    };
    await go("apps/web/public/mz/index.html");
    await p.click("#enter");
    await p.selectOption("#count", { label: "8" });
    await p.click("#ready");
    await p.click("#start");
    await p.click("#p button");
    await p.waitForSelector("input");
    for (const [width, height, n] of [
      [360, 640, "小屏满员"],
      [1366, 768, "电脑"],
      [844, 390, "横屏"],
      [768, 1024, "平板"],
      [1920, 1080, "大屏"],
    ] as const) {
      await p.setViewportSize({ width, height });
      await shot(n);
    }
    await p.setViewportSize({ width: 390, height: 844 });
    const url = pathToFileURL(resolve("docs/mz/样张/牌桌样张.html")).href;
    const ref = await b.newPage({ viewport: { width: 390, height: 844 } });
    await ref.goto(url + "?n=5&demo=judge");
    await ref.waitForSelector("#tag.on");
    await assertUiShot(ref, "docs/mz/check/第一阶段/对比左.png");
    // Transfer only the reference fixture for a like-for-like visual comparison.
    const scene = await ref.evaluate(
      'JSON.stringify(G,(k,v)=>k==="el"?undefined:v)',
    );
    await p.evaluate(
      "run++;clearTimeout(timer);N=5;G=" +
        scene +
        ';document.querySelector("#cards").innerHTML=\'<div class="deck"></div><div class="cap"></div>\';for(const c of [...G.shop,...G.hold.flat(),...G.pen.flat(),G.fly])mk(c);draw();tag();ask(judge());void 0',
    );
    await shot("对比右");
    await p.reload();
    await p.click("#enter");
    await p.selectOption("#count", { label: "8" });
    await p.selectOption("#qty", { label: "3" });
    await p.selectOption("#inks", "b");
    if (!(await p.isDisabled("#ready"))) throw Error("insufficient deck");
    await p.selectOption("#inks", "");
    await p.click("#ready");
    await p.click("#start");
    await p.setViewportSize({ width: 360, height: 640 });
    await p.waitForTimeout(2350);
    await shot("小屏三件");
    console.log("7 viewports and short deck OK");
  } finally {
    await b.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
