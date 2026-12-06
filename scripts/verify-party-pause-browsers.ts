import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = process.env.BASE ?? "http://127.0.0.1:3334";
const out = process.env.OUT ?? "tmp/party-pause-browsers";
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
  await host.locator('[data-game="ps"]').click();
  await host.getByLabel("用人机补位").check();
  await host.getByRole("button", { name: "带大家进入游戏" }).click();
  for (const page of [host, guest]) await page.getByRole("button", { name: "我看懂了" }).click();
  await guest.getByRole("button", { name: "离开房间" }).click();
  await guest.getByRole("button", { name: "回到原座位" }).waitFor();
  await guest.screenshot({ path: `${out}/guest-paused.png` });
  await host.screenshot({ path: `${out}/host-sees-paused.png` });
  await guest.getByRole("button", { name: "回到原座位" }).click();
  await guest.getByRole("button", { name: "离开房间" }).waitFor();
  await guest.screenshot({ path: `${out}/guest-resumed.png` });
  if (errors.length) throw Error(errors.join("\n"));
  console.log(JSON.stringify({ passed: true, flow: "party PS guest pause and resume", screenshots: out }));
} finally { await browser.close(); }
