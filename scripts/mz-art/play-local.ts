import { chromium } from "playwright";
import { assertUiShot } from "../screenshot-check.ts";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const dir = "docs/mz/check/第一阶段/";
async function play() {
  const b = await chromium.launch();
  try {
    const viewport = { width: 390, height: 844 };
    const record = process.argv.includes("--record");
    const p = await b.newPage({
      viewport,
      recordVideo: record ? { dir: "video", size: viewport } : undefined,
    });
    p.setDefaultTimeout(3500);
    const errors: string[] = [];
    p.on("pageerror", (e) => {
      console.log(e);
      errors.push(e.message);
    });
    await p.addInitScript(() => {
      let seed = 123;
      Math.random = () => (seed = Math.imul(48271, seed) >>> 0) / 4294967296;
    });
    await p.goto(pathToFileURL(resolve("apps/web/public/mz/index.html")).href);
    const shot = async (n: string) => {
      await p.waitForTimeout(540);
      await assertUiShot(p, dir + n + ".png");
    };
    const click = async (s: string) => p.locator(s).click();
    await shot("手机-入口");
    await click("#enter");
    await shot("手机-选玩法");
    await click("#ready");
    await shot("手机-候场");
    await click("#start");
    await p.waitForTimeout(800);
    await shot("手机-记牌");
    await click("#p button");
    const seen = new Set<string>();
    for (let i = 0; i < 1600; i++) {
      await p.waitForTimeout(160);
      if (await p.locator("#ag").count()) {
        await p.waitForTimeout(1800);
        await shot("手机-结算");
        console.log("end", await p.locator("#end").innerText());
        break;
      }
      if ((await p.locator("#say.on").count()) && !seen.has("no")) {
        seen.add("no");
        await shot("手机-揭晓");
      }
      if (await p.locator("input").count()) {
        if (!seen.has("write")) {
          seen.add("write");
          await p.setViewportSize({ width: 390, height: 480 });
          await p.focus("input");
          await p.fill("input", "茶杯");
          await shot("手机-送");
          await p.setViewportSize(viewport);
        }
        await p.fill("input", "茶杯");
        await p.waitForTimeout(900);
        await click("#p button");
      } else if (await p.locator("#p .no").count()) {
        if (
          !seen.has("judge") &&
          (await p.locator("#p .no").innerText()).startsWith("这不是")
        ) {
          seen.add("judge");
          await shot("手机-收");
          await p.setViewportSize(viewport);
        }
        await p.waitForTimeout(990);
        await click("#p .no");
      }
    }
    if (errors.length || !(await p.locator("#ag").count()))
      throw Error("game failed");
    if (!record) {
      await click("#ag");
      await click("#bs");
    }
    await p.close();
    console.log(seen, await p.video()?.path());
  } finally {
    await b.close();
  }
}
play().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
