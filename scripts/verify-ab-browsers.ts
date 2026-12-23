// 出包魔法师浏览器验收：先 npm run build 再运行。两部 390×844 手机，只用界面点击，人不够用电脑补：
//   普通房：建房、加入、加电脑、开局、打到有人登顶，中途刷新，总结算，再来一局。
//   派对房：建派对房、选游戏、开局、打完、回派对房结算。
// 每一步检查：没有横向溢出，牌桌一屏放下，按钮在屏幕里，字不小于 12px，控制台零报错。
// AB_GAME=aw 换成续作（3–6 人）。AB_ONLY=normal / party 只跑一段；AB_N=2–5 总人数；AB_LAST=1 最后幸存；AB_SIZE=360x640、AB_OUT、AB_SEED、PW_CHROME 可改。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const PORT = Number(process.env.AB_PORT ?? 3400 + Math.floor(Math.random() * 500)), base = `http://127.0.0.1:${PORT}`, only = process.env.AB_ONLY, N = Number(process.env.AB_N ?? 4), G = process.env.AB_GAME ?? "ab";
const [width, height] = (process.env.AB_SIZE ?? "390x844").split("x").map(Number), out = process.env.AB_OUT ?? `/tmp/${G}-screens`; mkdirSync(out, { recursive: true });
let seed = Number(process.env.AB_SEED ?? 7); const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const data = mkdtempSync(join(tmpdir(), "ab-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1" };
for (const k of ["AB", "AW", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] });
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [], layout = new Set<string>(), results: string[] = [], taken = new Set<string>();
const phone = async (who: string) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: true })).newPage(); await p.addInitScript("globalThis.__name = f => f"); p.setDefaultTimeout(8000);
  p.on("pageerror", e => errors.push(`${who} 页面报错：${e.message}`)); p.on("console", m => { if (["error", "warning"].includes(m.type()) && !/status of 404|AudioContext/.test(m.text())) errors.push(`${who} 控制台：${m.text()}`); });
  p.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("pwa-lantern-192.png")) errors.push(`${who} HTTP ${r.status()}：${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string, wait = 350) => { if (taken.has(name)) return; taken.add(name); await p.waitForTimeout(wait); await p.screenshot({ path: `${out}/${name}.png` }); };
async function check(p: Page, where: string) {
  const bad = await p.evaluate(() => {
    const out: string[] = [], root = document.querySelector<HTMLElement>(".ab-app"); if (!root) return out; if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横向溢出"); if (root.getBoundingClientRect().bottom > innerHeight + 1) out.push("底边超出屏幕");
    const t = document.querySelector<HTMLElement>(".ab-table"); if (t && t.scrollHeight > t.clientHeight + 2) out.push(`牌桌放不下，多 ${t.scrollHeight - t.clientHeight}px`);
    for (const b of document.querySelectorAll<HTMLElement>(".ab-app button, .ab-app .ab-btn")) { const r = b.getBoundingClientRect(); if (!r.width || b.getAnimations({ subtree: true }).length) continue; if (r.left < -1 || r.right > innerWidth + 1) out.push(`按钮出屏：${b.textContent}`); if (b.scrollWidth > b.clientWidth + 2 || b.scrollHeight > b.clientHeight + 3) out.push(`按钮字放不下：${b.textContent}`); }
    for (const el of document.querySelectorAll<HTMLElement>(".ab-table > *, .ab-top")) if (el.scrollWidth > el.clientWidth + 3 && !el.matches(".ab-stage")) out.push(`内容比框宽：${el.className}`);
    for (const el of document.querySelectorAll<HTMLElement>(".ab-app *")) if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && el.getClientRects().length && parseFloat(getComputedStyle(el).fontSize) < 12) { out.push(`字小于 12px：${el.className || el.tagName} ${el.textContent!.slice(0, 12)}`); break; }
    return out;
  }); for (const b of bad) layout.add(`${where}：${b}`);
}
/** 续作：有人来挑战就应战或不打；轮到自己就猜一个还没露完的身份，或者找人决斗 */
async function stepWho(p: Page) {
  const tap = (id: string) => p.locator(`[data-testid="${id}"]:not([disabled])`).click({ timeout: 1500 });
  if (await p.getByTestId("aw-accept").count()) { const fight = rnd() < .6; await tap(fight ? "aw-accept" : "aw-refuse"); return "应战"; }
  const foes = p.locator(".aw-foe:not([data-down]) > button:not([disabled])"), n = await foes.count(); if (n && rnd() < .3 && !/你是谁/.test(await p.locator(".ab-status span").textContent() ?? "")) { await foes.nth(Math.floor(rnd() * n)).click({ timeout: 1500 }); await tap("aw-duel"); return "决斗"; }
  const list = p.locator(".aw-book button:not([data-dry])"), m = await list.count(), k = Math.floor(rnd() * Math.min(m, 4)); if (await list.nth(k).getAttribute("aria-pressed") !== "true") await list.nth(k).click({ timeout: 1500 }); await tap("aw-guess"); return "猜";
}
/** 能点什么就点什么：挑一个还没露完的法术，念中了有一半机会收手 */
async function step(p: Page) {
  if (await p.locator('[data-testid="ab-ready"]:not([disabled])').count()) { await p.waitForTimeout(700); await p.locator('[data-testid="ab-ready"]').click({ timeout: 1500 }); return "继续"; }
  if (!await p.locator(".ab-table[data-mine]").count()) return ""; if (G === "aw") return stepWho(p); const stop = p.locator('[data-testid="ab-stop"]:not([disabled])'); if (await stop.count() && rnd() < .45) { await stop.click({ timeout: 1500 }); return "收手"; }
  const list = p.locator(".ab-book button:not([data-off]):not([data-dry])"), n = await list.count(); if (!n) { if (await stop.count()) { await stop.click({ timeout: 1500 }); return "收手"; } return ""; }
  const k = n - 1 - Math.floor(rnd() * Math.min(n, 5)); if (rnd() < .3) { const from = await list.nth(k).boundingBox(), to = await p.locator(".ab-stage").boundingBox(); if (from && to) { await p.mouse.move(from.x + 30, from.y + 30); await p.mouse.down(); await p.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 }); await p.mouse.up(); return "拖着念"; } }
  if (await list.nth(k).getAttribute("aria-pressed") !== "true") await list.nth(k).click({ timeout: 1500 }); await p.locator('[data-testid="ab-cast"]:not([disabled])').click({ timeout: 1500 }); return "念";
}
async function drive(pages: [Page, string][], until: () => Promise<boolean>, tag: string, each?: () => Promise<void>) {
  let idle = Date.now(); const seen = new Set<string>();
  while (!await until()) {
    for (const [p, who] of pages) { const key = who + await p.evaluate(() => document.querySelector(".ab-status span")?.textContent ?? document.querySelector(".ab-result h2, .ab-final h2")?.textContent ?? ""); if (!seen.has(key)) { seen.add(key); await check(p, tag + key); } try { if (await step(p)) idle = Date.now(); } catch { /* 画面正在变，下一圈再试 */ } }
    await each?.(); await pages[0]![0].waitForTimeout(120);
    if (Date.now() - idle > 60_000) { for (const [p, who] of pages) await p.screenshot({ path: `${out}/卡住-${who}.png` }); throw new Error(tag + "60 秒没有进展"); }
  }
}
async function normal() {
  const a = await phone("房主"), b = await phone("玩家"); await a.goto(`${base}/?game=${G}`); await a.locator(".ab-entry").waitFor({ timeout: 20000 }); await check(a, "入口"); await shot(a, "01-入口");
  await a.locator(".ab-entry input").first().fill("小张"); await a.getByRole("button", { name: "开一桌" }).click(); await a.locator('.ab-people b:has-text("小张")').waitFor();
  await b.goto(`${base}/?game=${G}&room=${await a.getByTestId("ab-code").textContent()}`); await b.locator(".ab-sit input").fill("小李"); await b.locator(".ab-sit .ab-btn").click(); await a.locator('.ab-people b:has-text("小李")').waitFor();
  for (let i = 2; i < N; i++) { await a.getByTestId("ab-add-bot").click(); await a.locator(`.ab-people li:not(.add) >> nth=${i}`).waitFor(); } if (process.env.AB_LAST) await a.getByTestId("ab-opt-last").click();
  await a.waitForTimeout(400); await check(a, "准备"); await shot(a, "02-普通房-房主准备"); await shot(b, "03-普通房-玩家准备"); await a.getByTestId("ab-start").click(); await a.locator(".ab-table").waitFor(); await b.locator(".ab-table").waitFor();
  let reloaded = false, rounds = 0, mine = 0; await a.waitForTimeout(2600); await shot(a, "04-普通房-房主牌桌"); await shot(b, "05-普通房-玩家牌桌");
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".ab-final").count() > 0, "普通房", async () => {
    if (await a.locator(".ab-app[data-dim]").count() && mine++ < 14) await shot(a, `06-演出-${String(mine).padStart(2, "0")}`, 0);
    if (await a.locator(".ab-result").count()) { if (!taken.has("07-一轮结束-房主")) { await shot(a, "07-一轮结束-房主", 3200); await shot(b, "08-一轮结束-玩家"); rounds++; } }
    if (!reloaded && rounds && await b.locator(".ab-table[data-mine]").count()) { reloaded = true; await b.reload(); await b.locator(".ab-table, .ab-result").first().waitFor({ timeout: 15000 }); assert.equal(await b.locator(".ab-back").count(), 0, "刷新后应该还在自己座位"); }
  });
  await b.locator(".ab-final").waitFor({ timeout: 15000 }); await check(a, "总结算"); await shot(a, "09-总结算-房主", 900); await shot(b, "10-总结算-玩家"); await a.getByTestId("ab-again").click(); await b.locator(".ab-lobby").waitFor();
  results.push(`普通房 ${N} 人${process.env.AB_LAST ? "（最后幸存）" : ""}：打到登顶、${reloaded ? "中途刷新回到座位、" : ""}总结算和再来一局正常`); await a.context().close(); await b.context().close();
}
async function party() {
  const a = await phone("房主"), b = await phone("玩家"); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20000 }); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor();
  await a.locator(`.party-games button[data-game="${G}"]`).click(); await a.waitForTimeout(300); await shot(a, "20-派对房-房主选游戏"); await a.locator(".party-detail .party-start-button").click(); for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {});
  for (const p of [a, b]) await p.locator(".ab-lobby").waitFor({ timeout: 20000 }); await check(a, "派对房准备"); await shot(a, "21-派对房-房主准备"); await shot(b, "22-派对房-玩家准备"); if (G === "aw") { await a.getByTestId("ab-add-bot").click(); await a.locator(".ab-people li:not(.add) >> nth=2").waitFor(); } await a.getByTestId("ab-start").click(); for (const p of [a, b]) await p.locator(".ab-table").waitFor();
  await a.waitForTimeout(2600); await shot(a, "23-派对房-房主牌桌"); await shot(b, "24-派对房-玩家牌桌");
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".party-result").count() > 0, "派对房", async () => { if (await a.locator(".ab-final").count()) { await shot(a, "25-派对房-房主登顶"); await check(a, "派对房总结算"); } });
  await b.locator(".party-result").waitFor({ timeout: 20000 }); await shot(a, "26-派对房-房主结算"); await shot(b, "27-派对房-玩家结算"); results.push("派对房：选游戏、开局、打到登顶、回派对房结算"); await a.context().close(); await b.context().close();
}
process.on("SIGTERM", () => { server.kill("SIGKILL"); process.exit(1); });
let fail: unknown; try { if (!only || only === "normal") await normal(); if (!only || only === "party") await party(); } catch (e) { fail = e; }
await browser.close(); server.kill("SIGKILL"); for (const r of results) console.log("✓", r); for (const l of layout) console.log("版式：", l); for (const e of new Set(errors)) console.log("报错：", e);
if (fail) { console.error(fail); console.error("服务器最后几行：", readFileSync(join(data, "server.log"), "utf8").slice(-800)); }
process.exit(fail || errors.length || layout.size ? 1 : 0);
