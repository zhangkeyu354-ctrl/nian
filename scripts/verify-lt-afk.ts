import { createChecker } from "./afk-assert.ts";
/**
 * 浏览器端验证骗子酒馆挂机托管：4 部手机 + 派对房
 * 运行：npm run build && npx tsx scripts/verify-lt-afk.ts
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

const PORT = 3244;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = "output/lt-afk";
mkdirSync(OUT, { recursive: true });

async function waitUp(url: string) {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(url)).ok) return; } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not start");
}

async function joinRoom(page: Page, code: string, name: string) {
  await page.goto(`${BASE}/?game=lt&room=${code}`);
  await page.getByTestId("lt-name").fill(name);
  await page.getByTestId("lt-claim").click();
  await page.getByText("房主", { exact: false }).first().waitFor({ timeout: 8000 });
}

async function run() {
  const afk = createChecker();
  const root = mkdtempSync(join(tmpdir(), "lt-afk-"));
  const srv = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
    env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", LT_DATA_DIR: join(root, "lt"), PARTY_DATA_DIR: join(root, "party") },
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

    await pages[0].goto(`${BASE}/?game=lt`);
    await pages[0].waitForURL(/room=[A-Z0-9]{4}/, { timeout: 10_000 });
    const code = new URL(pages[0].url()).searchParams.get("room")!;
    await pages[0].getByTestId("lt-name").fill("小明");
    await pages[0].getByTestId("lt-claim").click();
    await pages[0].getByTestId("lt-start").waitFor({ timeout: 8000 });

    await joinRoom(pages[1], code, "小红");
    await joinRoom(pages[2], code, "小刚");
    await joinRoom(pages[3], code, "小丽");

    await pages[0].getByTestId("lt-start").click();
    await Promise.all(pages.map((p) => p.getByTestId("lt-game").waitFor({ timeout: 10_000 })));
    await pages[0].waitForTimeout(400);

    // 骗子酒馆开局洗牌了座位，找当前房主（看得到解散房间按钮的人）
    let hostIdx = 0;
    for (let i = 0; i < 4; i++) {
      if (await pages[i].getByRole("button", { name: "解散房间" }).isVisible().catch(() => false)) {
        hostIdx = i;
        break;
      }
    }
    const names = ["小明", "小红", "小刚", "小丽"];
    const othersIdx = [0, 1, 2, 3].filter((i) => i !== hostIdx);
    const hostPage = pages[hostIdx];
    const pA = pages[othersIdx[0]];
    const pB = pages[othersIdx[1]];
    const hostName = names[hostIdx];
    const nameA = names[othersIdx[0]];

    // 1. 房主点 pA 名字，截图底部面板
    await hostPage.locator(".lt-seat-name.tappable", { hasText: nameA }).click();
    await hostPage.getByTestId("lt-afk-sheet").waitFor({ timeout: 5000 });
    await hostPage.screenshot({ path: `${OUT}/01-host-sheet.png` });
    await hostPage.getByRole("button", { name: "取消" }).click();

    // 2. 非房主（pA）点房主名字发起投票，截图投票条
    await pA.locator(".lt-seat-name.tappable", { hasText: hostName }).click();
    await pA.getByTestId("lt-afk-vote-btn").click();
    await pB.getByTestId("lt-afk-vote").waitFor({ timeout: 5000 });
    await hostPage.getByTestId("lt-afk-here").waitFor({ timeout: 5000 });
    await pB.screenshot({ path: `${OUT}/02-vote-bar-other.png` });
    await hostPage.screenshot({ path: `${OUT}/03-vote-bar-target.png` });

    // 房主点「我还在！」取消投票
    await hostPage.getByTestId("lt-afk-here").click();
    await pB.getByTestId("lt-afk-vote").waitFor({ state: "detached", timeout: 5000 });
    afk.check("目标点我还在取消投票", Boolean(true));

    // 3. 再次投票接替房主 → 原房主被移出，新房主接任
    await pA.locator(".lt-seat-name.tappable", { hasText: hostName }).click();
    await pA.getByTestId("lt-afk-vote-btn").click();
    await pB.getByTestId("lt-afk-yes").waitFor({ timeout: 5000 });
    await pB.getByTestId("lt-afk-yes").click();

    await hostPage.getByTestId("lt-kicked").waitFor({ timeout: 5000 });
    const hasLobbyBtn = await hostPage.getByRole("link", { name: "回到骗子酒馆大厅" }).isVisible();
    await hostPage.screenshot({ path: `${OUT}/04-kicked-normal.png` });
    afk.check("普通房被移出页与大厅按钮", Boolean(hasLobbyBtn));

    // 找新房主
    await pA.waitForTimeout(400);
    let newHostIdx = -1;
    for (const i of othersIdx) {
      if (await pages[i].getByRole("button", { name: "解散房间" }).isVisible().catch(() => false)) {
        newHostIdx = i;
        break;
      }
    }
    const newHostPage = pages[newHostIdx >= 0 ? newHostIdx : othersIdx[0]];
    const nonHostPage = pages[othersIdx.find((i) => i !== newHostIdx)!];
    const newHostDissolve = newHostIdx >= 0;
    const otherDissolve = await nonHostPage.getByRole("button", { name: "解散房间" }).isVisible().catch(() => false);
    afk.check("新房主可见解散房间且非房主不可见", Boolean(newHostDissolve && !otherDissolve));

    // 检查托管标签
    const botTagVisible = await newHostPage.locator(".lt-seat", { hasText: hostName }).locator(".lt-tag-bot").isVisible();
    const offTagVisible = await newHostPage.locator(".lt-seat", { hasText: hostName }).locator(".lt-tag-off").isVisible().catch(() => false);
    await newHostPage.screenshot({ path: `${OUT}/05-bot-tag-and-newhost.png` });
    afk.check("托管标签显示且不显示离线", Boolean(botTagVisible && !offTagVisible));

    // 4. 卡住测试：如果当前轮到某个非新房主的真人，由新房主接替他，确认 10 秒内桌上有牌（或叫骰推进）
    const turnSeat = await newHostPage.locator(".lt-seat.turn .lt-seat-name").first().innerText().catch(() => "");
    const turnOwner = othersIdx.find((i) => turnSeat.includes(names[i]));
    if (turnOwner !== undefined && turnOwner !== newHostIdx) {
      await newHostPage.locator(".lt-seat-name.tappable", { hasText: names[turnOwner] }).click();
      await newHostPage.getByTestId("lt-afk-takeover").click();
    } else if (turnOwner === newHostIdx) {
      await newHostPage.getByTestId("lt-card").first().click();
      await newHostPage.getByTestId("lt-play").click();
    }
    await newHostPage.locator(".lt-pile-card").first().waitFor({ timeout: 10_000 });
    afk.check("接替后人机自动行动不卡住", Boolean(true));

    // 5. 被移出者刷新仍显示被移出
    await hostPage.reload();
    await hostPage.getByTestId("lt-kicked").waitFor({ timeout: 8000 });
    afk.check("被移出者刷新仍显示被移出", Boolean(true));

    // 6. 断网再连上不弹顶号
    await ctxs[hostIdx].setOffline(true);
    await hostPage.waitForTimeout(500);
    await ctxs[hostIdx].setOffline(false);
    await hostPage.waitForTimeout(1500);
    const stillKicked = await hostPage.getByTestId("lt-kicked").isVisible();
    const hasReplacedMsg = await hostPage.getByText("其他设备", { exact: false }).isVisible().catch(() => false);
    afk.check("被移出者断网重连不弹顶号", Boolean(stillKicked && !hasReplacedMsg));

    // 7. 换设备同昵称重进 → 提示人机在打
    const ctx5 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p5 = await ctx5.newPage();
    await p5.goto(`${BASE}/?game=lt&room=${code}`);
    await p5.getByTestId("lt-name").fill(hostName);
    await p5.getByTestId("lt-claim").click();
    const botMsg = await p5.getByText("人机在打", { exact: false }).waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
    afk.check("换设备同名重进提示人机在打", Boolean(botMsg));

    // 8. 新昵称中途加入被拒
    await p5.getByTestId("lt-name").fill("路人甲");
    await p5.getByTestId("lt-claim").click();
    const startedMsg = await p5.locator(".lt-error").getByText("已经开始", { exact: false }).waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
    afk.check("新昵称中途加入被拒", Boolean(startedMsg));
    await ctx5.close();

    // 9. 派对房被移出测试
    const pCtx1 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const pCtx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const pp1 = await pCtx1.newPage();
    const pp2 = await pCtx2.newPage();
    await pp1.goto(`${BASE}/?party=new`);
    await pp1.locator(".party-lobby").waitFor({ timeout: 15_000 });
    const pCode = new URL(pp1.url()).searchParams.get("party")!;
    await pp2.goto(`${BASE}/?party=${pCode}`);
    await pp2.locator(".party-lobby").waitFor({ timeout: 15_000 });
    await pp1.locator('.party-games button[data-game="lt"]').click();
    await pp1.locator(".party-detail .party-start-button").click();
    for (const p of [pp1, pp2]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 5000 }).catch(() => {});
    await pp1.getByTestId("lt-start").waitFor({ timeout: 15_000 });
    await pp1.getByTestId("lt-start").click();
    await Promise.all([pp1.getByTestId("lt-game").waitFor({ timeout: 15_000 }), pp2.getByTestId("lt-game").waitFor({ timeout: 15_000 })]);
    // 找谁是派房里的房主
    const p1Host = await pp1.locator(".lt-seat-name.tappable").first().isVisible().catch(() => false);
    if (p1Host) {
      await pp1.locator(".lt-seat-name.tappable").first().click();
      const takeoverBtn = pp1.getByTestId("lt-afk-takeover");
      if (await takeoverBtn.isVisible().catch(() => false)) {
        await takeoverBtn.click();
      } else {
        await pp1.getByTestId("lt-afk-vote-btn").click();
      }
    }
    await pp2.getByTestId("lt-kicked").waitFor({ timeout: 5000 });
    const partyNoBtn = (await pp2.getByTestId("lt-kicked").locator("a").count()) === 0;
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
