// 房间里打完一整局：选游戏、换计分盘、开局、打完、房间结算、再来一局
import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = process.env.HALL_URL || "http://127.0.0.1:5187";
const shots = process.env.SHOTS;
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
});
const errors = [];
try {
  const open = async (name, width, height) => {
    const c = await browser.newContext({ viewport: { width, height } });
    await c.addInitScript((n) => {
      localStorage.setItem("zl:nickname", n);
      localStorage.cleverFast = "1";
    }, name);
    const p = await c.newPage();
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => errors.push(name + "：" + e.message));
    return p;
  };
  const a = await open("青禾", 390, 844),
    b = await open("山川", 1366, 768);
  const shot = (p, n) => shots && p.screenshot({ path: shots + "/" + n + ".png" });
  await a.goto(base + "/?party=new");
  await a.locator(".party-lobby").waitFor();
  const code = new URL(a.url()).searchParams.get("party");
  await b.goto(base + "/?party=" + code);
  await b.locator(".party-lobby").waitFor();
  await a.locator('.party-games button[data-game="clever"]').click();
  await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b])
    await p
      .getByRole("button", { name: "我看懂了" })
      .click({ timeout: 6000 })
      .catch(() => {});
  const table = (p) => p.frameLocator('[data-testid="clever-frame"]');
  await table(a).locator("#board").waitFor();
  await table(b).locator(".boarding").waitFor();
  await shot(a, "lounge-a");
  await shot(b, "lounge-b");
  await table(a).locator("#board").selectOption("2");
  await table(b).getByText("二代 · 经典").waitFor();
  await table(a).locator("#launch:enabled").click();
  for (const p of [a, b]) await table(p).locator(".cell").first().waitFor();
  assert.equal(await table(a).locator('a[href="station.html"]:visible').count(), 0);
  // 牌桌正好铺满顶栏以下，不留空也不超出
  await b.waitForFunction(() => {
    const r = document.querySelector('[data-testid="clever-frame"]').getBoundingClientRect();
    return Math.abs(r.bottom - innerHeight) < 2;
  });
  await shot(a, "play-a");
  await shot(b, "play-b");
  const frame = async (p) =>
    (await p.locator('[data-testid="clever-frame"]').elementHandle()).contentFrame();
  const frames = [await frame(a), await frame(b)];
  const state = (f) =>
    f.evaluate(() => JSON.parse(window.render_game_to_text()).state);
  let end = false;
  for (let i = 0; i < 700 && !end; i++) {
    for (const f of frames)
      await f.evaluate(() => {
        const click = (q) => document.querySelector(q)?.click();
        if (document.querySelector("dialog[open]"))
          return click("dialog [data-a^=pick], dialog [data-a=ok]");
        const s = JSON.parse(window.render_game_to_text()).state;
        if (s.phase === "end") return;
        if (document.querySelector("main .legal")) click("main .legal");
        else click("main [data-a=go]:not(:disabled)");
      });
    await a.waitForTimeout(25);
    end = (await state(frames[0])).phase === "end";
  }
  assert.ok(end, "整局没有打完");
  for (const p of [a, b]) await p.locator(".party-result").waitFor();
  await shot(a, "end-a");
  await shot(b, "end-b");
  await a.locator(".party-result summary").click();
  await a.getByRole("button", { name: "同一批人再来" }).click();
  for (const p of [a, b])
    await p
      .getByRole("button", { name: "我看懂了" })
      .click({ timeout: 2500 })
      .catch(() => {});
  await table(a).locator("#board").waitFor();
  assert.equal(await table(a).locator("#board").inputValue(), "2");
  assert.deepEqual(errors, []);
  console.log("PASS 房间：选盘、开局、整局打完、积分、再来一局");
} catch (e) {
  if (shots)
    for (const [i, c] of browser.contexts().entries())
      await c.pages()[0].screenshot({ path: shots + "/stuck-" + i + ".png" });
  throw e;
} finally {
  await browser.close();
}
