import { createChecker } from "./afk-assert.ts";
/**
 * 浏览器端验证拉密挂机托管：4 部手机 + 派对房
 * 运行：npm run build && npx tsx scripts/verify-rk-afk.ts
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

const PORT = 3246;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = "output/rk-afk";
mkdirSync(OUT, { recursive: true });

async function waitUp(url: string) {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(url)).ok) return; } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not start");
}

async function joinRoom(page: Page, code: string, name: string) {
  await page.goto(`${BASE}/?game=rk&room=${code}`);
  await page.locator('input[placeholder*="昵称"], input').first().fill(name);
  await page.getByRole("button", { name: /入座|加入/ }).first().click();
  await page.getByRole("button", { name: /准备/ }).first().waitFor({ timeout: 8000 });
}

async function run() {
  const afk = createChecker();
  const root = mkdtempSync(join(tmpdir(), "rk-afk-"));
  const srv = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
    env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", RK_DATA_DIR: join(root, "rk"), PARTY_DATA_DIR: join(root, "party") },
    stdio: "ignore",
  });
  const errors: string[] = [];
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
  try {
    await waitUp(`${BASE}/api/health`);

    const ctxs = await Promise.all(
      Array.from({ length: 4 }, () => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })),
    );
    const pages = await Promise.all(ctxs.map((c) => c.newPage()));
    pages.forEach((p, i) => p.on("pageerror", (e) => errors.push(`p${i}: ${e.message}`)));

    await pages[0].goto(`${BASE}/?game=rk`);
    await pages[0].locator('input').first().fill("小明");
    await pages[0].getByRole("button", { name: /创建/ }).first().click();
    await pages[0].waitForURL(/room=[A-Z0-9]{4}/, { timeout: 10_000 });
    const code = new URL(pages[0].url()).searchParams.get("room")!;
    // 设为 4 人局
    await pages[0].getByLabel("本局人数").selectOption("4");

    await joinRoom(pages[1], code, "小红");
    await joinRoom(pages[2], code, "小刚");
    await joinRoom(pages[3], code, "小丽");

    for (const p of pages) await p.getByRole("button", { name: "我准备好了" }).click();
    await pages[0].getByTestId("rk-start").click();
    await Promise.all(pages.map((p) => p.locator(".rk-board, .rk-rack").first().waitFor({ timeout: 10_000 })));
    await pages[0].waitForTimeout(400);

    // 1. 房主点小红头像，截图底部面板
    await pages[0].getByTestId("rk-seat-1").click();
    await pages[0].getByTestId("rk-afk-sheet").waitFor({ timeout: 5000 });
    await pages[0].screenshot({ path: `${OUT}/01-host-sheet.png` });
    await pages[0].getByRole("button", { name: "取消" }).click();

    // 2. 非房主（小红）点小明发起投票，截图投票条
    await pages[1].getByTestId("rk-seat-0").click();
    await pages[1].getByTestId("rk-afk-vote-btn").click();
    await pages[2].getByTestId("rk-afk-vote").waitFor({ timeout: 5000 });
    await pages[0].getByTestId("rk-afk-here").waitFor({ timeout: 5000 });
    await pages[2].screenshot({ path: `${OUT}/02-vote-bar-other.png` });
    await pages[0].screenshot({ path: `${OUT}/03-vote-bar-target.png` });

    // 小明点「我还在！」取消投票
    await pages[0].getByTestId("rk-afk-here").click();
    await pages[2].getByTestId("rk-afk-vote").waitFor({ state: "detached", timeout: 5000 });
    afk.check("目标点我还在取消投票", Boolean(true));

    // 3. 再次投票接替房主（小明）→ 小明被移出，小红变新房主
    await pages[1].getByTestId("rk-seat-0").click();
    await pages[1].getByTestId("rk-afk-vote-btn").click();
    await pages[2].getByTestId("rk-afk-yes").waitFor({ timeout: 5000 });
    await pages[2].getByTestId("rk-afk-yes").click();

    await pages[0].getByTestId("rk-kicked").waitFor({ timeout: 5000 });
    const hasLobbyBtn = await pages[0].getByRole("link", { name: "回到拉密大厅" }).isVisible();
    await pages[0].screenshot({ path: `${OUT}/04-kicked-normal.png` });
    afk.check("普通房被移出页与大厅按钮", Boolean(hasLobbyBtn));

    // 检查托管标签
    await pages[1].waitForTimeout(300);
    const botTagVisible = await pages[1].getByTestId("rk-seat-0").locator(".rk-tag-bot").isVisible();
    const offTagVisible = await pages[1].getByTestId("rk-seat-0").locator(".rk-tag-off").isVisible().catch(() => false);
    await pages[1].screenshot({ path: `${OUT}/05-bot-tag-and-newhost.png` });
    afk.check("托管标签显示且不显示离线", Boolean(botTagVisible && !offTagVisible));

    // 4. 卡住测试：拉密先手随机；若当前轮到 seat 0（已托管）直接等其行动，否则把当前行动的真人托管并等 10 秒内推进回合
    const activeSeat = async () => {
      for (let i = 0; i < 4; i++) {
        if (await pages[1].locator(`[data-testid="rk-seat-${i}"].active`).isVisible().catch(() => false)) return i;
      }
      return -1;
    };
    let cur = await activeSeat();
    if (cur === 1) {
      // 当前轮到新房主（小红），先摸一张牌结束回合，让下一位行动
      await pages[1].getByRole("button", { name: /摸牌/ }).first().click({ timeout: 5000 }).catch(() => {});
      await pages[1].waitForTimeout(600);
      cur = await activeSeat();
    }
    if (cur === 2 || cur === 3) {
      await pages[1].getByTestId(`rk-seat-${cur}`).click();
      await pages[1].getByTestId("rk-afk-takeover").click();
    }
    if (cur >= 0) {
      await pages[1].locator(`[data-testid="rk-seat-${cur}"].active`).waitFor({ state: "detached", timeout: 10_000 });
    }
    afk.check("接替后人机自动行动不卡住", Boolean(cur >= 0));

    // 5. 被移出者刷新仍显示被移出
    await pages[0].reload();
    await pages[0].getByTestId("rk-kicked").waitFor({ timeout: 8000 });
    afk.check("被移出者刷新仍显示被移出", Boolean(true));

    // 6. 断网再连上不弹顶号
    await ctxs[0].setOffline(true);
    await pages[0].waitForTimeout(500);
    await ctxs[0].setOffline(false);
    await pages[0].waitForTimeout(1500);
    const stillKicked = await pages[0].getByTestId("rk-kicked").isVisible();
    const hasReplacedMsg = await pages[0].getByText("其他设备", { exact: false }).isVisible().catch(() => false);
    afk.check("被移出者断网重连不弹顶号", Boolean(stillKicked && !hasReplacedMsg));

    // 7. 换设备同昵称重进 → 提示人机在打
    const ctx5 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p5 = await ctx5.newPage();
    await p5.goto(`${BASE}/?game=rk&room=${code}`);
    await p5.locator('input').first().fill("小明");
    await p5.getByRole("button", { name: /入座|加入/ }).first().click();
    const botMsg = await p5.getByText("人机在打", { exact: false }).first().waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
    afk.check("换设备同名重进提示人机在打", Boolean(botMsg));

    // 8. 新昵称中途加入被拒
    await p5.locator('input').first().fill("路人甲");
    await p5.getByRole("button", { name: /入座|加入/ }).first().click();
    const startedMsg = await p5.getByText(/已开始|已满/, { exact: false }).first().waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
    afk.check("新昵称中途加入被拒", Boolean(startedMsg));
    await ctx5.close();

    // 9. 新房主（小红）菜单里可见解散房间，非房主（小刚）不可见
    await pages[1].locator(".rk-menu-toggle").click();
    const newHostDissolve = await pages[1].getByRole("button", { name: "解散房间" }).isVisible();
    await pages[2].locator(".rk-menu-toggle").click();
    const otherDissolve = await pages[2].getByRole("button", { name: "解散房间" }).isVisible().catch(() => false);
    afk.check("新房主可见解散房间且非房主不可见", Boolean(newHostDissolve && !otherDissolve));

    // 10. 派对房被移出测试
    const pCtx1 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const pCtx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const pp1 = await pCtx1.newPage();
    const pp2 = await pCtx2.newPage();
    await pp1.goto(`${BASE}/?party=new`);
    await pp1.locator(".party-lobby").waitFor({ timeout: 15_000 });
    const pCode = new URL(pp1.url()).searchParams.get("party")!;
    await pp2.goto(`${BASE}/?party=${pCode}`);
    await pp2.locator(".party-lobby").waitFor({ timeout: 15_000 });
    await pp1.locator('.party-games button[data-game="rk"]').click();
    await pp1.locator(".party-detail .party-start-button").click();
    for (const p of [pp1, pp2]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 5000 }).catch(() => {});
    for (const p of [pp1, pp2]) await p.getByRole("button", { name: "我准备好了" }).click({ timeout: 10_000 }).catch(() => {});
    await pp1.getByTestId("rk-start").click({ timeout: 10_000 });
    await Promise.all([pp1.locator(".rk-board, .rk-rack").first().waitFor({ timeout: 15_000 }), pp2.locator(".rk-board, .rk-rack").first().waitFor({ timeout: 15_000 })]);
    await pp1.getByTestId("rk-seat-1").click();
    await pp1.getByTestId("rk-afk-takeover").click();
    await pp2.getByTestId("rk-kicked").waitFor({ timeout: 5000 });
    const partyNoBtn = (await pp2.getByTestId("rk-kicked").locator("a").count()) === 0;
    const partyText = await pp2.getByText("语音不受影响", { exact: false }).isVisible();
    await pp2.screenshot({ path: `${OUT}/06-kicked-party.png` });
    afk.check("房间被移出无大厅按钮且提示语音不受影响", Boolean(partyNoBtn && partyText));
    await pCtx1.close();
    await pCtx2.close();

    afk.finish(errors);
    await Promise.all(ctxs.map((c) => c.close()));
  } finally {
    await browser.close();
    srv.kill();
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
