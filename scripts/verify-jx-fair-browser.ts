// 4 个独立移动浏览器，真实 WebSocket + 真 45 秒倒计时；不修改服务器/房间时间。
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const url = process.env.JX_URL ?? "http://127.0.0.1:3000", out = process.env.SHOTS ?? "/tmp/jx-edge";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errors: string[] = [];
const main = ".jx-main > .jx-dock .jx-main-btn:not([disabled])";
async function open(name: string) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
  page.setDefaultTimeout(9000);
  page.on("pageerror", e => errors.push(name + ": " + e.message));
  return page;
}
const pages = await Promise.all([0,1,2,3].map(p => open("玩家" + p)));
async function screenshot(page: Page, name: string) { await page.screenshot({ path: out + "/" + name + ".png" }); }
try {
  const A = pages[0];
  await A.goto(url + "/?game=jx"); await A.fill(".jx-form input", "末秒房主"); await A.click("text=创建房间"); await A.waitForSelector(".jx-code");
  const code = (await A.textContent(".jx-code b"))!.trim();
  for (let i=1;i<4;i++) {
    const p=pages[i]; await p.goto(url + "/?game=jx&room=" + code); await p.fill(".jx-form input", "末秒玩家"+i); await p.click("text=坐进房间"); await p.waitForSelector(".jx-lobby");
  }
  for (const p of pages) if (await p.locator("text=我准备好了").count()) await p.click("text=我准备好了");
  await A.click(".jx-dock >> text=开始");
  for (let t=0;t<3;t++) {
    for (const p of pages) await p.waitForSelector(".phase-choose");
    const chooser = (await Promise.all(pages.map(async p => [p, await p.locator(".phase-choose .jx-options button:not([disabled])").count()] as const))).find(([, n]) => n > 0)?.[0];
    assert(chooser, "有玩家可以选择话题");
    await chooser.locator(".phase-choose .jx-options button:not([disabled])").first().click();
    for (let i=0;i<4;i++) {
      const p=pages[i]; await p.waitForSelector(".phase-write .jx-field input");
      for (let k=0;k<3;k++) {
        await p.locator("button.jx-cell.empty:not(.draft)").first().click();
        await p.fill(".jx-field input", `玩家${i}词${t}${k}`);
      }
      await p.locator(main).click();
    }
  }
  for (const p of pages) await p.waitForSelector(".phase-call");
  const callerIndex = (await Promise.all(pages.map(p=>p.locator(".phase-call .jx-cell.hot").count()))).findIndex(n=>n>0);
  assert(callerIndex>=0);
  const caller=pages[callerIndex], claimant=pages[(callerIndex+1)%4], watcher=pages[(callerIndex+2)%4], other=pages[(callerIndex+3)%4];
  await caller.locator(".jx-cell.hot").first().click(); await caller.locator(main).click();
  await claimant.waitForSelector(".phase-match");
  await claimant.locator(".jx-cell.hot").first().click();
  await claimant.waitForFunction(() => document.querySelector(".jx-timer")?.textContent === "1", null, { timeout: 50_000 });
  await screenshot(claimant,"01-剩1秒");
  await claimant.locator(main).click({ timeout: 700 });
  await watcher.waitForSelector("text=不一样吧");
  await watcher.waitForSelector(".jx-tip:has-text('质疑时间')");
  const renewed = Number(await watcher.locator(".jx-timer").textContent());
  assert(renewed >= 18 && renewed <=20, "末秒认领后完整新窗口: " + renewed);
  assert.equal(await claimant.locator(".jx-cell.hot").count(), 0, "认领锁定");
  await screenshot(watcher,"02-独立质疑窗口");
  await caller.locator("text=看完了，继续").click();
  assert(await watcher.locator("text=不一样吧").count(), "喊词者单独确认不能结算");
  await watcher.reload(); await watcher.waitForSelector(".phase-match");
  assert(await watcher.locator("text=不一样吧").count(), "重连后仍有质疑按钮");
  const reconnectRemaining = Number(await watcher.locator(".jx-timer").textContent());
  assert(reconnectRemaining > 0 && reconnectRemaining <= renewed, "刷新未重启新窗口");
  await screenshot(watcher,"03-重连保留质疑");
  await watcher.locator("text=不一样吧").click();
  for (const p of [watcher, claimant, other]) await p.locator("text=看完了，继续").click();
  await caller.waitForSelector(".phase-vote .jx-ballot"); await screenshot(caller,"04-投票");
  await caller.locator(".jx-ballot button:has-text('不算')").click();
  await other.locator(".jx-ballot button:has-text('不算')").click();
  await caller.waitForSelector(".jx-show.none");
  await screenshot(caller,"05-错误配对没有分");
  assert.deepEqual(errors, []);
  console.log(`PASS 真浏览器4人，最后1秒仍给${renewed}秒质疑，刷新后${reconnectRemaining}秒；叫题者单独确认未结束；错误配对全员否决。`);
} finally { await browser.close(); }
