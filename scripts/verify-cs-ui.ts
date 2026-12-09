import { strict as assert } from "node:assert";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";

import { pixelStats } from "./screenshot-check.ts";

const base = process.env.CS_TEST_BASE_URL ?? "http://127.0.0.1:3407";
const playerCount = Number(process.env.CS_TEST_PLAYERS ?? 4);
if (![4, 6, 8, 12].includes(playerCount)) throw new Error("CS_TEST_PLAYERS 必须为 4、6、8 或 12");
const party = process.env.CS_TEST_PARTY === "1";
const out = join(process.cwd(), "output", "cs-ui", `${playerCount}-players${party ? "-party" : ""}`);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const errors: string[] = [];
const contexts: BrowserContext[] = [];
const frames = new Map<Page, string[]>();
function record(page: Page) {
  const received: string[] = [];
  frames.set(page, received);
  page.on("websocket", (socket) => socket.on("framereceived", ({ payload }) => received.push(payload.toString())));
}
async function nightShot(page: Page, name: string) {
  await page.locator("#boot").waitFor({ state: "hidden" });
  await page.evaluate(async () => { await document.fonts.ready; });
  const png = await page.screenshot({ path: join(out, name + ".png"), animations: "disabled" });
  const stats = await pixelStats(page, png, { x: 0, y: 0, width: 390, height: 844 });
  assert(stats.std > 10 && stats.busy > 0.03, name);
}
try {
  const playerPages: Page[] = [];
  const makePage = async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, permissions: party ? ["microphone"] : [] });
    contexts.push(context);
    const page = await context.newPage();
    record(page);
    page.on("pageerror", (error) => errors.push(error.message));
    playerPages.push(page);
    return page;
  };
  const page = await makePage();
  const online = !party && process.env.CS_TEST_ONLINE === "1";
  let code: string;
  if (party) {
    await page.goto(base + "/?party=new");
    await page.locator(".party-lobby").waitFor();
    code = new URL(page.url()).searchParams.get("party")!;
    for (let i = 1; i < playerCount; i++) {
      const guest = await makePage();
      await guest.goto(base + "/?party=" + code);
      await guest.locator(".party-lobby").waitFor();
    }
    await page.locator('.party-games button[data-game="cs"]').click();
    await page.locator(".party-start-button").click();
    await Promise.all(playerPages.map((current) => current.getByRole("button", { name: "我看懂了", exact: true }).click()));
  } else {
    await page.goto(base, { waitUntil: "networkidle" });
    await page.getByTestId("cart-crime-scene").click();
    await page.getByTestId("open-crime-scene").click();
    await page.getByPlaceholder("输入昵称").waitFor();
    await page.getByRole("button", { name: "规则" }).click();
    await page.getByRole("heading", { name: "案件手册" }).waitFor();
    await page.getByRole("button", { name: "关闭规则" }).click();
    await page.getByPlaceholder("输入昵称").fill("房主");
    await page.screenshot({ path: join(out, "entry-mobile.png"), fullPage: true });
    await page.getByRole("button", { name: "创建房间" }).click();
    await page.getByText("玩家席位").waitFor();
    code = (await page.locator(".cs-lobby-code b").innerText()).trim();
    for (let i = 1; i < playerCount; i++) {
      const guest = await makePage();
      await guest.goto(base + "/?game=crime-scene&room=" + code, { waitUntil: "networkidle" });
      await guest.getByPlaceholder("输入昵称").fill("玩家" + (i + 1));
      await guest.getByRole("button", { name: "加入", exact: true }).click();
      await guest.getByText("玩家席位").waitFor();
    }
  }
  await page.getByText(playerCount + "/12").waitFor();
  await page.screenshot({ path: join(out, "lobby-mobile.png"), fullPage: true });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  const names = await page.locator(".cs-seats .cs-seat-name").evaluateAll((seats) => seats.map((seat) => seat.firstChild?.textContent?.trim() ?? ""));
  if (online) await page.locator(".cs-settings select").nth(1).selectOption("online");
  await page.getByRole("button", { name: "开始游戏" }).click();
  await page.getByText("案发地点", { exact: true }).waitFor();
  // 专家首次开局看操作说明，其余玩家仍使用新手教学。
  await page.getByRole("dialog", { name: "鉴证专家操作说明" }).waitFor();
  await page.screenshot({ path: join(out, "tutorial-mobile.png") });
  await page.getByRole("button", { name: "知道了" }).click();
  for (const guest of playerPages.slice(1)) {
    await guest.getByRole("dialog", { name: "新手教学" }).waitFor();
    await guest.getByRole("button", { name: "跳过教学" }).click();
  }
  await page.screenshot({ path: join(out, "setup-mobile.png"), fullPage: true });
  let killer = -1;
  let accomplice = -1;
  let witness = -1;
  let solver = -1;
  for (let i = 1; i < playerPages.length; i++) {
    const role = playerPages[i].locator(".cs-role");
    await role.dispatchEvent("pointerdown");
    await playerPages[i].waitForTimeout(300); // 卡片翻到一半才显示正面
    if (i === 1) { await playerPages[i].waitForTimeout(400); await playerPages[i].screenshot({ path: join(out, "identity-mobile.png") }); }
    const label = await role.innerText();
    await role.dispatchEvent("pointerup");
    if (label.includes("凶手")) killer = i;
    if (label.includes("帮凶")) accomplice = i;
    if (label.includes("目击者")) witness = i;
    if (solver < 0 && label.includes("调查员")) solver = i;
  }
  if (killer < 0) throw new Error("未找到凶手视角");
  const killerPage = playerPages[killer];
  assert(solver > 0);
  await page.locator(".cs-locations button").first().click();
  await page.getByText("凶手正在选择……").waitFor();
  await page.screenshot({ path: join(out, "night-mobile.png"), fullPage: true });
  const proof = { mode: party ? "party" : "normal", code, playerCount, killer, accomplice, observers: [] as object[] };
  if (accomplice >= 0) {
    const helper = playerPages[accomplice];
    const detective = playerPages[solver];
    const remarks = ["蓝灰便笺：我推荐第二张手段。", "棕色便笺：我会保留第一张手段。"];
    const means = (p: Page) => p.locator(".cs-team-means .cs-evidence");
    const clues = (p: Page) => p.locator(".cs-team-clue .cs-evidence");
    const chat = (p: Page) => p.getByRole("button", { name: /凶手阵营私聊/ });
    assert.equal(await killerPage.locator(".cs-team-chat").count(), 0);
    await means(killerPage).nth(1).tap();
    await means(helper).nth(1).locator(".cs-team-card-tags").getByText("已选择").waitFor();
    await means(killerPage).first().tap();
    await clues(killerPage).first().tap();
    await means(helper).nth(1).tap();
    await means(helper).nth(1).locator(".cs-team-card-tags").getByText("推荐").waitFor();
    await means(helper).nth(1).tap();
    await means(helper).nth(1).locator(".cs-team-card-tags").waitFor({ state: "detached" });
    await means(helper).nth(1).tap();
    await clues(helper).first().tap();
    await clues(killerPage).first().getByText("推荐").waitFor();
    assert.equal(await means(helper).nth(1).getByText("已选择").count(), 0);
    assert.equal(await killerPage.locator(".cs-night-reference button").count(), 0);
    assert.equal(await helper.locator(".cs-night-reference button").count(), 0);
    assert.equal(await helper.getByRole("button", { name: "确认提交" }).count(), 0);
    await nightShot(killerPage, "team-killer");
    await nightShot(helper, "team-accomplice");
    await chat(helper).tap();
    await helper.getByPlaceholder("输入私聊消息").fill(remarks[0]);
    await helper.getByRole("button", { name: "发送", exact: true }).tap();
    await helper.getByText(remarks[0]).waitFor();
    await killerPage.locator(".cs-team-chat-toggle i").waitFor();
    await nightShot(killerPage, "team-chat-closed");
    await chat(killerPage).tap();
    await killerPage.getByText(remarks[0]).waitFor();
    await killerPage.getByPlaceholder("输入私聊消息").fill(remarks[1]);
    await killerPage.getByRole("button", { name: "发送", exact: true }).tap();
    await helper.getByText(remarks[1]).waitFor();
    assert(await killerPage.locator(".cs-team-chat").evaluate((chat) =>
      chat.getBoundingClientRect().top >= document.querySelector(".cs-team-actions")!.getBoundingClientRect().bottom - 1));
    await nightShot(killerPage, "team-chat-open");
    await detective.reload();
    await detective.getByText("凶手正在选择……").waitFor();
    await nightShot(detective, "team-investigator");
    await killerPage.getByRole("button", { name: "确认提交" }).tap();
    await killerPage.getByRole("dialog", { name: "确认作案证物" }).waitFor();
    await killerPage.getByRole("button", { name: "返回选牌" }).tap();
    await killerPage.getByRole("button", { name: "确认提交" }).tap();
    await killerPage.getByRole("button", { name: "提交答案" }).tap();
    await helper.getByText("证据已选定", { exact: false }).waitFor();
    assert.equal(await helper.locator(".cs-team-chat").count(), 0);
    assert.equal(await killerPage.locator(".cs-team-chat").count(), 0);
    for (const [i, observer] of playerPages.entries()) {
      const inbound = frames.get(observer)!;
      if (i === killer || i === accomplice) {
        assert(inbound.some((frame) => frame.includes(remarks[0]) && frame.includes('"recommended"')));
        continue;
      }
      assert(inbound.some((frame) => frame.includes('"myRole"') && frame.includes('"night_killer"')));
      assert(!inbound.some((frame) => frame.includes('"nightAssist"') || frame.includes('"selected":') || frame.includes('"recommended"') || frame.includes('"answer":') || remarks.some((message) => frame.includes(message))));
      proof.observers.push({ seat: i, role: i === witness ? "witness" : i === 0 ? "forensic" : "investigator", websocketFrames: inbound.length, privateFrames: 0 });
    }
  } else {
    assert.equal(await killerPage.locator(".cs-night-team").count(), 0);
    await killerPage.locator(".cs-night .cs-card-row").first().locator("button").first().click();
    await killerPage.locator(".cs-night .cs-card-row").nth(1).locator("button").first().click();
    await killerPage.getByRole("button", { name: "确认作案证据" }).click();
    assert(![...frames.values()].flat().some((frame) => frame.includes('"nightAssist"')));
  }
  await killerPage.getByText("证据已选定").waitFor();
  await page.locator(".cs-case-trigger").click({ timeout: playerCount >= 6 ? 195_000 : 75_000 });
  await page.screenshot({ path: join(out, "search-mobile.png"), fullPage: true });
  for (let i = 0; i < 6; i++) {
    if (i === 0) {
      await page.locator(".cs-tile").nth(i).locator(".cs-tile-expand").click();
      await page.waitForTimeout(350);
      await page.screenshot({ path: join(out, "board-zoom-mobile.png") });
      await page.locator(".cs-board-dialog-options button").first().click();
    } else await page.locator(".cs-tile").nth(i).locator(".cs-tile-options button").first().click();
    await page.getByRole("button", { name: "确认放下" }).click();
  }
  await page.getByRole("button", { name: "开始简报" }).click();
  await page.getByRole("button", { name: "关闭案件板" }).click();
  await page.getByText("当前发言", { exact: true }).waitFor();
  await page.screenshot({ path: join(out, "brief-mobile.png"), fullPage: true });
  if (online) {
    const talker = playerPages[1];
    await talker.locator(".cs-quick-row.suspect button").first().click();
    await talker.locator(".cs-quick-row button.emoji").first().click();
    await page.locator(".cs-chat-log p").filter({ hasText: "我怀疑" }).waitFor();
    await page.locator(".cs-chat-log p").filter({ hasText: "👍" }).waitFor();
    await talker.locator(".cs-chat").scrollIntoViewIfNeeded();
    await talker.screenshot({ path: join(out, "chat-mobile.png") });
  }
  if (solver < 0) throw new Error("未找到调查员视角");
  const solverPage = playerPages[solver];
  // 点桌上的牌直接指认一组错误组合：全员看到播报，对应玩家下出现“已被否定的组合”。
  const tapperIndex = playerPages.findIndex((_, i) => i > 0 && i !== solver && i !== killer);
  const tapper = playerPages[tapperIndex];
  const killerRow = tapper.locator(".cs-public-evidence .cs-player").filter({ has: tapper.getByRole("heading", { name: new RegExp("^" + names[killer]) }) });
  await killerRow.locator(".cs-card-row").nth(1).locator("button").nth(1).click();
  await killerRow.locator(".cs-card-row").first().locator("button").first().click();
  await tapper.locator(".cs-accuse-bar").locator(".cs-accuse-go:enabled").click();
  await page.locator(".cs-accusation.wrong").waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, "accusation-mobile.png") });
  for (const p of playerPages) { if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) throw new Error("对局页横向溢出"); }
  await page.locator(".cs-wrong-list span").first().waitFor();
  await page.locator(".cs-accusation").waitFor({ state: "detached", timeout: 8000 });
  await solverPage.getByRole("button", { name: "我要破案" }).click();
  await solverPage.waitForTimeout(300);
  await solverPage.screenshot({ path: join(out, "solve-mobile.png") });
  await solverPage.locator(".cs-targets").getByRole("button", { name: names[killer], exact: true }).click();
  await solverPage.locator(".cs-solve-dialog .cs-card-row").first().locator("button").first().click();
  await solverPage.locator(".cs-solve-dialog .cs-card-row").nth(1).locator("button").first().click();
  await solverPage.getByRole("button", { name: "提交指认" }).click();
  if (playerCount > 5) {
    if (witness < 0) throw new Error("多人局缺少目击者");
    await killerPage.getByRole("heading", { name: "目击者反杀" }).waitFor();
    await killerPage.waitForTimeout(300);
    await killerPage.screenshot({ path: join(out, "hunt-mobile.png") });
    await killerPage.locator(".cs-hunt-targets").getByRole("button", { name: names[witness], exact: true }).click();
    await killerPage.getByRole("button", { name: "提交最终指认" }).click();
    await killerPage.getByRole("heading", { name: "凶手逍遥法外" }).waitFor();
  }
  await solverPage.getByRole("heading", { name: playerCount > 5 ? "凶手逍遥法外" : "案件侦破" }).waitFor();
  await solverPage.waitForTimeout(850);
  await solverPage.screenshot({ path: join(out, "result-mobile.png"), fullPage: true });
  await page.getByRole("heading", { name: playerCount > 5 ? "凶手逍遥法外" : "案件侦破" }).waitFor();
  const stageOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (stageOverflow) throw new Error("调查或简报页面横向溢出");
  if (!party) {
    // 结案后房主「再来一局」，所有人回到同一房间，座位保留。
    await page.getByRole("button", { name: "再来一局（保留座位）" }).click();
    await page.waitForTimeout(1500); await page.screenshot({ path: join(out, "rematch-mobile.png"), fullPage: true });
    for (const p of playerPages) await p.getByText(`${playerCount}/12`).waitFor();
  }
  if (errors.length) throw new Error(`页面异常：${errors.join("; ")}`);
  writeFileSync(join(out, "night-verification.json"), JSON.stringify({ ok: true, ...proof, pageErrors: errors }, null, 2));
  console.log(JSON.stringify({ ok: true, code, playerCount, killer, witness, solver, screenshots: ["entry-mobile.png", "lobby-mobile.png", "setup-mobile.png", "identity-mobile.png", "night-mobile.png", "search-mobile.png", "board-zoom-mobile.png", "brief-mobile.png", "solve-mobile.png", ...(playerCount > 5 ? ["hunt-mobile.png"] : []), "result-mobile.png"], overflow: false }));
} finally {
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
}
