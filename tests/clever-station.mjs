import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ executablePath: chromium.executablePath() });
try {
  const p = await b.newPage();
  p.setDefaultTimeout(4000);
  p.on("pageerror", (e) => console.log(e.message));
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [360, 740],
  ]) {
    await p.setViewportSize({ width, height });
    await p.goto(
      (process.env.HALL_URL || "http://127.0.0.1:5187") +
        "/clever/station.html",
    );
    await p.waitForSelector("#mini i");
    await p.waitForTimeout(300);
    await p.screenshot({
      path: "../express" + width + ".jpg",
      quality: 92,
      fullPage: true,
    });
    console.log(
      width,
      await p.evaluate(() => [
        document.body.scrollWidth,
        document.body.scrollHeight,
      ]),
    );
    for (let i = 0; i < 5; i++) {
      await p.locator("#route button").nth(i).click();
      if (i !== 4) await p.locator("#mode button").last().click();
      assert.ok((await p.locator("#mini i").count()) > 20);
    }
    await p.locator("#route button").nth(0).click();
    await p.click("#go");
    if (width !== 1366) await p.click("#yes");
    await p.waitForSelector(".die.live");
    await p.waitForTimeout(800);
    await p.screenshot({
      path: "../play" + width + ".jpg",
      quality: 90,
      fullPage: true,
    });
    await p.click("header a");
    await p.waitForSelector("#resume");
    await p.click("#resume");
    await p.waitForSelector(".die.live");
  }
} finally {
  await b.close();
}
