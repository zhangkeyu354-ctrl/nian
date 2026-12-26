import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: chromium.executablePath() });
try {
  const p = await b.newPage();
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto(
    (process.env.HALL_URL || "http://127.0.0.1:5187") + "/clever/index.html",
  );
  await p.waitForTimeout(850);
  async function shot(x) {
    for (let [width, height] of [
      [390, 844],
      [1366, 768],
      [360, 740],
    ]) {
      await p.setViewportSize({ width, height });
      console.log(
        x,
        width,
        await p.evaluate(() => [
          document.body.scrollWidth,
          document.body.scrollHeight,
        ]),
      );
      await p.screenshot({
        path: "../" + x + width + ".jpg",
        quality: 86,
        fullPage: true,
      });
    }
  }
  await shot("start");
  await p.locator(".die.live").first().click();
  await p.locator(".legal").first().click();
  if (await p.locator("[data-a^=pick]").count())
    await p.locator("[data-a^=pick]").first().click();
  await p.waitForTimeout(300);
  await shot("modal");
  await p.click("[data-a=ok]");
  await p.waitForTimeout(1500);
  await shot("after");
} finally {
  await b.close();
}
