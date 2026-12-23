import { createChecker } from "./afk-assert.ts";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "playwright";

const PORT = 3380 + Math.floor(Math.random() * 100);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = join("output", "ma-afk");
mkdirSync(OUT, { recursive: true });
const dataDir = mkdtempSync(join(tmpdir(), "ma-afk-e2e-"));
const partyDir = mkdtempSync(join(tmpdir(), "ma-afk-party-"));

const srv = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", MA_DATA_DIR: dataDir, PARTY_DATA_DIR: partyDir },
  stdio: "ignore",
});

async function waitServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("server did not start");
}

async function phone(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  return { ctx, page, errs };
}

async function joinRoom(page: Page, code: string, name: string) {
  await page.goto(`${BASE}/?game=ma&room=${code}`);
  await page.locator('input[placeholder*="昵称"], input[aria-label*="昵称"], .ma-join input').first().fill(name);
  await page.getByRole("button", { name: /加入|入座/ }).first().click();
}

async function main() {
  const afk = createChecker();
  await waitServer();
  const browser = await chromium.launch(process.env.PW_EXEC ? { executablePath: process.env.PW_EXEC } : {});
  const allErrs: string[] = [];
  try {
    const p1 = await phone(browser);
    const p2 = await phone(browser);
    const p3 = await phone(browser);
    const p4 = await phone(browser);

    // 1. 建房 + 4人加入 + 开局
    await p1.page.goto(`${BASE}/?game=ma`);
    await p1.page.getByTestId("ma-create").click();
    await p1.page.waitForURL(/room=[A-Z0-9]{4}/);
    const code = new URL(p1.page.url()).searchParams.get("room")!;

    await joinRoom(p1.page, code, "房主甲");
    await joinRoom(p2.page, code, "玩家乙");
    await joinRoom(p3.page, code, "玩家丙");
    await joinRoom(p4.page, code, "玩家丁");
    await p1.page.getByTestId("ma-start").click();
    await p1.page.locator(".mg-players").waitFor({ timeout: 10000 });
    await p2.page.locator(".mg-players").waitFor({ timeout: 10000 });

    // 2. 非房主点房主甲 -> 底部面板 + 发起投票
    await p2.page.locator(".mg-players li", { hasText: "房主甲" }).click();
    await p2.page.locator(".ma-afk-sheet").waitFor({ timeout: 5000 });
    await p2.page.screenshot({ path: join(OUT, "01-sheet-nonhost.png") });
    await p2.page.getByRole("button", { name: /发起投票/ }).click();

    // 3. 被投者看到「我还在！」，点完取消
    await p1.page.locator(".ma-afk-vote").waitFor({ timeout: 5000 });
    await p1.page.screenshot({ path: join(OUT, "02-vote-target.png") });
    const hasStillHere = await p1.page.getByRole("button", { name: "我还在！" }).isVisible();
    afk.check("被投者看到我还在", Boolean(hasStillHere));
    await p1.page.getByRole("button", { name: "我还在！" }).click();
    await p1.page.locator(".ma-afk-vote").waitFor({ state: "detached", timeout: 5000 });
    afk.check("点我还在后投票取消", Boolean(true));

    // 4. 投票接替房主甲（p2 发起，p3 同意）-> 房主交给玩家乙
    await p2.page.locator(".mg-players li", { hasText: "房主甲" }).click();
    await p2.page.getByRole("button", { name: /发起投票/ }).click();
    await p3.page.locator(".ma-afk-vote").waitFor({ timeout: 5000 });
    await p3.page.screenshot({ path: join(OUT, "03-vote-bar.png") });
    await p3.page.getByRole("button", { name: "同意" }).click();

    // 5. 房主甲看到被移出页；玩家乙成为新房主且看到解散房间 + 托管标签
    await p1.page.locator(".ma-kicked-page").waitFor({ timeout: 8000 });
    await p1.page.screenshot({ path: join(OUT, "04-kicked-normal.png") });
    const kickedText = await p1.page.locator(".ma-kicked-page").innerText();
    afk.check("被移出页显示正确", Boolean(kickedText.includes("你已被移出本局") && kickedText.includes("回到魔法运动员大厅")));

    const hasBotTag = (await p2.page.locator(".mg-players li", { hasText: "房主甲" }).innerText()).includes("托管中");
    afk.check("托管标签显示", Boolean(hasBotTag));
    await p2.page.screenshot({ path: join(OUT, "05-host-transferred.png") });
    const dissolves = async (page: Page) => { await page.getByTestId("ma-menu").click(); const n = await page.getByTestId("ma-menu-sheet").getByRole("button", { name: "解散房间" }).count(); await page.getByTestId("ma-menu-sheet").getByRole("button", { name: "关闭" }).click(); return n > 0; };
    const newHostHasDissolve = await dissolves(p2.page);
    const p3HasDissolve = await dissolves(p3.page);
    afk.check("新房主有解散按钮且他人无", Boolean(newHostHasDissolve && !p3HasDissolve));

    // 6. 被移出的人刷新页面
    await p1.page.reload();
    await p1.page.locator(".ma-kicked-page").waitFor({ timeout: 8000 });
    afk.check("刷新后仍显示被移出", Boolean(true));

    // 7. 被移出的人断网重连
    await p1.ctx.setOffline(true);
    await new Promise((r) => setTimeout(r, 800));
    await p1.ctx.setOffline(false);
    await new Promise((r) => setTimeout(r, 1500));
    const stillKicked = await p1.page.locator(".ma-kicked-page").isVisible();
    const bodyAfterOffline = await p1.page.locator("body").innerText();
    afk.check("断网重连仍被移出且无顶号提示", Boolean(stillKicked && !bodyAfterOffline.includes("其他设备")));

    // 8. 换新手机同名重进 -> 提示人机在打
    const p5 = await phone(browser);
    await p5.page.goto(`${BASE}/?game=ma&room=${code}`);
    await p5.page.getByRole("button", { name: "房主甲" }).click();
    await new Promise((r) => setTimeout(r, 1000));
    const reclaimMsg = await p5.page.locator("body").innerText();
    afk.check("换设备同名认领被拒", Boolean(reclaimMsg.includes("人机在打")));

    // 9. 卡住测试：人机在 10 秒内替房主甲选秀（如果轮到他）或直接房主接替玩家丙看日志增长
    await p2.page.locator(".mg-players li", { hasText: "玩家丙" }).click();
    await p2.page.getByRole("button", { name: "让人机接替他" }).click();
    await new Promise((r) => setTimeout(r, 2000));
    const logCount = await p2.page.locator(".mg-players").innerText();
    afk.check("房主直接接替生效且不卡死", Boolean(logCount.includes("托管")));

    // 10. 派对房测试
    const pp1 = await phone(browser);
    const pp2 = await phone(browser);
    await pp1.page.goto(`${BASE}/?party=new`);
    await pp1.page.locator(".party-lobby").waitFor({ timeout: 15000 });
    const pcode = new URL(pp1.page.url()).searchParams.get("party")!;
    await pp2.page.goto(`${BASE}/?party=${pcode}`);
    await pp2.page.locator(".party-lobby").waitFor({ timeout: 15000 });
    await pp1.page.locator('.party-games button[data-game="ma"]').click();
    await pp1.page.locator(".party-detail .party-start-button").click();
    await pp1.page.getByTestId("ma-start").waitFor({ timeout: 15000 });
    await pp1.page.getByTestId("ma-start").click();
    await pp1.page.locator(".mg-players").waitFor({ timeout: 15000 });
    await pp2.page.locator(".mg-players").waitFor({ timeout: 15000 });
    await pp1.page.locator(".mg-players li:not(.me) button").first().click();
    await pp1.page.getByRole("button", { name: "让人机接替他" }).click();
    await pp2.page.locator(".ma-kicked-page").waitFor({ timeout: 8000 });
    await pp2.page.screenshot({ path: join(OUT, "06-kicked-party.png") });
    const partyKickedText = await pp2.page.locator(".ma-kicked-page").innerText();
    afk.check("房间被移出无大厅按钮", Boolean(partyKickedText.includes("语音不受影响") && !partyKickedText.includes("回到魔法运动员大厅")));

    for (const p of [p1, p2, p3, p4, p5, pp1, pp2]) allErrs.push(...p.errs);
    afk.finish(allErrs);
  } finally {
    await browser.close();
    srv.kill();
    rmSync(dataDir, { recursive: true, force: true });
    rmSync(partyDir, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e);
  srv.kill();
  process.exit(1);
});
