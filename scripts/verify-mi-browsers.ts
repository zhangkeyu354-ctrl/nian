// 美味水果串浏览器验收：先 npm run build 再运行。两部 390×844 手机，只用界面点击：
//   普通房：建房、加入、开局、打完、中途刷新、看对手、结算、再来一局。派对房：选游戏、开局、打完、回派对房结算。单人：和亚瑟打完一局。
//   满座：派对房 1 人加 4 个电脑，开着「规则速览」，换着小屏和横屏量版式。
// 每换一种画面就检查：没有横向溢出，牌桌一屏放下，骰子在盘里，字不小于 12px，控制台零报错。
// MI_ONLY=normal / party / solo / crowd / dice 只跑一段；MI_OUT、MI_SEED、MI_SIZE=360x640、MI_LEVEL=0/1/2 可改；MI_ALL=1 每种画面都截图。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const PORT = Number(process.env.MI_PORT ?? 4400 + Math.floor(Math.random() * 500)), base = `http://127.0.0.1:${PORT}`, only = process.env.MI_ONLY;
const [width, height] = (process.env.MI_SIZE ?? "390x844").split("x").map(Number), out = process.env.MI_OUT ?? "docs/miams/screens";
mkdirSync(out, { recursive: true });
let seed = Number(process.env.MI_SEED ?? 7);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const data = mkdtempSync(join(tmpdir(), "mi-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1" };
for (const k of ["MI", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] });
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [], layout = new Set<string>(), results: string[] = [], taken = new Set<string>();
const phone = async (who: string) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: true })).newPage();
  await p.addInitScript("globalThis.__name = f => f"); // tsx 给页面里的函数加的壳
  p.setDefaultTimeout(8000);
  p.on("pageerror", e => errors.push(`${who} 页面报错：${e.message}`));
  p.on("console", m => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(`${who} 控制台：${m.text()}`); });
  p.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("pwa-lantern-192.png")) errors.push(`${who} HTTP ${r.status()}：${r.url()}`); });
  return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.waitForTimeout(350); await p.screenshot({ path: `${out}/${name}.png` }); };
async function check(p: Page, where: string) {
  // 等滑入、弹起的动画停下来再量
  await p.evaluate(() => Promise.race([Promise.allSettled(document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished)), new Promise(r => setTimeout(r, 900))]).then(() => 0));
  const bad = await p.evaluate(() => {
    const out: string[] = [], root = document.querySelector<HTMLElement>(".mi-app"); if (!root) return out;
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横向溢出");
    if (root.getBoundingClientRect().bottom > innerHeight + 1) out.push("底边超出屏幕");
    const play = document.querySelector<HTMLElement>(".mi-play"), side = document.querySelector<HTMLElement>(".mi-side");
    if (play && play.scrollHeight > play.clientHeight + 2) out.push(`牌桌放不下，多 ${play.scrollHeight - play.clientHeight}px`);
    if (side && side.scrollHeight > side.clientHeight + 2) out.push(`记分纸那栏放不下，多 ${side.scrollHeight - side.clientHeight}px`);
    const guests = document.querySelector(".mi-guests")?.getBoundingClientRect(); if (guests && guests.height < (root.clientHeight < 505 ? 36 : 52)) out.push(`仓鼠只剩 ${Math.round(guests.height)}px 高`);
    const tray = document.querySelector(".mi-tray")?.getBoundingClientRect(); if (tray) for (const d of document.querySelectorAll<HTMLElement>(".mi-tray .mi-die")) { const r = d.getBoundingClientRect(); /* 弹出来的途中会缩小，按排版的宽度算 */ if (d.offsetWidth < 30 || r.left < tray.left || r.right > tray.right || r.top < tray.top - 8 || r.bottom > tray.bottom + 4) { out.push(`骰子出盘或太小：${d.offsetWidth}px，共 ${document.querySelectorAll(".mi-tray .mi-die").length} 颗，上 ${Math.round(r.top - tray.top)} 下 ${Math.round(tray.bottom - r.bottom)}`); break; } }
    for (const b of document.querySelectorAll<HTMLElement>(".mi-app button")) {
      const r = b.getBoundingClientRect(); if (!r.width || b.closest(".mi-hand")) continue;
      if (r.left < -1 || r.right > innerWidth + 1) out.push(`按钮出屏：${b.textContent}`);
      if (b.scrollWidth > b.clientWidth + 2 && !b.matches(".mi-die, .mi-guest, .mi-slot")) out.push(`按钮字放不下：${b.textContent}`);
    }
    for (const c of document.querySelectorAll<HTMLElement>(".mi-market .mi-card")) if ([...c.children].filter(x => getComputedStyle(x).visibility !== "hidden").some(x => x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 2)) { out.push(`能力牌放不下：${c.textContent}`); }
    const plate = document.querySelector(".mi-plate")?.getBoundingClientRect(); if (plate) for (const e of document.querySelectorAll(".mi-slot:not([data-on]) > em")) if (e.getBoundingClientRect().bottom > plate.top) { out.push("能力牌的价钱被名牌盖住"); break; }
    const dock = document.querySelector<HTMLElement>(".mi-dock"); if (dock && (dock.scrollHeight > dock.clientHeight + 1 || dock.getBoundingClientRect().bottom > innerHeight + 1)) out.push("操作台放不下");
    for (const c of document.querySelectorAll(".mi-side .mi-cell:not([data-m]):has(> i)")) { const box = c.getBoundingClientRect(), n = c.querySelector("b")!.getBoundingClientRect(), i = c.querySelector("i")!.getBoundingClientRect(); if (n.left < box.left - 1 || i.right > box.right + 2) { out.push(`记分格挤出去了：${c.textContent}`); break; } }
    for (const el of document.querySelectorAll<HTMLElement>(".mi-app *")) if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12) { out.push(`字小于 12px：${el.className || el.tagName} ${el.textContent!.slice(0, 12)}`); break; }
    return out;
  });
  for (const b of bad) layout.add(`${where}：${b}`);
}

/** 这一刻界面上能点的，按优先顺序挑一个，真点下去。返回点了什么。 */
async function step(p: Page): Promise<string> {
  const did = await p.evaluate(dice => {
    let k = 0; const rnd = () => dice[k++ % dice.length], q = (s: string) => [...document.querySelectorAll<HTMLButtonElement>(s)].filter(b => !b.disabled);
    document.querySelector("[data-auto]")?.removeAttribute("data-auto");
    const one = (s: string, name = s) => { const l = q(s); if (!l.length) return ""; l[Math.floor(rnd() * l.length)].dataset.auto = ""; return name; };
    if (document.querySelector(".mi-mask")) return "弹层" + (one(".mi-line .mi-btn", "捡牌") || one(".mi-sheet header .mi-btn", "关闭"));
    for (const id of ["mi-cross", "mi-use", "mi-buy", "mi-score", "mi-reroll", "mi-nothing"]) { const r = one(`[data-testid="${id}"]`, id); if (r) return r; }
    if (document.querySelector(".mi-dock.look")) return one(".mi-dock .mi-btn", "收起");
    if (q(".mi-row[data-open]").length) return one(".mi-row[data-open]", "选划叉的行");
    if (!document.querySelector(".mi-play[data-mine]")) return "";
    if (rnd() < .7 && q(".mi-hand [data-ready]").length) return one(".mi-hand [data-ready]", "看粉牌");
    if (q('[data-testid="mi-roll"]').length) return (rnd() < .4 ? one('[data-testid="mi-red"][aria-checked="false"]', "带红骰") : "") || one('[data-testid="mi-roll"]', "掷骰");
    const catches = one('[data-testid^="mi-catch-"]', "安慰奖"); if (catches) return catches;
    if (document.querySelector('.mi-play[data-phase="roll"]')) {
      const best = document.querySelector<HTMLElement>("[data-best]"), hearts = Number(best?.textContent?.match(/\d+$/)?.[0] ?? 0);
      if (best && (hearts > 6 || rnd() < .55)) return one("[data-best]", "选最好的一行");
      return one('.mi-die:not([data-on]):not(:disabled)', "选骰子") || one("[data-best]", "选行") || one('[data-testid="mi-all"]', "全部重掷");
    }
    if (q('[data-testid="mi-done"]').length) return (rnd() < .75 ? one(".mi-slot:has(em:not([data-dear]))", "看牌") : "") || one('[data-testid="mi-done"]', "不买");
    return "";
  }, Array.from({ length: 12 }, rnd));
  if (!did) return "";
  await p.locator("[data-auto]").click({ timeout: 1500 }); return did;
}
const title = (p: Page) => p.evaluate(() => document.querySelector(".mi-dock h2, .mi-dock.look strong")?.textContent ?? "");
async function drive(pages: [Page, string][], until: () => Promise<boolean>, tag: string, each?: () => Promise<void>) {
  let idle = Date.now(), n = 0, last = "", heads = ""; const seen = new Set<string>();
  while (!await until()) {
    let acted = false;
    for (const [p, who] of pages) {
      const head = await title(p), key = head.replace(/\d+/g, "#");
      if (head && !seen.has(who + key)) { seen.add(who + key); await check(p, `${tag}${who} ${head}`); if (process.env.MI_ALL) await shot(p, `${tag}${who}-${String(++n).padStart(2, "0")}-${key.replace(/[^\p{L}#]/gu, "").slice(0, 16)}`); }
      try { const did = await step(p); if (did) { if (who + head + did !== last) { last = who + head + did; acted = true; } if (process.env.MI_DEBUG) console.log(Math.round(performance.now()), who, head, "→", did); } } catch (e) { if (process.env.MI_DEBUG) console.log(who, String(e).slice(0, 160)); /* 画面正在变，下一圈再试 */ }
    }
    // 电脑多时好几回合都不用自己动手，操作台上的话在变就算有进展
    const now = (await Promise.all(pages.map(([p]) => title(p)))).join(); if (now !== heads) { heads = now; idle = Date.now(); }
    if (acted) idle = Date.now(); else await pages[0][0].waitForTimeout(80);
    if (Date.now() - idle > 40_000) { for (const [p, who] of pages) await p.screenshot({ path: `${out}/卡住-${who}.png` }); throw new Error(tag + "40 秒没有进展"); }
    await each?.();
  }
}
const rolled = async (p: Page) => await p.locator('.mi-play[data-mine][data-phase="roll"] [data-best]').count() > 0;

async function normal() {
  const a = await phone("房主"), b = await phone("玩家");
  await a.goto(base + "/?game=mi"); await a.locator(".mi-entry").waitFor({ timeout: 20000 }); await check(a, "入口"); await shot(a, "01-入口");
  await a.locator(".mi-entry input").first().fill("房主小张"); await a.getByRole("button", { name: "开一桌" }).click(); await a.locator('.mi-people b:has-text("房主小张")').waitFor();
  await check(a, "单人准备"); await shot(a, "01b-普通房-一个人");
  await b.goto(`${base}/?game=mi&room=${await a.getByTestId("mi-code").textContent()}`); await b.locator(".mi-sit input").fill("玩家小李"); await b.locator(".mi-sit .mi-btn").click(); await a.locator('.mi-people b:has-text("玩家小李")').waitFor();
  await a.waitForTimeout(400); await check(a, "准备"); await shot(a, "02-普通房-房主准备"); await shot(b, "03-普通房-玩家准备");
  await a.getByTestId("mi-start").click(); for (const p of [a, b]) await p.locator(".mi-play").waitFor();
  let table = false, reloaded = false, rows = false;
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".mi-final").count() > 0, "普通房", async () => {
    if (!table) for (const p of [a, b]) if (!table && await rolled(p)) { table = true; await p.waitForTimeout(900); await shot(a, "04-普通房-房主牌桌"); await shot(b, "05-普通房-玩家牌桌"); }
    if (!rows) for (const [p, who] of [[a, "房主"], [b, "玩家"]] as const) if (!rows && await p.locator(".mi-row[data-on]").count()) { rows = true; await shot(p, `06-普通房-${who}选好一串`); }
    if (!reloaded && /第 3 轮/.test(await b.locator("h1").textContent() ?? "")) { reloaded = true; await b.reload(); await b.locator(".mi-play").waitFor({ timeout: 15000 }); assert.equal(await b.locator(".mi-return").count(), 0, "刷新后应该还在自己座位"); await shot(b, "07-普通房-玩家刷新后"); await b.locator(".mi-guest").nth(1).click(); await check(b, "看对手记分纸"); await shot(b, "08-普通房-玩家看对手"); await a.getByRole("button", { name: "规则" }).click(); await check(a, "规则页"); await shot(a, "09-普通房-房主看规则"); }
  });
  assert(reloaded); await b.locator(".mi-final").waitFor(); await a.waitForTimeout(3600); await check(a, "结算"); await shot(a, "11-普通房-房主结算"); await shot(b, "12-普通房-玩家结算");
  await a.getByTestId("mi-again").click(); await b.locator(".mi-lobby").waitFor(); results.push("普通房：建房、加入、打完整局、中途刷新回到座位、结算、再来一局"); await a.context().close(); await b.context().close();
}
async function party() {
  const a = await phone("房主"), b = await phone("玩家");
  await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20000 }); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor();
  await a.locator('.party-games button[data-game="mi"]').click(); await a.waitForTimeout(300); await shot(a, "20-派对房-房主选游戏"); await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {});
  for (const p of [a, b]) await p.locator(".mi-lobby").waitFor({ timeout: 20000 }); await check(a, "派对房准备"); await shot(a, "21-派对房-房主准备"); await shot(b, "22-派对房-玩家准备");
  await a.getByTestId("mi-start").click(); for (const p of [a, b]) await p.locator(".mi-play").waitFor(); let table = false;
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".party-result").count() > 0, "派对房", async () => { if (!table) for (const p of [a, b]) if (!table && await rolled(p)) { table = true; await p.waitForTimeout(900); await shot(a, "23-派对房-房主牌桌"); await shot(b, "24-派对房-玩家牌桌"); } });
  await b.locator(".party-result").waitFor({ timeout: 20000 }); await shot(a, "25-派对房-房主结算"); await shot(b, "26-派对房-玩家结算"); results.push("派对房：选游戏、开局、打完整局、回派对房结算"); await a.context().close(); await b.context().close();
}
async function solo() {
  const a = await phone("单人"); await a.goto(base + "/?game=mi"); await a.locator(".mi-entry input").first().fill("一个人"); await a.getByRole("button", { name: "开一桌" }).click(); await a.locator(".mi-alone").waitFor({ timeout: 20000 });
  await a.getByTestId("mi-level-" + (process.env.MI_LEVEL ?? 1)).click(); await a.waitForTimeout(400); await shot(a, "30-单人-准备"); await a.getByTestId("mi-start").click(); await a.locator(".mi-play").waitFor(); await a.locator('.mi-banner[data-kind="arthur"]').waitFor({ timeout: 9000 }); await shot(a, "31-单人-亚瑟掷骰");
  await drive([[a, "单人"]], async () => await a.locator(".mi-final").count() > 0, "单人"); await a.waitForTimeout(3600); await check(a, "单人结算"); await shot(a, "32-单人-结算"); await a.getByTestId("mi-again").click(); await a.locator(".mi-alone").waitFor(); results.push("单人：选难度、亚瑟先走、打完整局、结算、再来一局"); await a.context().close();
}
async function crowd() {
  const a = await phone("满座"); await a.setViewportSize({ width: 360, height: 640 }); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20000 });
  await a.locator('.party-games button[data-game="mi"]').click(); await a.waitForTimeout(300); await a.locator(".party-detail .party-start-button").click(); await a.locator(".mi-lobby").waitFor({ timeout: 20000 });
  for (let n = 2; n <= 5; n++) { await a.getByTestId("mi-add-bot").click(); await a.locator(`.mi-people li:not(.add):nth-child(${n})`).waitFor(); }
  await a.getByTestId("mi-start").click(); await a.locator(".mi-play").waitFor(); await a.locator(".party-brief-bar").waitFor(); await a.waitForTimeout(1200);
  for (const [w, h] of [[360, 640], [360, 600], [390, 664], [390, 844], [667, 375], [740, 360], [844, 390]]) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(200); await check(a, `满座 ${w}×${h}`); await shot(a, `40-满座-${w}x${h}`); }
  await a.setViewportSize({ width: 360, height: 640 });
  // 手里有牌、轮到自己时横过来，是最挤的时候
  await drive([[a, "满座"]], async () => await a.locator(".mi-hand button").count() > 0 && await a.getByTestId("mi-roll").count() > 0, "满座");
  await a.getByTestId("mi-roll").click(); await a.locator('.mi-play[data-phase="roll"] .mi-dock .mi-btns .mi-btn').first().waitFor(); await a.waitForTimeout(1500);
  for (const [w, h] of [[740, 360], [667, 375], [844, 390], [360, 600], [360, 640]]) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(200); await check(a, `满座有牌 ${w}×${h}`); await shot(a, `41-满座有牌-${w}x${h}`); }
  results.push("满座：5 人开着规则速览，七种屏幕版式，再打到手里有牌"); await a.context().close();
}
// #5523: use PW_CHROME to exercise an actual pre-container-unit engine (not a spoofed UA).
// A data-face attribute alone does not prove the fruit can be seen or tapped.
async function diceSmoke() {
  const a = await phone("host"), b = await phone("guest");
  // Current Playwright's actionability helper calls Element.checkVisibility, absent on Chrome 97.
  // Use CSS locators for ordinary controls; real mouse events still have to reach the buttons.
  const pointer = { force: true };
  await a.goto(base + "/?game=mi"); await a.locator(".mi-entry input").first().fill("水果甲", pointer);
  await a.locator(".mi-entry button.mi-btn.main").first().click(pointer); await a.waitForFunction(() => !!document.querySelector(".mi-people b"));
  await b.goto(base + "/?game=mi&room=" + await a.getByTestId("mi-code").textContent());
  await b.locator(".mi-sit input").fill("水果乙", pointer); await b.locator(".mi-sit .mi-btn:not(:disabled)").click(pointer);
  await a.waitForFunction(() => document.querySelector(".mi-people")?.textContent?.includes("水果乙")); await a.getByTestId("mi-start").click(pointer);
  for (const p of [a, b]) await p.waitForFunction(() => !!document.querySelector(".mi-play"));
  const actor = await a.getByTestId("mi-roll").count() ? a : b;
  await actor.locator('[data-testid="mi-roll"]:not(:disabled)').click(pointer);
  for (const p of [a, b]) {
    await p.waitForFunction(() => !!document.querySelector(".mi-die[data-face]"));
    await p.waitForFunction(() => !document.querySelector(".mi-cube[data-spin]"));
    const metrics = await p.evaluate(() => {
      const tray = document.querySelector(".mi-tray")!.getBoundingClientRect();
      return { tray: tray.height, dice: [...document.querySelectorAll<HTMLElement>(".mi-tray [data-die]")].map(d => {
        const face = d.querySelector<SVGElement>(".mi-cube > .mi-face > svg")!;
        return { size: d.offsetWidth, fruit: face.getBoundingClientRect().width, visible: getComputedStyle(face.parentElement!).visibility };
      }) };
    });
    console.log(browser.version(), metrics);
    assert(metrics.tray >= 48 && metrics.dice.length > 0 && metrics.dice.every(d => d.size >= 30 && d.fruit >= 15 && d.visible === "visible"), "#5523 invisible tray, die or fruit");
  }
  const die = actor.locator("button.mi-die:not(:disabled)").first(); await die.click(pointer);
  assert.equal(await die.getAttribute("aria-pressed"), "true"); await actor.getByTestId("mi-reroll").click(pointer);
  await actor.waitForFunction(() => document.querySelector(".mi-die") && !document.querySelector('.mi-die[aria-pressed="true"]'));
  await shot(actor, "兼容-重掷后"); results.push("正常房两人可见水果，骰子可选择并重掷");
  await a.context().close(); await b.context().close();
}
process.on("SIGTERM", () => { server.kill("SIGKILL"); process.exit(1); });
let fail: unknown;
try { if (only === "dice") await diceSmoke(); if (!only || only === "normal") await normal(); if (!only || only === "party") await party(); if (!only || only === "solo") await solo(); if (!only || only === "crowd") await crowd(); } catch (e) { fail = e; }
await browser.close(); server.kill("SIGKILL");
for (const r of results) console.log("✓", r);
for (const l of layout) console.log("版式：", l);
for (const e of new Set(errors)) console.log("报错：", e);
if (fail) { console.error(fail); console.error("服务器最后几行：", readFileSync(join(data, "server.log"), "utf8").split("关闭此窗口即停止服务器。").pop()); }
process.exit(fail || errors.length || layout.size ? 1 : 0);
