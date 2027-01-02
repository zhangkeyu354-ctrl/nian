// 拍图标：先开 rig，再 node scripts/wandering-towers/icons.mjs
import { chromium } from "playwright"; import { writeFileSync } from "node:fs";
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/opt/pw-browsers/chromium", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage(); await p.goto("http://127.0.0.1:5199/icons.html"); await p.waitForFunction(() => document.title === "ready");
const put = async (name, ...a) => writeFileSync("apps/web/public/assets/wft/i-" + name + ".webp", Buffer.from((await p.evaluate(a => window.shot(...a), a)).split(",")[1], "base64"));
for (let i = 0; i < 10; i++) await put("t" + i, "t", i, -.25, .3); for (let i = 0; i < 6; i++) await put("w" + i, "w", i, -.3, .12, 200, 256); await put("keep", "keep", 0, -.3, .25); await put("stack", "stack", [4, 1, 2], -.2, .22); await b.close();
