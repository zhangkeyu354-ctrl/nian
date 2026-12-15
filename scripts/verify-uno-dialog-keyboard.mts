import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Locator, type Page } from "playwright";

const dir = mkdtempSync(join(tmpdir(), "uno-keyboard-"));
const reserve = createServer();
reserve.listen(0, "127.0.0.1");
await once(reserve, "listening");
const port = (reserve.address() as { port: number }).port;
reserve.close();
await once(reserve, "close");
const base = "http://127.0.0.1:" + port;
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1",
    DBD_DATA_DIR: join(dir, "dbd"), UN_DATA_DIR: join(dir, "un"), PARTY_DATA_DIR: join(dir, "party") },
  stdio: ["ignore", "ignore", "inherit"],
});
const output = process.env.UNO_E2E_OUTPUT;
if (output) mkdirSync(output, { recursive: true });
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [];
const testid = (page: Page, name: string) => page.getByTestId("un-" + name);
const focused = (el: Locator) => el.evaluate((element) => document.activeElement === element);
const hit = (el: Locator) => el.evaluate((element) => {
  const r = element.getBoundingClientRect();
  return element.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
});
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 40; i++) {
    if (await focused(target)) return;
    await page.keyboard.press("Tab");
  }
  assert.fail("Tab 无法到达托管入口");
}
try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* Startup. */ }
    if (i === 99) throw Error("UNO 本机测试服务器未就绪");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  for (const [width, height] of [[1366, 768], [390, 844], [375, 667]]) {
    const contexts = await Promise.all([0, 1].map(() => browser.newContext({
      viewport: { width, height }, isMobile: width < 600, hasTouch: width < 600,
    })));
    try {
      const [host, guest] = await Promise.all(contexts.map((c) => c.newPage()));
      for (const page of [host, guest]) {
        page.on("pageerror", (e) => errors.push(e.message));
        page.setDefaultTimeout(15_000);
      }
      await host.goto(base + "/?game=un", { waitUntil: "domcontentloaded" });
      await host.waitForURL(/room=[A-Z2-9]{4}/);
      await guest.goto(host.url(), { waitUntil: "domcontentloaded" });
      for (const [page, name] of [[host, "键盘房主"], [guest, "键盘队友"]] as const) {
        await testid(page, "name").fill(name);
        await testid(page, "claim").click();
        await testid(page, "lobby").waitFor();
      }
      await testid(host, "start").click();
      await testid(host, "game").waitFor();
      await testid(guest, "game").waitFor();
      const trigger = host.getByRole("button", { name: "处理 键盘队友 的托管" });
      const seat = await trigger.getAttribute("data-testid");
      assert(seat);
      const dialog = host.getByRole("dialog", { name: "键盘队友 好像挂机了？" });
      const action = dialog.getByTestId("un-takeover");
      const cancel = dialog.getByRole("button", { name: "取消", exact: true });
      const safe = host.getByRole("button", { name: "规则", exact: true });
      await tabTo(host, trigger);
      assert(await hit(trigger), "托管入口被遮挡");
      await host.keyboard.press("Enter");
      await dialog.waitFor();
      assert(await focused(cancel), "弹层没有先聚焦安全取消");
      await host.waitForTimeout(300); // Allow fixed entry animation to settle before coordinate checks.
      assert(await hit(action), "托管确认被遮挡");
      await host.keyboard.press("Tab");
      assert(await focused(action), "Tab 未从末尾循环回首项");
      await host.keyboard.press("Shift+Tab");
      assert(await focused(cancel), "Shift+Tab 未从首项循环到末尾");
      await host.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert(await focused(trigger), "Esc 后没有回到原入口");
      await host.keyboard.press("Space");
      await dialog.waitFor();
      if (output) await host.screenshot({ path: join(output, `uno-afk-${width}x${height}.png`) });
      await host.keyboard.press("Enter"); // Safe initial focus means Enter cancels.
      await dialog.waitFor({ state: "hidden" });
      assert(await focused(trigger), "键盘取消后没有回到原入口");
      await host.keyboard.press("Space");
      await dialog.waitFor();
      await host.keyboard.press("Tab");
      assert(await focused(action));
      await host.keyboard.press(width === 390 ? "Enter" : "Space");
      await host.getByTestId(seat).locator(".un-tag-bot").waitFor();
      assert(await focused(safe), "确认托管后没有回到可用的规则按钮");
      console.log(`PASS UNO ${width}x${height}: keyboard send, safe initial focus, Tab/Shift+Tab, Escape and cancel restore, post-takeover fallback`);
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  }
  assert.deepEqual(errors, [], "浏览器页面异常");
} finally {
  await browser.close();
  if (server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
  rmSync(dir, { recursive: true, force: true });
}
