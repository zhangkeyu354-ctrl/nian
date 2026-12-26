import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
});
try {
  const p = await browser.newPage({ viewport: { width: 375, height: 812 } });
  p.on("pageerror", (e) => console.error(e.message));
  p.setDefaultTimeout(20000);
  let base = process.env.HALL_URL || "http://127.0.0.1:5198";
  if (process.env.CLEVER_DIRECT) {
    await p.goto(base + "/clever/station.html");
  } else {
    await p.goto(base, { waitUntil: "domcontentloaded", timeout: 90000 });
    await p.locator("[data-testid=cart-clever]").first().click();
  }
  if (p.url().endsWith("station.html")) await p.click("#go");
  await p.waitForSelector(".die.live");
  await p.waitForTimeout(700);
  await p.screenshot({ path: "../clever-mobile.png", fullPage: true });
  const click = async (x) =>
    p
      .locator(x)
      .first()
      .evaluate((el) => el.click());
  const state = () =>
    p.evaluate(() => JSON.parse(window.render_game_to_text()));
  const pick = async () => {
    await click(".legal");
    if (await p.locator("[open] [data-a^=pick]").count())
      await click("[data-a^=pick]");
  };
  let before = await state();
  await pick();
  await click("[data-a=close]");
  assert.deepEqual(await state(), before);
  await pick();
  await click("[data-a=ok]");
  before = await state();
  await p.reload();
  await p.waitForSelector(".die");
  assert.deepEqual(await state(), before);
  for (let i = 0; i < 160; i++) {
    let { state: s } = await state();
    if (s.phase === "end") break;
    if (await p.locator(".legal").count()) await pick();
    else await click("[data-a=go]");
    if (await p.locator("[open] [data-a=ok]").count())
      await click("[data-a=ok]");
  }
  assert.equal((await state()).state.phase, "end");
  await p.waitForTimeout(500);
  await p.screenshot({ path: "../clever-end.png" });
  await click("article button");
  await click("[data-a=ok]");
  assert.equal((await state()).state.round, 1);
  console.log("PASS cancel, save, full solo, restart");
} finally {
  await browser.close();
}
