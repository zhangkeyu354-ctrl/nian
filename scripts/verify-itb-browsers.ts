import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { BOARD } from "../packages/im-the-boss/src/board.ts";

const base = process.env.ITB_TEST_URL ?? "http://127.0.0.1:3188";
const out = resolve("docs/im-the-boss/evidence");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors: string[] = [];

try {
  const pages: Page[] = [];
  for (let i = 0; i < 3; i++) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
    });
    const p = await context.newPage();
    p.on("pageerror", e => errors.push(`玩家${i + 1}: ${e.message}`));
    pages.push(p);
  }
  const [a, b, c] = pages;

  await a.goto(`${base}/?game=itb`);
  await a.getByPlaceholder("输入昵称").fill("甲");
  await a.getByRole("button", { name: "创建私人房间" }).click();
  await a.waitForURL(/room=/);
  const url = a.url();
  const code = new URL(url).searchParams.get("room");
  if (!code) throw Error("未创建房间");

  for (const [page, name] of [
    [b, "乙"],
    [c, "丙"],
  ] as const) {
    await page.goto(url);
    await page.getByPlaceholder("输入昵称").fill(name);
    await page.getByRole("button", { name: "加入房间" }).click();
    await page.getByRole("button", { name: "准备好了" }).click();
  }

  await a.getByRole("button", { name: "开始标准版对局" }).click();
  await a.locator(".itb-carousel").waitFor();

  const read = async (page: Page) =>
    JSON.parse(await page.evaluate(() => (window as unknown as { render_game_to_text: () => string }).render_game_to_text()));
  const checkNoOverflow = async (page: Page, label: string) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (overflow) errors.push(`${label} 出现横向溢出`);
  };

  // 1. 放起点阶段
  const first = await read(a);
  if (first.view !== "resource") throw Error(`放起点阶段应在 resource 视图，实际 ${first.view}`);
  const turnIdx = first.players.findIndex((p: { id: string }) => p.id === first.turn);
  const placer = first.players[(turnIdx + 2) % 3].id;
  const who = await Promise.all(pages.map(read));
  const placementPage = pages[who.findIndex(x => x.self === placer)];
  await placementPage.locator(".itb-deal-card button").nth(9).click();

  // 2. 放完起点后：资源轮盘页（掷骰前）
  const statesAfterPlace = await Promise.all(pages.map(read));
  const firstTurnPage = pages[statesAfterPlace.findIndex(x => x.self === first.turn)];
  await firstTurnPage.getByRole("button", { name: /掷骰子/ }).waitFor();
  await checkNoOverflow(firstTurnPage, "掷骰前资源轮盘页");
  await firstTurnPage.screenshot({ path: resolve(out, "mobile-board.png") });

  // 3. 掷骰并移动
  await firstTurnPage.getByRole("button", { name: /掷骰子/ }).click();
  await firstTurnPage.getByRole("button", { name: "进入谈判桌" }).waitFor();
  await firstTurnPage.screenshot({ path: resolve(out, "mobile-after-roll.png") });

  // 4. 进入谈判桌：全员自动切换谈判合同页
  await firstTurnPage.getByRole("button", { name: "进入谈判桌" }).click();
  await firstTurnPage.locator(".itb-contract").waitFor();
  const negState = await read(firstTurnPage);
  if (negState.view !== "negotiation") throw Error(`发起交易后应自动切换到 negotiation 视图，实际 ${negState.view}`);
  await checkNoOverflow(firstTurnPage, "谈判合同页");
  await firstTurnPage.screenshot({ path: resolve(out, "mobile-negotiation.png") });

  // 5. 拉起底部手牌抽屉并截屏
  await firstTurnPage.locator(".itb-hand-bar").click();
  await firstTurnPage.locator(".itb-drawer").waitFor();
  await firstTurnPage.screenshot({ path: resolve(out, "mobile-hand.png") });
  await firstTurnPage.getByRole("button", { name: /收起/ }).click();

  // 6. 完成第 1 笔交易
  const completeCurrentDeal = async (bossPage: Page) => {
    const snapNow = await read(bossPage);
    const space = BOARD[snapNow.marker];
    const needed = space.groups.flatMap(g => g.families.slice(0, g.count));
    for (const family of needed) {
      const views = await Promise.all(pages.map(read));
      const ownerIdx = views.findIndex(x => x.players.find((p: { id: string }) => p.id === x.self)?.investors.includes(family));
      const ownerView = views[ownerIdx];
      if (ownerView.self === snapNow.boss) continue;
      const ownerPage = pages[ownerIdx];
      await ownerPage.locator(".itb-asset-picks button").filter({ hasText: new RegExp(`^${family}\\s`) }).click();
      const beforeOffers = await bossPage.locator(".itb-offer").count();
      await ownerPage.locator(".itb-send-offer").click();
      await bossPage.locator(".itb-offer").nth(beforeOffers).waitFor();
    }
    while ((await bossPage.locator(".itb-accept-btn").count()) > 0) {
      await bossPage.locator(".itb-accept-btn").first().click();
      await bossPage.waitForTimeout(120);
    }
    const oldDeal = snapNow.deal;
    const closeBtn = bossPage.getByRole("button", { name: /拍板成交/ });
    await closeBtn.waitFor();
    await closeBtn.click();
    await bossPage.waitForFunction(
      (expected: number) =>
        JSON.parse((window as unknown as { render_game_to_text: () => string }).render_game_to_text()).deal === expected,
      oldDeal + 1,
    );
  };

  await completeCurrentDeal(firstTurnPage);
  let after = await read(firstTurnPage);
  if (after.deal !== 2) throw Error("成交后交易编号没有前进");
  await firstTurnPage.screenshot({ path: resolve(out, "mobile-after-deal.png") });

  // 7. 跑完整局到终局
  let guard = 0;
  while (after.phase !== "finished" && guard++ < 15) {
    if (after.phase === "end-roll") {
      const views = await Promise.all(pages.map(read));
      const endPage = pages[views.findIndex(x => x.self === after.lastBoss)];
      await endPage.getByRole("button", { name: /掷结束判定骰/ }).click();
      await endPage.waitForFunction(() =>
        ["turn", "finished"].includes(
          JSON.parse((window as unknown as { render_game_to_text: () => string }).render_game_to_text()).phase,
        ),
      );
      after = await read(endPage);
      if (after.phase === "finished") break;
    }
    const views = await Promise.all(pages.map(read));
    const bossPage = pages[views.findIndex(x => x.self === after.turn)];
    await bossPage.getByRole("button", { name: /就在这谈/ }).click();
    await bossPage.locator(".itb-contract").waitFor();
    await completeCurrentDeal(bossPage);
    after = await read(bossPage);
  }

  if (after.phase !== "finished") throw Error("真实浏览器对局未完成");
  await a.locator(".itb-finish-card").waitFor();
  await checkNoOverflow(a, "终局页");
  await a.screenshot({ path: resolve(out, "mobile-finished.png") });

  if (errors.length) throw Error(errors.join("\n"));
  console.log(
    JSON.stringify(
      {
        ok: true,
        code,
        dealsCompleted: after.deal - 1,
        screenshots: [
          "mobile-board.png",
          "mobile-after-roll.png",
          "mobile-negotiation.png",
          "mobile-hand.png",
          "mobile-after-deal.png",
          "mobile-finished.png",
        ],
        pageErrors: errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
