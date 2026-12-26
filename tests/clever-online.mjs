import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
});
const base = process.env.HALL_URL || "http://127.0.0.1:5187";
const errors = [];
try {
  const a = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const b = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (const p of [a, b]) {
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    p.setDefaultTimeout(18000);
  }
  await a.goto(base + "/clever/station.html");
  await a.click("#createRoom");
  await a.fill("[name=nickname]", "青禾");
  await a.click("#enter button");
  await a.waitForSelector("#launch");
  assert.ok(await a.isDisabled("#launch"));
  await b.goto(a.url());
  await b.fill("[name=nickname]", "山川");
  await b.click("#enter button");
  await b.waitForSelector("#share");
  await b.screenshot({ path: "../room-mobile.png" });
  await a.click("#launch");
  await b.waitForSelector("[data-a=mine]");
  await a.waitForSelector(".legal");
  const state = (p) =>
    p.evaluate(() => JSON.parse(window.render_game_to_text()).state);
  assert.deepEqual(await state(a), await state(b));
  await b.click("[data-a=mine]");
  await b.click("[data-a=close]");
  await a.locator(".legal").first().click();
  if (await a.locator("[data-a^=pick]").count())
    await a.locator("[data-a^=pick]").first().click();
  // 房主落笔，另一台也要看到骰子重掷的演出
  await b.evaluate(() => {
    window.inkSeen = 0;
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      window.inkSeen++;
      return clear.apply(this, args);
    };
  });
  await a.click("dialog [data-a=ok]");
  await b.waitForFunction(() => window.inkSeen > 5);
  await b.waitForFunction(
    () => JSON.parse(window.render_game_to_text()).state.step === 1,
  );
  await b.reload();
  await b.waitForSelector("[data-a=mine]");
  assert.deepEqual(await state(a), await state(b));
  await a.screenshot({ path: "../online-desk.png" });
  for (let i = 0; i < 250; i++) {
    const s = await state(a);
    if (s.phase === "end") break;
    const p = s.who === 0 ? a : b;
    await p.waitForFunction(
      (prev) =>
        window.render_game_to_text() &&
        JSON.stringify(JSON.parse(window.render_game_to_text()).state) === prev,
      JSON.stringify(s),
    );
    await p.evaluate(() => {
      const click = (q) => document.querySelector(q)?.click();
      if (document.querySelector("main .legal")) {
        click("main .legal");
        click("dialog[open] [data-a^=pick]");
      } else click("main [data-a=go]");
      click("dialog[open] [data-a=ok]");
    });
    await a.waitForFunction(
      (prev) =>
        JSON.stringify(JSON.parse(window.render_game_to_text()).state) !== prev,
      JSON.stringify(s),
    );
    if (i === 5) await b.screenshot({ path: "../online-mobile.png" });
  }
  await b.waitForSelector(".result");
  assert.equal((await state(a)).phase, "end");
  assert.deepEqual(await state(a), await state(b));
  await a.click("[data-a=rematch]");
  await a.click("dialog [data-a=ok]");
  await b.waitForSelector("[data-a=mine]");
  assert.equal((await state(b)).round, 1);
  assert.deepEqual(errors, []);
  console.log(
    "PASS two browsers, invite, synchronization, refresh, full game, rematch",
  );
} finally {
  await browser.close();
}
