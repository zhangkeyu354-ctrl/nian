import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const out = resolve("output/playwright/party"); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ ...(process.env.PW_CHROME ? { executablePath:process.env.PW_CHROME } : {}), headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const contexts = await Promise.all([390, 360, 390, 390].map(width => browser.newContext({ viewport: { width, height: width === 360 ? 740 : 844 }, permissions: ["microphone"] })));
const pages = await Promise.all(contexts.map(c => c.newPage()));
try {
  const [host, guest, third, fourth] = pages;
  await host.goto(base + "/?party=new&choose=1"); await host.getByRole("radio",{name:/语音房/}).check(); await host.getByRole("button",{name:"开麦加入",exact:true}).click(); await host.locator(".party-lobby").waitFor();
  const code = new URL(host.url()).searchParams.get("party"); assert.match(code ?? "", /^[A-HJ-NP-Z2-9]{4}$/);
  await host.screenshot({ path: resolve(out, "lobby-390x844.png") });
  for (const page of [guest, third, fourth]) { await page.goto(base + "/?party=" + code); await page.getByRole("button",{name:"闭麦加入（只听）",exact:true}).click(); await page.locator(".party-lobby").waitFor(); }
  await host.locator(".party-toast").waitFor();
  const toastAboveContent = await host.evaluate(() => document.querySelector('.party-toast')!.getBoundingClientRect().bottom <= document.querySelector('.party-intro')!.getBoundingClientRect().top);
  assert.equal(toastAboveContent, true, "member change notice must not cover lobby text");
  await host.waitForFunction(() => (window as any).__partyVoicePeers?.size === 3, undefined, { timeout: 20000 });
  await host.locator(".party-toast").waitFor({ state: "hidden" });
  await guest.screenshot({ path: resolve(out, "lobby-360x740.png") });
  await guest.getByRole("button", { name: "语音控制" }).click();
  await guest.locator(".party-voice-sheet").waitFor();
  await guest.waitForTimeout(280);
  assert.equal(await guest.locator(".party-voice-sheet").evaluate(e => e.getBoundingClientRect().right <= innerWidth), true);
  await guest.screenshot({ path: resolve(out, "voice-360x740.png") });
  await guest.locator(".party-voice-backdrop").click({ position: { x: 5, y: 5 } });
  for (const page of [host, guest]) assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  for (const page of [host, guest]) {
    const overlap = await page.evaluate(() => { const a = document.querySelector('.party-code-button, .party-home')!.getBoundingClientRect(), b = document.querySelector('.party-people-toggle')!.getBoundingClientRect(), c = document.querySelector('.party-voice-trigger')!.getBoundingClientRect(); return a.right > b.left || b.right > c.left; });
    assert.equal(overlap, false, "party header controls must not overlap");
  }
  await host.getByRole("button", { name: /成员 4\/4/ }).click();
  await host.locator(".party-people .party-person").nth(1).getByRole("button", { name: /管理/ }).click();
  await host.locator(".party-people .party-person").nth(1).getByRole("button", { name: "转让房主" }).click();
  await host.locator(".party-toast").filter({ hasText: "成为房主" }).waitFor();
  await guest.getByRole("button", { name: /成员 4\/4/ }).click();
  await guest.waitForTimeout(280);
  await guest.screenshot({ path: resolve(out, "members-360x740.png") });
  await guest.locator(".party-people .party-person").nth(3).getByRole("button", { name: /管理/ }).click();
  await guest.locator(".party-people .party-person").nth(3).getByRole("button", { name: "移出成员" }).click();
  await guest.getByRole("button", { name: "确认移出" }).click();
  await host.locator(".party-toast").filter({ hasText: "离开房间" }).waitFor();
  await fourth.getByRole("alert").filter({hasText:"你已被房主移出房间"}).waitFor();
  assert.equal(await fourth.evaluate(room => localStorage.getItem("party:" + room), code), null, "kicked member credential must be removed");
  await guest.reload(); await guest.locator(".party-lobby").waitFor();
  assert.equal(await guest.evaluate(() => (window as any).__partyVoicePeers?.size), 0);
  await guest.locator(".party-voice-choice-inline").getByRole("button", { name: "闭麦加入（只听）", exact: true }).click();
  await guest.waitForFunction(() => (window as any).__partyVoicePeers?.size === 2, undefined, { timeout: 20000 });
  await guest.locator(".party-games button").filter({ hasText: "秒懂" }).click();
  await guest.locator(".party-detail").waitFor();
  await guest.waitForTimeout(350);
  await guest.screenshot({ path: resolve(out, "detail-360x740.png") });
  await guest.getByRole("button", { name: "带大家进入游戏" }).click();
  await guest.locator(".party-launch").waitFor();
  await guest.waitForTimeout(350);
  await guest.screenshot({ path: resolve(out, "launch-360x740.png") });
  await host.locator(".party-people").waitFor({ state:"hidden" });
  for (const page of [host, guest, third]) {
    const tutorial = page.getByRole("button", {name:"我看懂了",exact:true});
    await tutorial.click({ trial:true });
    await tutorial.click();
  }
  for (const page of [host, guest, third]) await page.getByTestId("dd-room-code").waitFor();
  const childHosts = [];
  for (const page of [host, guest, third]) if (await page.getByTestId("dd-count-3").isVisible()) childHosts.push(page);
  assert.equal(childHosts.length,1,"秒懂候场只有一个通过真实可见控件识别出的子桌房主");
  const [childHost] = childHosts;
  await childHost.getByTestId("dd-count-3").click();
  for (const page of [host, guest, third]) {
    const ready = page.getByRole("button",{name:"准备",exact:true});
    if(await ready.isVisible()) await ready.click();
  }
  await childHost.getByTestId("dd-start").click();
  for (const page of [host, guest, third]) await page.locator(".dd-main").waitFor({ timeout: 20000 });
  await guest.locator(".party-back-mini").click();
  for (const page of [host, guest, third]) await page.locator(".party-lobby").waitFor({ timeout: 15000 });
  await fourth.reload();
  await fourth.getByRole("button", { name: "闭麦加入（只听）", exact: true }).click();
  await fourth.locator(".party-lobby").waitFor({ timeout: 15000 });
  await guest.getByRole("button", { name: /成员 4\/4/ }).waitFor();
  const replacement = await contexts[3].newPage();
  await replacement.goto(base + "/?party=" + code);
  await replacement.locator(".party-lobby").waitFor({ timeout: 15000 });
  await fourth.getByRole("alert").filter({hasText:"此房间身份已在另一处打开"}).waitFor();
  await replacement.waitForTimeout(1000);
  await replacement.locator(".party-lobby").waitFor();
  await guest.getByRole("button", { name: /成员 4\/4/ }).waitFor();
  console.log(`PASS: 4 mobile browsers ${code}: invite, transfer, kick, reconnect, game, same party; 390 and 360 screenshots`);
} finally { await browser.close(); }
