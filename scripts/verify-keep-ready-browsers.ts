import { chromium, type Page } from "playwright";
import { strict as assert } from "node:assert";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const browser = await chromium.launch({ headless: true });
const screenshotDir = resolve("output/playwright/party"); mkdirSync(screenshotDir, { recursive: true });
const cases = [
  { game: "dd", name: "秒懂", code: ".dd-code b", create: "[data-testid=dd-create]", claim: "[data-testid=dd-claim]", ready: "[data-testid=dd-ready]", readySeat: ".dd-seat.ready", change: "[data-testid=dd-count-3]" },
  { game: "tw", name: "双胞胎", code: ".tw-code b", create: ".tw-start .tw-primary", claim: ".tw-start .tw-primary", ready: ".tw-dock-lobby .tw-secondary, .tw-dock-lobby .tw-primary", readySeat: ".tw-seats li.ready", change: "button[aria-label=增加人数]" },
] as const;
async function open(game: string): Promise<Page> {
  const page = await browser.newPage();
  await page.goto(`${base}/?game=${game}`);
  return page;
}
try {
  for (const test of cases) {
    const host = await open(test.game);
    await host.getByPlaceholder("你的名字").fill("房主");
    await host.locator(test.create).click();
    const code = (await host.locator(test.code).first().innerText()).trim();
    assert.match(code, /^[A-HJ-NP-Z2-9]{4}$/);
    const guest = await browser.newPage();
    await guest.goto(`${base}/?game=${test.game}&room=${code}`);
    await guest.getByPlaceholder("你的名字").fill("朋友");
    await guest.locator(test.claim).click();
    await guest.locator(test.ready).filter({ hasText: "准备" }).first().click();
    await guest.locator(test.readySeat).filter({ hasText: "朋友" }).waitFor();
    await host.locator(test.change).click();
    await guest.getByRole("status").filter({ hasText: "你仍保持已准备" }).waitFor({ timeout: 5000 });
    await guest.screenshot({ path: resolve(screenshotDir, `keep-ready-${test.game}.png`) });
    if (test.game === "dd") await guest.locator(".dd-note").filter({ hasText: "3 人局" }).waitFor();
    else await guest.locator(".tw-seats li").nth(3).waitFor();
    await guest.locator(test.readySeat).filter({ hasText: "朋友" }).waitFor();
    assert.match(await guest.locator(test.readySeat).filter({ hasText: "朋友" }).innerText(), /已准备/);
    if (test.game === "dd") {
      await host.locator("[data-testid=dd-family]").click();
      assert.match(await guest.locator(test.readySeat).filter({ hasText: "朋友" }).innerText(), /已准备/);
    }
    console.log(`PASS: ${test.name} two browsers kept guest ready after host changed settings (${code})`);
    await host.close(); await guest.close();
  }
} finally { await browser.close(); }
