// 渲染大厅封面：node scripts/modern-art/cover.mjs 输出目录（先把 NotoSansSC.ttf 放到 /tmp/work/fonts）
import { chromium } from "playwright"; import { resolve } from "node:path";
const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), out = process.argv[2] ?? ".", c = process.argv[3] ?? "25";
for (const [n, w, h, q] of [["moa-card", 720, 540, ""], ["moa-wide", 1120, 630, "w=1&"]]) { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }); await p.goto("file://" + resolve("scripts/modern-art/cover.html") + "?" + q + "c=" + c); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${n}.png` }); } await b.close();
