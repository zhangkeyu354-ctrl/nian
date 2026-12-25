// 神秘导语浏览器验收：先 npm run build 再运行。几部手机，只用界面点击：
//   普通房：建房、加入、开局、给词、表态、提异议、放下、中途刷新、结算、再来一局。
//   派对房：选游戏、开局、打完、回派对房结算。
//   双队：四个人两队打完一局；满座：十个人开着规则速览，换着小屏和横屏量版式。
// 每换一种画面就检查：没有横向溢出，牌桌一屏放下，岛没被裁，字不小于 12px，控制台零报错。
// LD_ONLY=normal / party / versus / crowd 只跑一段；LD_MODE=standard / versus 选满座的玩法；LD_OUT、LD_SIZE=360x640、LD_PACE 可改。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";
import { WORDS } from "../packages/landmarks/src/words.ts";

const PORT = Number(process.env.LD_PORT ?? 4400 + Math.floor(Math.random() * 500)), base = `http://127.0.0.1:${PORT}`, only = process.env.LD_ONLY;
const [width, height] = (process.env.LD_SIZE ?? "390x844").split("x").map(Number), out = process.env.LD_OUT ?? "output/landmarks";
mkdirSync(out, { recursive: true });
const pace = Number(process.env.LD_PACE ?? ".25"), data = mkdtempSync(join(tmpdir(), "ld-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", LD_PACE: String(pace) };
for (const k of ["LD", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] });
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [], layout = new Set<string>(), results: string[] = [], taken = new Set<string>();
const phone = async (who: string) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: true })).newPage();
  await p.addInitScript(`globalThis.__name = f => f; globalThis.__ldPace = ${pace}`); p.setDefaultTimeout(8000); p.setDefaultNavigationTimeout(45000);
  p.on("pageerror", e => errors.push(`${who} 页面报错：${e.stack ?? e.message}`));
  p.on("console", m => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(`${who} 控制台：${m.text()}`); });
  p.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("pwa-lantern-192.png")) errors.push(`${who} HTTP ${r.status()}：${r.url()}`); });
  return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.waitForTimeout(350); await p.screenshot({ path: `${out}/${name}.png` }); };
async function check(p: Page, where: string) {
  // 等滑入、弹起的动画停下来再量
  await p.evaluate(() => Promise.race([Promise.allSettled(document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished)), new Promise(r => setTimeout(r, 900))]).then(() => 0));
  const bad = await p.evaluate(() => {
    const out: string[] = [], root = document.querySelector<HTMLElement>(".ld-app"); if (!root) return out;
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横向溢出");
    const dock = document.querySelector<HTMLElement>(".ld-dock"); if (dock && (dock.scrollHeight > dock.clientHeight + 1 && !dock.matches(".ld-final") || !dock.getAnimations().length /* 结算台正在滑上来时不算 */ && dock.getBoundingClientRect().bottom > innerHeight + 1)) out.push("操作台放不下");
    const hud = document.querySelector(".ld-hud")?.getBoundingClientRect(), d = dock?.getBoundingClientRect(); if (hud && d && d.left < hud.right && d.right > hud.left && d.top < hud.bottom) out.push(`操作台压住顶栏 ${(hud.bottom - d.top).toFixed()}px`);
    for (const c of document.querySelectorAll(".ld-crew li")) { const r = c.getBoundingClientRect(); if (d && r.right > d.left && r.bottom > d.top || r.bottom > innerHeight) { out.push("人名被操作台盖住"); break; } if ([...document.querySelectorAll(".ld-bar h1 small, .ld-tools")].some(x => { const t = x.getBoundingClientRect(); return t.right > r.left + 1 && t.left < r.right - 1 && t.bottom > r.top + 1 && t.top < r.bottom - 1; })) { out.push("人名压住标题栏"); break; } }
    const sea = document.querySelector(".ld-sea")?.getBoundingClientRect(); if (sea) {
      for (const c of document.querySelectorAll(".ld-hit")) { const r = c.getBoundingClientRect(); if (r.left < 0 || r.right > innerWidth || r.top < sea.top - 2 || r.bottom > sea.bottom + 2) { out.push("岛被裁了"); break; } }
      const h = document.querySelector(".ld-hit")!.getBoundingClientRect(); if (h.height < (innerHeight < 440 ? 20 : 24)) /* 键盘弹着、规则速览也开着时最挤，这时只看不点 */ out.push(`格子太小 ${h.width.toFixed()}×${h.height.toFixed()}`);
      for (const w of document.querySelectorAll<HTMLElement>(".ld-top .ld-word")) if (w.getBoundingClientRect().width > h.width + 2) out.push(`词出了木牌：${w.textContent}`);
    }
    for (const c of document.querySelectorAll<HTMLElement>(".ld-hud:not(:has([data-hit])), .ld-side:not([data-hit]), .ld-bar")) if (c.scrollWidth > c.clientWidth + 1) out.push(`放不下：${c.className}`);
    for (const b of document.querySelectorAll<HTMLElement>(".ld-app button:not(.ld-hit)")) { const r = b.getBoundingClientRect(); if (!r.width) continue; if (r.left < -1 || r.right > innerWidth + 1) out.push(`按钮出屏：${b.textContent}`); if (b.scrollWidth > b.clientWidth + 2) out.push(`按钮字放不下：${b.textContent}`); if (r.height < 37) out.push(`按钮太矮 ${r.height.toFixed()}：${b.textContent}`); }
    for (const el of document.querySelectorAll<HTMLElement>(".ld-app *")) if (!el.closest("svg") && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12) { out.push(`字太小：${el.className} ${el.textContent}`); break; }
    return out;
  });
  for (const b of bad) layout.add(`${where}：${b}`);
}
let word = 0; const used = new Set<string>();
const dock = (p: Page) => p.evaluate(() => document.querySelector(".ld-dock h2")?.textContent ?? "");
/** 轮到谁就动谁：向导给词，拍板的人挑一格放下。 */
async function step(p: Page, choose?: (cells: number[]) => number): Promise<string> {
  if (await p.locator(".ld-mask").count()) return "";
  if (await p.getByTestId("ld-word").count()) { let w = ""; const seen = (await p.locator(".ld-top").allTextContents()).join(""); do w = WORDS[word++ * 7 % WORDS.length]; while (used.has(w) || Array.from(w).some(c => seen.includes(c))); used.add(w); await p.getByTestId("ld-word").fill(w); if (await p.getByTestId("ld-send").isEnabled()) { await p.getByTestId("ld-send").click(); return "给词 " + w; } return "重想"; }
  if (!await p.getByTestId("ld-place").count()) return "";
  if (await p.getByTestId("ld-place").isDisabled()) { const cells = await p.locator(".ld-hit[data-open]").evaluateAll(l => l.map(e => +(e as HTMLElement).dataset.cell!)); if (!cells.length) return ""; const c = choose?.(cells) ?? cells[word * 5 % cells.length]; await p.locator(`.ld-hit[data-cell="${c}"]`).click(); return "选 " + c; }
  await p.getByTestId("ld-place").click(); return "放下";
}
/** 向导屏幕上看得到地图：挑宝藏、水和出口，好让一局走得久一点。 */
async function guide(nav: Page) {
  const seen = await nav.locator(".ld-hit").evaluateAll(l => l.map(e => e.getAttribute("aria-label") ?? "")), won = await nav.locator('.ld-hud:not(.versus) .ld-item[data-item="treasure"]:not(.want)').count() > 1;
  const score = (s: string) => /宝藏/.test(s) ? 9 : /水源/.test(s) ? 6 : /出口/.test(s) ? won ? 20 : -20 : /护身符/.test(s) ? 4 : /空地/.test(s) ? 2 : /陷阱/.test(s) ? 1 : -9;
  return (cells: number[]) => cells.sort((a, b) => score(seen[b]) - score(seen[a]) || a - b)[0];
}
async function drive(pages: [Page, string][], until: () => Promise<boolean>, tag: string, each?: () => Promise<void>, smart = true) {
  let idle = Date.now(), n = 0; const seen = new Set<string>();
  while (!await until()) {
    for (const [p, who] of pages) {
      const head = await dock(p), key = who + head.replace(/「.*?」/g, "「」"); if (head && !seen.has(key)) { seen.add(key); await check(p, `${tag}${who} ${head}`); if (process.env.LD_ALL) await shot(p, `${tag}-${String(++n).padStart(2, "0")}-${who}`); }
      try { const nav = smart ? (await Promise.all(pages.map(async ([q]) => await q.locator('.ld-clump[data-item]').count() ? q : null))).find(Boolean) : null; const did = await step(p, nav ? await guide(nav) : undefined); if (did) { idle = Date.now(); if (process.env.LD_DEBUG) console.log(who, head, did); } } catch (e) { if (process.env.LD_DEBUG) console.log(who, String(e).slice(0, 200)); }
    }
    if (Date.now() - idle > 40_000) { for (const [p, who] of pages) await p.screenshot({ path: `${out}/卡住-${who}.png` }); throw new Error(tag + "40 秒没有进展"); }
    await each?.(); await pages[0][0].waitForTimeout(80);
  }
}
async function open(names: string[]) {
  const pages = await Promise.all(names.map(phone)), [a, ...rest] = pages;
  await a.goto(base + "/?game=ld"); await a.locator(".ld-entry").waitFor({ timeout: 20000 }); await check(a, "入口"); await shot(a, "01-入口");
  await a.locator(".ld-entry input").first().fill(names[0]); await a.getByRole("button", { name: "开一桌" }).click(); await a.locator(`.ld-seat b:has-text("${names[0]}")`).waitFor();
  const code = await a.getByTestId("ld-code").textContent();
  for (let i = 0; i < rest.length; i++) { const p = rest[i]; await p.goto(`${base}/?game=ld&room=${code}`); await p.locator(".ld-card form input").fill(names[i + 1]); await p.locator(".ld-card form .ld-btn").click(); await a.locator(`.ld-seat b:has-text("${names[i + 1]}")`).waitFor(); }
  return pages;
}

/** 手机打字时键盘占掉半屏：岛还要看得清，操作台还要放得下。 */
async function keyboard(p: Page, tag: string) {
  const size = p.viewportSize()!; await p.getByTestId("ld-word").focus(); await p.setViewportSize({ width: 390, height: 430 }); await p.waitForTimeout(250); await check(p, tag + "打字"); await shot(p, `09-${tag}-打字`); await p.getByTestId("ld-word").blur(); await p.setViewportSize(size); await p.waitForTimeout(150);
}
async function normal() {
  const pages = await open(["房主小张", "玩家小李", "玩家阿宁"]), [a, b, c] = pages, who: [Page, string][] = [[a, "房主"], [b, "玩家"], [c, "玩家二"]];
  await a.waitForTimeout(400); await check(a, "准备"); await shot(a, "02-普通房-房主准备"); await shot(b, "03-普通房-玩家准备"); assert.equal(await b.getByTestId("ld-start").count(), 0);
  await a.getByTestId("ld-start").click(); for (const p of pages) await p.locator(".ld-play").waitFor(); await shot(a, "04-普通房-房主第一步"); await shot(b, "05-普通房-玩家第一步");
  await a.locator(".ld-bar a").click(); await a.getByTestId("ld-cancel").click(); assert.equal(await a.locator(".ld-play").count(), 1);
  // 提异议，向导收回，水不多扣
  const nav = (await Promise.all(pages.map(async p => await p.getByTestId("ld-word").count() ? p : null))).find(Boolean)!, ex = pages.find(p => p !== nav)!;
  await keyboard(nav, "普通房"); const water = await ex.locator(".ld-water b").textContent(); await step(nav); await ex.getByTestId("ld-object").click(); await nav.getByTestId("ld-redo").waitFor(); await check(nav, "异议"); await shot(nav, "06-普通房-有人提异议"); await nav.getByTestId("ld-redo").click(); await nav.getByTestId("ld-word").waitFor(); assert.equal(await ex.locator(".ld-water b").textContent(), water);
  let marked = false, reloaded = false, mid = false;
  await drive(who, async () => await a.locator(".ld-final").count() > 0, "普通房", async () => {
    if (!marked) { const l = (await Promise.all(pages.map(async p => await p.locator(".ld-hit[data-open]").count() ? p : null))).filter(Boolean) as Page[]; if (l.length === 2) { marked = true; for (const p of l) await p.locator(".ld-hit[data-open]").nth(2).click().catch(() => {}); await l[0].waitForTimeout(300); await shot(l[0], "07-普通房-商量放哪"); await shot(l[1], "08-普通房-商量放哪二"); } }
    if (!reloaded && await a.locator(".ld-tile").count() > 6) { reloaded = true; await b.reload(); await b.locator(".ld-play").waitFor({ timeout: 15000 }); assert.equal(await b.locator(".ld-return").count(), 0, "刷新后应该还在自己座位"); await b.getByRole("button", { name: "规则" }).click(); await check(b, "规则"); await shot(b, "10-普通房-规则"); await b.locator(".ld-sheet header .ld-btn").click(); await a.locator(".ld-tools .ld-tool").first().click(); await check(a, "房间页"); assert(await a.evaluate(() => { const b = document.querySelector("#ld-room-actions button")!, r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), "房间页里的暂离、解散应该点得到"); await shot(a, "11-普通房-房间"); await a.locator(".ld-sheet header .ld-btn").click(); }
    if (!mid && await a.locator(".ld-tile").count() > 8) { mid = true; await shot(a, "12-普通房-房主中盘"); await shot(b, "13-普通房-玩家中盘"); await shot(nav, "14-普通房-向导中盘"); }
  });
  await b.locator(".ld-final").waitFor(); await a.waitForTimeout(600); await check(a, "结算"); await shot(a, "15-普通房-房主结算"); await shot(b, "16-普通房-玩家结算");
  await a.getByTestId("ld-again").click(); await a.getByTestId("ld-cancel").click(); await a.getByTestId("ld-again").click(); await a.getByTestId("ld-confirm").click(); await b.locator(".ld-lobby").waitFor();
  results.push(`普通房：三个人建房、加入、提异议、表态、打完整局${reloaded ? "、中途刷新回到座位" : ""}、结算、再来一局`); for (const p of pages) await p.context().close();
}
async function versus() {
  const pages = await open(["房主小张", "玩家小李", "玩家阿宁", "玩家大力"]), [a, b] = pages;
  await a.getByTestId("ld-mode-versus").click(); await a.locator(".ld-teams").waitFor(); await a.waitForTimeout(400); await check(a, "双队准备"); await shot(a, "30-双队-房主准备"); await shot(b, "31-双队-玩家准备");
  await a.getByTestId("ld-start").click(); for (const p of pages) await p.locator(".ld-play").waitFor(); let mid = false;
  await drive(pages.map((p, i) => [p, "一二三四"[i]]), async () => await a.locator(".ld-final").count() > 0, "双队", async () => { if (!mid && await a.locator(".ld-tile").count() > 9) { mid = true; await shot(a, "32-双队-房主中盘"); await shot(b, "33-双队-玩家中盘"); await shot(pages[3], "34-双队-玩家四中盘"); } });
  await a.waitForTimeout(600); await check(a, "双队结算"); await shot(a, "35-双队-结算"); results.push("双队：四个人分两队打完整局"); for (const p of pages) await p.context().close();
}
const intoParty = async (a: Page, rest: Page[]) => {
  await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20000 }); const url = base + "/?party=" + new URL(a.url()).searchParams.get("party"); for (const p of rest) { await p.goto(url); await p.locator(".party-lobby").waitFor(); }
  await a.locator('.party-games button[data-game="ld"]').click(); await a.waitForTimeout(300);
};
async function party() {
  const a = await phone("房主"), b = await phone("玩家"); await intoParty(a, [b]); await shot(a, "20-派对房-房主选游戏"); await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {});
  for (const p of [a, b]) await p.locator(".ld-lobby").waitFor({ timeout: 20000 }); await a.waitForTimeout(400); await check(a, "派对房准备"); await shot(a, "21-派对房-房主准备"); await shot(b, "22-派对房-玩家准备");
  await a.getByTestId("ld-start").click(); for (const p of [a, b]) await p.locator(".ld-play").waitFor(); let mid = false;
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".ld-final").count() > 0 || await a.locator(".party-result").count() > 0, "派对房", async () => { if (!mid && await a.locator(".ld-tile").count() > 6) { mid = true; await shot(a, "23-派对房-房主牌桌"); await shot(b, "24-派对房-玩家牌桌"); } });
  await shot(a, "25-派对房-看完整座岛"); await a.locator(".party-result").waitFor({ timeout: 30000 }); await b.locator(".party-result").waitFor({ timeout: 20000 }); await shot(a, "26-派对房-房主结算"); await shot(b, "27-派对房-玩家结算"); results.push("派对房：选游戏、开局、打完整局、回派对房结算"); await a.context().close(); await b.context().close();
}
let again = 0;
async function crowd(one?: string) {
  for (const mode of one ? [one] : ["standard", "versus"].filter(m => !process.env.LD_MODE || m === process.env.LD_MODE)) {
    const pages = await Promise.all(Array.from({ length: 10 }, (_, i) => phone("满座" + i))), a = pages[0]; await a.setViewportSize({ width: 390, height: 844 }); await intoParty(a, pages.slice(1)); await a.locator(".party-detail .party-start-button").click();
    await a.locator(".ld-lobby").waitFor({ timeout: 20000 }); await a.locator(".ld-seat").nth(9).waitFor(); await a.getByTestId("ld-mode-" + mode).click(); if (mode === "versus") { await a.locator(".ld-teams").waitFor(); if (await a.getByTestId("ld-start").isDisabled()) await a.getByRole("button", { name: "随机分队" }).click(); }
    await a.waitForTimeout(400); await check(a, `满座${mode}准备`); await shot(a, `40-满座-${mode}-准备`); await a.getByTestId("ld-start").click(); for (const p of pages) await p.locator(".ld-play").waitFor();
    // 前几块放完，再各挑一个给词的和拍板的量七种屏幕
    await drive(pages.map((p, i) => [p, String(i)]), async () => await a.locator(".ld-final").count() > 0 || await a.locator(".ld-tile").count() > 7 && (await Promise.all(pages.map(p => p.getByTestId("ld-word").count()))).some(Boolean), "满座" + mode);
    // 对抗局有时没放到 8 块就分出胜负，换一桌重来
    if (await a.locator(".ld-final").count()) { for (const p of pages) await p.context().close(); if (++again > 3) throw new Error("连着几局都太早结束"); await crowd(mode); continue; }
    for (const [role, sel] of [["向导", '[data-testid="ld-word"]'], ["拍板", '[data-testid="ld-place"]']]) {
      let p: Page | undefined; for (let i = 0; i < 100 && !p; i++) { for (const q of pages) if (await q.locator(sel).count()) p = q; await a.waitForTimeout(80); }
      if (!p) throw new Error("没等到" + role);
      if (role === "拍板") { const cells = p.locator(".ld-hit[data-open]"); for (const q of pages.slice(0, 5)) await q.locator(".ld-hit[data-open]").first().click().catch(() => {}); await cells.first().click().catch(() => {}); }
      for (const [w, h] of [[360, 640], [390, 664], [390, 844], [667, 375], [740, 360], [844, 390], [1366, 768]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); await check(p, `满座${mode}${role} ${w}×${h}`); await shot(p, `41-${mode}-${role}-${w}x${h}`); }
      await p.setViewportSize({ width: 390, height: 844 }); if (role === "向导") { await keyboard(p, "满座" + mode); await step(p); }
    }
    results.push(`满座：${mode} 十个人开着规则速览，七种屏幕版式`); for (const p of pages) await p.context().close();
  }
}
process.on("SIGTERM", () => { server.kill("SIGKILL"); process.exit(1); });
let fail: unknown;
try { for (const [k, run] of Object.entries({ normal, party, versus, crowd })) if (!only || only === k) await run(); } catch (e) { fail = e; }
await browser.close(); server.kill("SIGKILL");
for (const r of results) console.log("✓", r);
for (const l of layout) console.log("版式：", l);
for (const e of new Set(errors)) console.log("报错：", e);
if (fail) { console.error(fail); console.error("服务器最后几行：", readFileSync(join(data, "server.log"), "utf8").slice(-1500)); }
process.exit(fail || errors.length || layout.size ? 1 : 0);
