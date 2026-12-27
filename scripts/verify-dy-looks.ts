// 小动物大眼萌看图：先 npm run build。每种局面在八种屏幕上拍一张并量版式。
// DY_SCENES=三人,成群 只拍几种，DY_SIZES=390x844 只拍几种屏幕，DY_OUT 换目录，PW_CHROME 换浏览器。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { LOOKS, room } from "./dy-fixtures.ts";
import { measure } from "./dy-measure.ts";
const PORT = Number(process.env.DY_PORT ?? 7100 + Math.floor(Math.random() * 800)), base = `http://127.0.0.1:${PORT}`, out = process.env.DY_OUT ?? "docs/collect/looks", data = mkdtempSync(join(tmpdir(), "dy-looks-")), rooms = join(data, "dy"); mkdirSync(out, { recursive: true }); mkdirSync(rooms);
const sizes = (process.env.DY_SIZES ?? "390x844,360x640,320x568,844x390,667x375,768x1024,1366x768,1920x1080").split(",").map(x => x.split("x").map(Number)), scenes = process.env.DY_SCENES?.split(",") ?? Object.keys(LOOKS), codes = new Map(scenes.map(k => [k, room(rooms, LOOKS[k](), k !== "等别人")]));
const env: Record<string, string> = { ...process.env as Record<string, string>, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", DY_DATA_DIR: rooms }; for (const k of ["DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), bad: string[] = [];
async function each(w: number, h: number) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 1000 ? 2 : 1, hasTouch: w < 1000, isMobile: w < 1000 }); await ctx.addInitScript("globalThis.__name = f => f");
  for (const [scene, code] of codes) {
    const p = await ctx.newPage(); await p.addInitScript(([k, v]) => localStorage.setItem(k, v), ["dy-seat-" + code, "seat-token-" + code + "0"]); p.on("pageerror", e => bad.push(`${scene} ${w}×${h} 报错 ${e.message}`)); p.on("console", m => { if (m.type() === "error" && !/404|TUNNEL/.test(m.text())) bad.push(`${scene} ${w}×${h} 控制台 ${m.text()}`); });
    await p.goto(base + "/?game=dy&room=" + code); await p.locator(".dy-table, .dy-finale").waitFor(); await p.waitForTimeout(scene.startsWith("赢") || scene.startsWith("输") ? 2600 : 1500);
    const go = async (tag = "") => { for (const x of await measure(p)) bad.push(`${scene}${tag} ${w}×${h}：${x}`); await p.screenshot({ path: `${out}/${scene}${tag}-${w}x${h}.jpg`, type: "jpeg", quality: 88 }); };
    await go(); const tap = async (q: string, tag: string) => { const b = p.locator(q).first(); if (!await b.count()) return; await b.click({ timeout: 4000 }); await p.waitForTimeout(450); await go(tag); };
    // 要点一张牌的本事：点一张能点的，再看牌堆亮起来
    if (["鳄鱼", "猴子", "孔雀", "螳螂"].includes(scene)) await tap(".dy-foes .dy-slot[data-can], .dy-mine .dy-slot[data-can]", "-选中"); if (scene === "鹦鹉") await tap("[data-testid=dy-bet-3]", "-选中"); if (scene === "赢了") await tap(".dy-finale footer .dy-btn:not(.main)", "-先问");
    if (scene === "螃蟹") { await tap(".dy-mine .dy-slot[data-can]", "-选中"); const c = p.locator(".dy-mine .dy-slot[data-can]").nth(3); await c.click(); await p.waitForTimeout(400); await go("-预览"); } if (scene === "收下就凑成") await tap("[data-testid=dy-deck-0]", "-先问"); if (scene === "刚开局") for (const [i, t] of ["规则", "说话", "记录"].entries()) { await p.getByRole("button", { name: t, exact: true }).first().click(); await p.waitForTimeout(350); await go("-" + t); await p.keyboard.press("Escape"); await p.waitForTimeout(100 + i); }
    await p.close();
  } await ctx.close();
}
for (let i = 0; i < sizes.length; i += 3) await Promise.all(sizes.slice(i, i + 3).map(([w, h]) => each(w, h))); await browser.close(); server.kill();
console.log([...new Set(bad)].join("\n") || "没有问题"); process.exit(bad.length ? 1 : 0);
