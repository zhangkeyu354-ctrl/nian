import { chromium } from "playwright";
import assert from "node:assert/strict";
import { start } from "../apps/web/public/clever/engine.js";
const b = await chromium.launch({ executablePath: chromium.executablePath() });
try {
  const errors = [];
  for (const [width, height] of [
    [390, 844],
    [1366, 768],
  ]) {
    const p = await b.newPage({ viewport: { width, height } });
    p.setDefaultTimeout(3000);
    p.on("pageerror", (e) => errors.push(e.message));
    const s = start(0, 1);
    s.dice = [4, 3, 6, 1, 2, 5];
    s.people[0].grid.blue[1] = [1, 1, 1, 0];
    await p.addInitScript(
      (g) => localStorage.setItem("clever.adults.v1", JSON.stringify(g)),
      s,
    );
    await p.goto(
      (process.env.HALL_URL || "http://127.0.0.1:5187") + "/clever/table.html",
    );
    await p.click("[data-a=d1]");
    assert.equal(await p.locator(".toTray").count(), 2);
    assert.equal(await p.locator(".keep").count(), 3);
    await p.screenshot({ path: "../selected" + width + ".png" });
    await p.click('[data-a="zoom:blue"]');
    await p.click("dialog .legal");
    await p.click("dialog [data-a=close]");
    assert.equal(await p.locator(".toTray").count(), 2);
    await p.click("main .legal");
    await p.click("dialog [data-a=ok]");
    await p.waitForTimeout(950);
    assert.equal(await p.locator(".chain").count(), 1);
    assert.equal(await p.locator(".chain .legal").count(), 12);
    await p.screenshot({ path: "../chain" + width + ".png" });
    const finish = start(0, 4);
    finish.phase = "end";
    finish.people[0].grid.orange[0][0] = 5;
    finish.people[1].grid.purple[0][0] = 5;
    finish.people[2].grid.orange[0][0] = 2;
    finish.people[2].grid.purple[0][0] = 3;
    const final = await b.newPage({ viewport: { width, height } });
    await final.addInitScript(
      (g) => localStorage.setItem("clever.adults.v1", JSON.stringify(g)),
      finish,
    );
    await final.goto(p.url());
    await final.waitForSelector(".result");
    assert.equal(await final.locator(".result").count(), 4);
    assert.equal(await final.getByText(/并列第一/).count(), 2);
    assert.equal(await final.evaluate(() => document.body.scrollWidth), width);
    await final.waitForTimeout(900);
    await final.screenshot({
      path: "../rank" + width + ".png",
      fullPage: true,
    });
    await final.close();
    await p.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
