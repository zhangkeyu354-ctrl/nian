// 动物礼仪师浏览器验收：先 npm run build 再运行。两部 390×844 手机加电脑，只用界面点击：
//   普通房：两个人一起猜打完一局，再加电脑各选各的打完一局。派对房：选游戏、开局、打完、回派对房结算。满座：6 个人换八种屏幕量版式。
// 每换一种画面就检查：没有横向溢出，一屏放得下，按钮不出屏、够大，字不小于 12px，控制台零报错。
// PQ_ONLY=normal / party / crowd / keys 只跑一段；PQ_OUT、PQ_SEED、PQ_SIZE=360x640、PQ_ALL=1（每种画面都截图）可改。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const PORT = Number(process.env.PQ_PORT ?? 5100 + Math.floor(Math.random() * 400)), base = `http://127.0.0.1:${PORT}`, only = process.env.PQ_ONLY;
const [width, height] = (process.env.PQ_SIZE ?? "390x844").split("x").map(Number), out = process.env.PQ_OUT ?? "docs/petiquette/screens";
mkdirSync(out, { recursive: true });
let seed = Number(process.env.PQ_SEED ?? 7);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const data = mkdtempSync(join(tmpdir(), "pq-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1" };
for (const k of ["PQ", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] });
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [], layout = new Set<string>(), results: string[] = [], taken = new Set<string>();
const phone = async (who: string) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: true })).newPage();
  await p.addInitScript(`globalThis.__name = f => f`);
  p.setDefaultTimeout(8000); p.setDefaultNavigationTimeout(45000);
  p.on("pageerror", e => errors.push(`${who} 页面报错：${e.stack ?? e.message}`));
  p.on("console", m => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(`${who} 控制台：${m.text()}`); });
  p.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("pwa-lantern-192.png")) errors.push(`${who} HTTP ${r.status()}：${r.url()}`); });
  return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.waitForTimeout(150); await p.screenshot({ path: `${out}/${name}.png` }); };
async function check(p: Page, where: string) {
  const bad = await p.evaluate(() => {
    const out: string[] = [], root = document.querySelector<HTMLElement>(".pq-app"); if (!root) return out;
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横向溢出");
    if (root.getBoundingClientRect().bottom > innerHeight + 1) out.push("底边超出屏幕");
    const mask = !!document.querySelector(".pq-mask"), dock = document.querySelector<HTMLElement>(".pq-dock");
    if (dock) {
      const d = dock.getBoundingClientRect(); for (const el of dock.querySelectorAll<HTMLElement>(".pq-preview, .pq-nine, .pq-dial, .pq-do, .pq-rest > *, .pq-reveal[data-done] .pq-answer, .pq-reveal[data-done] .pq-plate, .pq-after .main")) { const r = el.getBoundingClientRect(); if (r.width && (r.bottom > d.bottom + 1 || r.top < d.top - 1 || r.left < d.left - 1 || r.right > d.right + 1)) out.push(`操作台放不下 ${el.className}（${Math.round(r.top - d.top)}…${Math.round(r.bottom - d.bottom)}）`); }
      const w = document.querySelector(".pq-wall")!; if (w.scrollHeight > w.clientHeight + 1) out.push("墙上放不下");
    }
    const pre = document.querySelector(".pq-preview")?.getBoundingClientRect(), nine = document.querySelector(".pq-nine")?.getBoundingClientRect(), dial = document.querySelector(".pq-dial")?.getBoundingClientRect();
    if (pre?.width && nine && dial && (pre.right > nine.left + 1 || pre.bottom > dial.top + 1 || nine.bottom > dial.top + 1)) out.push("选牌区叠在一起");
    const cards = [...document.querySelectorAll<HTMLElement>(".pq-gallery li")].map(x => x.getBoundingClientRect()); if (cards.some(r => r.left < -1 || r.right > innerWidth + 1)) out.push("墙上的牌出屏"); if (cards[0] && cards[0].width < 42) out.push(`墙上的牌只有 ${Math.round(cards[0].width)}px 宽`);
    for (const b of document.querySelectorAll<HTMLElement>(".pq-app button, .pq-app a")) {
      const r = b.getBoundingClientRect(); if (!r.width || mask && !b.closest(".pq-mask")) continue; if (!b.closest(".pq-chips") && (r.left < -1 || r.right > innerWidth + 1)) out.push(`按钮出屏：${b.textContent}`);
      if (!b.matches(".pq-answer, .pq-seats button") && b.scrollWidth > b.clientWidth + 2) out.push(`按钮字放不下：${b.textContent}`);
      if (!b.matches(".pq-tool") && r.height < 39 && !(r.width > 80 && r.height >= 33)) out.push(`按钮太矮 ${Math.round(r.height)}px：${b.getAttribute("aria-label") ?? b.textContent}`);
    }
    for (const el of document.querySelectorAll<HTMLElement>(".pq-app *")) if (!el.closest(".pq-card, .pq-plate b") && el.getBoundingClientRect().width && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12) { out.push(`字小于 12px：${el.className || el.tagName} ${el.textContent!.slice(0, 12)}`); break; }
    return [...new Set(out)];
  });
  for (const b of bad) layout.add(`${where}：${b}`);
}

/** 这一刻轮到他就真的点一遍：选肖像、选数字、交。 */
const nine = ["dog", "cat", "bird"].flatMap(a => ["red", "blue", "yellow"].map(h => `pq-${a}-${h}`));
async function step(p: Page) {
  if (await p.getByTestId("pq-submit").count()) {
    await p.getByTestId(nine[Math.floor(rnd() * 9)]).click(); const free = p.locator(".pq-dial button:not([data-used])"); await free.nth(Math.floor(rnd() * await free.count())).click();
    const go = p.getByTestId("pq-submit"); if (await go.isEnabled()) { await go.click({ timeout: 1500 }); return true; } return false;
  }
  const next = p.getByTestId("pq-next"); if (await next.count() && await next.isEnabled()) { await next.click({ timeout: 1500 }); return true; } return false;
}
const phase = (p: Page) => p.evaluate(() => `${document.querySelector(".pq-table")?.getAttribute("data-phase") ?? ""}${document.querySelector(".pq-rounds li[data-now]")?.textContent ?? ""}${document.querySelectorAll(".pq-rounds li[data-past]").length}${document.querySelector(".pq-say")?.textContent ?? ""}`);
async function drive(pages: [Page, string][], until: () => Promise<boolean>, tag: string, each?: () => Promise<void>) {
  let idle = Date.now(), heads = ""; const seen = new Set<string>();
  while (!await until()) {
    await each?.();
    for (const [p, who] of pages) {
      const at = await phase(p), key = who + at.replace(/[0-9]+/g, "#"); if (at && !seen.has(key)) { seen.add(key); await p.waitForTimeout(120); await check(p, `${tag}${who} ${at}`); if (process.env.PQ_ALL) await shot(p, `${tag}${who}-${String(seen.size).padStart(2, "0")}`); }
      try { await step(p); } catch (e) { if (process.env.PQ_DEBUG) console.log(who, String(e).slice(0, 200)); /* 画面正在变，下一圈再试 */ }
    }
    const now = (await Promise.all(pages.map(([p]) => phase(p)))).join(); if (now !== heads) { heads = now; idle = Date.now(); }
    await pages[0][0].waitForTimeout(60);
    if (Date.now() - idle > 40_000) { for (const [p, who] of pages) await p.screenshot({ path: `${out}/卡住-${who}.png` }); throw new Error(tag + "40 秒没有进展：" + now); }
  }
}
const bots = async (p: Page, upTo: number) => { for (let n = await p.locator(".pq-people li:not(.add)").count(); n < upTo; n++) { await p.getByTestId("pq-add-bot").click(); await p.locator(`.pq-people li:not(.add):nth-child(${n + 1})`).waitFor(); } };
const pick = async (p: Page, tile: string) => { await p.getByTestId("pq-submit").waitFor({ timeout: 15000 }); await p.getByTestId(tile).click(); for (const n of [3, 4, 2, 5, 1]) { const b = p.getByTestId("pq-num-" + n); if (!await b.getAttribute("data-used")) { await b.click(); return; } } };

async function normal() {
  const a = await phone("房主"), b = await phone("玩家");
  await a.goto(base + "/?game=pq"); await a.locator(".pq-entry").waitFor({ timeout: 20000 }); await a.waitForTimeout(900); await check(a, "入口"); await shot(a, "01-入口");
  await a.locator(".pq-form input").first().fill("房主小张"); await a.getByRole("button", { name: "开一桌" }).click(); await a.locator('.pq-people b:has-text("房主小张")').waitFor();
  assert(await a.getByTestId("pq-start").isDisabled(), "一个人不能开始");
  await b.goto(`${base}/?game=pq&room=${await a.getByTestId("pq-code").textContent()}`); await b.locator(".pq-sit input").fill("玩家小李"); await b.locator(".pq-sit .pq-btn").click(); await a.locator('.pq-people b:has-text("玩家小李")').waitFor();
  assert(await a.getByTestId("pq-mode-versus").isDisabled(), "两个人只能一起猜"); assert.equal(await b.getByTestId("pq-start").count(), 0);
  await a.waitForTimeout(900); await check(a, "准备"); await check(b, "玩家准备"); await shot(a, "02-普通房-两人准备"); await shot(b, "03-普通房-玩家准备");
  await a.getByTestId("pq-start").click(); for (const p of [a, b]) await p.locator(".pq-table").waitFor(); await a.waitForTimeout(700); await shot(a, "04-一起猜-发牌");
  let lead = a, other = b; await Promise.race([a, b].map(p => p.getByTestId("pq-submit").waitFor({ timeout: 15000 }))); if (await b.getByTestId("pq-submit").count()) [lead, other] = [b, a];
  await check(lead, "主答"); await check(other, "等主答"); await shot(lead, "05-一起猜-主答在选"); await shot(other, "06-一起猜-另一个人在等");
  await pick(lead, "pq-cat-blue"); await lead.getByTestId("pq-submit").click(); await other.getByTestId("pq-submit").waitFor(); await pick(other, "pq-cat-blue"); await other.waitForTimeout(500); await check(other, "猜"); await shot(other, "07-一起猜-另一个人在猜"); await shot(lead, "08-一起猜-主答不能说话");
  await other.reload(); await other.getByTestId("pq-submit").waitFor({ timeout: 15000 }); assert.equal(await other.locator(".pq-return").count(), 0, "刷新后应该还在自己座位");
  await pick(other, "pq-cat-blue"); await other.getByTestId("pq-submit").click(); await other.getByTestId("pq-next").waitFor({ timeout: 15000 }); await other.waitForTimeout(500); await check(other, "一起猜揭晓"); await shot(other, "09-一起猜-对上了"); assert(await other.locator(".pq-stamp[data-hit]").count(), "两个人选得一样，应该对上");
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".pq-final").count() > 0, "一起猜"); await a.waitForTimeout(700); await check(a, "一起猜结算"); await shot(a, "10-一起猜-结算");
  await a.getByTestId("pq-again").click(); await b.locator(".pq-lobby").waitFor(); await bots(a, 4); await a.getByTestId("pq-mode-versus").click(); await a.locator('[data-testid="pq-mode-versus"][aria-pressed="true"]').waitFor(); await a.waitForTimeout(300); await check(a, "四人准备"); await shot(a, "11-各选各的-准备");
  await a.getByTestId("pq-start").click(); await pick(a, "pq-dog-red"); await a.waitForTimeout(500); await shot(a, "12-各选各的-选牌"); await a.getByTestId("pq-submit").click(); await a.getByTestId("pq-undo").waitFor(); await a.waitForTimeout(700); await check(a, "挂好了"); await shot(a, "13-各选各的-挂好了"); await shot(b, "14-各选各的-另一个人");
  await a.getByTestId("pq-undo").click(); await a.getByTestId("pq-submit").waitFor(); await a.getByTestId("pq-submit").click(); await pick(b, "pq-dog-red"); await b.getByTestId("pq-submit").click();
  await a.getByTestId("pq-next").waitFor({ timeout: 15000 }); await a.waitForTimeout(600); await check(a, "各选各的揭晓"); await shot(a, "15-各选各的-揭晓"); await a.locator(".pq-chips button").first().click(); await b.locator(".pq-plate q").first().waitFor(); await b.waitForTimeout(300); await check(b, "说了理由"); await shot(b, "16-各选各的-另一个人看到理由");
  await a.getByRole("button", { name: "规则", exact: true }).click(); for (const [i, t] of ["各选各的", "一起猜"].entries()) { await a.locator(".pq-sheet").getByRole("tab", { name: t }).click(); await a.waitForTimeout(250); await check(a, "规则-" + t); await shot(a, `17-规则-${i + 1}`); } await a.locator(".pq-sheet > header button").click();
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".pq-final").count() > 0, "各选各的"); await b.locator(".pq-final").waitFor(); await a.waitForTimeout(900); await check(a, "结算"); await shot(a, "18-各选各的-房主结算"); await shot(b, "19-各选各的-玩家结算"); assert.equal(await b.getByTestId("pq-again").count(), 0);
  results.push("普通房：建房、两人一起猜打完整局、中途刷新回到座位、再来一局、四人各选各的打完整局、改牌、说理由、规则、结算"); await a.context().close(); await b.context().close();
}
const partyRoom = async (a: Page) => { await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20000 }); }, pickGame = async (a: Page) => { await a.locator('.party-games button[data-game="pq"]').click(); await a.waitForTimeout(300); await shot(a, "20-派对房-房主选游戏"); await a.locator(".party-detail .party-start-button").click(); };
async function party() {
  const a = await phone("房主"), b = await phone("玩家"); await partyRoom(a); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await pickGame(a);
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {});
  for (const p of [a, b]) await p.locator(".pq-lobby").waitFor({ timeout: 20000 }); await bots(a, 5); await a.waitForTimeout(400); await check(a, "派对房准备"); await shot(a, "21-派对房-房主准备"); await shot(b, "22-派对房-玩家准备");
  await a.getByTestId("pq-start").click(); await a.getByTestId("pq-submit").waitFor({ timeout: 15000 }); await shot(a, "23-派对房-房主选牌"); await shot(b, "24-派对房-玩家选牌");
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".party-result").count() > 0, "派对房");
  for (const p of [a, b]) await p.locator(".pq-final").waitFor({ timeout: 20000 }); await a.waitForTimeout(700); await check(a, "派对房结算"); await shot(a, "25-派对房-房主结算"); await shot(b, "26-派对房-玩家结算"); results.push("派对房：选游戏、开局、打完整局、回派对房结算"); await a.context().close(); await b.context().close();
}
async function crowd() {
  const sizes = [[360, 640], [390, 664], [390, 844], [667, 375], [844, 390], [768, 1024], [1366, 768], [1920, 1080]];
  for (const mode of ["versus", "coop"]) {
    const a = await phone("满座"), all = async (what: string) => { for (const [w, h] of sizes) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(450); await check(a, `${mode} ${what} ${w}×${h}`); await shot(a, `40-${mode}-${what}-${w}x${h}`); } await a.setViewportSize({ width, height }); };
    await partyRoom(a); await pickGame(a); await a.locator(".pq-lobby").waitFor({ timeout: 20000 }); await bots(a, 6); await a.getByTestId("pq-mode-" + mode).click(); await a.waitForTimeout(300); if (mode === "versus") await all("准备"); await a.getByTestId("pq-start").click();
    await pick(a, "pq-bird-yellow"); await all("选牌"); if (!await a.getByTestId("pq-submit").count()) await pick(a, "pq-bird-yellow"); await a.getByTestId("pq-submit").click();
    const until = Date.now() + 60_000; while (Date.now() < until && !await a.getByTestId("pq-next").count()) { await step(a).catch(() => {}); await a.waitForTimeout(100); } await a.waitForTimeout(500); await all("揭晓");
    if (mode === "versus") for (const [w, h] of [[360, 640], [844, 390]]) { await a.setViewportSize({ width: w, height: h }); await a.getByRole("button", { name: "规则", exact: true }).click(); await a.waitForTimeout(500); if (!await a.evaluate(() => { const b = document.querySelector(".pq-sheet > header button")!, r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 6)); })) layout.add(`${w}×${h}：弹层的关闭按钮被盖住`); await shot(a, `41-规则-${w}x${h}`); await a.keyboard.press("Escape"); await a.waitForTimeout(200); }
    await a.context().close();
  }
  results.push("满座：6 个人两种玩法，准备、选牌、揭晓，八种屏幕版式");
}
/** 电脑键盘：发牌的时候就先选好，发完选择还在，回车就挂上 */
async function keys() {
  const a = await phone("键盘"); await a.setViewportSize({ width: 1440, height: 900 }); await a.goto(base + "/?game=pq"); await a.locator(".pq-entry").waitFor({ timeout: 20000 }); await a.waitForTimeout(900); await check(a, "电脑入口"); await shot(a, "42-入口-1440x900");
  await a.locator(".pq-form input").first().fill("键盘"); await a.getByRole("button", { name: "开一桌" }).click(); await a.getByTestId("pq-code").waitFor(); await bots(a, 4); await a.getByTestId("pq-mode-versus").click(); await a.locator('[data-testid="pq-mode-versus"][aria-pressed="true"]').waitFor(); await a.getByTestId("pq-start").click();
  await a.getByTestId("pq-wait").waitFor(); assert(await a.getByTestId("pq-wait").isDisabled(), "发牌时不能交"); for (const k of ["ArrowRight", "ArrowRight", "ArrowDown", "1"]) await a.keyboard.press(k); await a.keyboard.press("Enter"); assert.equal(await a.getByTestId("pq-undo").count(), 0, "发牌时回车不能交");
  await a.getByTestId("pq-submit").waitFor({ timeout: 15000 }); assert.equal(await a.getByTestId("pq-cat-blue").getAttribute("aria-pressed"), "true", "发完牌选择应该还在");
  for (const n of "12345") { await a.keyboard.press(n); await a.waitForTimeout(80); if (await a.getByTestId("pq-submit").isEnabled()) break; } await a.keyboard.press("Enter"); await a.locator('[data-testid="pq-undo"], .pq-reveal').first().waitFor();
  results.push("电脑键盘：发牌时先选好，方向键、数字键、回车挂上"); await a.context().close();
}
process.on("SIGTERM", () => { server.kill("SIGKILL"); process.exit(1); });
let fail: unknown;
try { if (!only || only === "normal") await normal(); if (!only || only === "party") await party(); if (!only || only === "crowd") await crowd(); if (!only || only === "keys") await keys(); } catch (e) { fail = e; }
await browser.close(); server.kill("SIGKILL");
for (const r of results) console.log("✓", r);
for (const l of layout) console.log("版式：", l);
for (const e of new Set(errors)) console.log("报错：", e);
if (fail) { console.error(fail); console.error("服务器最后几行：", (readFileSync(join(data, "server.log"), "utf8").split("关闭此窗口即停止服务器。").pop())); }
rmSync(data, { recursive: true, force: true });
process.exit(fail || errors.length || layout.size ? 1 : 0);
