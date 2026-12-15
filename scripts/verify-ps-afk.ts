import { createChecker, runPartyAfkTest } from "./afk-assert.ts";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser } from "playwright";

const PORT = 3680 + Math.floor(Math.random() * 100);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = join("output", "ps-afk");
mkdirSync(OUT, { recursive: true });
const dataDir = mkdtempSync(join(tmpdir(), "ps-afk-e2e-"));
const partyDir = mkdtempSync(join(tmpdir(), "ps-afk-party-"));

const srv = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", PS_DATA_DIR: dataDir, PARTY_DATA_DIR: partyDir },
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

async function main() {
  const afk = createChecker();
  await waitServer();
  const browser = await chromium.launch();
  const allErrs: string[] = [];
  try {
    const p1 = await phone(browser);
    const p2 = await phone(browser);
    const p3 = await phone(browser);
    const p4 = await phone(browser);

    await p1.page.goto(`${BASE}/?game=ps`);
    await p1.page.getByTestId("ps-name").fill("房主甲");
    await p1.page.getByTestId("ps-create").click();
    await p1.page.waitForURL(/room=[A-Z0-9]{4}/);
    const code = new URL(p1.page.url()).searchParams.get("room")!;

    for (const [p, nm] of [[p2, "玩家乙"], [p3, "玩家丙"], [p4, "玩家丁"]] as const) {
      await p.page.goto(`${BASE}/?game=ps&room=${code}`);
      await p.page.getByTestId("ps-name").fill(nm);
      await p.page.getByTestId("ps-claim").click();
      await p.page.locator(".ps-seats").waitFor({ timeout: 8000 });
    }
    for (const p of [p1, p2, p3, p4]) await p.page.getByRole("button", { name: "准备" }).click();
    await p1.page.getByRole("button", { name: /开始/ }).click();
    await p1.page.getByTestId("ps-table").waitFor({ timeout: 10000 });
    await p2.page.getByTestId("ps-table").waitFor({ timeout: 10000 });
    for (const p of [p1, p2, p3, p4]) {
      await p.page.locator('[data-testid="ps-teams"] button').click({ timeout: 3000 }).catch(() => {});
    }

    // 2. 非房主点房主甲 -> 发起投票
    await p2.page.getByTestId("ps-seat-0").click();
    await p2.page.locator(".ps-afk-sheet").waitFor({ timeout: 5000 });
    await p2.page.screenshot({ path: join(OUT, "01-sheet-nonhost.png") });
    await p2.page.getByRole("button", { name: /发起投票/ }).click();

    // 3. 房主甲点「我还在！」取消
    await p1.page.locator(".ps-afk-vote").waitFor({ timeout: 5000 });
    await p1.page.screenshot({ path: join(OUT, "02-vote-target.png") });
    afk.check("被投者看到我还在", Boolean(await p1.page.getByRole("button", { name: "我还在！" }).isVisible()));
    await p1.page.getByRole("button", { name: "我还在！" }).click();
    await p1.page.locator(".ps-afk-vote").waitFor({ state: "detached", timeout: 5000 });
    afk.check("点我还在后投票取消", Boolean(true));

    // 4. 投票接替房主甲 -> 房主交给玩家乙
    await p2.page.getByTestId("ps-seat-0").click();
    await p2.page.getByRole("button", { name: /发起投票/ }).click();
    await p3.page.locator(".ps-afk-vote").waitFor({ timeout: 5000 });
    await p3.page.screenshot({ path: join(OUT, "03-vote-bar.png") });
    await p3.page.getByRole("button", { name: "同意" }).click();

    await p1.page.getByTestId("ps-kicked").waitFor({ timeout: 8000 });
    await p1.page.screenshot({ path: join(OUT, "04-kicked-normal.png") });
    const ktxt = await p1.page.getByTestId("ps-kicked").innerText();
    afk.check("被移出页显示正确", Boolean(ktxt.includes("你已被移出本局") && ktxt.includes("回到奥秘小队大厅")));
    afk.check("托管标签显示", Boolean(await p2.page.getByTestId("ps-seat-0").locator(".ps-tag-bot").isVisible()));

    // 5. 刷新 + 断网重连
    await p1.page.reload();
    await p1.page.getByTestId("ps-kicked").waitFor({ timeout: 8000 });
    afk.check("刷新后仍显示被移出", Boolean(true));
    await p1.ctx.setOffline(true);
    await new Promise((r) => setTimeout(r, 600));
    await p1.ctx.setOffline(false);
    await new Promise((r) => setTimeout(r, 1500));
    const stillK = await p1.page.getByTestId("ps-kicked").isVisible();
    const bodyText = await p1.page.locator("body").innerText();
    afk.check("断网重连仍被移出且无顶号提示", Boolean(stillK && !bodyText.includes("其他设备")));

    // 6. 换设备同名重进
    const p5 = await phone(browser);
    await p5.page.goto(`${BASE}/?game=ps&room=${code}`);
    await p5.page.getByTestId("ps-name").fill("房主甲");
    await p5.page.getByTestId("ps-claim").click();
    await new Promise((r) => setTimeout(r, 1000));
    afk.check("换设备同名认领被拒", Boolean((await p5.page.locator("body").innerText()).includes("人机在打")));

    // 7. 新房主直接接替玩家丙
    await p2.page.getByTestId("ps-seat-2").click();
    await p2.page.getByRole("button", { name: "让人机接替他" }).click();
    await p3.page.getByTestId("ps-kicked").waitFor({ timeout: 8000 });
    afk.check("新房主直接接替生效", Boolean(true));

    const partyOk = await runPartyAfkTest(browser, BASE, {
      game: "ps",
      players: 4,
      waitReady: '[data-testid="ps-table"]',
      startGame: async (pps) => {
        await pps[0].getByRole("button", { name: /开始/ }).first().click({ timeout: 6000 }).catch(() => {});
        await Promise.all(pps.map((p) => p.locator('[data-testid="ps-teams"] button').click({ timeout: 4000 }).catch(() => {})));
      },
      tapSeat: async (hp) => { await hp.getByTestId("ps-seat-1").click(); },
      takeoverBtn: 'button:has-text("让人机接替他")',
      kickedSelector: '[data-testid="ps-kicked"]',
      outPath: join(OUT, "06-kicked-party.png"),
      errors: allErrs,
    });
    afk.check("派对房被移出无大厅按钮且刷新断网仍被移出", partyOk);

    for (const p of [p1, p2, p3, p4, p5]) allErrs.push(...p.errs);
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
