import { strict as assert } from "node:assert";
import { chromium } from "playwright";

const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const browser = await chromium.launch({ headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
try {
  const hostContext = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["microphone"] });
  const guestContext = await browser.newContext({ viewport: { width: 360, height: 740 }, permissions: ["microphone"] });
  const host = await hostContext.newPage(), guest = await guestContext.newPage();
  await host.goto(base + "/?party=new"); await host.locator(".party-lobby").waitFor();
  const code = new URL(host.url()).searchParams.get("party")!;
  await guest.goto(base + "/?party=" + code); await guest.locator(".party-lobby").waitFor();
  await host.getByRole("button", { name: "二维码" }).click();
  const qr = host.getByRole("img", { name: "派对邀请二维码" });
  await qr.waitFor();
  await host.waitForFunction(() => { const img = document.querySelector<HTMLImageElement>('.party-qr img'); return !!img?.complete && img.naturalWidth > 0; });
  assert.equal(await qr.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), true);
  await host.getByRole("button", { name: "关闭二维码" }).click();
  await host.locator(".party-games button").filter({ hasText: "秒懂" }).click();
  await guest.getByText("房主正在看：秒懂").waitFor();
  await host.getByRole("button", { name: "带大家进入游戏" }).click();
  await host.locator(".party-launch").waitFor();
  await host.getByRole("button", { name: "取消开局" }).click();
  for (const page of [host, guest]) { await page.locator(".party-lobby").waitFor(); await page.waitForTimeout(3300); assert.equal(await page.locator(".dd-main").count(), 0); }
  console.log(`PASS: second-round ${code}: QR, shared preview, cancel countdown, both remain in party`);
} finally { await browser.close(); }
