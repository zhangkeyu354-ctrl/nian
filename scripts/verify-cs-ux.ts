import { strict as assert } from "node:assert";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";
import { pixelStats } from "./screenshot-check.ts";

const base = process.env.CS_TEST_BASE_URL ?? "http://127.0.0.1:3407";
const output = process.env.OUT ?? "output/cs-ux";
const mobile = { width: 390, height: 844 };
const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
mkdirSync(output, { recursive: true });
const selectedModes = process.argv.slice(2);
const results: object[] = [];

async function capture(page: Page, name: string) {
  await page.locator("#boot").waitFor({ state: "hidden" });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll<HTMLImageElement>(".cs-evidence img")].map((image) => image.decode().catch(() => {})));
  });
  const png = await page.screenshot({ path: `${output}/${name}.png`, animations: "disabled" });
  const { width, height } = page.viewportSize()!;
  const stats = await pixelStats(page, png, { x: 0, y: 0, width, height });
  assert(stats.std > 10 && stats.busy > 0.03, name);
}
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const trigger = (page: Page) => page.locator(".cs-case-trigger");
const cards = (page: Page) => page.locator(".cs-public-evidence .cs-evidence");
const reset = (page: Page) => button(page, "一键恢复全部证物");
const pressTwice = async (page: Page, index: number) => {
  const card = cards(page).nth(index);
  await card.evaluate((el) => el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }));
  assert(await card.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  }), "evidence card tap target is covered");
  const box = (await card.boundingBox())!;
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.touchscreen.tap(point.x, point.y);
  await page.touchscreen.tap(point.x, point.y);
};
async function noOverflow(page: Page) {
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "page overflow");
  assert(await page.locator(".cs-app").evaluate((app) => app.scrollWidth <= app.clientWidth + 1), "game overflow");
}

async function play(mode: string) {
  const party = mode === "party";
  const contexts = await Promise.all(Array.from({ length: 4 }, () => browser.newContext({
    viewport: mobile, isMobile: true, hasTouch: true, permissions: party ? ["microphone"] : [],
  })));
  const pages = await Promise.all(contexts.map((context) => context.newPage()));
  const [host, ...guests] = pages;
  const errors: string[] = [];
  for (const page of pages) page.on("pageerror", (error) => errors.push(error.message));
  host.setDefaultTimeout(15_000);
  try {
    let code: string;
    if (party) {
      await host.goto(base + "/?party=new");
      await host.locator(".party-lobby").waitFor();
      code = new URL(host.url()).searchParams.get("party")!;
      for (const guest of guests) {
        await guest.goto(base + "/?party=" + code);
        await guest.locator(".party-lobby").waitFor();
      }
      await host.locator('.party-games button[data-game="cs"]').click();
      await host.locator(".party-start-button").click();
      await Promise.all(pages.map(async (page) => {
        await button(page, "我看懂了").click();
        await page.locator(".cs-lobby").waitFor();
      }));
    } else {
      await host.goto(base + "/?game=crime-scene");
      await host.getByPlaceholder("输入昵称").fill("鉴证组");
      await button(host, "创建房间").click();
      code = (await host.locator(".cs-lobby-code b").innerText()).trim();
      for (const [index, guest] of guests.entries()) {
        await guest.goto(base + "/?game=crime-scene&room=" + code);
        await guest.getByPlaceholder("输入昵称").fill(`调查组 ${index + 1}`);
        await button(guest, "加入").click();
        await guest.locator(".cs-lobby").waitFor();
      }
      await host.locator(".cs-settings select").nth(1).selectOption("online");
    }
    await button(host, "开始游戏").click();
    await host.getByRole("dialog", { name: "鉴证专家操作说明" }).waitFor();
    if (!party) await capture(host, "phone-forensic-guide");
    await host.getByText("不再自动显示").click();
    await button(host, "知道了").click();
    await Promise.all(guests.map((page) => button(page, "跳过教学").click()));
    await host.locator(".cs-locations button").first().click();
    await Promise.race(guests.map((page) => page.locator(".cs-night-pick").waitFor()));
    let killer: Page | undefined;
    for (const guest of guests) if (await guest.locator(".cs-night-pick").count()) killer = guest;
    assert(killer);
    const detective = guests.find((page) => page !== killer)!;
    const ownRows = killer.locator(".cs-night-pick > .cs-card-row");
    assert.equal(await ownRows.locator("button").count(), 8);
    const reference = killer.locator(".cs-night-reference");
    assert.equal(await reference.locator(".cs-evidence").count(), 16);
    assert.equal(await reference.locator("button").count(), 0);
    assert.equal(await detective.locator(".cs-night-reference").count(), 0);
    await noOverflow(killer);
    if (!party) {
      await killer.evaluate(() => scrollTo(0, 0));
      await capture(killer, "phone-killer");
      await killer.evaluate(() => scrollTo(0, 300));
      await capture(killer, "phone-killer-reference");
    }
    await ownRows.nth(0).locator("button").first().dblclick();
    await ownRows.nth(1).locator("button").first().tap();
    assert.equal(await killer.locator(".is-noted").count(), 0);
    const [clue, means] = await ownRows.locator('button[aria-pressed="true"]').evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")!));
    await button(killer, "确认作案证据").click();
    await trigger(detective).waitFor({ timeout: 80_000 });
    await trigger(host).click();
    await host.getByText(/还需放置 6 个标记/).waitFor();
    if (!party) {
      await button(host, "关闭案件板").click();
      await host.locator(".cs-game-content").evaluate((el) => { el.scrollTop = 0; });
      await capture(host, "phone-forensic-phase");
      await button(host, "操作说明").click();
      await host.getByRole("dialog", { name: "鉴证专家操作说明" }).waitFor();
      await host.keyboard.press("Escape");
      await trigger(host).click();
    }
    const mark = async (index: number) => {
      await host.locator(".cs-case-sheet .cs-tile").nth(index).locator(".cs-tile-options button:enabled").first().click();
      await button(host, "确认放下").click();
    };
    await mark(0);
    await trigger(detective).locator("i").waitFor();
    if (!party) await capture(detective, "phone-investigator");
    else {
      const voice = detective.getByRole("button", { name: /^语音控制/ });
      await voice.waitFor();
      const voiceBox = (await voice.boundingBox())!;
      const boardBox = (await trigger(detective).boundingBox())!;
      assert(voiceBox.y + voiceBox.height < boardBox.y);
      await capture(detective, "phone-party");
      await voice.click();
      await detective.getByRole("dialog", { name: "语音控制" }).waitFor();
      await detective.locator(".party-voice-backdrop").click({ position: { x: 8, y: 8 } });
    }
    await trigger(detective).click();
    await detective.getByRole("dialog", { name: "案件板" }).waitFor();
    if (!party) await capture(detective, "phone-board");
    await button(detective, "关闭案件板").click();
    assert.equal(await trigger(detective).locator("i").count(), 0);
    await trigger(detective).click();
    const handle = await detective.locator(".cs-case-handle .cs-drawer-grip").boundingBox();
    assert(handle);
    const touch = await detective.context().newCDPSession(detective);
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: handle.x + 5, y: handle.y + 2 }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: handle.x + 5, y: handle.y + 80 }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await touch.detach();
    await detective.getByRole("dialog", { name: "案件板" }).waitFor({ state: "hidden" });
    await trigger(detective).click();
    await button(detective, "收起案件板").click({ position: { x: 15, y: 80 } });
    await trigger(detective).focus();

    const firstGroupIsMine = await detective.locator(".cs-public-evidence .cs-player").first().locator(".cs-me").count();
    const otherCard = firstGroupIsMine ? 8 : 0;
    await pressTwice(detective, otherCard);
    await cards(detective).nth(otherCard).locator(".is-noted").waitFor();
    assert.equal(await detective.locator(".is-noted").count(), 1);
    assert.equal(await detective.locator(".cs-accuse-bar").count(), 0);
    assert.equal(await host.locator(".is-noted").count(), 0);
    assert.equal(await killer.locator(".is-noted").count(), 0);
    await pressTwice(detective, otherCard);
    assert.equal(await detective.locator(".is-noted").count(), 0);
    await pressTwice(detective, 0);
    await pressTwice(detective, 1);
    await detective.locator(".cs-game-content").evaluate((el) => { el.scrollTop = 0; });
    const notes = await detective.locator(".is-noted .cs-note-back strong").allTextContents();
    assert.equal(notes.length, 2);
    await detective.reload();
    await trigger(detective).waitFor();
    assert.deepEqual(await detective.locator(".is-noted .cs-note-back strong").allTextContents(), notes);
    if (!party) await capture(detective, "phone-evidence-notes");
    await reset(detective).click();
    assert.equal(await detective.locator(".is-noted").count(), 0);
    assert(await reset(detective).isDisabled());
    for (const page of pages) await noOverflow(page);

    if (!party) {
      const chat = detective.getByPlaceholder("输入发言");
      await chat.fill("检查线索");
      await button(detective, "发送").click();
      await host.locator(".cs-chat-log").getByText(/检查线索/).waitFor();
      await chat.blur();
      await button(detective, "发送").blur();
      await detective.setViewportSize({ width: 820, height: 900 });
      await noOverflow(detective);
      await trigger(detective).click();
      await noOverflow(detective);
      await button(detective, "关闭案件板").click();
      await detective.setViewportSize({ width: 1440, height: 1000 });
      await detective.evaluate(() => window.scrollTo(0, 0));
      const board = detective.locator(".cs-case-sheet");
      const right = detective.locator(".cs-public-evidence .cs-player-strip");
      const before = await board.boundingBox();
      assert(before);
      assert((await cards(detective).first().boundingBox())!.width >= 100);
      const scroll = await right.evaluate((el) => { el.scrollTop = 280; return el.scrollTop; });
      assert(scroll > 100);
      assert.deepEqual(await board.boundingBox(), before);
      const solveBounds = (await detective.locator(".cs-solve-trigger").boundingBox())!;
      assert(solveBounds.y >= 0 && solveBounds.y + solveBounds.height <= 1000);
      await capture(detective, "desktop-evidence-scrolled");
      await detective.setViewportSize(mobile);
    }
    for (let index = 1; index < 6; index++) await mark(index);
    await host.getByText("标记已齐，点「开始简报」（还需 1 步）。").waitFor();
    await button(host, "开始简报").click();
    await button(host, "关闭案件板").click();
    await host.getByText("当前发言", { exact: true }).waitFor();

    if (!party) {
      for (let i = 0; i < 3; i++) await button(host, "下一位").click();
      await host.getByText("第 2 轮 · 替换场景板", { exact: true }).waitFor();
      await trigger(host).click();
      await button(host, "抽一块新板").click();
      const replacement = await host.locator(".cs-drawn select option").nth(1).getAttribute("value");
      assert(replacement);
      await host.locator(".cs-drawn select").selectOption(replacement);
      await button(host, "放到这里").click();
      await host.getByText(/还需放置 1 个标记/).waitFor();
      await host.locator(".cs-case-sheet .cs-tile-options button:enabled").first().click();
      await button(host, "确认放下").click();
      await button(host, "开始简报").click();
      await button(host, "关闭案件板").click();
    }
    await pressTwice(detective, 0);
    assert.equal(await detective.locator(".is-noted").count(), 1);
    await button(detective, "我要破案").click();
    const solve = detective.locator(".cs-solve-dialog");
    const killerName = (await killer.locator(".cs-public-evidence .cs-player:has(.cs-me) h3 > span").innerText()).replace(/你.*$/s, "").trim();
    await solve.locator(".cs-targets button").filter({ hasText: killerName }).click();
    await solve.getByRole("button", { name: clue, exact: true }).dblclick();
    await solve.getByRole("button", { name: means, exact: true }).click();
    assert.equal(await detective.locator(".is-noted").count(), 0);
    await button(detective, "提交指认").click();
    await Promise.all(pages.map((page) => page.getByRole("heading", { name: "案件侦破", exact: true }).waitFor()));
    if (!party) {
      await button(host, "再来一局（保留座位）").click();
      await button(host, "开始游戏").click();
      await host.locator(".cs-locations").waitFor();
      assert.equal(await host.locator(".cs-forensic-guide").count(), 0);
      await detective.waitForFunction(() => Object.keys(sessionStorage).every((key) => !key.startsWith("crime-scene:notes:")));
    }
    assert.deepEqual(errors, []);
    const result = { mode, code, browserSeats: pages.length, result: "案件侦破", rounds: party ? 1 : 2, pageErrors: errors };
    results.push(result);
    console.log(JSON.stringify(result));
  } finally { await Promise.all(contexts.map((context) => context.close())); }
}

try {
  const modes = selectedModes.length ? selectedModes : ["normal", "party"];
  const checks = await Promise.allSettled(modes.map(play));
  writeFileSync(`${output}/results.json`, JSON.stringify(results, null, 2));
  for (const [index, check] of checks.entries()) if (check.status === "rejected") console.error(modes[index], check.reason);
  if (checks.some((check) => check.status === "rejected")) process.exitCode = 1;
} finally { await browser.close(); }
