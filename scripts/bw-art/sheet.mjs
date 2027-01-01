/** node scripts/bw-art/sheet.mjs 前缀 列数 输出.jpg：把出好的图排一张总览，自己看用 */
import { readdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { BG } from "./targets.mjs";
const [pre, cols, file] = process.argv.slice(2), dir = "apps/web/public/assets/bw/", list = readdirSync(dir).filter(f => f.startsWith(pre) && f.endsWith(".webp"));
const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), p = await b.newPage({ viewport: { width: 1500, height: 400 } });
await p.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px;background:#888">${list.map(f => `<div style="background:${BG[f.slice(7, -5)] ?? "#e6d3b0"}"><img style="width:100%;display:block" src="data:image/webp;base64,${readFileSync(dir + f).toString("base64")}"></div>`).join("")}`); await p.screenshot({ path: file, fullPage: true, type: "jpeg", quality: 88 }); await b.close();
