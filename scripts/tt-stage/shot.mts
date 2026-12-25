// 把一个目录里的 SVG 各拍成 PNG。用法：npx tsx scripts/tt-stage/shot.mts 目录 [缩放]
import { readdirSync, readFileSync } from "node:fs"; import { join } from "node:path"; import { chromium } from "playwright";
const dir = process.argv[2], b = await chromium.launch({ executablePath: process.env.PW_CHROME }), p = await b.newPage({ deviceScaleFactor: Number(process.argv[3] ?? 1) });
for (const f of readdirSync(dir).filter(x => x.endsWith(".svg"))) { const s = readFileSync(join(dir, f), "utf8"), [, w, h] = s.match(/width="(\d+)" height="(\d+)"/)!; await p.setViewportSize({ width: +w, height: +h }); await p.setContent(`<style>body{margin:0}svg{display:block}</style>${s}`); await p.screenshot({ path: join(dir, f.replace(".svg", ".png")), omitBackground: true }); }
await b.close();
