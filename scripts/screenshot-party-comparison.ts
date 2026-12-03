import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const dir = resolve("docs/handoff/screenshots/party"); mkdirSync(dir, { recursive: true });
const temporary = resolve("output/playwright/party/compare"); mkdirSync(temporary, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["microphone"], deviceScaleFactor: 1 });
const urls = [["大厅", base + "/"], ["截码战", base + "/?game=dc"], ["派对房", base + "/?party=new"]] as const;
const shots: { name: string; data: string }[] = [];
try {
  for (const [name, url] of urls) {
    const page = await context.newPage(); await page.goto(url); await page.waitForTimeout(800);
    const file = resolve(temporary, name + "_390x844.png"); await page.screenshot({ path: file });
    shots.push({ name, data: readFileSync(file).toString("base64") }); await page.close();
  }
  const compare = await browser.newPage({ viewport: { width: 1170, height: 888 }, deviceScaleFactor: 1 });
  await compare.setContent(`<style>*{box-sizing:border-box}body{margin:0;background:#120f0d;color:#f5e8d6;font:16px system-ui;display:flex}.panel{width:390px}.label{height:44px;display:grid;place-items:center;background:#251e19;border-right:1px solid #5d4a38;font-weight:700}.panel img{display:block;width:390px;height:844px;object-fit:cover;object-position:top}</style>${shots.map(s => `<div class="panel"><div class="label">${s.name} · 390×844</div><img src="data:image/png;base64,${s.data}"></div>`).join("")}`);
  await compare.screenshot({ path: resolve(dir, "大厅_截码战_派对房_并排.png") });
  await compare.close();
} finally { await browser.close(); }
