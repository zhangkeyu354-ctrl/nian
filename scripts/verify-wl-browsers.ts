// 森森不息浏览器验收：先 npm run build 再运行。两部 390×844 手机加电脑，只用界面点击：
//   普通房：建房、加入、开局（高山、林缘、珍稀牌、特殊山洞全开，WL_EXTRA 可改）、拿牌、拖牌、付牌、看别人的森林、中途刷新、看规则和图鉴、打到第三场雪、结算、再来一局。
//   派对房：选游戏、开局、打完、回派对房结算。满座：派对房 1 人加 4 个电脑，开着「规则速览」换八种屏幕量版式。
// 每换一种画面就检查：没有横向溢出，牌桌和操作台一屏放下，按钮不出屏、字放得下，字不小于 12px，控制台零报错。
// 三段可以同时跑，各开各的服务器。WL_ONLY=normal / party / crowd 只跑一段；WL_OUT、WL_SEED、WL_SIZE=360x640、WL_PACE=1（正常速度）、WL_BOTS 可改；WL_ALL=1 每种画面都截图。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const PORT = Number(process.env.WL_PORT ?? 5000 + Math.floor(Math.random() * 500)), base = `http://127.0.0.1:${PORT}`, only = process.env.WL_ONLY;
const [width, height] = (process.env.WL_SIZE ?? "390x844").split("x").map(Number), out = process.env.WL_OUT ?? "docs/woodland/screens";
mkdirSync(out, { recursive: true });
const pace = Number(process.env.WL_PACE ??= only === "crowd" ? ".5" : ".1"); // 演出和电脑一起调快
let seed = Number(process.env.WL_SEED ?? 7);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const data = mkdtempSync(join(tmpdir(), "wl-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1" };
for (const k of ["WL", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] });
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [], layout = new Set<string>(), results: string[] = [], taken = new Set<string>();
const phone = async (who: string) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: true })).newPage();
  await p.addInitScript(`globalThis.__name = f => f; globalThis.__wlPace = ${pace}; globalThis.__wlGrow = 0; const play = Element.prototype.animate; Element.prototype.animate = function (...a) { if (this.matches(".wl-trunk, .wl-lives > *")) globalThis.__wlGrow++; return play.apply(this, a); }`);
  p.setDefaultTimeout(8000); p.setDefaultNavigationTimeout(45000);
  p.on("pageerror", e => errors.push(`${who} 页面报错：${e.stack ?? e.message}`));
  p.on("console", m => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(`${who} 控制台：${m.text()}`); });
  p.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("pwa-lantern-192.png")) errors.push(`${who} HTTP ${r.status()}：${r.url()}`); });
  return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.waitForTimeout(150); await p.screenshot({ path: `${out}/${name}.png` }); };
async function check(p: Page, where: string) {
  const look = () => p.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    await Promise.all((document.querySelector(".wl-forest")?.getAnimations() ?? []).map(a => a.finished.catch(() => 0)));
    const out: string[] = [], root = document.querySelector<HTMLElement>(".wl-app"); if (!root) return out; const seen = (r: DOMRect) => r.width > 0;
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横向溢出"); if (root.getBoundingClientRect().bottom > innerHeight + 1) out.push("底边超出屏幕");
    const dock = document.querySelector<HTMLElement>(".wl-dock"), stage = document.querySelector<HTMLElement>(".wl-stage");
    if (dock && (dock.getBoundingClientRect().bottom > innerHeight + 1 || dock.scrollHeight > dock.clientHeight + 1 && ![...document.querySelectorAll(".wl-hand > button")].some(b => b.getAnimations().length))) out.push(`操作台放不下：${dock.scrollHeight} > ${dock.clientHeight}，手牌 ${document.querySelectorAll(".wl-hand > button").length} 张 ${document.querySelector<HTMLElement>(".wl-hand")?.style.cssText}`); if (stage && stage.clientHeight < (innerHeight < 500 ? 60 : innerHeight < 700 ? document.querySelector(".wl-look") ? 70 : 115 : 150)) out.push(`森林只剩 ${stage.clientHeight}px`);
    const hand = document.querySelector<HTMLElement>(".wl-hand"); if (hand && !hand.dataset.scroll) for (const b of hand.querySelectorAll("[data-hand]")) { if (b.getAnimations().some(a => a.playState === "running")) continue; const r = b.getBoundingClientRect(), h = hand.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1 || r.bottom > h.bottom + 6 || r.top < h.top - 8) { out.push("手牌出格"); break; } }
    const f = document.querySelector<HTMLElement>(".wl-forest"); if (document.querySelectorAll(".wl-forest").length > 1) out.push("有两片森林"); if (f && !f.dataset.scroll) for (const t of f.querySelectorAll(".wl-tree")) { const r = t.getBoundingClientRect(), b = f.getBoundingClientRect(); if (r.left < b.left - 2 || r.right > b.right + 2 || r.bottom > b.bottom + 2 || r.top < b.top - 2) { out.push(`树出格：${f.style.cssText} ${f.querySelectorAll(".wl-tree").length} 棵`); break; } }
    const look = document.querySelector<HTMLElement>(".wl-look"); if (look && look.scrollHeight > look.clientHeight + 1 && getComputedStyle(look).overflowY !== "auto") out.push(`看牌放不下：${look.scrollHeight} > ${look.clientHeight}`);
    for (const b of document.querySelectorAll<HTMLElement>(".wl-app button")) {
      const r = b.getBoundingClientRect(); if (!seen(r) || b.closest(".wl-forest, .wl-hand[data-scroll]") || b.getAnimations().length) continue; if (r.left < -1 || r.right > innerWidth + 1) out.push(`按钮出屏：${b.textContent}`);
      if (b.scrollWidth > b.clientWidth + 2 && !b.closest(".wl-row, .wl-hand, .wl-deck")) out.push(`按钮字放不下：${b.textContent}`);
    }
    for (const n of document.querySelectorAll<HTMLElement>(".wl-seat b, .wl-seat span, .wl-half b")) if (seen(n.getBoundingClientRect()) && n.scrollWidth > n.clientWidth + 3) { out.push(`字被切掉：${n.textContent}`); break; }
    for (const el of document.querySelectorAll<HTMLElement>(".wl-app *")) if (!el.closest("svg") && seen(el.getBoundingClientRect()) && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12) { out.push(`字小于 12px：${el.className || el.tagName} ${el.textContent!.slice(0, 12)}`); break; }
    return [...new Set(out)];
  });
  let bad = await look(); if (bad.some(b => b.startsWith("树出格"))) { await p.waitForTimeout(600); bad = await look(); } // 刚种下一棵，整片林子正在缩
  for (const b of bad) layout.add(`${where}：${b}`);
}

/** 这一刻界面上能点的挑一个，真点下去。 */
async function step(p: Page): Promise<string> {
  const did = await p.evaluate(dice => {
    let k = 0; const rnd = () => dice[k++ % dice.length]; document.querySelectorAll("[data-auto]").forEach(n => n.removeAttribute("data-auto"));
    const one = (s: string) => { const l = [...document.querySelectorAll<HTMLButtonElement>(s)].filter(b => !b.disabled); if (!l.length) return ""; const b = l[Math.floor(rnd() * l.length)]; b.dataset.auto = ""; return `${s} ${b.getAttribute("aria-label") ?? b.textContent}`; };
    if (document.querySelector(".wl-mask")) return one(".wl-sheet > header button"); if (!document.querySelector(".wl-play[data-mine]")) return "";
    if (document.querySelector(".wl-dens")) return one('[data-testid="wl-den"]') || one(".wl-dens button");
    if (document.querySelector('[data-testid="wl-confirm"]')) return one('[data-testid="wl-confirm"]') || (document.querySelector('.wl-spot[aria-pressed="true"]') ? "" : one(".wl-spot")) || one(".wl-hand [data-good]:not([data-paid])") || (document.querySelector(".wl-line")!.textContent!.includes("张手牌付掉") ? one(".wl-hand > button:not([data-paid]):not([data-plan])") : "") || one(".wl-act .wl-btn");
    if (document.querySelector(".wl-look")) return one('[data-testid="wl-take"]') || one('[data-testid^="wl-half"]') || (rnd() < .5 ? one('[data-testid="wl-sapling"]') : "") || one(".wl-act .wl-btn");
    if (document.querySelector('[data-testid="wl-cave"]') && document.querySelector(".wl-row > [data-good]")) return rnd() < .6 && one(".wl-row > [data-good]") || one('[data-testid="wl-cave"]') || one(".wl-row > [data-good]");
    if (document.querySelector('[data-testid="wl-skip"]') && document.querySelector(".wl-row > [data-good]")) return one(".wl-row > [data-good]");
    if (document.querySelector('[data-testid="wl-cave"]')) return rnd() < .5 ? one('[data-testid="wl-cave"]') : one('.wl-hand > button:not([data-paid])') || one('[data-testid="wl-cave"]');
    const asked = one('[data-testid="wl-batch"]') || one('[data-testid="wl-skip"]'); if (asked) { document.querySelectorAll("[data-auto]").forEach(n => n.removeAttribute("data-auto")); return rnd() < .5 && one(".wl-hand > button:not([data-off])") || one('[data-testid="wl-batch"]') || one('[data-testid="wl-skip"]'); }
    if (document.querySelector(".wl-line")!.textContent!.startsWith("再拿")) return rnd() < .3 && one(".wl-row > button") || one(".wl-deck"); const held = document.querySelectorAll(".wl-hand > button").length; return (rnd() < (held < 5 ? .8 : .2) ? rnd() < .4 && one(".wl-row > button") || one(".wl-deck") : "") || one(".wl-hand > button") || one(".wl-deck");
  }, Array.from({ length: 9 }, rnd));
  if (!did) return ""; await p.locator("[data-auto]").first().click({ timeout: 1200, force: true }); return did;
}
const title = (p: Page) => p.evaluate(() => [document.querySelector(".wl-line")?.textContent, document.querySelector(".wl-deck > b")?.textContent, document.querySelectorAll(".wl-hand > button").length].join("|"));
async function drive(pages: [Page, string][], until: () => Promise<boolean>, tag: string, each?: () => Promise<void>) {
  let idle = Date.now(), n = 0, heads = ""; const seen = new Set<string>();
  while (!await until()) {
    await each?.();
    for (const [p, who] of pages) {
      const head = (await title(p)).split("|")[0], look = await p.locator(".wl-look").count() ? "看牌" : "", pop = await p.locator(".wl-pop").getAttribute("data-kind", { timeout: 1 }).catch(() => ""), key = head.replace(/\d+/g, "#").replace(/^.*?(?=正在|，你可以|掉线|从|让|种下|往|因为|的)/, "某") + look + (pop ?? "");
      if (head && !seen.has(who + key)) { seen.add(who + key); await check(p, `${tag}${who} ${head}${look}`); if (process.env.WL_ALL) await shot(p, `${tag}${who}-${String(++n).padStart(2, "0")}-${key.replace(/[^\p{L}#]/gu, "").slice(0, 16)}`); }
      try { const did = await step(p); if (did && process.env.WL_DEBUG) console.log(Math.round(performance.now()), who, head, "→", did); } catch (e) { if (process.env.WL_DEBUG) console.log(who, String(e).slice(0, 160)); /* 画面正在变，下一圈再试 */ }
    }
    const now = (await Promise.all(pages.map(([p]) => title(p)))).join(); if (now !== heads) { heads = now; idle = Date.now(); }
    await pages[0][0].waitForTimeout(20);
    if (Date.now() - idle > 40_000) { for (const [p, who] of pages) await p.screenshot({ path: `${out}/卡住-${who}.png` }); throw new Error(tag + "40 秒没有进展：" + now); }
  }
}
const mine = (p: Page) => p.locator(".wl-play[data-mine]").count().then(n => n > 0), deck = async (p: Page) => Number(await p.locator(".wl-deck > b").textContent({ timeout: 500 }).catch(() => 999));
const bots = async (p: Page, upTo: number) => { for (let n = await p.locator(".wl-people li:not(.add)").count(); n < upTo; n++) { await p.getByTestId("wl-add-bot").click(); await p.locator(`.wl-people li:not(.add):nth-child(${n + 1})`).waitFor(); } };
const total = 2 + Number(process.env.WL_BOTS ?? 1);

async function normal() {
  const a = await phone("房主"), b = await phone("玩家");
  await a.goto(base + "/?game=wl"); await a.locator(".wl-entry").waitFor({ timeout: 20000 }); await a.waitForTimeout(900); await check(a, "入口"); await shot(a, "01-入口");
  await a.locator(".wl-form input").first().fill("房主小张"); await a.getByRole("button", { name: "开一桌" }).click(); await a.locator('.wl-people b:has-text("房主小张")').waitFor(); assert(await a.getByTestId("wl-start").isDisabled(), "人不够不能开始");
  await b.goto(`${base}/?game=wl&room=${await a.getByTestId("wl-code").textContent()}`); await b.locator(".wl-sit input").fill("玩家小李"); await b.locator(".wl-sit .wl-btn").click(); await a.locator('.wl-people b:has-text("玩家小李")').waitFor();
  await bots(a, total); for (const s of (process.env.WL_EXTRA ?? "alpine,edge,caves,mix").split(",").filter(Boolean)) { await a.locator(`[data-extra="${s}"], [data-rare="${s}"]`).click(); await a.locator(`[data-extra="${s}"][aria-pressed="true"], [data-rare="${s}"][aria-pressed="true"]`).waitFor(); } assert.equal(await b.getByTestId("wl-start").count(), 0); await a.waitForTimeout(600); await check(a, "准备"); await check(b, "玩家准备"); await shot(a, "02-普通房-房主准备"); await shot(b, "03-普通房-玩家准备");
  await a.getByTestId("wl-start").click(); for (const p of [a, b]) await p.locator(".wl-play").waitFor(); if ((process.env.WL_EXTRA ?? "caves").includes("caves")) { const who = await Promise.race([a, b].map(p => p.locator(".wl-dens").waitFor({ timeout: 20000 }).then(() => p))); await who.waitForTimeout(300); await check(who, "挑山洞"); await shot(who, "13-普通房-挑山洞"); }
  let reloaded = false, dragged = false, watched = false, mid = false;
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".wl-final").count() > 0, "普通房", async () => {
    const left = await deck(a);
    if (!dragged && await mine(a) && !await a.locator('.wl-look, .wl-dens, [data-testid="wl-confirm"], [data-testid="wl-skip"], .wl-hand[data-scroll]').count() && !(await title(a)).startsWith("再拿")) {
      const tree = a.locator('.wl-hand > button:has(.wl-card[data-kind="tree"])').first(), from = await tree.count() ? await tree.boundingBox({ timeout: 500 }).catch(() => null) : null, to = await a.locator(".wl-forest").boundingBox();
      if (from && to) { dragged = true; await a.mouse.move(from.x + 20, from.y + 30); await a.mouse.down(); await a.mouse.move(from.x + 30, from.y - 20, { steps: 4 }); await a.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 }); await a.locator(".wl-drag[data-ok]").waitFor({ timeout: 2000 }).catch(async e => { await a.screenshot({ path: `${out}/拖牌失败.png` }); throw e; }); await shot(a, "04-普通房-拖一棵树"); await a.mouse.up(); await a.getByTestId("wl-confirm").waitFor({ timeout: 2000 }); }
    }
    if (left < 120 && !watched) { watched = true; await a.locator(".wl-seat").nth(1).click(); await a.locator(".wl-watching").waitFor(); await a.waitForTimeout(200); await check(a, "看别人的森林"); await shot(a, "05-普通房-看别人的森林"); const t = a.locator(".wl-forest .wl-trunk").first(); if (await t.count()) { await t.click(); await a.locator(".wl-sheet").waitFor(); await a.waitForTimeout(300); await check(a, "看一棵树"); await shot(a, "06-普通房-看一棵树"); await a.locator(".wl-sheet > header button").click(); } if (await a.locator(".wl-watching button").count()) await a.locator(".wl-watching button").click(); }
    if (left < 100 && !reloaded) { reloaded = true; await b.reload(); await b.locator(".wl-play").waitFor({ timeout: 15000 }); assert.equal(await b.locator(".wl-return").count(), 0, "刷新后应该还在自己座位"); assert.equal(await b.locator(".wl-pop").count(), 0, "刷新不重播演出"); await a.getByRole("button", { name: "规则", exact: true }).click(); for (const [i, t] of ["怎么玩", "图鉴"].entries()) { await a.locator(".wl-seg button", { hasText: t }).click(); await a.waitForTimeout(250); await check(a, "规则-" + t); await shot(a, `09-规则-${i + 1}`); } await a.locator(".wl-sheet > header button").click(); }
    if (left < 60 && !mid) { mid = true; await check(a, "后半局"); await shot(a, "07-普通房-房主后半局"); await shot(b, "08-普通房-玩家后半局"); }
  });
  const grown = await a.evaluate(() => (globalThis as unknown as { __wlGrow: number }).__wlGrow); assert(grown >= 6, `自己种树、放动物的动画应该演出来，只演了 ${grown} 次`);
  assert(reloaded && watched && dragged, `应该都试过：刷新 ${reloaded}、看别人 ${watched}、拖牌 ${dragged}`); await b.locator(".wl-final").waitFor({ timeout: 20000 }); await a.waitForTimeout(4500); await check(a, "结算"); await shot(a, "11-普通房-房主结算"); await shot(b, "12-普通房-玩家结算"); assert.equal(await b.getByTestId("wl-again").count(), 0);
  await a.getByTestId("wl-again").click(); await b.locator(".wl-lobby").waitFor(); results.push(`普通房（${total} 人）：建房、加入、拖牌、看别人的森林、中途刷新、打到第三场雪、结算、再来一局`); await a.context().close(); await b.context().close();
}
const partyRoom = async (a: Page) => { await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20000 }); }, pickGame = async (a: Page) => { await a.locator('.party-games button[data-game="wl"]').click(); await a.waitForTimeout(300); await shot(a, "20-派对房-房主选游戏"); await a.locator(".party-detail .party-start-button").click(); };
async function party() {
  const a = await phone("房主"), b = await phone("玩家"); await partyRoom(a); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await pickGame(a);
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {});
  for (const p of [a, b]) await p.locator(".wl-lobby").waitFor({ timeout: 20000 }); await a.waitForTimeout(400); await check(a, "派对房准备"); await shot(a, "21-派对房-房主准备"); await shot(b, "22-派对房-玩家准备");
  await a.getByTestId("wl-start").click(); for (const p of [a, b]) await p.locator(".wl-play").waitFor(); let table = false;
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".party-result").count() > 0, "派对房", async () => { if (!table && await deck(a) < 100) { table = true; await shot(a, "23-派对房-房主牌桌"); await shot(b, "24-派对房-玩家牌桌"); } });
  for (const p of [a, b]) await p.locator(".wl-final").waitFor({ timeout: 20000 }); await a.waitForTimeout(4500); await check(a, "派对房结算"); await shot(a, "25-派对房-房主结算"); await shot(b, "26-派对房-玩家结算"); results.push("派对房（2 人）：选游戏、开局、打完整局、回派对房结算"); await a.context().close(); await b.context().close();
}
async function crowd() {
  const a = await phone("满座"), tag = "满座"; await partyRoom(a); await pickGame(a); await a.locator(".wl-lobby").waitFor({ timeout: 20000 }); await bots(a, 5); await a.getByTestId("wl-start").click(); await a.locator(".wl-play").waitFor(); await a.locator(".party-brief-bar").waitFor();
  // 手牌多、树也多的时候最挤
  const until = Date.now() + 90_000; while (Date.now() < until && !(await mine(a) && await deck(a) < 80 && await a.locator(".wl-hand > button").count() > 6 && !await a.locator(".wl-look, .wl-pop, [data-testid=wl-confirm]").count()) && !await a.locator(".party-result").count()) { try { await step(a); } catch { /* 画面在变 */ } await a.waitForTimeout(20); }
  const SIZES = [[360, 640], [390, 664], [390, 844], [667, 375], [844, 390], [820, 1180], [1366, 768], [1920, 1080]];
  for (const [w, h] of SIZES) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(500); await check(a, `${tag} ${w}×${h}`); await shot(a, `40-${tag}-${w}x${h}`); }
  await a.locator(".wl-hand > button").first().click(); await a.locator(".wl-look").waitFor(); for (const [w, h] of SIZES) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(400); await check(a, `${tag}看牌 ${w}×${h}`); await shot(a, `42-${tag}-看牌-${w}x${h}`); }
  // 弹层的标题和「关闭」不能被派对房的顶栏盖住
  for (const [w, h] of [[360, 640], [390, 844], [844, 390]]) { await a.setViewportSize({ width: w, height: h }); await a.getByRole("button", { name: "规则", exact: true }).click(); await a.waitForTimeout(500); if (!await a.evaluate(() => { const b = document.querySelector(".wl-sheet > header button")!, r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 6)); })) layout.add(`${tag} ${w}×${h}：弹层的关闭按钮被盖住`); await shot(a, `41-${tag}-规则-${w}x${h}`); await a.locator(".wl-sheet > header button").click({ timeout: 2000 }).catch(() => a.keyboard.press("Escape")); await a.waitForTimeout(200); }
  results.push("满座：5 人开着规则速览，八种屏幕版式"); await a.context().close();
}
process.on("SIGTERM", () => { server.kill("SIGKILL"); process.exit(1); });
let fail: unknown;
try { if (!only || only === "normal") await normal(); if (!only || only === "party") await party(); if (!only || only === "crowd") await crowd(); } catch (e) { fail = e; }
await browser.close(); server.kill("SIGKILL");
for (const r of results) console.log("✓", r);
for (const l of layout) console.log("版式：", l);
for (const e of new Set(errors)) console.log("报错：", e);
if (fail) { console.error(fail); console.error("服务器最后几行：", (readFileSync(join(data, "server.log"), "utf8").split("关闭此窗口即停止服务器。").pop())); }
rmSync(data, { recursive: true, force: true });
process.exit(fail || errors.length || layout.size ? 1 : 0);
