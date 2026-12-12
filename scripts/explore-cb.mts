// 卡波试玩截图（不是正式验收）：先 npm run build，再 npx tsx scripts/explore-cb.mts；两部 390×844 手机走开局、摸牌、技能、喊 Cabo、结算，截图存 docs/cabo/screens/。
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
const PORT = 3381, base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), "cb-"));
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(PORT), DBD_DATA_DIR: join(data, "dbd"), CB_DATA_DIR: join(data, "cb") }, stdio: "ignore" });
for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
import { mkdirSync } from "node:fs";
mkdirSync("docs/cabo/screens", { recursive: true });
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [];
async function phone() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  return p;
}
const shot = (p: Page, n: string) => p.screenshot({ path: `docs/cabo/screens/${n}.png` });
const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
try {
  const a = await phone();
  await a.goto(base + "/?game=cb");
  await a.waitForURL(/room=/);
  await a.getByTestId("cb-name").fill("小张");
  await a.getByTestId("cb-claim").click();
  await a.getByTestId("cb-lobby").waitFor();
  const url = a.url();
  const b = await phone();
  await b.goto(url);
  await b.getByTestId("cb-name").fill("小李");
  await b.getByTestId("cb-claim").click();
  await b.getByTestId("cb-lobby").waitFor();
  await a.waitForTimeout(400);
  await shot(a, "1-lobby-host"); await shot(b, "1-lobby-guest");
  await a.getByTestId("cb-start").click();
  for (const p of [a, b]) {
    await p.getByTestId("cb-game").waitFor();
    const cards = p.locator(".cb-me .cb-card");
    await cards.nth(0).click(); await cards.nth(1).click();
  }
  await shot(a, "2-look-select");
  for (const p of [a, b]) await p.getByTestId("cb-look").click();
  await a.waitForTimeout(300);
  await shot(a, "3-look-shown");
  for (const p of [a, b]) await p.getByTestId("cb-ready").click();
  await a.waitForTimeout(500);
  {
    const turnP = (await a.getByTestId("cb-draw").isVisible()) ? a : b, other = turnP === a ? b : a;
    await shot(turnP, "3b-turn-start");
    await other.locator(".cb-me .cb-card").nth(0).click();
    await other.waitForTimeout(250);
    await shot(other, "3c-deny");
    await other.waitForTimeout(1500);
  }
  // 走几回合：轮到谁谁摸牌换第一张
  for (let k = 0; k < 6; k++) {
    for (const p of [a, b]) {
      const d = p.getByTestId("cb-draw");
      if (await d.isVisible() && await d.isEnabled()) {
        await d.click();
        await p.waitForTimeout(300);
        if (k === 0) await shot(p, "4-drawn");
        const pw = p.getByTestId("cb-discard");
        const txt = await pw.textContent();
        if (txt && txt.includes("并")) { await pw.click(); await p.waitForTimeout(300); await shot(p, "5-power-" + k);
          const skip = p.getByTestId("cb-skip"); if (await skip.isVisible()) await skip.click(); }
        else { await p.locator(".cb-me .cb-card").nth(k % 4).click(); await p.getByTestId("cb-replace").click(); }
        await p.waitForTimeout(400);
        const done = p.getByTestId("cb-done"); if (await done.isVisible()) await done.click();
      }
    }
  }
  await shot(a, "6-mid-host"); await shot(b, "6-mid-guest");
  // 喊 Cabo
  for (const p of [a, b]) { const c = p.getByTestId("cb-call"); if (await c.isVisible() && await c.isEnabled()) { await c.click(); break; } }
  await a.waitForTimeout(300);
  await shot(a, "7-called");
  for (const p of [a, b]) { const d = p.getByTestId("cb-draw"); if (await d.isVisible() && await d.isEnabled()) { await d.click(); await p.waitForTimeout(200); const ds = p.getByTestId("cb-discard"); await ds.click(); await p.waitForTimeout(200); const s = p.getByTestId("cb-skip"); if (await s.isVisible()) await s.click(); } }
  await a.waitForTimeout(500);
  await shot(a, "7b-reveal");
  await a.getByTestId("cb-round").waitFor({ timeout: 5000 });
  await a.waitForTimeout(800);
  await shot(a, "8-round"); await shot(b, "8-round-guest");
  console.log(JSON.stringify((await a.evaluate(() => JSON.parse((window as any).render_game_to_text()))).view.log.map((e: any) => [e.t, e.by, e.v ?? "", (e.idx ?? []).join(), (e.out ?? []).join()])));
  console.log("overflow", await overflow(a), await overflow(b));
} catch (e) { console.log("FAIL", e instanceof Error ? e.message : e); }
console.log("errors", errors);
await browser.close(); server.kill();
