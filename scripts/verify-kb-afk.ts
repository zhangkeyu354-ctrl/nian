import { createChecker, runPartyAfkTest } from "./afk-assert.ts";
/**
 * 浏览器端验证卡里巴湖挂机托管：4 部手机
 * 运行：npm run build && npx tsx scripts/verify-kb-afk.ts
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

const PORT = 3250;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = "output/kb-afk";
mkdirSync(OUT, { recursive: true });

async function waitUp(url: string) {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(url)).ok) return; } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not start");
}

async function joinRoom(page: Page, code: string, name: string) {
  await page.goto(`${BASE}/?game=kb&room=${code}`);
  await page.getByTestId("kb-name").fill(name);
  await page.getByTestId("kb-claim").click();
  await page.getByText("房主", { exact: false }).first().waitFor({ timeout: 8000 });
}

async function run() {
  const afk = createChecker();
  const root = mkdtempSync(join(tmpdir(), "kb-afk-"));
  const srv = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
    env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", KB_DATA_DIR: join(root, "kb"), PARTY_DATA_DIR: join(root, "party") },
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

    await pages[0].goto(`${BASE}/?game=kb`);
    await pages[0].waitForURL(/room=[A-Z0-9]{4}/, { timeout: 10_000 });
    const code = new URL(pages[0].url()).searchParams.get("room")!;
    await pages[0].getByTestId("kb-name").fill("小明");
    await pages[0].getByTestId("kb-claim").click();
    await pages[0].getByTestId("kb-start").waitFor({ timeout: 8000 });

    await joinRoom(pages[1], code, "小红");
    await joinRoom(pages[2], code, "小刚");
    await joinRoom(pages[3], code, "小丽");

    await pages[0].getByTestId("kb-start").click();
    await Promise.all(pages.map((p) => p.getByTestId("kb-game").waitFor({ timeout: 10_000 })));
    await pages[0].waitForTimeout(400);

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

    // 1. 房主点 pA 座位，截图底部面板
    await hostPage.locator(".kb-seats li.tappable", { hasText: nameA }).click();
    await hostPage.getByTestId("kb-afk-sheet").waitFor({ timeout: 5000 });
    await hostPage.screenshot({ path: `${OUT}/01-host-sheet.png` });
    await hostPage.getByRole("button", { name: "取消" }).click();

    // 2. 非房主（pA）点房主发起投票，截图投票条
    await pA.locator(".kb-seats li.tappable", { hasText: hostName }).click();
    await pA.getByTestId("kb-afk-vote-btn").click();
    await pB.getByTestId("kb-afk-vote").waitFor({ timeout: 5000 });
    await hostPage.getByTestId("kb-afk-here").waitFor({ timeout: 5000 });
    await pB.screenshot({ path: `${OUT}/02-vote-bar-other.png` });
    await hostPage.screenshot({ path: `${OUT}/03-vote-bar-target.png` });

    // 房主点「我还在！」取消投票
    await hostPage.getByTestId("kb-afk-here").click();
    await pB.getByTestId("kb-afk-vote").waitFor({ state: "detached", timeout: 5000 });
    afk.check("目标点我还在取消投票", Boolean(true));

    // 3. 再次投票接替房主 → 原房主被移出，新房主接任
    await pA.locator(".kb-seats li.tappable", { hasText: hostName }).click();
    await pA.getByTestId("kb-afk-vote-btn").click();
    await pB.getByTestId("kb-afk-yes").waitFor({ timeout: 5000 });
    await pB.getByTestId("kb-afk-yes").click();

    await hostPage.getByTestId("kb-kicked").waitFor({ timeout: 5000 });
    const hasLobbyBtn = await hostPage.getByRole("link", { name: "回到卡里巴湖大厅" }).isVisible();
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
    const botTagVisible = await newHostPage.locator(".kb-seats li", { hasText: hostName }).locator(".kb-tag-bot").isVisible();
    const offTagVisible = await newHostPage.locator(".kb-seats li", { hasText: hostName }).locator(".kb-tag-off").isVisible().catch(() => false);
    await newHostPage.screenshot({ path: `${OUT}/05-bot-tag-and-newhost.png` });
    afk.check("托管标签显示且不显示离线", Boolean(botTagVisible && !offTagVisible));

    // 4. 卡住测试：如果当前轮到某个非新房主的真人，由新房主接替他，确认 10 秒内牌库张数减少
    const deckBefore = await newHostPage.getByTestId("kb-deck").innerText();
    const curSeat = await newHostPage.locator(".kb-seats li.cur").first().innerText().catch(() => "");
    const curOwner = othersIdx.find((i) => curSeat.includes(names[i]));
    if (curOwner !== undefined && curOwner !== newHostIdx) {
      await newHostPage.locator(".kb-seats li.tappable", { hasText: names[curOwner] }).click();
      await newHostPage.getByTestId("kb-afk-takeover").click();
    } else if (curOwner === newHostIdx) {
      await newHostPage.locator(".kb-hand .kb-card").first().click();
      await newHostPage.getByTestId("kb-play").click();
    }
    await newHostPage.waitForFunction(
      (prev) => document.querySelector('[data-testid="kb-deck"]')?.textContent !== prev,
      deckBefore,
      { timeout: 10_000 },
    );
    afk.check("接替后人机自动行动不卡住", Boolean(true));

    // 5. 被移出者刷新仍显示被移出
    await hostPage.reload();
    await hostPage.getByTestId("kb-kicked").waitFor({ timeout: 8000 });
    afk.check("被移出者刷新仍显示被移出", Boolean(true));

    // 6. 断网再连上不弹顶号
    await ctxs[hostIdx].setOffline(true);
    await hostPage.waitForTimeout(500);
    await ctxs[hostIdx].setOffline(false);
    await hostPage.waitForTimeout(1500);
    const stillKicked = await hostPage.getByTestId("kb-kicked").isVisible();
    const hasReplacedMsg = await hostPage.getByText("其他设备", { exact: false }).isVisible().catch(() => false);
    afk.check("被移出者断网重连不弹顶号", Boolean(stillKicked && !hasReplacedMsg));

    // 7. 换设备同昵称重进 → 提示人机在打
    const ctx5 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p5 = await ctx5.newPage();
    await p5.goto(`${BASE}/?game=kb&room=${code}`);
    await p5.getByTestId("kb-name").fill(hostName);
    await p5.getByTestId("kb-claim").click();
    const botMsg = await p5.getByText("人机在打", { exact: false }).first().waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
    afk.check("换设备同名重进提示人机在打", Boolean(botMsg));

    // 8. 新昵称中途加入被拒
    await p5.getByTestId("kb-name").fill("路人甲");
    await p5.getByTestId("kb-claim").click();
    const startedMsg = await p5.getByText(/已经开始|已满/, { exact: false }).first().waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
    afk.check("新昵称中途加入被拒", Boolean(startedMsg));
    await ctx5.close();

    const partyOk = await runPartyAfkTest(browser, BASE, {
      game: "kb",
      players: 2,
      waitReady: ".kb-seats",
      startGame: async (pps) => { await pps[0].getByTestId("kb-start").click({ timeout: 8000 }).catch(async () => { await pps[0].getByRole("button", { name: /开始/ }).first().click({ timeout: 6000 }); }); },
      tapSeat: async (hp) => { await hp.waitForTimeout(400); await hp.locator(".kb-seats li.tappable").first().click(); },
      takeoverBtn: 'button:has-text("让人机接替他")',
      kickedSelector: '[data-testid="kb-kicked"]',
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
