import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const out = resolve("output/playwright/party"); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const contexts = await Promise.all([390, 360, 390, 390].map(width => browser.newContext({ viewport: { width, height: width === 360 ? 740 : 844 }, permissions: ["microphone"] })));
const pages = await Promise.all(contexts.map(c => c.newPage()));
try {
  const [host, guest, third, fourth] = pages;
  await host.goto(base + "/?party=new"); await host.locator(".party-lobby").waitFor();
  const code = new URL(host.url()).searchParams.get("party"); assert.match(code ?? "", /^[A-HJ-NP-Z2-9]{4}$/);
  await host.screenshot({ path: resolve(out, "lobby-390x844.png"), fullPage: true });
  for (const page of [guest, third, fourth]) { await page.goto(base + "/?party=" + code); await page.locator(".party-lobby").waitFor(); }
  await host.waitForFunction(() => (window as any).__partyVoicePeers?.size === 3, undefined, { timeout: 20000 });
  await guest.screenshot({ path: resolve(out, "lobby-360x740.png"), fullPage: true });
  for (const page of [host, guest]) assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await host.getByRole("button", { name: /成员 4\/4/ }).click();
  await host.locator(".party-people .party-person").nth(1).getByRole("button", { name: "转让房主" }).click();
  await guest.getByRole("button", { name: /成员 4\/4/ }).click();
  await guest.locator(".party-people .party-person").nth(3).getByRole("button", { name: "移出" }).click();
  await fourth.getByText("你已被房主移出派对房").waitFor();
  await guest.reload(); await guest.locator(".party-lobby").waitFor();
  await guest.waitForFunction(() => (window as any).__partyVoicePeers?.size === 2, undefined, { timeout: 20000 });
  await guest.locator(".party-games button").filter({ hasText: "秒懂" }).click();
  await guest.getByRole("button", { name: "带大家进入游戏" }).click();
  for (const page of [host, guest, third]) await page.locator(".dd-main").waitFor({ timeout: 20000 });
  await guest.getByRole("button", { name: "回派对房", exact: true }).first().click();
  for (const page of [host, guest, third]) await page.locator(".party-lobby").waitFor({ timeout: 15000 });
  console.log(`PASS: 4 mobile browsers ${code}: invite, transfer, kick, reconnect, game, same party; 390 and 360 screenshots`);
} finally { await browser.close(); }
