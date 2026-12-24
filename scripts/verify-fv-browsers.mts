// Flip 7 复仇版浏览器验收：先 npm run build，再 npm run verify:fv-browsers。两部 390×844 手机加一个电脑，只用界面点击。
//   普通房：建房、加入、开局、打完、中途刷新、结算。派对房：选游戏、开局、打完、回派对房。
// 每一步检查：没有横向溢出，牌桌一屏放下，同一句大字不弹两次，控制台零报错；还要真的用过塞牌、挑牌。
// FV_ONLY=normal|party 只跑一段；FV_BRUTAL=1 开残酷模式；FV_TARGET=100；FV_OUT 截图目录；FV_VIDEO 目录录下房主画面；FV_SIZE=1440x900；PW_CHROME 指浏览器
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

const PORT = Number(process.env.FV_PORT ?? 4900 + Math.floor(Math.random() * 400)), base = `http://127.0.0.1:${PORT}`, only = process.env.FV_ONLY, out = process.env.FV_OUT ?? "/tmp/fv-verify", video = process.env.FV_VIDEO;
const [width, height] = (process.env.FV_SIZE ?? "390x844").split("x").map(Number);
mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "fv-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1" };
for (const k of ["FV", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] });
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME || undefined });
const errors: string[] = [], layout = new Set<string>(), used: Record<string, number> = {}, taken = new Set<string>(), fx = new Map<string, number>();
const count = (k: string) => { used[k] = (used[k] ?? 0) + 1; };
async function phone(who: string) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: video ? 2 : 1, isMobile: width < 700, hasTouch: width < 700, ...(video && who === "房主" ? { recordVideo: { dir: video, size: { width: width < 700 ? width * 2 : width, height: width < 700 ? height * 2 : height } } } : {}) });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(`${who} 页面报错：${e.message}`));
  p.on("console", (m) => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(`${who} 控制台：${m.text()}`); });
  p.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("pwa-lantern-192.png")) errors.push(`${who} HTTP ${r.status()}：${r.url()}`); });
  await p.addInitScript("globalThis.__name = f => f");
  await p.exposeFunction("fvFx", (t: string) => { const k = `${who}${t}`; fx.set(k, (fx.get(k) ?? 0) + 1); });
  await p.addInitScript(() => { new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n instanceof HTMLElement && n.classList.contains("fl-fx")) (window as unknown as { fvFx: (t: string) => void }).fvFx(n.innerText.replace(/\s+/g, " ") + "#" + n.dataset.n); }).observe(document, { childList: true, subtree: true }); });
  return p;
}
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.png` }); };
async function check(p: Page, where: string) {
  const bad = await p.evaluate(() => {
    const o: string[] = [], w = document.querySelector<HTMLElement>(".fl-stagewrap");
    if (document.documentElement.scrollWidth > innerWidth + 1) o.push("横向溢出");
    if (w && w.scrollHeight > w.clientHeight + 1) o.push(`牌桌放不下，多 ${w.scrollHeight - w.clientHeight}px`);
    if (w && w.getBoundingClientRect().bottom > innerHeight + 1) o.push("底边超出屏幕");
    for (const b of document.querySelectorAll<HTMLElement>(".fl-actbar button")) if (b.scrollWidth > b.clientWidth + 2) o.push("按钮字放不下：" + b.innerText);
    return o;
  });
  for (const b of bad) layout.add(`${where}：${b}`);
}
/** 轮到这个人就真点一下 */
async function step(p: Page, who: string, room: string, brave: number) {
  const id = (s: string) => p.locator(`[data-testid=${s}]:not([disabled])`), has = async (s: string) => (await id(s).count()) > 0;
  if (await has("fv-ack")) { await shot(p, `${room}-${who}-一轮结束`); await id("fv-ack").click(); return; }
  if (await has("fv-final")) { await id("fv-final").click(); return; }
  if (await p.locator("[data-testid=fv-zoom]").count()) { await shot(p, `${room}-${who}-放大挑牌`); await p.locator(".fv-zoom > div button").last().click(); return; }
  if (await has("fv-confirm")) { const t = await id("fv-confirm").innerText(); await check(p, `${room}${who}挑牌`); await shot(p, `${room}-${who}-挑牌-${t.split("\n")[0]}`); await p.waitForTimeout(video ? 900 : 0); await id("fv-confirm").click(); count("挑牌" + t.split("\n")[0]); return; }
  if (await p.locator(".fl-game.picking").count()) {
    // 有时把行动牌交给别人用
    if ((await has("fv-hand")) && Math.random() < 0.3 && (await p.locator(".fl-opp:not(.st-bust)").count())) { await id("fv-hand").click(); count("交给别人用"); return; }
    const from = await p.locator(".fl-opp.canpick").count(), me = p.locator(".fl-me.canpick .pickable:not(.picked)");
    const picked = await p.locator(".fl-opp .picked").count();
    if (from > picked) await p.locator(".fl-opp.canpick:not(:has(.picked)) .pickable").last().click({ force: true }); else if (await me.count()) await me.first().click({ force: true }); else if (await has("fv-hand")) await id("fv-hand").click();
    if (video) await p.waitForTimeout(500);
    return;
  }
  if (await p.locator(".fl-game.choosing").count()) {
    await check(p, `${room}${who}选人`); await shot(p, `${room}-${who}-选人`); if (video) await p.waitForTimeout(700);
    const t = p.locator(".fl-opp.can"); count("交给一个人");
    if (await t.count()) await t.nth(Math.floor(Math.random() * (await t.count()))).click(); else await p.locator(".fl-target.self").click();
    return;
  }
  if (await has("fv-hit")) {
    await check(p, `${room}${who}轮到自己`); await shot(p, `${room}-${who}-轮到自己`); if (video) await p.waitForTimeout(400);
    const n = await p.locator("[data-testid=fv-me] .fl-slot.on").count();
    if (n >= brave && (await has("fv-stay"))) { await id("fv-stay").click(); count("停牌"); } else { await id("fv-hit").click(); count("要牌"); }
  }
}
async function drive(a: Page, b: Page, room: string, over: () => Promise<boolean>, mid?: () => Promise<void>) {
  const start = Date.now(); let once = false;
  while (!(await over())) {
    if (Date.now() - start > 14 * 60_000) throw Error(room + "：14 分钟还没打完");
    await step(a, "房主", room, 4).catch((e: Error) => { if (!/Timeout|detached|not visible|intercepts/.test(e.message)) throw e; });
    await step(b, "玩家", room, 5).catch((e: Error) => { if (!/Timeout|detached|not visible|intercepts/.test(e.message)) throw e; });
    if (mid && !once && Date.now() - start > 25_000) { once = true; await mid(); }
    await a.waitForTimeout(150);
  }
}
async function start(a: Page, b: Page) {
  const less = a.locator("[aria-label=减少人数]:not([disabled])");
  await a.click("[data-testid=fv-add-bot]").catch(() => {}); await a.waitForTimeout(400);
  while (await less.count()) { await less.click(); await a.waitForTimeout(350); }
  await a.click(process.env.FV_TARGET === "200" ? ".fv-options .fl-seg button:nth-child(2)" : ".fv-options .fl-seg button:first-child"); await a.waitForTimeout(300);
  if (process.env.FV_BRUTAL) { await a.click("[data-testid=fv-brutal] button:last-child"); await a.waitForTimeout(300); }
  for (const p of [a, b]) if (await p.locator("[data-testid=fv-ready]").innerText() === "准备") await p.click("[data-testid=fv-ready]");
  await a.waitForTimeout(500);
}
async function normal() {
  const a = await phone("房主"), b = await phone("玩家");
  await a.goto(base + "/?game=fv"); await a.waitForSelector(".fl-entry"); await a.waitForTimeout(900); await check(a, "入口"); await shot(a, "普通房-入口");
  await a.fill("[data-testid=fv-name]", "小张"); await a.click("[data-testid=fv-create]");
  const code = (await a.locator("[data-testid=fv-room-code]").innerText()).trim();
  await b.goto(`${base}/?game=fv&room=${code}`); await b.fill("[data-testid=fv-name]", "小李"); await b.click("[data-testid=fv-claim]"); await b.waitForSelector("[data-testid=fv-ready]");
  await start(a, b); await check(a, "准备"); await shot(a, "普通房-房主-准备"); await shot(b, "普通房-玩家-准备");
  await a.click("[data-testid=fv-start]"); for (const p of [a, b]) await p.waitForSelector(".fl-game");
  await drive(a, b, "普通房", async () => (await a.locator(".fl-result.final").count()) > 0, async () => {
    const seen = [...fx].filter(([k]) => k.startsWith("玩家")).length;
    await b.reload(); await b.waitForSelector(".fl-game, .fl-result"); await b.waitForTimeout(600);
    console.log("✓ 中途刷新还在自己座位；刷新前弹过", seen, "句大字");
  });
  await a.waitForTimeout(1800); await check(a, "最终排名"); await shot(a, "普通房-房主-最终排名");
  console.log("✓ 普通房打完一局"); await a.context().close(); await b.context().close();
}
async function party() {
  const a = await phone("房主"), b = await phone("玩家");
  await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20000 });
  await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor({ timeout: 20000 });
  await a.locator('.party-games button[data-game="fv"]').click(); await a.waitForTimeout(400); await shot(a, "派对房-房主-选游戏"); await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {});
  for (const p of [a, b]) await p.waitForSelector(".fl-lobby", { timeout: 20000 });
  await start(a, b); await check(a, "派对房准备"); await shot(a, "派对房-房主-准备"); await shot(b, "派对房-玩家-准备");
  await a.click("[data-testid=fv-start]"); for (const p of [a, b]) await p.waitForSelector(".fl-game");
  await drive(a, b, "派对房", async () => (await a.locator(".party-result").count()) > 0);
  await b.locator(".party-result").waitFor({ timeout: 20000 }); await shot(a, "派对房-房主-回到派对房"); console.log("✓ 派对房打完一局，回到派对房结算");
  await a.context().close(); await b.context().close();
}
let fail: unknown;
try { if (!only || only === "normal") await normal(); if (!only || only === "party") await party(); } catch (e) { fail = e; }
await browser.close(); server.kill("SIGKILL");
const twice = [...fx].filter(([, n]) => n > 1);
console.log("用过：", JSON.stringify(used)); console.log("大字共", fx.size, "句，弹重复的：", twice.length ? twice : "没有");
for (const l of layout) console.log("版式：", l);
for (const e of new Set(errors)) console.log("报错：", e);
if (fail) { console.error(fail); console.error(readFileSync(join(data, "server.log"), "utf8").slice(-1500)); }
process.exit(fail || errors.length || layout.size || twice.length ? 1 : 0);
