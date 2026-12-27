// 无间风云浏览器验收：先 npm run build 再运行。两部 390×844 手机加电脑，只用界面点击：
//   普通房：建房、加入、开局、打完、中途刷新、跟大家说、看规则、结算、再来一局。派对房：选游戏、开局、打完、回派对房结算。
//   满座：派对房 1 人加电脑坐满，开着「规则速览」，换着小屏、横屏、电脑量版式；四种玩法各一遍。
// 每换一种画面就检查：没有横向溢出，牌桌和操作台一屏放下，座位和按钮不出屏，字不小于 12px，控制台零报错。
// GC_ONLY=normal / party / crowd 只跑一段；GC_MOD=base/undercover/promoted/zombies、GC_BOTS=2、GC_OUT、GC_SEED、GC_SIZE=360x640、GC_PACE=1（录屏用正常速度）可改；GC_ALL=1 每种画面都截图。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const PORT = Number(process.env.GC_PORT ?? 5000 + Math.floor(Math.random() * 500)), base = `http://127.0.0.1:${PORT}`, only = process.env.GC_ONLY, mod = process.env.GC_MOD ?? "base";
const [width, height] = (process.env.GC_SIZE ?? "390x844").split("x").map(Number), out = process.env.GC_OUT ?? "docs/good-cop/screens";
mkdirSync(out, { recursive: true });
const classic = process.env.GC_CLASSIC === "1";
const pace = Number(process.env.GC_PACE ??= ".2"); // 演出和电脑一起调快
let seed = Number(process.env.GC_SEED ?? 7);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const data = mkdtempSync(join(tmpdir(), "gc-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1" };
for (const k of ["GC", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] });
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
let promos = 0; const errors: string[] = [], layout = new Set<string>(), results: string[] = [], taken = new Set<string>();
const phone = async (who: string) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: true })).newPage();
  await p.addInitScript(`globalThis.__name = f => f; globalThis.__gcPace = ${pace}`);
  p.setDefaultTimeout(8000); p.setDefaultNavigationTimeout(45000);
  p.on("pageerror", e => errors.push(`${who} 页面报错：${e.stack ?? e.message}`));
  p.on("console", m => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(`${who} 控制台：${m.text()}`); });
  p.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("pwa-lantern-192.png")) errors.push(`${who} HTTP ${r.status()}：${r.url()}`); });
  return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.waitForTimeout(150); await p.screenshot({ path: `${out}/${name}.png`, timeout: 30000 }); };
async function check(p: Page, where: string) {
  const bad = await p.evaluate(() => {
    const out: string[] = [], root = document.querySelector<HTMLElement>(".gc-app"); if (!root) return out;
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横向溢出");
    if (root.getBoundingClientRect().bottom > innerHeight + 1) out.push("底边超出屏幕");
    const dock = document.querySelector<HTMLElement>(".gc-dock"), play = document.querySelector<HTMLElement>(".gc-play");
    if (dock && (dock.getBoundingClientRect().bottom > innerHeight + 1 || dock.scrollHeight > dock.clientHeight + 1 || dock.querySelector(".gc-do")!.getBoundingClientRect().bottom > innerHeight + 1) && innerHeight > 500 + (innerWidth > 560 ? -500 : 0)) out.push("操作台放不下"); if (play && play.getBoundingClientRect().height < 200) out.push(`牌桌只剩 ${Math.round(play.getBoundingClientRect().height)}px`);
    const say = document.querySelector(".gc-say p"), mine = document.querySelector(".gc-mine"); if (say && mine && say.scrollHeight > say.parentElement!.clientHeight + 1) out.push(`提示放不下：${say.textContent}`);
    const seats = [...document.querySelectorAll<HTMLElement>(".gc-seat")].map(s => [s, ...["bustbox", "cards"].map(k => s.querySelector(".gc-" + k)?.getBoundingClientRect())] as const);
    for (const [s, ...rs] of seats) for (const r of rs) if (r && (r.left < -1 || r.right > innerWidth + 1)) { out.push(`座位出屏：${s.textContent}`); break; }
    for (const [a, ...x] of seats) for (const [b, ...y] of seats) if (a !== b) for (const r of x) for (const q of y) if (r && q && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 5 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 5) out.push(`座位叠在一起：${a.dataset.seat}、${b.dataset.seat}`);
    const row = [...document.querySelectorAll<HTMLElement>(".gc-dock .gc-pickcard, .gc-dock .gc-empty")].map(x => x.getBoundingClientRect()); if (row.some(r => r.left < -1 || r.right > innerWidth + 1)) out.push("我的牌出屏");
    for (const b of document.querySelectorAll<HTMLElement>(".gc-app button")) {
      const r = b.getBoundingClientRect(); if (!r.width || b.matches(".gc-seat, .gc-pickcard")) continue; if (r.left < -1 || r.right > innerWidth + 1) out.push(`按钮出屏：${b.textContent}`);
      if (b.scrollWidth > b.clientWidth + 2) out.push(`按钮字放不下：${b.textContent}`);
    }
    for (const el of document.querySelectorAll<HTMLElement>(".gc-app *")) if (!el.closest("svg") && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12) { out.push(`字小于 12px：${el.className || el.tagName} ${el.textContent!.slice(0, 12)}`); break; }
    return [...new Set(out)];
  });
  for (const b of bad) layout.add(`${where}：${b}`);
  const ownership = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".gc-gun-group")].map(g => {
    const seat = document.querySelector<HTMLElement>(`[data-seat="${g.dataset.gunOwner}"] .gc-bustbox`), a = seat?.getBoundingClientRect(), b = g.getBoundingClientRect();
    const ratio = a ? Math.hypot(b.x - a.x - a.width/2, b.y - a.y - a.height/2) / Math.max(a.width, a.height) : Infinity;
    return {owner: g.dataset.gunOwner, ratio, badge: g.querySelector(".gc-gun-owner")?.textContent, ok: !!a && ratio <= 1.7 && g.querySelector(".gc-gun-owner")?.textContent === String(Number(g.dataset.gunOwner)+1)};
  }));
  if (ownership.some(row => !row.ok)) layout.add(`${where}：枪离持有者太远或标记错误 ${JSON.stringify(ownership.filter(row => !row.ok))}`);
  const inactive = await p.locator(".gc-gear-slot .gc-gear-use:not(:disabled)").count();
  if (inactive && await p.locator(".gc-do [data-testid=gc-use]").count()) layout.add(`${where}：装备仍然出现重复询问按钮`);
}

/** 这一刻界面上能点的挑一个，真点下去。有枪就多开枪，早点打完。 */
async function step(p: Page): Promise<string> {
  const did = await p.evaluate(dice => {
    let k = 0; const rnd = () => dice[k++ % dice.length];
    document.querySelectorAll("[data-auto]").forEach(n => n.removeAttribute("data-auto"));
    const one = (s: string) => { const l = [...document.querySelectorAll<HTMLButtonElement>(s)].filter(b => !b.disabled); if (!l.length) return ""; const b = l[Math.floor(rnd() * l.length)]; b.dataset.auto = ""; return `${s} ${b.textContent}`; };
    if (document.querySelector(".gc-mask")) return one(".gc-sheet > header button");
    if (!document.querySelector(".gc-say[data-hot]")) return rnd() < .1 ? one('.gc-switch[aria-checked="false"]') : "";
    return one('[data-testid="gc-ready"]') || one('[data-testid="gc-sure"]') || one('[data-testid="gc-go"]') || one(".gc-mine .gc-row .gc-pickcard[data-ok]:not([data-on])") || one(".gc-seat[data-pick]:not([data-on])") || (rnd() < .3 ? one('[data-testid="gc-skill"]') : "") || one('.gc-act[data-k="promo"]:not([data-no])') || one('.gc-act[data-k="shoot"]:not([data-no]), .gc-act[data-k="bite"]:not([data-no])') || (rnd() < .5 ? one('.gc-act[data-k="arm"]:not([data-no])') : "") || one(".gc-act:not([data-no])") || one('[data-testid="gc-use"], [data-testid="gc-pass"]') || one(".gc-do .gc-btn");
  }, Array.from({ length: 8 }, rnd));
  if (!did) return ""; await p.locator("[data-auto]").first().click({ timeout: 1200 }); return did;
}
const title = (p: Page) => p.evaluate(() => document.querySelector(".gc-say p")?.textContent ?? "");
async function drive(pages: [Page, string][], until: () => Promise<boolean>, tag: string, each?: () => Promise<void>) {
  let idle = Date.now(), n = 0, heads = ""; const seen = new Set<string>();
  while (!await until()) {
    await each?.();
    for (const [p, who] of pages) {
      const head = await title(p), key = head.replace(/\d+/g, "#").replace(/(老陈|阿Sir|眼镜蛇|小马|茶餐厅|大飞|铁头|房主小张|玩家小李|你)/g, "某"), hot = await p.locator(".gc-say[data-hot], .gc-pop").count();
      if (head && hot && !seen.has(who + key)) { seen.add(who + key); await check(p, `${tag}${who} ${head}`); if (process.env.GC_ALL) await shot(p, `${tag}${who}-${String(++n).padStart(2, "0")}-${key.replace(/[^\p{L}#]/gu, "").slice(0, 16)}`); }
      try { const did = await step(p); if (did.includes('data-k="promo"')) promos++; if (did && process.env.GC_DEBUG) console.log(Math.round(performance.now()), who, head, "→", did); } catch (e) { if (process.env.GC_DEBUG) console.log(who, String(e).slice(0, 160)); /* 画面正在变，下一圈再试 */ }
    }
    const now = (await Promise.all(pages.map(([p]) => title(p)))).join(); if (now !== heads) { heads = now; idle = Date.now(); }
    await pages[0][0].waitForTimeout(40);
    if (Date.now() - idle > 40_000) { for (const [p, who] of pages) await p.screenshot({ path: `${out}/卡住-${who}.png` }); throw new Error(tag + "40 秒没有进展：" + now); }
  }
}
const myTurn = async (p: Page) => await p.locator(".gc-act:enabled").count() > 0;
const options = async (p: Page, m = mod) => { const b = p.getByTestId("gc-mod-" + m); if (await b.getAttribute("aria-pressed") !== "true") { await b.click(); await p.locator(`[data-testid="gc-mod-${m}"][aria-pressed="true"]`).waitFor(); } if (m === "promoted" && await p.getByTestId("gc-first").getAttribute("aria-checked") !== "true") { await p.getByTestId("gc-first").click(); await p.locator('[data-testid="gc-first"][aria-checked="true"]').waitFor(); } };
const gunOption = async (p: Page, guest?: Page) => {
  const toggle = p.getByTestId("gc-classic-guns");
  assert.equal(await toggle.getAttribute("aria-checked"), "false", "新房默认官方第四版");
  if (classic) { await toggle.click(); await p.locator('[data-testid="gc-classic-guns"][aria-checked="true"]').waitFor(); }
  if (guest) { const g = guest.getByTestId("gc-classic-guns"); await guest.locator(`[data-testid="gc-classic-guns"][aria-checked="${classic}"]`).waitFor(); assert(await g.isDisabled(), "客人不能改房主的经典限枪"); }
};
const initialGuns = async (p: Page, n: number) => {
  await p.locator(".gc-guns em").waitFor();
  assert.equal(Number(await p.locator(".gc-guns em").textContent()), classic ? Math.ceil(n / 2) : 8, "开局枪池");
};
const bots = async (p: Page, upTo: number) => { for (let n = await p.locator(".gc-people li:not(.add)").count(); n < upTo; n++) { await p.getByTestId("gc-add-bot").click(); await p.locator(`.gc-people li:not(.add):nth-child(${n + 1})`).waitFor(); } };

async function normal() {
  const a = await phone("房主"), b = await phone("玩家");
  await a.goto(base + "/?game=gc"); await a.locator(".gc-entry").waitFor({ timeout: 20000 }); await a.waitForTimeout(900); await check(a, "入口"); await shot(a, "01-入口");
  await a.locator(".gc-form input").first().fill("房主小张"); await a.getByRole("button", { name: "开一桌" }).click(); await a.locator('.gc-people b:has-text("房主小张")').waitFor();
  await b.goto(`${base}/?game=gc&room=${await a.getByTestId("gc-code").textContent()}`); await b.locator(".gc-sit input").fill("玩家小李"); await b.locator(".gc-sit .gc-btn").click(); await a.locator('.gc-people b:has-text("玩家小李")').waitFor();
  assert(await a.getByTestId("gc-start").isDisabled(), "人不够不能开始"); await bots(a, 2 + Number(process.env.GC_BOTS ?? 3)); await options(a); await gunOption(a,b); assert.equal(await b.getByTestId("gc-start").count(), 0);
  await a.waitForTimeout(900); await check(a, "准备"); await check(b, "玩家准备"); await shot(a, "02-普通房-房主准备"); await shot(b, "03-普通房-玩家准备");
  await a.getByTestId("gc-start").click(); for (const p of [a, b]) await p.locator(".gc-play").waitFor(); await a.getByTestId("gc-ready").waitFor(); await initialGuns(a, 2+Number(process.env.GC_BOTS ?? 3)); await initialGuns(b, 2+Number(process.env.GC_BOTS ?? 3)); await shot(a, "04-普通房-看底细");
  let table = false, reloaded = false, said = false;
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".gc-final").count() > 0, "普通房", async () => {
    if (!table && await myTurn(b)) { table = true; await shot(a, "05-普通房-房主牌桌"); await shot(b, "06-普通房-玩家牌桌"); }
    if (table && !said && !await a.locator(".gc-pop, .gc-seat[data-pick], .gc-pickcard[data-ok], .gc-seat[data-mine][data-out], .gc-mask").count()) { said = true; await a.locator('.gc-seat:not([data-mine])').first().click(); await a.locator(".gc-person").waitFor(); await a.waitForTimeout(300); await check(a, "看一个人"); await shot(a, "07-普通房-看一个人"); await a.locator('.gc-claim [data-k="crooked"]').click(); await b.locator(".gc-bubble").first().waitFor(); await shot(b, "08-普通房-别人说话"); }
    if (table && !reloaded) { reloaded = true; await b.reload(); await b.locator(".gc-play").waitFor({ timeout: 15000 }); assert.equal(await b.locator(".gc-return").count(), 0, "刷新后应该还在自己座位"); assert.equal(await b.locator(".gc-pop").count(), 0, "刷新不重播演出"); await a.getByRole("button", { name: "规则" }).click(); for (const [i, t] of ["怎么玩", "装备", "三种扩展"].entries()) { await a.getByRole("tab", { name: t }).click(); await a.waitForTimeout(250); await check(a, "规则-" + t); await shot(a, `09-规则-${i + 1}`); } await a.locator(".gc-sheet > header button").click(); }
  });
  assert(reloaded && said, "应该刷新过、说过话"); await b.locator(".gc-final").waitFor({ timeout: 20000 }); await a.waitForTimeout(900); await check(a, "结算"); await shot(a, "11-普通房-房主结算"); await shot(b, "12-普通房-玩家结算"); assert.equal(await b.getByTestId("gc-again").count(), 0);
  await a.getByTestId("gc-again").click(); await b.locator(".gc-lobby").waitFor(); assert.equal(await a.getByTestId("gc-classic-guns").getAttribute("aria-checked"), String(classic)); results.push(`普通房（${mod}）：建房、加入、打完整局、中途刷新回到座位、说话、结算、再来一局`); await a.context().close(); await b.context().close();
}
const partyRoom = async (a: Page) => { await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20000 }); }, pickGame = async (a: Page) => { await a.locator('.party-games button[data-game="gc"]').click(); await a.waitForTimeout(300); await shot(a, "20-派对房-房主选游戏"); await a.locator(".party-detail .party-start-button").click(); };
async function party() {
  const a = await phone("房主"), b = await phone("玩家"); await partyRoom(a); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await pickGame(a);
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {});
  for (const p of [a, b]) await p.locator(".gc-lobby").waitFor({ timeout: 20000 }); await bots(a, 2 + Number(process.env.GC_BOTS ?? 3)); await options(a); await gunOption(a,b); await a.waitForTimeout(400); await check(a, "派对房准备"); await shot(a, "21-派对房-房主准备"); await shot(b, "22-派对房-玩家准备");
  await a.getByTestId("gc-start").click(); for (const p of [a, b]) { await p.locator(".gc-play").waitFor(); await initialGuns(p, 2+Number(process.env.GC_BOTS ?? 3)); } let table = false;
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".party-result").count() > 0, "派对房", async () => { if (!table && await myTurn(a)) { table = true; await shot(a, "23-派对房-房主牌桌"); await shot(b, "24-派对房-玩家牌桌"); } });
  for (const p of [a, b]) await p.locator(".gc-final").waitFor({ timeout: 20000 }); await a.waitForTimeout(700); await check(a, "派对房结算"); await shot(a, "25-派对房-房主结算"); await shot(b, "26-派对房-玩家结算"); results.push(`派对房（${mod}）：选游戏、开局、打完整局、回派对房结算`); await a.context().close(); await b.context().close();
}
async function crowd() {
  const m = mod, a = await phone("满座"), tag = `满座-${m}`; await partyRoom(a); await pickGame(a); await a.locator(".gc-lobby").waitFor({ timeout: 20000 }); await bots(a, 8); await options(a); await gunOption(a); await a.getByTestId("gc-start").click(); await a.locator(".gc-play").waitFor(); await initialGuns(a,8); await a.locator(".party-brief-bar").waitFor();
  // 枪拿出来了、又轮到自己时最挤
  const until = Date.now() + 40_000; while (Date.now() < until && !(await myTurn(a) && await a.locator(".gc-gun").count() > 2) && !await a.locator(".party-result").count()) { try { await step(a); } catch { /* 画面在变 */ } await a.waitForTimeout(40); }
  for (const [w, h] of [[360, 640], [390, 664], [390, 844], [390, 420], [667, 375], [844, 390], [1366, 768], [1920, 1080]]) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(500); await check(a, `${tag} ${w}×${h}`); await shot(a, `40-${tag}-${w}x${h}`); }
  // 弹层的标题和「关闭」不能被派对房的顶栏盖住
  for (const [w, h] of [[360, 640], [390, 844], [844, 390]]) { await a.setViewportSize({ width: w, height: h }); await a.getByRole("button", { name: "规则", exact: true }).click(); await a.waitForTimeout(500); if (!await a.evaluate(() => { const b = document.querySelector(".gc-sheet > header button")!, r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 6)); })) layout.add(`${tag} ${w}×${h}：弹层的关闭按钮被盖住`); await shot(a, `41-${tag}-规则-${w}x${h}`); await a.locator(".gc-sheet > header button").click({ timeout: 2000 }).catch(() => a.keyboard.press("Escape")); await a.waitForTimeout(200); }
  results.push(`满座：${m} 8 人开着规则速览，八种屏幕版式`); await a.context().close();
}
process.on("SIGTERM", () => { server.kill("SIGKILL"); process.exit(1); });
let fail: unknown;
try { if (!only || only === "normal") await normal(); if (!only || only === "party") await party(); if (!only || only === "crowd") await crowd(); } catch (e) { fail = e; }
await browser.close(); server.kill("SIGKILL");
if (mod === "promoted" && only !== "crowd") { if (!promos) errors.push("晋升模式一张晋升牌都没用过，等于没测"); else results.push(`用过 ${promos} 次晋升牌`); }
for (const r of results) console.log("✓", r);
for (const l of layout) console.log("版式：", l);
for (const e of new Set(errors)) console.log("报错：", e);
if (fail) { console.error(fail); console.error("服务器最后几行：", (readFileSync(join(data, "server.log"), "utf8").split("关闭此窗口即停止服务器。").pop())); }
rmSync(data, { recursive: true, force: true });
process.exit(fail || errors.length || layout.size ? 1 : 0);
