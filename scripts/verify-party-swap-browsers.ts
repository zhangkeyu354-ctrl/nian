import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = process.env.BASE ?? "http://127.0.0.1:3334";
const out = process.env.OUT ?? "tmp/party-swap-browsers";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const context = async () => browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const host = await (await context()).newPage();
const guest = await (await context()).newPage();
const errors: string[] = [];
for (const page of [host, guest]) page.on("pageerror", e => errors.push(e.message));
try {
  await host.goto(base + "/?party=new");
  await host.locator(".party-lobby").waitFor();
  await guest.goto(host.url());
  await guest.locator(".party-lobby").waitFor();
  await guest.getByRole("button", { name: "换到 4 号空座位" }).click();
  await guest.locator('.party-seat-strip .party-avatar-v2[title^="4 号"]').waitFor();
  await host.locator('.party-seat-strip .party-avatar-v2[title^="4 号"]').click();
  await host.getByRole("button", { name: /请求与.*交换座位/ }).click();
  await guest.getByRole("alertdialog", { name: "交换座位请求" }).waitFor();
  await guest.screenshot({ path: `${out}/guest-swap-offer.png` });
  await guest.getByRole("button", { name: "同意交换" }).click();
  await host.locator('.party-seat-strip .party-avatar-v2.is-me[title^="4 号"]').waitFor();
  await guest.locator('.party-seat-strip .party-avatar-v2.is-me[title^="1 号"]').waitFor();
  await host.screenshot({ path: `${out}/host-swapped.png` });
  await guest.screenshot({ path: `${out}/guest-swapped.png` });
  if (errors.length) throw Error(errors.join("\n"));
  console.log(JSON.stringify({ passed: true, flow: "empty seat move and consented swap", screenshots: out }));
} finally { await browser.close(); }
