// 拉斯维加斯浏览器验收：先 npm run build 再运行。两部 390×844 手机，只用界面点击：
//   普通房：建房、加入、开局、打完、中途刷新、结算、再来一局。派对房：选游戏、开局、打完、回派对房结算。
//   满座：派对房 1 人加电脑坐满，开着「规则速览」，换着小屏和横屏量版式；三个版本各一遍。
// 每换一种画面就检查：没有横向溢出，牌桌一屏放下，骰子没出盘，字不小于 12px，控制台零报错。
// LV_ONLY=normal / party / crowd 只跑一段；LV_EDITION=royale/classic/new、LV_TILES=0/3/6、LV_MODS=1（林荫大道全开）、LV_SLOT=1；LV_OUT、LV_SEED、LV_SIZE=360x640 可改；LV_ALL=1 每种画面都截图。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const PORT = Number(process.env.LV_PORT ?? 4400 + Math.floor(Math.random() * 500)), base = `http://127.0.0.1:${PORT}`, only = process.env.LV_ONLY;
const [width, height] = (process.env.LV_SIZE ?? "390x844").split("x").map(Number), out = process.env.LV_OUT ?? "docs/las-vegas/screens";
mkdirSync(out, { recursive: true });
const pace = Number(process.env.LV_PACE ??= ".3"); // 动画和电脑一起调快，录屏时设 1
let seed = Number(process.env.LV_SEED ?? 7);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const data = mkdtempSync(join(tmpdir(), "lv-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1" };
for (const k of ["LV", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] });
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [], layout = new Set<string>(), results: string[] = [], taken = new Set<string>();
const phone = async (who: string) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: true })).newPage();
  await p.addInitScript(`globalThis.__name = f => f; globalThis.__lvPace = ${pace}`); // tsx 给页面里的函数加的壳
  p.setDefaultTimeout(8000);
  // 冷启动时大厅资源加载可能超过交互超时，点击仍限 8 秒。
  p.setDefaultNavigationTimeout(45000);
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
    const out: string[] = [], root = document.querySelector<HTMLElement>(".lv-app"); if (!root) return out;
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横向溢出");
    if (root.getBoundingClientRect().bottom > innerHeight + 1) out.push("底边超出屏幕");
    const play = document.querySelector<HTMLElement>(".lv-play"); if (play && play.scrollHeight > play.clientHeight + 2) out.push(`牌桌放不下，多 ${play.scrollHeight - play.clientHeight}px`);
    const dock = document.querySelector<HTMLElement>(".lv-dock"); if (dock && (dock.scrollHeight > dock.clientHeight + 1 || dock.getBoundingClientRect().bottom > innerHeight + 1)) out.push("操作台放不下");
    for (const c of document.querySelectorAll<HTMLElement>(".lv-casino")) {
      const r = c.getBoundingClientRect(), who = c.querySelector("strong")!.textContent; if (r.height < 50) out.push(`${who}只剩 ${Math.round(r.height)}px 高`);
      const lot = c.querySelector<HTMLElement>(".lv-lot"); if (lot) { const box = lot.getBoundingClientRect(), low = Math.max(0, ...[...lot.querySelectorAll(".lv-group")].map(g => g.getBoundingClientRect().bottom - box.bottom)); if (low > 2) out.push(`${who}门口骰子放不下，多 ${Math.round(low)}px，${lot.dataset.n} 家`); }
      const bar = c.querySelector<HTMLElement>(".lv-tile"); if (bar && bar.scrollWidth > bar.clientWidth + 1) out.push(`玩法条放不下：${bar.textContent}`);
      const bills = c.querySelector(".lv-bills")?.getBoundingClientRect(), name = c.querySelector("strong")!.getBoundingClientRect(); if (bills?.width && bills.top < name.bottom - 4 && bills.left < name.right - 1) out.push(`${who}钞票盖住店名`); const last = c.querySelector(".lv-slotted:last-child .lv-bill")?.getBoundingClientRect(); if (last && last.right > r.right + 2) out.push(`${who}钞票出门面`);
    }
    for (const n of document.querySelectorAll<HTMLElement>(".lv-seat > span")) if (n.scrollWidth > n.parentElement!.clientWidth - 8) { out.push(`座位放不下：${n.parentElement!.textContent}`); break; }
    const tray = document.querySelector(".lv-tray"), box = tray?.getBoundingClientRect(); if (box) for (const d of tray!.querySelectorAll<HTMLElement>(".lv-die")) { const r = d.getBoundingClientRect(); if (d.offsetWidth < 16 || r.left < box.left - 1 || r.right > box.right + 1) { out.push(`骰子出盘或太小：${d.offsetWidth}px`); break; } }
    for (const b of document.querySelectorAll<HTMLElement>(".lv-app button")) {
      const r = b.getBoundingClientRect(); if (!r.width || b.closest(".lv-picks")) continue; if (r.left < -1 || r.right > innerWidth + 1) out.push(`按钮出屏：${b.textContent}`);
      if (b.scrollWidth > b.clientWidth + 2 && !b.matches(".lv-casino, .lv-seat, .lv-set")) out.push(`按钮字放不下：${b.textContent}`);
    }
    for (const el of document.querySelectorAll<HTMLElement>(".lv-app *")) if (!el.closest("svg") && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12) { out.push(`字小于 12px：${el.className || el.tagName} ${el.textContent!.slice(0, 12)}`); break; }
    return out;
  });
  for (const b of bad) layout.add(`${where}：${b}`);
}

/** 这一刻界面上能点的，按优先顺序挑一个，真点下去。返回点了什么。 */
async function step(p: Page): Promise<string> {
  const did = await p.evaluate(dice => {
    let k = 0; const rnd = () => dice[k++ % dice.length], q = (s: string) => [...document.querySelectorAll<HTMLButtonElement>(s)].filter(b => !b.disabled);
    document.querySelectorAll("[data-auto]").forEach(n => n.removeAttribute("data-auto"));
    const one = (s: string, name = s) => { const l = q(s); if (!l.length) return ""; const b = l[Math.floor(rnd() * l.length)]; b.dataset.auto = ""; return `${name} ${b.textContent}`; };
    if (document.querySelector(".lv-confirm[open]")) return one('[data-testid="lv-confirm"]', "确认选择");
    if (document.querySelector(".lv-mask")) return one(".lv-sheet header .lv-btn", "关闭"); const ready = one('[data-testid="lv-ready"]', "看完"); if (ready) return ready;
    if (!document.querySelector(".lv-dock[data-hot]")) return "";
    if (rnd() < .12) { const r = one('.lv-btns .lv-btn:not(.main):not([data-testid="lv-back"])', "旁边"); if (r) return r; }
    return one('[data-testid="lv-main"]', "确认") || (document.querySelector(".lv-set[data-face]") && !document.querySelector('.lv-set[aria-pressed="true"]') ? "" : one(".lv-casino[data-target]:not([data-aim])", "点赌场")) || one('.lv-set[data-face][aria-pressed="false"]', "点数") || one('.lv-pick[aria-pressed="false"]', "挑") || one('.lv-medals button[aria-pressed="false"]', "奖牌") || one(".lv-casino[data-target]", "点赌场") || one(".lv-btns .lv-btn.main", "大按钮") || one(".lv-btns .lv-btn", "旁边");
  }, Array.from({ length: 12 }, rnd));
  if (!did) return "";
  await p.locator("[data-auto]").first().click({ timeout: 1500 }); return did;
}
const title = (p: Page) => p.evaluate(() => document.querySelector(".lv-dock h2")?.textContent ?? "");
async function drive(pages: [Page, string][], until: () => Promise<boolean>, tag: string, each?: () => Promise<void>, beforeStep?: () => Promise<void>) {
  let idle = Date.now(), n = 0, last = "", heads = ""; const seen = new Set<string>();
  while (!await until()) {
    await beforeStep?.();
    let acted = false;
    for (const [p, who] of pages) {
      const head = await title(p), key = head.replace(/\d+/g, "#");
      if (head && !seen.has(who + key)) { seen.add(who + key); await check(p, `${tag}${who} ${head}`); if (process.env.LV_ALL) await shot(p, `${tag}${who}-${String(++n).padStart(2, "0")}-${key.replace(/[^\p{L}#]/gu, "").slice(0, 16)}`); }
      try { const did = await step(p); if (did) { if (who + head + did !== last) { last = who + head + did; acted = true; } if (process.env.LV_DEBUG) console.log(Math.round(performance.now()), who, head, "→", did); } } catch (e) { if (process.env.LV_DEBUG) console.log(who, String(e).slice(0, 160)); /* 画面正在变，下一圈再试 */ }
    }
    // 电脑多时好几回合都不用自己动手，操作台上的话在变就算有进展
    const now = (await Promise.all(pages.map(([p]) => title(p)))).join(); if (now !== heads) { heads = now; idle = Date.now(); }
    if (acted) idle = Date.now(); else await pages[0][0].waitForTimeout(80);
    if (Date.now() - idle > 60_000) { for (const [p, who] of pages) await p.screenshot({ path: `${out}/卡住-${who}.png` }); throw new Error(tag + "60 秒没有进展"); }
    await each?.();
  }
}
const mine = async (p: Page) => !await p.locator('dialog[open]').count() && await p.locator('.lv-play[data-phase="place"] .lv-dock[data-hot] .lv-set:not(:disabled)').count() > 0;
/** 按环境变量选版本。 */
async function options(p: Page, ed = process.env.LV_EDITION ?? "royale", tiles = process.env.LV_TILES ?? "3", mods = !!process.env.LV_MODS) {
  const to = async (sel: string, attr: string) => { const l = p.locator(sel); if (await l.getAttribute(attr) === "true") return; await l.click(); await p.locator(`${sel}[${attr}="true"]`).waitFor(); };
  await to(`[data-testid="lv-ed-${ed}"]`, "aria-pressed"); if (ed === "royale") await to(`[data-testid="lv-tiles-${tiles}"]`, "aria-pressed"); if (ed === "new" && process.env.LV_SLOT !== "0") await to('.lv-switch:has-text("老虎机")', "aria-checked");
  if (ed === "classic" && mods) { await p.locator(".lv-mods summary").click(); for (const m of ["notes", "big", "kick", "slot", "bonus", "action"]) if (await p.getByTestId("lv-mod-" + m).isEnabled()) await to(`[data-testid="lv-mod-${m}"]`, "aria-checked"); }
}

async function normal() {
  const a = await phone("房主"), b = await phone("玩家");
  await a.goto(base + "/?game=lv"); await a.locator(".lv-entry").waitFor({ timeout: 20000 }); await check(a, "入口"); await shot(a, "01-入口");
  await a.locator(".lv-entry input").first().fill("房主小张"); await a.getByRole("button", { name: "开一桌" }).click(); await a.locator('.lv-people b:has-text("房主小张")').waitFor();
  await b.goto(`${base}/?game=lv&room=${await a.getByTestId("lv-code").textContent()}`); await b.locator(".lv-sit input").fill("玩家小李"); await b.locator(".lv-sit .lv-btn").click(); await a.locator('.lv-people b:has-text("玩家小李")').waitFor();
  for (let n = 3; n < 3 + Number(process.env.LV_BOTS ?? 1); n++) { await a.getByTestId("lv-add-bot").click(); await a.locator(`.lv-people li:not(.add):nth-child(${n})`).waitFor(); }
  // 转交前先看后果，返回后房主仍然能开局。
  await a.getByRole("button", { name: "给房主" }).first().click();
  await a.getByTestId("lv-cancel").waitFor();
  await shot(a, "02a-转交确认");
  await a.getByTestId("lv-cancel").click();
  assert.equal(await b.getByTestId("lv-start").count(), 0);
  await options(a); await a.waitForTimeout(400); await check(a, "准备"); await shot(a, "02-普通房-房主准备"); await shot(b, "03-普通房-玩家准备");
  await a.getByTestId("lv-start").click(); for (const p of [a, b]) await p.locator(".lv-play").waitFor();
  await a.locator(".lv-top a").click();
  await a.getByTestId("lv-cancel").click();
  assert.equal(await a.locator(".lv-play").count(), 1);
  let picked = false, reloaded = false, rest = false, checkedPass = false;
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".lv-final").count() > 0, "普通房", async () => {
    if (!picked) for (const p of [a, b]) if (!picked && await mine(p) && await p.locator(".lv-strip .lv-die").count() > 12) { picked = true; await shot(a, "04-普通房-房主牌桌"); await shot(b, "05-普通房-玩家牌桌"); await p.locator('.lv-set[data-face]:not(:disabled)').first().click(); await shot(p, "06-普通房-选好点数");
      const aim = p.locator(".lv-casino[data-aim]");
      if (await aim.count()) {
        await aim.click();
        await p.locator(".lv-sheet").waitFor();
        await p.locator(".lv-sheet header button").click();
        assert.equal(await aim.count(), 1, "查看赌场不能落骰或清掉选择");
      }
    }
    if (!rest && await b.getByTestId("lv-ready").count()) { rest = true; await shot(b, "07-普通房-本轮结果"); }
    if (!reloaded && /2／/.test(await b.locator("h1").textContent() ?? "") && await b.locator(".lv-seat").count()) { reloaded = true; await b.reload(); await b.locator(".lv-play").waitFor({ timeout: 15000 }); assert.equal(await b.locator(".lv-return").count(), 0, "刷新后应该还在自己座位"); await b.locator(".lv-casino").nth(0).click(); await b.locator(".lv-sheet").waitFor(); await check(b, "看赌场"); await shot(b, "08-普通房-看赌场"); await a.getByRole("button", { name: "规则" }).click(); await check(a, "规则页"); await shot(a, "09-普通房-看规则"); }
  }, async () => {
    if (!checkedPass && (process.env.LV_EDITION ?? "royale") === "royale") for (const p of [a, b]) {
      if (!await p.locator('[data-testid="lv-pass"]:enabled').count() || await p.locator("dialog[open]").count()) continue;
      const before = await p.locator(".lv-tray [data-die]").evaluateAll(ds => ds.map(d => d.getAttribute("data-f")));
      const chips = await p.locator('[data-goal="chips"]').allTextContents();
      await p.getByTestId("lv-pass").click();
      await p.getByTestId("lv-cancel").waitFor();
      await shot(p, "05a-筹码确认");
      await p.getByTestId("lv-cancel").click();
      assert.deepEqual(await p.locator('[data-goal="chips"]').allTextContents(), chips);
      assert.deepEqual(await p.locator(".lv-tray [data-die]").evaluateAll(ds => ds.map(d => d.getAttribute("data-f"))), before);
      checkedPass = true;
      break;
    }
  });
  assert(reloaded); await b.locator(".lv-final").waitFor(); await a.locator(".lv-final[data-done]").waitFor({ timeout: 20000 }); await a.waitForTimeout(700); await check(a, "结算"); await shot(a, "11-普通房-房主结算"); await shot(b, "12-普通房-玩家结算");
  if ((process.env.LV_EDITION ?? "royale") === "royale") assert(checkedPass, "应能取消花筹码跳过");
  await a.getByTestId("lv-again").click();
  await a.getByTestId("lv-cancel").click();
  assert.equal(await b.locator(".lv-final").count(), 1);
  await a.getByTestId("lv-again").click();
  await a.getByTestId("lv-confirm").click();
  await b.locator(".lv-lobby").waitFor(); results.push("普通房：建房、加入、打完整局、中途刷新回到座位、结算、再来一局"); await a.context().close(); await b.context().close();
}
async function party() {
  const a = await phone("房主"), b = await phone("玩家");
  await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20000 }); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor();
  await a.locator('.party-games button[data-game="lv"]').click(); await a.waitForTimeout(300); await shot(a, "20-派对房-房主选游戏"); await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {});
  for (const p of [a, b]) await p.locator(".lv-lobby").waitFor({ timeout: 20000 }); await options(a); await a.waitForTimeout(400); await check(a, "派对房准备"); await shot(a, "21-派对房-房主准备"); await shot(b, "22-派对房-玩家准备");
  await a.getByTestId("lv-start").click(); for (const p of [a, b]) await p.locator(".lv-play").waitFor(); let table = false;
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".party-result").count() > 0, "派对房", async () => { if (!table) for (const p of [a, b]) if (!table && await mine(p) && await p.locator(".lv-strip .lv-die").count() > 14) { table = true; await shot(a, "23-派对房-房主牌桌"); await shot(b, "24-派对房-玩家牌桌"); } });
  await b.locator(".party-result").waitFor({ timeout: 20000 }); await shot(a, "25-派对房-房主结算"); await shot(b, "26-派对房-玩家结算"); results.push("派对房：选游戏、开局、打完整局、回派对房结算"); await a.context().close(); await b.context().close();
}
async function crowd() {
  for (const [ed, tiles, n] of ([["royale", "6", 5], ["classic", "0", 7], ["new", "0", 6], ["classic", "0", 8]] as const).filter(x => !process.env.LV_N || String(x[2]) === process.env.LV_N)) {
    const a = await phone("满座" + n), tag = `满座-${ed}${n}`; await a.setViewportSize({ width: 390, height: 844 }); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20000 });
    await a.locator('.party-games button[data-game="lv"]').click(); await a.waitForTimeout(300); await a.locator(".party-detail .party-start-button").click(); await a.locator(".lv-lobby").waitFor({ timeout: 20000 });
    for (let c = 1; c < n; c = await a.locator(".lv-people li:not(.add)").count()) { await a.getByTestId("lv-add-bot").click(); await a.locator(`.lv-people li:not(.add):nth-child(${c + 1})`).waitFor(); await a.waitForTimeout(150); }
    await options(a, ed, tiles, true).catch(async e => { await a.screenshot({ path: `${out}/卡住-准备.png` }); throw e; }); await a.getByTestId("lv-start").click(); await a.locator(".lv-play").waitFor(); await a.locator(".party-brief-bar").waitFor();
    // 场上骰子多、又轮到自己挑点数时最挤
    const until = Date.now() + 90_000; while (Date.now() < until && !(await mine(a) && await a.locator(".lv-strip .lv-die").count() > n * 4)) { try { await step(a); } catch { /* 画面在变 */ } await a.waitForTimeout(60); }
    await a.waitForTimeout(500);
    for (const [w, h] of [[360, 640], [390, 664], [390, 844], [667, 375], [740, 360], [844, 390], [1366, 768]]) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(200); await check(a, `${tag} ${w}×${h}`); await shot(a, `40-${tag}-${w}x${h}`); }
    results.push(`满座：${ed} ${n} 人开着规则速览，七种屏幕版式`); await a.context().close();
  }
}
process.on("SIGTERM", () => { server.kill("SIGKILL"); process.exit(1); });
let fail: unknown;
try { if (!only || only === "normal") await normal(); if (!only || only === "party") await party(); if (!only || only === "crowd") await crowd(); } catch (e) { fail = e; }
await browser.close(); server.kill("SIGKILL");
for (const r of results) console.log("✓", r);
for (const l of layout) console.log("版式：", l);
for (const e of new Set(errors)) console.log("报错：", e);
if (fail) { console.error(fail); console.error("服务器最后几行：", readFileSync(join(data, "server.log"), "utf8").split("关闭此窗口即停止服务器。").pop()); }
process.exit(fail || errors.length || layout.size ? 1 : 0);
