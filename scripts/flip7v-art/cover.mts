// 出复仇版的大厅封面：npx tsx scripts/flip7v-art/cover.mts <输出目录>，得到 fv-card.png、fv-wide.png（两倍大小），再由 cover.py 压成 webp
import { createServer } from "vite";
import { chromium } from "playwright";
const out = process.argv[2] ?? "/tmp";
const srv = await createServer({ configFile: "apps/web/vite.config.ts", root: process.cwd(), publicDir: "apps/web/public", server: { port: 5199, host: "127.0.0.1" }, logLevel: "error" });
await srv.listen();
const b = await chromium.launch({ executablePath: process.env.PW_CHROME || undefined }), p = await b.newPage({ viewport: { width: 1200, height: 1300 }, deviceScaleFactor: 2 });
p.on("pageerror", (e) => console.log("报错", e.message));
await p.goto("http://127.0.0.1:5199/scripts/flip7v-art/cover/index.html"); await p.waitForSelector("#wide"); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1200);
for (const k of ["card", "wide"]) await p.locator("#" + k).screenshot({ path: `${out}/fv-${k}.png` });
await b.close(); await srv.close(); process.exit(0);
