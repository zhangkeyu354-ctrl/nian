// 刚进房间、网断几秒，页面要自己接着玩，不能停在空白页：npx tsx scripts/ct-stage/drop.ts 截图目录。CT_AT=进房后第几毫秒断（可写几个，用逗号隔开），CT_OFF=断多久。先 build
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
const out = process.argv[2] ?? "/tmp/ct/drop", PORT = 7100 + Math.floor(Math.random() * 800), base = `http://127.0.0.1:${PORT}`, data = mkdtempSync(join(tmpdir(), "ct-drop-")), OFF = Number(process.env.CT_OFF ?? 5000), at = (process.env.CT_AT ?? "300,1500,4000").split(",").map(Number); mkdirSync(out, { recursive: true });
const env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1" }; for (const k of ["CT", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" }); process.on("exit", () => server.kill("SIGKILL")); for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}) }); let bad = 0;
await Promise.all(at.map(async ms => {
  const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p = await cx.newPage(), errors: string[] = []; p.on("pageerror", e => errors.push(e.message)); await p.addInitScript("globalThis.__name = f => f; Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 }); try { localStorage.setItem('zl:nickname', '阿满'); } catch {}");
  await p.goto(base + "/?game=ct"); await p.getByRole("button", { name: "开一桌" }).click(); for (let i = 0; i < 2; i++) { await p.getByTestId("ct-add-bot").first().click(); await p.waitForTimeout(300); } await p.getByTestId("ct-ck").click(); await p.waitForTimeout(300);
  await p.getByTestId("ct-start").click(); await p.waitForTimeout(ms); await cx.setOffline(true); await p.waitForTimeout(OFF); await cx.setOffline(false);
  const ok = await p.locator(".ct-hand").waitFor({ timeout: 15_000 }).then(() => true, () => false); await p.waitForTimeout(6000); const live = await p.evaluate(() => ({ url: location.href.slice(0, 20), up: !document.querySelector(".ct-load"), bare: [...document.images].filter(i => i.complete && !i.naturalWidth).map(i => i.src.split("/").pop()) })).catch(() => null); await p.screenshot({ path: join(out, `断在${ms}.png`) }).catch(() => {});
  console.log(`进房 ${ms} 毫秒后断 ${OFF} 毫秒：`, ok && live ? "接上了" : "没回来", live?.bare.length ? "缺图 " + live.bare.join(" ") : "", errors.slice(0, 2).join(" | ")); if (!ok || !live) bad++; await cx.close();
}));
await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
