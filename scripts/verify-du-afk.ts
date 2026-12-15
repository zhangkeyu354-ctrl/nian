import { createChecker, runPartyAfkTest } from "./afk-assert.ts";
/**
 * 浏览器端验证反转王牌挂机托管：4 部手机
 * 运行：npm run build && npx tsx scripts/verify-du-afk.ts
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

const PORT = 3249;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = "output/du-afk";
mkdirSync(OUT, { recursive: true });

async function waitUp(url: string) {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(url)).ok) return; } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not start");
}

async function joinRoom(page: Page, code: string, name: string) {
  await page.goto(`${BASE}/?game=du&room=${code}`);
  await page.locator("input").first().fill(name);
  await page.getByRole("button", { name: /入座|加入/ }).first().click();
  await page.getByRole("button", { name: /准备/ }).first().waitFor({ timeout: 8000 });
}

async function run() {
  const afk = createChecker();
  const root = mkdtempSync(join(tmpdir(), "du-afk-"));
  const srv = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
    env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", DU_DATA_DIR: join(root, "du"), PARTY_DATA_DIR: join(root, "party") },
    stdio: "ignore",
  });
  const errors: string[] = [];
  const browser = await chromium.launch();
  try {
    await waitUp(`${BASE}/api/health`);

    const ctxs = await Promise.all(
      Array.from({ length: 4 }, () => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })),
    );
    const pages = await Promise.all(ctxs.map((c) => c.newPage()));
    pages.forEach((p, i) => p.on("pageerror", (e) => errors.push(`p${i}: ${e.message}`)));

    await pages[0].goto(`${BASE}/?game=du`);
    await pages[0].locator("input").first().fill("小明");
    await pages[0].getByRole("button", { name: /创建/ }).first().click();
    await pages[0].waitForURL(/room=[A-Z0-9]{4}/, { timeout: 10_000 });
    const code = new URL(pages[0].url()).searchParams.get("room")!;

    await joinRoom(pages[1], code, "小红");
    await joinRoom(pages[2], code, "小刚");
    await joinRoom(pages[3], code, "小丽");

    for (const p of pages) await p.getByRole("button", { name: /准备/ }).first().click();
    await pages[0].getByRole("button", { name: /开始/ }).first().click();
    await Promise.all(pages.map((p) => p.getByTestId("du-table").waitFor({ timeout: 10_000 })));
    await Promise.all(pages.map((p) => p.getByRole("button", { name: /跳过|开始玩/ }).first().click({ timeout: 3000 }).catch(() => {})));
    await pages[0].waitForTimeout(400);

    // 1. 房主点小红头像，截图底部面板
    await pages[0].getByTestId("du-opp-head-1").click();
    await pages[0].getByTestId("du-afk-sheet").waitFor({ timeout: 5000 });
    await pages[0].screenshot({ path: `${OUT}/01-host-sheet.png` });
    await pages[0].getByRole("button", { name: "取消" }).click();

    // 2. 非房主（小红）点小明发起投票，截图投票条
    await pages[1].getByTestId("du-opp-head-0").click();
    await pages[1].getByTestId("du-afk-vote-btn").click();
    await pages[2].getByTestId("du-afk-vote").waitFor({ timeout: 5000 });
    await pages[0].getByTestId("du-afk-here").waitFor({ timeout: 5000 });
    await pages[2].screenshot({ path: `${OUT}/02-vote-bar-other.png` });
    await pages[0].screenshot({ path: `${OUT}/03-vote-bar-target.png` });

    // 小明点「我还在！」取消投票
    await pages[0].getByTestId("du-afk-here").click();
    await pages[2].getByTestId("du-afk-vote").waitFor({ state: "detached", timeout: 5000 });
    afk.check("目标点我还在取消投票", Boolean(true));

    // 3. 再次投票接替房主（小明）→ 小明被移出，小红变新房主
    await pages[1].getByTestId("du-opp-head-0").click();
    await pages[1].getByTestId("du-afk-vote-btn").click();
    await pages[2].getByTestId("du-afk-yes").waitFor({ timeout: 5000 });
    await pages[2].getByTestId("du-afk-yes").click();

    await pages[0].getByTestId("du-kicked").waitFor({ timeout: 5000 });
    const hasLobbyBtn = await pages[0].getByRole("link", { name: "回到反转王牌大厅" }).isVisible();
    await pages[0].screenshot({ path: `${OUT}/04-kicked-normal.png` });
    afk.check("普通房被移出页与大厅按钮", Boolean(hasLobbyBtn));

    // 检查托管标签
    await pages[1].waitForTimeout(300);
    const botTagVisible = await pages[1].getByTestId("du-opp-0").locator(".du-tag-bot").isVisible();
    const offTagVisible = await pages[1].getByTestId("du-opp-0").locator(".du-tag-off").isVisible().catch(() => false);
    await pages[1].screenshot({ path: `${OUT}/05-bot-tag-and-newhost.png` });
    afk.check("托管标签显示且不显示离线", Boolean(botTagVisible && !offTagVisible));

    // 4. 卡住测试：如果当前轮到非新房主的真人，由新房主接替他，确认 10 秒内场上出现出牌（du-ladder-item）
    const turnOpp = await pages[1].locator(".du-opp.turn").first().getAttribute("data-testid").catch(() => null);
    if (turnOpp === "du-opp-2" || turnOpp === "du-opp-3") {
      const seat = Number(turnOpp.replace("du-opp-", ""));
      await pages[1].getByTestId(`du-opp-head-${seat}`).click();
      await pages[1].getByTestId("du-afk-takeover").click();
    } else if (!turnOpp) {
      await pages[1].locator(".du-hand button, .du-hand .du-card").first().click();
      await pages[1].getByTestId("du-play").click().catch(() => {});
    }
    await pages[1].locator(".du-ladder-item").first().waitFor({ timeout: 10_000 });
    afk.check("接替后人机自动行动不卡住", Boolean(true));

    // 5. 被移出者刷新仍显示被移出
    await pages[0].reload();
    await pages[0].getByTestId("du-kicked").waitFor({ timeout: 8000 });
    afk.check("被移出者刷新仍显示被移出", Boolean(true));

    // 6. 断网再连上不弹顶号
    await ctxs[0].setOffline(true);
    await pages[0].waitForTimeout(500);
    await ctxs[0].setOffline(false);
    await pages[0].waitForTimeout(1500);
    const stillKicked = await pages[0].getByTestId("du-kicked").isVisible();
    const hasReplacedMsg = await pages[0].getByText("其他设备", { exact: false }).isVisible().catch(() => false);
    afk.check("被移出者断网重连不弹顶号", Boolean(stillKicked && !hasReplacedMsg));

    // 7. 换设备同昵称重进 → 提示人机在打
    const ctx5 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p5 = await ctx5.newPage();
    await p5.goto(`${BASE}/?game=du&room=${code}`);
    await p5.locator("input").first().fill("小明");
    await p5.getByRole("button", { name: /入座|加入/ }).first().click();
    const botMsg = await p5.getByText("人机在打", { exact: false }).first().waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
    afk.check("换设备同名重进提示人机在打", Boolean(botMsg));

    // 8. 新昵称中途加入被拒
    await p5.locator("input").first().fill("路人甲");
    await p5.getByRole("button", { name: /入座|加入/ }).first().click();
    const startedMsg = await p5.getByText(/已开始|已满/, { exact: false }).first().waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
    afk.check("新昵称中途加入被拒", Boolean(startedMsg));
    await ctx5.close();

    // 9. 新房主（小红）可见解散房间，非房主（小刚）不可见
    const newHostDissolve = await pages[1].getByRole("button", { name: "解散房间" }).isVisible();
    const otherDissolve = await pages[2].getByRole("button", { name: "解散房间" }).isVisible().catch(() => false);
    afk.check("新房主可见解散房间且非房主不可见", Boolean(newHostDissolve && !otherDissolve));

    const partyOk = await runPartyAfkTest(browser, BASE, {
      game: "du",
      players: 2,
      waitReady: '[data-testid^="du-opp-head-"]',
      startGame: async (pps) => {
        await pps[0].getByTestId("du-start").click({ timeout: 10_000 });
        await Promise.all(pps.map((p) => p.locator('[data-testid="du-tutorial"] button').first().click({ timeout: 4000 }).catch(() => {})));
      },
      tapSeat: async (hp) => { await hp.getByTestId("du-opp-head-1").click(); },
      takeoverBtn: '[data-testid="du-afk-takeover"]',
      kickedSelector: '[data-testid="du-kicked"]',
      outPath: `${OUT}/06-kicked-party.png`,
      errors,
    });
    afk.check("派对房被移出无大厅按钮且刷新断网仍被移出", partyOk);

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
