// 卡波各人数布局截图（不是正式验收）：先 npm run build；1 人 + 人机凑 2–5 人，以及两人 6 张，在 390×844 和 360×640 下截图存 /tmp/cbseats/。
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
const PORT = 3383, base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), "cb-"));
const OUT = process.env.CB_OUT ?? "/tmp/cbseats"; mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(PORT), DBD_DATA_DIR: join(data, "dbd"), CB_DATA_DIR: join(data, "cb") }, stdio: "ignore" });
for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const report: string[] = [];
async function run(n: number, six: boolean, size: { width: number; height: number }) {
  const tag = `${n}p${six ? "-six" : ""}-${size.width}x${size.height}`;
  const ctx = await browser.newContext({ viewport: size, isMobile: true, hasTouch: true });
  const a = await ctx.newPage();
  await a.goto(base + "/?game=cb"); await a.waitForURL(/room=/);
  await a.getByTestId("cb-name").fill("小张很长的名字"); await a.getByTestId("cb-claim").click();
  for (let i = 1; i < n; i++) await a.getByTestId("cb-add-bot").click();
  if (six) await a.getByTestId("cb-set-six").click();
  await a.waitForTimeout(300);
  await a.getByTestId("cb-start").click({ force: true });
  await a.getByTestId("cb-game").waitFor();
  const c = a.locator(".cb-me .cb-card");
  await c.nth(0).click(); await c.nth(1).click(); if (six) await c.nth(2).click();
  await a.getByTestId("cb-look").click();
  await a.waitForTimeout(400);
  await a.screenshot({ path: `${OUT}/${tag}-look.png` });
  await a.getByTestId("cb-ready").click();
  // 等轮到自己，摸一张
  for (let i = 0; i < 40; i++) { const d = a.getByTestId("cb-draw"); if (await d.count() && await d.isEnabled()) break; await a.waitForTimeout(500); }
  await a.getByTestId("cb-draw").click(); await a.waitForTimeout(600);
  await a.screenshot({ path: `${OUT}/${tag}-drawn.png` });
  const m = await a.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const dock = document.querySelector(".cb-dock")!.getBoundingClientRect();
    const mine = [...document.querySelectorAll(".cb-me .cb-card")].map((e) => e.getBoundingClientRect());
    const top = document.querySelector(".cb-top")!.getBoundingClientRect();
    return { overflowX: document.documentElement.scrollWidth > vw, pageH: document.documentElement.scrollHeight, vh, myBottom: Math.max(...mine.map((r) => r.bottom)), dockTop: dock.top, myW: Math.round(mine[0].width), topH: Math.round(top.height) };
  });
  report.push(tag + " " + JSON.stringify(m));
  await ctx.close();
}
for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  for (const n of [2, 3, 4, 5]) await run(n, false, size);
  await run(2, true, size);
}
console.log(report.join("\n"));
await browser.close(); server.kill();
