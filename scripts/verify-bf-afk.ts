import { createChecker, runPartyAfkTest } from "./afk-assert.ts";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser } from "playwright";

const PORT = 3980 + Math.floor(Math.random() * 100);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = join("output", "bf-afk");
mkdirSync(OUT, { recursive: true });
const dataDir = mkdtempSync(join(tmpdir(), "bf-afk-e2e-"));
const partyDir = mkdtempSync(join(tmpdir(), "bf-afk-party-"));

const srv = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", BF_DATA_DIR: dataDir, PARTY_DATA_DIR: partyDir },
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

    await p1.page.goto(`${BASE}/?game=bf`);
    await p1.page.waitForURL(/room=[A-Z0-9]{4}/);
    const code = new URL(p1.page.url()).searchParams.get("room")!;

    for (const [idx, [p, nm]] of ([[p1, "房主甲"], [p2, "玩家乙"], [p3, "玩家丙"], [p4, "玩家丁"]] as const).entries()) {
      if (p !== p1) await p.page.goto(`${BASE}/?game=bf&room=${code}`);
      await p.page.locator("input").first().fill(nm);
      await p.page.getByRole("button", { name: /加入|入座/ }).first().click();
      await p.page.getByTestId("bf-hero-picker").waitFor({ timeout: 8000 });
      for (let k = 0; k < 10; k++) {
        const done = p.page.getByTestId("bf-scene-done");
        if (await done.isVisible().catch(() => false)) { await done.click(); break; }
        const sc = p.page.getByTestId("bf-scene-before");
        if (!(await sc.isVisible().catch(() => false))) break;
        await sc.click({ force: true, timeout: 1000 }).catch(() => {});
        await p.page.waitForTimeout(150);
      }
      const picker = p.page.getByTestId("bf-hero-picker");
      await picker.locator(".bf-picker").nth(0).locator("button:not([disabled])").first().click();
      await picker.locator(".bf-picker").nth(1).locator("button:not([disabled])").nth(idx % 4).click();
    }
    await p1.page.getByTestId("bf-start").click();
    await p1.page.locator(".bf-heroes").waitFor({ timeout: 10000 });
    await p2.page.locator(".bf-heroes").waitFor({ timeout: 10000 });

    // 2. 非房主点房主甲 -> 发起投票
    await p2.page.getByTestId("bf-seat-0").click();
    await p2.page.locator(".bf-afk-sheet").waitFor({ timeout: 5000 });
    await p2.page.screenshot({ path: join(OUT, "01-sheet-nonhost.png") });
    await p2.page.getByRole("button", { name: /发起投票/ }).click();

    // 3. 房主甲点「我还在！」取消
    await p1.page.locator(".bf-afk-vote").waitFor({ timeout: 5000 });
    await p1.page.screenshot({ path: join(OUT, "02-vote-target.png") });
    afk.check("被投者看到我还在", Boolean(await p1.page.getByRole("button", { name: "我还在！" }).isVisible()));
    await p1.page.getByRole("button", { name: "我还在！" }).click();
    await p1.page.locator(".bf-afk-vote").waitFor({ state: "detached", timeout: 5000 });
    afk.check("点我还在后投票取消", Boolean(true));

    // 4. 投票接替房主甲 -> 房主交给玩家乙
    await p2.page.getByTestId("bf-seat-0").click();
    await p2.page.getByRole("button", { name: /发起投票/ }).click();
    await p3.page.locator(".bf-afk-vote").waitFor({ timeout: 5000 });
    await p3.page.screenshot({ path: join(OUT, "03-vote-bar.png") });
    await p3.page.getByRole("button", { name: "同意" }).click();

    await p1.page.getByTestId("bf-kicked").waitFor({ timeout: 8000 });
    await p1.page.screenshot({ path: join(OUT, "04-kicked-normal.png") });
    const ktxt = await p1.page.getByTestId("bf-kicked").innerText();
    afk.check("被移出页显示正确", Boolean(ktxt.includes("你已被移出本局") && ktxt.includes("回到魔王试炼大厅")));
    afk.check("托管标签显示", Boolean(await p2.page.getByTestId("bf-seat-0").locator(".bf-auto").isVisible()));

    // 5. 刷新 + 断网重连
    await p1.page.reload();
    await p1.page.getByTestId("bf-kicked").waitFor({ timeout: 8000 });
    afk.check("刷新后仍显示被移出", Boolean(true));
    await p1.ctx.setOffline(true);
    await new Promise((r) => setTimeout(r, 600));
    await p1.ctx.setOffline(false);
    await new Promise((r) => setTimeout(r, 1500));
    const stillK = await p1.page.getByTestId("bf-kicked").isVisible();
    const bodyText = await p1.page.locator("body").innerText();
    afk.check("断网重连仍被移出且无顶号提示", Boolean(stillK && !bodyText.includes("其他设备")));

    // 6. 新房主直接接替玩家丙
    await p2.page.getByTestId("bf-seat-2").click();
    await p2.page.getByRole("button", { name: "让人机接替他" }).click();
    await p3.page.getByTestId("bf-kicked").waitFor({ timeout: 8000 });
    afk.check("新房主直接接替生效", Boolean(true));

    // 换设备同名重进
    const p5 = await phone(browser);
    await p5.page.goto(`${BASE}/?game=bf&room=${code}`);
    await p5.page.locator("input").first().fill("房主甲");
    await p5.page.getByRole("button", { name: /加入|入座/ }).first().click();
    await new Promise((r) => setTimeout(r, 1000));
    const bfReclaimMsg = (await p5.page.locator("body").innerText()).includes("人机在打");
    afk.check("换设备同名认领被拒", Boolean(bfReclaimMsg));
    await p5.ctx.close();

    const partyOk = await runPartyAfkTest(browser, BASE, {
      game: "bf",
      players: 2,
      waitReady: ".bf-heroes",
      startGame: async (pps) => {
        for (const [idx, p] of pps.entries()) {
          await p.getByTestId("bf-hero-picker").waitFor({ timeout: 8000 });
          for (let k = 0; k < 10; k++) {
            const done = p.getByTestId("bf-scene-done");
            if (await done.isVisible().catch(() => false)) { await done.click(); break; }
            const sc = p.getByTestId("bf-scene-before");
            if (!(await sc.isVisible().catch(() => false))) break;
            await sc.click({ force: true, timeout: 1000 }).catch(() => {});
            await p.waitForTimeout(150);
          }
          const picker = p.getByTestId("bf-hero-picker");
          await picker.locator(".bf-picker").nth(0).locator("button:not([disabled])").first().click();
          await picker.locator(".bf-picker").nth(1).locator("button:not([disabled])").nth(idx % 4).click();
        }
        await pps[0].getByTestId("bf-start").click();
      },
      tapSeat: async (hp) => { await hp.getByTestId("bf-seat-1").click(); },
      takeoverBtn: 'button:has-text("让人机接替他")',
      kickedSelector: '[data-testid="bf-kicked"]',
      outPath: join(OUT, "06-kicked-party.png"),
      errors: allErrs,
    });
    afk.check("派对房被移出无大厅按钮且刷新断网仍被移出", partyOk);

    for (const p of [p1, p2, p3, p4]) allErrs.push(...p.errs);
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
