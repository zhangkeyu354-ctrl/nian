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
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, ...(process.env.NN_VIDEO ? { recordVideo: { dir: process.env.NN_VIDEO, size: { width: 390, height: 844 } } } : {}) });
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
  await p.screenshot({ path: `${out}/${name}.png`, fullPage: /entry|room/.test(name) });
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
  for (let i = 6; i > bots + 2; i--) { await a.click('button[aria-label="减少人数"]', { timeout: 10000 }); await delay(500); }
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
    if (await p.getByTestId("nn-final").count()) { await delay(900); await snap(p, "nn-finished-" + tag); done = true; return true; }
    if (await p.getByTestId("nn-peek").count()) { await delay(900); await snap(p, "nn-peek-" + tag); await p.getByTestId("nn-peek").click(); return true; }
    if (await p.locator('[data-testid="nn-round-result"].done').count()) {
      await snap(p, "nn-round-end-" + tag);
      const next = p.locator('[data-testid="nn-to-final"], [data-testid="nn-ack"]:not(:disabled)');
      if (await next.count()) { await next.click(); return true; }
      return false;
    }
    if (await p.getByTestId("nn-draft").count()) {
      await p.locator(".nn-offer .nn-card").first().click();
      await delay(300); await snap(p, "nn-draft-" + tag);
      await p.click('[data-testid="nn-draft-go"]');
      return true;
    }
    if (await p.getByTestId("nn-decide").count()) {
      const holds = p.locator(".nn-hold");
      await delay(400); await snap(p, "nn-decide-" + tag);
      if (tag === "a") { // 甲用手势：往上一甩亮牌
        const b = (await holds.first().boundingBox())!;
        await p.mouse.move(b.x + b.width / 2, b.y + 40); await p.mouse.down();
        await p.mouse.move(b.x + b.width / 2, b.y - 20, { steps: 4 }); await p.mouse.move(b.x + b.width / 2, b.y - 70, { steps: 4 }); await p.mouse.up();
      } else {
        if ((await holds.count()) > 1) await holds.first().locator(".nn-card").click();
        await p.click('[data-testid="nn-play"]');
      }
      await delay(300);
      return true;
    }
    if (await p.getByTestId("nn-react").count()) { await snap(p, "nn-react-" + tag); await p.locator(".nn-prompt.attacked button").first().click(); return true; }
    if (await p.getByTestId("nn-target").count()) {
      const can = p.locator(".nn-seat.can"), two = await p.getByText("选两名玩家").count();
      if (tag === "a" && !two) { // 甲用手势：把牌拖到座位上
        const c = (await p.locator(".nn-tcard.active").boundingBox())!, t = (await can.first().boundingBox())!;
        await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await p.mouse.down();
        await p.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 8 });
        await snap(p, "nn-target-" + tag); await p.mouse.up();
      } else {
        for (let i = 0; i < (two ? 2 : 1); i++) await can.nth(i).click();
        await snap(p, "nn-target-" + tag);
        await p.click('[data-testid="nn-confirm-target"]');
      }
      await delay(300);
      return true;
    }
    if (await p.locator(".nn-trade").count()) for (const i of [0, 1]) await p.locator(".nn-trade > div").nth(i).locator("button").first().click();
    const yes = p.locator('.nn-prompt [data-testid="nn-yes"]:not(:disabled)');
    if (await yes.count()) { await snap(p, "nn-choice-" + tag + "-" + (await yes.textContent())); await yes.click(); return true; }
    const dig = p.locator(".nn-prompt:not(.idle) .nn-offer .nn-card");
    if (await dig.count()) { await dig.first().click(); return true; }
    if (await p.locator(".nn-prompt.idle").count()) await snap(p, "nn-night-" + tag);
    return false;
  };
  const t0 = Date.now();
  while (!done && Date.now() - t0 < 900_000) {
    let moved = false;
    for (const [p, tag] of [[a, "a"], [b, "b"]] as const) {
      try { if (await step(p, tag)) moved = true; } catch (e) { /* 页面刷新中，下一轮再试 */ }
    }
    if (!moved) await delay(200);
  }
  if (!done) throw Error("15 分钟内没有打完");
  await a.waitForSelector('[data-testid="nn-final"]', { timeout: 20000 });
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
