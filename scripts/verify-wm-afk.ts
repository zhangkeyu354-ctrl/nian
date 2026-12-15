import { createChecker } from "./afk-assert.ts";
/**
 * 浏览器端验证文字麻将挂机托管：4 部手机 + 派对房
 * 运行：npm run build && npx tsx scripts/verify-wm-afk.ts
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

const PORT = 3243;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = "output/wm-afk";
mkdirSync(OUT, { recursive: true });

async function waitUp(url: string) {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(url)).ok) return; } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not start");
}

async function joinRoom(page: Page, code: string, name: string) {
  await page.goto(`${BASE}/?game=wm&room=${code}`);
  await page.getByTestId("wm-name").fill(name);
  await page.getByTestId("wm-claim").click();
  await page.getByText("房主", { exact: false }).first().waitFor({ timeout: 8000 });
}

async function run() {
  const afk = createChecker();
  const root = mkdtempSync(join(tmpdir(), "wm-afk-"));
  const srv = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
    env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", WM_DATA_DIR: join(root, "wm"), PARTY_DATA_DIR: join(root, "party") },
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

    await pages[0].goto(`${BASE}/?game=wm`);
    await pages[0].waitForURL(/room=[A-Z0-9]{4}/, { timeout: 10_000 });
    const code = new URL(pages[0].url()).searchParams.get("room")!;
    await pages[0].getByTestId("wm-name").fill("小明");
    await pages[0].getByTestId("wm-claim").click();
    await pages[0].getByTestId("wm-start").waitFor({ timeout: 8000 });

    await joinRoom(pages[1], code, "小红");
    await joinRoom(pages[2], code, "小刚");
    await joinRoom(pages[3], code, "小丽");

    await pages[0].getByTestId("wm-start").click();
    await Promise.all(pages.map((p) => p.getByTestId("wm-game").waitFor({ timeout: 10_000 })));
    await pages[0].waitForTimeout(400);

    // 1. 房主点小红头像，截图底部面板
    await pages[0].getByTestId("wm-seat-head-1").click();
    await pages[0].getByTestId("wm-afk-sheet").waitFor({ timeout: 5000 });
    await pages[0].screenshot({ path: `${OUT}/01-host-sheet.png` });
    await pages[0].getByRole("button", { name: "取消" }).click();

    // 2. 非房主（小红）点小明发起投票，截图投票条
    await pages[1].getByTestId("wm-seat-head-0").click();
    await pages[1].getByTestId("wm-afk-vote-btn").click();
    await pages[2].getByTestId("wm-afk-vote").waitFor({ timeout: 5000 });
    await pages[0].getByTestId("wm-afk-here").waitFor({ timeout: 5000 });
    await pages[2].screenshot({ path: `${OUT}/02-vote-bar-other.png` });
    await pages[0].screenshot({ path: `${OUT}/03-vote-bar-target.png` });

    // 小明点「我还在！」取消投票
    await pages[0].getByTestId("wm-afk-here").click();
    await pages[2].getByTestId("wm-afk-vote").waitFor({ state: "detached", timeout: 5000 });
    afk.check("目标点我还在取消投票", Boolean(true));

    // 3. 再次投票接替房主（小明）→ 小明被移出，小红变新房主
    await pages[1].getByTestId("wm-seat-head-0").click();
    await pages[1].getByTestId("wm-afk-vote-btn").click();
    await pages[2].getByTestId("wm-afk-yes").waitFor({ timeout: 5000 });
    await pages[2].getByTestId("wm-afk-yes").click();

    await pages[0].getByTestId("wm-kicked").waitFor({ timeout: 5000 });
    const hasLobbyBtn = await pages[0].getByRole("link", { name: "回到文字麻将大厅" }).isVisible();
    await pages[0].screenshot({ path: `${OUT}/04-kicked-normal.png` });
    afk.check("普通房被移出页与大厅按钮", Boolean(hasLobbyBtn));

    // 检查托管标签
    await pages[1].waitForTimeout(300);
    const botTagVisible = await pages[1].locator(".wm-seat[data-seat='0'] .wm-tag-bot").isVisible();
    const offTagVisible = await pages[1].locator(".wm-seat[data-seat='0'] .off").isVisible().catch(() => false);
    await pages[1].screenshot({ path: `${OUT}/05-bot-tag-and-newhost.png` });
    afk.check("托管标签显示且不显示离线", Boolean(botTagVisible && !offTagVisible));

    // 4. 卡住测试：找到当前行动的庄家座位，如果不是 seat 0（已经是人机）且不是新房主 seat 1，则由新房主接替他，确认 10 秒内出牌进入 CLAIM 阶段
    const activeSeatAttr = await pages[1].locator(".wm-seat.active").first().getAttribute("data-seat");
    const activeSeat = activeSeatAttr ? Number(activeSeatAttr) : -1;
    if (activeSeat === 2 || activeSeat === 3) {
      await pages[1].getByTestId(`wm-seat-head-${activeSeat}`).click();
      await pages[1].getByTestId("wm-afk-takeover").click();
    } else if (activeSeat === 1) {
      // 如果正好轮到新房主小红，小红随便打一张牌，让局势推进到 CLAIM，人机 seat 0 会自动表态
      await pages[1].locator(".wm-hand .wm-tile").first().click();
      await pages[1].getByTestId("wm-discard").click();
    }
    // 等进入 CLAIM 阶段或弃牌区出现牌
    await pages[1].locator(".wm-discards .wm-tile").first().waitFor({ timeout: 10_000 });
    afk.check("接替后人机自动行动不卡住", Boolean(true));

    // 5. 被移出者刷新仍显示被移出
    await pages[0].reload();
    await pages[0].getByTestId("wm-kicked").waitFor({ timeout: 8000 });
    afk.check("被移出者刷新仍显示被移出", Boolean(true));

    // 6. 断网再连上不弹顶号
    await ctxs[0].setOffline(true);
    await pages[0].waitForTimeout(500);
    await ctxs[0].setOffline(false);
    await pages[0].waitForTimeout(1500);
    const stillKicked = await pages[0].getByTestId("wm-kicked").isVisible();
    const hasReplacedMsg = await pages[0].getByText("其他设备", { exact: false }).isVisible().catch(() => false);
    afk.check("被移出者断网重连不弹顶号", Boolean(stillKicked && !hasReplacedMsg));

    // 7. 换设备同昵称重进 → 提示人机在打
    const ctx5 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p5 = await ctx5.newPage();
    await p5.goto(`${BASE}/?game=wm&room=${code}`);
    await p5.getByTestId("wm-name").fill("小明");
    await p5.getByTestId("wm-claim").click();
    const botMsg = await p5.getByText("人机在打", { exact: false }).waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
    afk.check("换设备同名重进提示人机在打", Boolean(botMsg));

    // 8. 新昵称中途加入被拒
    await p5.getByTestId("wm-name").fill("路人甲");
    await p5.getByTestId("wm-claim").click();
    const startedMsg = await p5.locator(".wm-error").getByText("已经开始", { exact: false }).waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
    afk.check("新昵称中途加入被拒", Boolean(startedMsg));
    await ctx5.close();

    // 9. 新房主可见解散房间，非房主不可见
    const newHostDissolve = await pages[1].getByRole("button", { name: "解散房间" }).isVisible();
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
    await pp1.locator('.party-games button[data-game="wm"]').click();
    await pp1.locator(".party-detail .party-start-button").click();
    for (const p of [pp1, pp2]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 5000 }).catch(() => {});
    await pp1.getByTestId("wm-start").waitFor({ timeout: 15_000 });
    await pp1.getByTestId("wm-start").click();
    await Promise.all([pp1.getByTestId("wm-game").waitFor({ timeout: 15_000 }), pp2.getByTestId("wm-game").waitFor({ timeout: 15_000 })]);
    await pp1.getByTestId("wm-seat-head-1").click();
    await pp1.getByTestId("wm-afk-takeover").click();
    await pp2.getByTestId("wm-kicked").waitFor({ timeout: 5000 });
    const partyNoBtn = (await pp2.getByTestId("wm-kicked").locator("a").count()) === 0;
    const partyText = await pp2.getByText("语音不受影响", { exact: false }).isVisible();
    await pp2.screenshot({ path: `${OUT}/06-kicked-party.png` });
    afk.check("派对房被移出无大厅按钮且提示语音不受影响", Boolean(partyNoBtn && partyText));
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
