// 卡波整场试玩（不是正式验收）：先 npm run build；1 人 + 2 人机、短局 50 分 + 抢拍 + 专家模式，打到整场结算，截图存 /tmp/cbshots2/。
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
const PORT = 3382, base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), "cb-"));
mkdirSync("/tmp/cbshots2", { recursive: true });
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(PORT), DBD_DATA_DIR: join(data, "dbd"), CB_DATA_DIR: join(data, "cb") }, stdio: "ignore" });
for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const a = await ctx.newPage();
a.on("pageerror", (e) => errors.push("pageerror: " + e.message));
const shot = (n: string) => a.screenshot({ path: `/tmp/cbshots2/${n}.png` });
const vis = async (id: string) => { const l = a.getByTestId(id); return (await l.count()) > 0 && await l.isVisible() && await l.isEnabled(); };
try {
  await a.goto(base + "/?game=cb"); await a.waitForURL(/room=/);
  await a.getByTestId("cb-name").fill("小张"); await a.getByTestId("cb-claim").click();
  await a.getByTestId("cb-add-bot").click(); await a.getByTestId("cb-add-bot").click();
  await a.getByTestId("cb-target-50").click(); await a.getByTestId("cb-set-snap").click(); await a.getByTestId("cb-set-expert").click();
  await a.waitForTimeout(300); await shot("0-lobby-settings");
  await a.getByTestId("cb-start").click();
  let snapShot = false, swapShot = false;
  for (let step = 0; step < 4000; step++) { try {
    if (await a.getByTestId("cb-final").count()) break;
    if (!snapShot && await a.getByTestId("cb-snapbar").count()) { await shot("1-snapbar"); snapShot = true; }
    if (await a.getByTestId("cb-look").count() && await a.getByTestId("cb-look").isVisible()) { const c = a.locator(".cb-me .cb-card"); await c.nth(0).click(); await c.nth(1).click(); await a.getByTestId("cb-look").click({ timeout: 2000 }); continue; }
    if (await vis("cb-ready")) { await a.getByTestId("cb-ready").click(); continue; }
    if (await vis("cb-next")) { if (step < 400) await shot("3-round"); await a.getByTestId("cb-next").click(); continue; }
    if (await vis("cb-draw")) { await a.getByTestId("cb-draw").click(); await a.waitForTimeout(150); continue; }
    if (await vis("cb-discard")) { await a.getByTestId("cb-discard").click(); await a.waitForTimeout(150); continue; }
    if (await vis("cb-skip")) {
      const swap = a.getByTestId("cb-swap");
      if (!swapShot && await swap.count()) { await a.locator(".cb-me .cb-card").nth(0).click(); await a.locator(".cb-opp .cb-card").nth(0).click(); await shot("2-swap-select"); swapShot = true; await swap.click(); }
      else await a.getByTestId("cb-skip").click();
      continue;
    }
    await a.waitForTimeout(300);
  } catch { await a.waitForTimeout(300); } }
  await a.waitForTimeout(800);
  await shot("4-final");
  console.log("final", await a.getByTestId("cb-final").count(), "overflow", await a.evaluate(() => document.documentElement.scrollWidth > innerWidth));
} catch (e) { console.log("FAIL", e instanceof Error ? e.message.slice(0, 300) : e); await shot("fail"); }
console.log("errors", errors);
await browser.close(); server.kill();
