import { createChecker } from "./afk-assert.ts";
/**
 * 浏览器端验证卡波挂机托管：4 部手机 + 派对房
 * 覆盖：10 种被移出后回来的情况 + 轮到行动时接替不卡住 + 截图检查
 * 运行：npm run build && npx tsx scripts/verify-cb-afk.ts
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

const PORT = 3242;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = "output/cb-afk";
mkdirSync(OUT, { recursive: true });

async function waitUp(url: string) {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(url)).ok) return; } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not start");
}

async function joinRoom(page: Page, code: string, name: string) {
  await page.goto(`${BASE}/?game=cb&room=${code}`);
  await page.getByTestId("cb-name").fill(name);
  await page.getByTestId("cb-claim").click();
  await page.getByText("房主", { exact: false }).first().waitFor({ timeout: 8000 });
}

async function run() {
  const afk = createChecker();
  const root = mkdtempSync(join(tmpdir(), "cb-afk-"));
  const srv = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
    env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", CB_DATA_DIR: join(root, "cb"), PARTY_DATA_DIR: join(root, "party") },
    stdio: "ignore",
  });
  const errors: string[] = [];
  const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  try {
    await waitUp(`${BASE}/api/health`);

    // 1. 创建房间并 4 人入座
    const ctxs = await Promise.all(
      Array.from({ length: 4 }, () => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })),
    );
    const pages = await Promise.all(ctxs.map((c) => c.newPage()));
    pages.forEach((p, i) => p.on("pageerror", (e) => errors.push(`p${i}: ${e.message}`)));

    await pages[0].goto(`${BASE}/?game=cb`);
    await pages[0].waitForURL(/room=[A-Z0-9]{4}/, { timeout: 10_000 });
    const code = new URL(pages[0].url()).searchParams.get("room")!;
    await pages[0].getByTestId("cb-name").fill("小明");
    await pages[0].getByTestId("cb-claim").click();
    await pages[0].getByTestId("cb-start").waitFor({ timeout: 8000 });

    await joinRoom(pages[1], code, "小红");
    await joinRoom(pages[2], code, "小刚");
    await joinRoom(pages[3], code, "小丽");

    await pages[0].getByTestId("cb-start").click();
    await Promise.all(pages.map((p) => p.getByTestId("cb-game").waitFor({ timeout: 10_000 })));
    await pages[0].waitForTimeout(400);

    // 2. 房主点小红头像，截图底部面板
    await pages[0].getByTestId("cb-opp-head-1").click();
    await pages[0].getByTestId("cb-afk-sheet").waitFor({ timeout: 5000 });
    await pages[0].screenshot({ path: `${OUT}/01-host-sheet.png` });
    await pages[0].getByRole("button", { name: "取消" }).click();

    // 3. 非房主（小红）点小明头像发起投票，截图投票条（普通人视角 + 被投者视角）
    await pages[1].getByTestId("cb-opp-head-0").click();
    await pages[1].getByTestId("cb-afk-vote").click();
    await pages[2].getByTestId("cb-vote").waitFor({ timeout: 5000 });
    await pages[0].getByTestId("cb-vote-here").waitFor({ timeout: 5000 });
    await pages[2].screenshot({ path: `${OUT}/02-vote-bar-other.png` });
    await pages[0].screenshot({ path: `${OUT}/03-vote-bar-target.png` });

    // 小明点「我还在！」立刻取消
    await pages[0].getByTestId("cb-vote-here").click();
    await pages[2].getByTestId("cb-vote").waitFor({ state: "detached", timeout: 5000 });
    afk.check("目标点我还在取消投票", Boolean(true));

    // 4. 再次投票接替房主（小明）：小红发起 + 小刚同意 → 小明被移出，小红变新房主
    await pages[1].getByTestId("cb-opp-head-0").click();
    await pages[1].getByTestId("cb-afk-vote").click();
    await pages[2].getByTestId("cb-vote-yes").waitFor({ timeout: 5000 });
    await pages[2].getByTestId("cb-vote-yes").click();

    await pages[0].getByTestId("cb-kicked").waitFor({ timeout: 5000 });
    const hasLobbyBtn = await pages[0].getByRole("link", { name: "回到卡波大厅" }).isVisible();
    await pages[0].screenshot({ path: `${OUT}/04-kicked-normal.png` });
    afk.check("普通房被移出页与大厅按钮", Boolean(hasLobbyBtn));

    // 检查托管标签（小红视角看到小明带「托管」标签，不显示「离线」）
    await pages[1].waitForTimeout(300);
    const botTagVisible = await pages[1].locator(".cb-opp[data-seat='0'] .cb-tag-bot").isVisible();
    const offTagVisible = await pages[1].locator(".cb-opp[data-seat='0'] .cb-tag-off").isVisible();
    await pages[1].screenshot({ path: `${OUT}/05-bot-tag-and-newhost.png` });
    afk.check("托管标签显示且不显示离线", Boolean(botTagVisible && !offTagVisible));

    // 5. 卡住测试：开局处于 LOOK 阶段，被接替的 seat 0 人机应在几秒内自动完成偷看（显示「看好了」）
    await pages[1].locator(".cb-opp[data-seat='0'] .cb-badge.ok").waitFor({ timeout: 10_000 });
    afk.check("接替后人机自动行动不卡住", Boolean(true));

    // 6. 被移出的人刷新页面 → 仍是「你已被移出本局」
    await pages[0].reload();
    await pages[0].getByTestId("cb-kicked").waitFor({ timeout: 8000 });
    afk.check("被移出者刷新仍显示被移出", Boolean(true));

    // 7. 被移出的人断网再连上 → 仍是「你已被移出本局」，不能弹「座位已在其他设备登录」
    await ctxs[0].setOffline(true);
    await pages[0].waitForTimeout(500);
    await ctxs[0].setOffline(false);
    await pages[0].waitForTimeout(1500);
    const stillKicked = await pages[0].getByTestId("cb-kicked").isVisible();
    const hasReplacedMsg = await pages[0].getByText("其他设备", { exact: false }).isVisible().catch(() => false);
    afk.check("被移出者断网重连不弹顶号", Boolean(stillKicked && !hasReplacedMsg));

    // 8. 换一部手机同昵称输房间号重进 → 被拒，提示人机在打
    const ctx5 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p5 = await ctx5.newPage();
    await p5.goto(`${BASE}/?game=cb&room=${code}`);
    await p5.getByTestId("cb-name").fill("小明");
    await p5.getByTestId("cb-claim").click();
    const botMsg = await p5.getByText("人机在打", { exact: false }).waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
    afk.check("换设备同名重进提示人机在打", Boolean(botMsg));

    // 9. 新昵称输房间号进 → 被拒
    await p5.getByTestId("cb-name").fill("路人甲");
    await p5.getByTestId("cb-claim").click();
    const startedMsg = await p5.getByText("已经开始", { exact: false }).waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
    afk.check("新昵称中途加入被拒", Boolean(startedMsg));
    await ctx5.close();

    // 10. 新房主（小红）看得到「解散房间」，非房主（小刚）看不到
    // 手机上「解散房间」收在「菜单」里，两边都先点开
    for (const p of [pages[1], pages[2]]) await p.getByTestId("cb-menu").click();
    const newHostDissolve = await pages[1].getByRole("button", { name: "解散房间" }).isVisible();
    const otherDissolve = await pages[2].getByRole("button", { name: "解散房间" }).isVisible().catch(() => false);
    afk.check("新房主可见解散房间且非房主不可见", Boolean(newHostDissolve && !otherDissolve));

    // 11. 派对房被移出测试（无「回到卡波大厅」按钮，显示派对提示）
    const pCtx1 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const pCtx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const pp1 = await pCtx1.newPage();
    const pp2 = await pCtx2.newPage();
    await pp1.goto(`${BASE}/?party=new`);
    await pp1.locator(".party-lobby").waitFor({ timeout: 15_000 });
    const pCode = new URL(pp1.url()).searchParams.get("party")!;
    await pp2.goto(`${BASE}/?party=${pCode}`);
    await pp2.locator(".party-lobby").waitFor({ timeout: 15_000 });
    await pp1.locator('.party-games button[data-game="cb"]').click();
    await pp1.locator(".party-detail .party-start-button").click();
    for (const p of [pp1, pp2]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 5000 }).catch(() => {});
    await pp1.getByTestId("cb-start").waitFor({ timeout: 15_000 });
    await pp1.getByTestId("cb-start").click();
    await Promise.all([pp1.getByTestId("cb-game").waitFor({ timeout: 15_000 }), pp2.getByTestId("cb-game").waitFor({ timeout: 15_000 })]);
    // 派主接替派友
    await pp1.getByTestId("cb-opp-head-1").click();
    await pp1.getByTestId("cb-afk-takeover").click();
    await pp2.getByTestId("cb-kicked").waitFor({ timeout: 5000 });
    const partyNoBtn = (await pp2.getByTestId("cb-kicked").locator("a").count()) === 0;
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
