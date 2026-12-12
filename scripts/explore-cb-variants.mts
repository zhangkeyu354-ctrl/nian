// 卡波新房间开关试玩截图（不是正式验收）：先 build，再 npx tsx scripts/explore-cb-variants.mts；截图存 docs/cabo/screens/variants/。
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
const PORT = 3383, base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), "cbv-"));
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(PORT), DBD_DATA_DIR: join(data, "dbd"), CB_DATA_DIR: join(data, "cb") }, stdio: "ignore" });
for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
mkdirSync("docs/cabo/screens/variants", { recursive: true });
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [];
async function phone() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  p.on("response", (r) => { if (r.status() === 404) errors.push("404 " + r.url()); });
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  return p;
}
const shot = (p: Page, n: string, full = false) => p.screenshot({ path: `docs/cabo/screens/variants/${n}.png`, fullPage: full });
try {
  const a = await phone();
  await a.goto(base + "/?game=cb"); await a.waitForURL(/room=/);
  await a.getByTestId("cb-name").fill("小张"); await a.getByTestId("cb-claim").click(); await a.getByTestId("cb-lobby").waitFor();
  const b = await phone();
  await b.goto(a.url()); await b.getByTestId("cb-name").fill("小李"); await b.getByTestId("cb-claim").click(); await b.getByTestId("cb-lobby").waitFor();
  await shot(a, "1-settings-off", true);
  for (const id of ["cb-set-snap", "cb-set-snapOthers", "cb-set-lockCaller", "cb-penalty-20", "cb-rounds-4"]) { await a.getByTestId(id).click(); await a.waitForTimeout(200); }
  await b.waitForTimeout(400);
  await shot(a, "2-settings-on", true); await shot(b, "2-settings-guest", true);
  await a.getByTestId("cb-start").click();
  for (const p of [a, b]) { await p.getByTestId("cb-game").waitFor(); const c = p.locator(".cb-me .cb-card"); await c.nth(0).click(); await c.nth(1).click(); await p.getByTestId("cb-look").click(); }
  await a.waitForTimeout(300);
  for (const p of [a, b]) await p.getByTestId("cb-ready").click();
  await a.waitForTimeout(800);
  let actor = a, other = b;
  for (const p of [a, b]) { await p.locator(".cb-deck .cb-card").click({ force: true }); await p.waitForTimeout(500); if (await p.getByTestId("cb-discard").isVisible().catch(() => false)) { actor = p; other = p === a ? b : a; break; } }
  await actor.getByTestId("cb-discard").click();
  await other.waitForTimeout(400);
  await shot(other, "3-snap-open");
  await other.locator(".cb-opp .cb-card").first().click({ force: true });
  await other.waitForTimeout(200);
  await shot(other, "4-snap-aim");
  await other.locator(".cb-me .cb-card").first().click({ force: true });
  await other.waitForTimeout(700);
  await shot(other, "5-snap-result"); await shot(actor, "5-snap-victim");
  console.log("log:", (await other.locator(".cb-log").textContent().catch(() => ""))?.slice(0, 200));
  await other.getByTestId("cb-rules").click().catch(() => {});
  await other.waitForTimeout(300); await shot(other, "6-rules", true);
} finally {
  console.log(errors.length ? errors.join("\n") : "no errors");
  await browser.close(); server.kill();
}
