// 忍者之夜：两部手机竖屏 + 人机，真实点击打完整局，并截图关键画面
import { chromium, type Page } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const root = mkdtempSync(join(tmpdir(), "nn-browsers-"));
const out = process.env.NN_OUT ?? "docs/night-ninja/screens";
mkdirSync(out, { recursive: true });
const finder = createServer();
await new Promise<void>((r) => finder.listen(0, "127.0.0.1", r));
const port = (finder.address() as any).port;
await new Promise<void>((r) => finder.close(() => r()));
const base = `http://127.0.0.1:${port}`;
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const env: Record<string, string> = { ...(process.env as any), PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1" };
for (const k of ["NN", "SK", "DU", "SS", "DBD", "RK", "DM", "MA", "CN", "RR", "XB", "DP", "KB", "ND", "TA", "BF"]) env[k + "_DATA_DIR"] = join(root, k.toLowerCase());
const child = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", "pipe", "pipe"] });
let logs = "";
child.stdout!.on("data", (d) => (logs += d));
child.stderr!.on("data", (d) => (logs += d));
for (let i = 0; i < 150; i++) {
  try { if ((await fetch(base)).ok) break; } catch {}
  await delay(200);
}
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [];
const phone = async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  ctx.setDefaultTimeout(4000);
  ctx.setDefaultNavigationTimeout(20_000);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && !m.text().includes("404") && errors.push(m.text()));
  return p;
};
const shot = new Set<string>();
const snap = async (p: Page, name: string) => {
  if (shot.has(name)) return;
  shot.add(name);
  await p.screenshot({ path: `${out}/${name}.png`, fullPage: /finished|round-end|entry|room/.test(name) });
};
let done = false;
try {
  const a = await phone(), b = await phone();
  await a.goto(base + "/?game=nn");
  await a.waitForSelector('[data-testid="nn-name"]');
  await delay(800);
  await snap(a, "nn-entry");
  await a.fill('[data-testid="nn-name"]', "影");
  await a.click('[data-testid="nn-create"]');
  const code = (await a.textContent('[data-testid="nn-room-code"]'))!.trim();
  await b.goto(base + "/?game=nn&room=" + code);
  await b.fill('[data-testid="nn-name"]', "月");
  await b.click('[data-testid="nn-claim"]');
  const bots = Number(process.env.NN_BOTS ?? 4);
  for (let i = 0; i < 6 - 2 && i < bots; i++) {}
  if (bots + 2 > 6) for (let i = 6; i < bots + 2; i++) { await a.click('button[aria-label="增加人数"]', { timeout: 10000 }); await delay(500); }
  for (let i = 0; i < bots; i++) { await a.click('[data-testid="nn-add-bot"]', { timeout: 10000 }); await delay(800); }
  await delay(400);
  await b.click('[data-testid="nn-ready"]');
  await delay(400);
  await a.click('[data-testid="nn-ready"]');
  await delay(300);
  await snap(a, "nn-room");
  await a.click('[data-testid="nn-start"]', { timeout: 10000 });
  const step = async (p: Page, tag: string) => {
    const act = p.locator('[data-testid="nn-action"]');
    const txt = (await act.textContent()) ?? "";
    if (await p.locator(".nn-podium").count()) { await snap(p, "nn-finished-" + tag); done = true; return true; }
    const ack = p.locator('[data-testid="nn-ack"]:not(:disabled)');
    if (await ack.count()) { await snap(p, "nn-round-end-" + tag); await ack.click(); return true; }
    if (await p.locator('[data-testid="nn-draft-go"]').count()) {
      await snap(p, "nn-draft-" + tag);
      await act.locator(".nn-cards .nn-card").first().click();
      await p.click('[data-testid="nn-draft-go"]');
      return true;
    }
    if (await p.locator('[data-testid="nn-play"]').count()) {
      await act.locator(".nn-cards .nn-card").first().click();
      await snap(p, "nn-decide-" + tag);
      await p.click('[data-testid="nn-play"]');
      return true;
    }
    const alert = act.locator(".nn-alert button:not(:disabled)");
    if (await alert.count()) { await snap(p, "nn-react-" + tag); await alert.first().click(); return true; }
    if (await p.locator('[data-testid="nn-confirm-target"]').count()) {
      const tg = p.locator(".nn-player.target");
      const need = txt.includes("两名") ? 2 : 1;
      for (let i = 0; i < need; i++) await tg.nth(i).click();
      await snap(p, "nn-target-" + tag);
      await p.click('[data-testid="nn-confirm-target"]');
      return true;
    }
    const tok = act.locator(".nn-tokpick");
    if (await tok.count()) {
      await tok.nth(0).locator("button").first().click();
      await tok.nth(1).locator("button").first().click();
    }
    const digCard = act.locator(".nn-cards button.nn-card");
    if (await digCard.count()) { await digCard.first().click(); return true; }
    const prim = act.locator(".nn-panel .nn-primary:not(:disabled)");
    if (await prim.count()) { await snap(p, "nn-choice-" + tag + "-" + (await prim.first().textContent())); await prim.first().click(); return true; }
    if (txt.includes("正在") || txt.includes("等待")) await snap(p, "nn-night-" + tag);
    return false;
  };
  const t0 = Date.now();
  while (!done && Date.now() - t0 < 900_000) {
    let moved = false;
    for (const [p, tag] of [[a, "a"], [b, "b"]] as const) {
      try { if (await step(p, tag)) moved = true; } catch (e) { /* 页面刷新中，下一轮再试 */ }
    }
    if (!moved) await delay(400);
  }
  if (!done) throw Error("15 分钟内没有打完");
  await a.getByRole("button", { name: "再来一局", exact: true }).click();
  for (const page of [a, b]) await page.getByTestId("nn-room-code").waitFor();
  const h = await (await fetch(base + "/api/health")).json();
  console.log("health nnRooms", h.nnRooms);
  if (errors.length) throw Error("页面错误：\n" + errors.join("\n"));
  console.log(`✅ 忍者之夜 2 手机 + ${process.env.NN_BOTS ?? 4} 人机 整局打完并返回房间，截图在`, out);
} catch (e) {
  console.error(logs.slice(-3000));
  throw e;
} finally {
  await browser.close();
  child.kill();
}
