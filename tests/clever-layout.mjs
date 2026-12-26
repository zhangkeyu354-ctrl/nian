import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
});
try {
  const p = await browser.newPage();
  p.on("pageerror", (e) => console.error(e.message));
  await p.goto(
    (process.env.HALL_URL || "http://127.0.0.1:5187") + "/clever/index.html",
  );
  for (let id = 0; id < 9; id++) {
    await p.click("[data-a=setup]");
    await p.selectOption("#edition", "" + id);
    await p.click("[data-a=ok]");
    for (let [width, height] of [
      [390, 844],
      [1366, 768],
      [360, 740],
      [1440, 900],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(180);
      if (
        await p.evaluate(
          () =>
            document.body.scrollWidth > innerWidth ||
            document.querySelector(".controls").getBoundingClientRect().bottom >
              innerHeight,
        )
      )
        throw Error("Layout overflow " + id + " " + width);
      console.log(
        id,
        width,
        await p.evaluate(() => [
          document.body.scrollWidth,
          document.body.scrollHeight,
          Math.round(
            document.querySelector(".controls").getBoundingClientRect().bottom,
          ),
        ]),
      );
      if ([2, 4, 7].includes(id) && [390, 1366].includes(width)) {
        await p.waitForTimeout(650);
        await p.screenshot({
          path: "../v" + id + "-" + width + ".jpg",
          fullPage: true,
        });
      }
    }
  }
} finally {
  await browser.close();
}
