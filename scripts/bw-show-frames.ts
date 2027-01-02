// 演出连拍：先 npm run build。把每种亮身份的演出按时间拍成一条，给人看动作对不对。BW_SHOW=车,拳 只拍几种，BW_OUT 换目录。
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { SHOWS, room } from "./bw-fixtures.ts";
import { chrome, folder, serve } from "./bw-server.ts";
const out = process.env.BW_OUT ?? "docs/bw/looks/演出", only = process.env.BW_SHOW?.split(","), [w, h] = (process.env.BW_SIZE ?? "390x844").split("x").map(Number), dir = folder(); mkdirSync(out, { recursive: true });
const plan = Object.entries(SHOWS).filter(([k]) => !only || only.includes(k)).map(([k, make]) => [k, room(join(dir, "bw"), make())] as const), server = await serve(dir, { BW_QUIET_BOTS: "1" }), browser = await chromium.launch(chrome()), bad: string[] = [];
async function one([name, code]: (typeof plan)[number]) {
  const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage(); p.on("pageerror", e => bad.push(name + "：" + e.message)); await p.addInitScript(([k, v]) => localStorage.setItem(k, v), ["bw-seat-" + code, `seat-token-${code}-0`]);
  await p.goto(`${server.base}/?game=bw&room=${code}`); await p.locator(".bw-opening, .bw-act, .bw-exit, .bw-hush, .bw-rain").first().waitFor({ state: "attached", timeout: 20_000 }); await p.waitForLoadState("networkidle").catch(() => {});
  // 把所有动画停住，拨到指定的时刻再拍，每次都一样
  for (const t of [250, 600, 1000, 1500, 1950, 2200]) { await p.evaluate(t => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = t; } }, t); await p.screenshot({ path: `${out}/${name}-${String(t).padStart(4, "0")}.jpg`, type: "jpeg", quality: 84 }); }
  await p.context().close();
}
const jobs = [...plan]; await Promise.all(Array.from({ length: 4 }, async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await one(j).catch(e => { bad.push(j![0] + "：" + String(e).slice(0, 200)); }); })); await browser.close(); await server.stop(); console.log(bad.length ? bad.join("\n") : `${plan.length} 段都拍了`); process.exit(bad.length ? 1 : 0);
