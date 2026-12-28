// 农场主浏览器验收：先 npm run build 再运行。两部手机，只用界面点击，电脑不代打。
//   AG_ONLY=normal / party / solo；AG_SET=family（不发手牌）/ water（灌溉）/ team（两人一队，另外两位是电脑）/ full / all（沼泽、父母、四季全开）/ draft / old（旧版牌）；AG_SIZE=390x844；AG_OUT 截图目录；AG_LIMIT 秒数上限。
// 每一步检查：不横向溢出、面板按钮在屏幕里、字不小于 12px、控制台零报错。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

const PORT = Number(process.env.AG_PORT ?? 3900 + Math.floor(Math.random() * 500)), base = `http://127.0.0.1:${PORT}`, only = process.env.AG_ONLY ?? "normal", set = process.env.AG_SET ?? "family";
const [width, height] = (process.env.AG_SIZE ?? "390x844").split("x").map(Number), out = process.env.AG_OUT ?? "/tmp/ag-shots", until = Date.now() + Number(process.env.AG_LIMIT ?? 540) * 1000;
mkdirSync(out, { recursive: true });
let seed = Number(process.env.AG_SEED ?? 7); const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const data = mkdtempSync(join(tmpdir(), "ag-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1" };
for (const k of ["AG", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] });
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [], layout = new Set<string>(), taken = new Set<string>(), asked = new Map<string, number>();
const phone = async (who: string) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: true, reducedMotion: process.env.AG_MOTION ? "no-preference" : "reduce" })).newPage();
  await p.addInitScript("globalThis.__name = f => f"); p.setDefaultTimeout(9000);
  p.on("pageerror", e => errors.push(`${who} 页面报错：${e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(`${who} 控制台：${m.text()}`); });
  p.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("pwa-lantern-192.png")) errors.push(`${who} HTTP ${r.status()}：${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${name}.png` }); };
async function check(p: Page, where: string) {
  for (const b of await p.evaluate(() => {
    const bad: string[] = [], app = document.querySelector<HTMLElement>(".ag-app"); if (!app) return bad;
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push("横向溢出"); if (app.getBoundingClientRect().bottom > innerHeight + 1) bad.push("底边出屏");
    const board = document.querySelector(".ag-board")?.getBoundingClientRect(); const nav = document.querySelector(".ag-nav")?.getBoundingClientRect(), seen = board && nav && innerWidth < 760 ? Math.round(Math.min(board.bottom, nav.top) - board.top) : 999; if (seen < (innerHeight < 600 ? 55 : 110)) bad.push(`行动板只露出 ${seen}px`);
    for (const b of document.querySelectorAll<HTMLElement>(".ag-ask .ag-btn.main,.ag-nav button:first-child")) { const r = b.getBoundingClientRect(); if (r.bottom > innerHeight + 1 || r.right > innerWidth + 1) bad.push("按钮出屏：" + b.textContent); }
    for (const b of document.querySelectorAll<HTMLElement>(".ag-app button")) if (b.offsetParent) if (b.scrollWidth > b.clientWidth + 2 && !b.closest(".ag-seats") && !b.matches(".ag-edge,.ag-tile,.ag-space")) bad.push("按钮字放不下：" + b.textContent!.slice(0, 20));
    for (const n of document.querySelectorAll<HTMLElement>(".ag-app *")) { const text = [...n.childNodes].filter(x => x.nodeType === 3).map(x => x.textContent!.trim()).join(""); if (!text) continue; if (parseFloat(getComputedStyle(n).fontSize) < 12) bad.push("字太小：" + text.slice(0, 12)); if (/\{\w+\}|undefined|NaN|[a-z]+\.[a-z]+[A-Z.]|<[A-Z]+>/.test(text)) bad.push("露出内部文字：" + text.slice(0, 40)); }
    return bad;
  })) layout.add(where + "：" + b);
}
/** 把底栏的每一页都打开看一眼，再点开里面第一张牌；自己和别人的农场都看。页面整个报错时会记下来。 */
async function tour(p: Page, where: string) {
  const told = p.locator("[data-testid=ag-reaped]"); if (await told.count()) await told.click();
  for (const seat of [0, 1]) {
    const name = p.locator(".ag-seats button").nth(seat); if (!await name.count()) continue; await name.click();
    for (const tab of await p.locator(".ag-nav button:not([data-testid=ag-undo]):enabled").allTextContents()) {
      await p.locator(".ag-nav button", { hasText: tab.replace(/\d+$/, "") }).first().click();
      if (!await p.locator(".ag-sheet").first().waitFor({ timeout: 4000 }).then(() => true, () => false)) { errors.push(`${where}：点「${tab}」没打开，页面写着 ${(await p.locator("body").innerText()).slice(0, 120)}`); return; }
      await check(p, where + "「" + tab + "」"); const card = p.locator(".ag-sheet button.ag-card").first();
      if (await card.count()) { await card.click(); await p.locator(".ag-one").waitFor({ timeout: 4000 }).catch(() => errors.push(`${where}：「${tab}」里的牌点不开`)); }
      while (await p.locator(".ag-sheet header button").count()) { await p.locator(".ag-sheet header button").last().click(); await p.waitForTimeout(60); }
    }
    if (await name.getAttribute("aria-pressed") === "true") await name.click();
  }
}
/** 挑一个能点的点下去。先处理面板，再派人。 */
const stuck = new Map<Page, number>();
async function step(p: Page): Promise<string> {
  // 乱点一直圈不出能付得起的牧场时，像真人那样点撤销重来
  if ((stuck.get(p) ?? 0) > 60) { stuck.set(p, 0); const undo = p.locator("[data-testid=ag-undo-all]:enabled,[data-testid=ag-undo]:enabled").last(); if (await undo.count()) { await undo.evaluate((b: HTMLElement) => b.click()); return "撤销重来"; } }
  const did = await p.evaluate(dice => {
    let k = 0; const rnd = () => dice[k++ % dice.length], q = (s: string) => [...document.querySelectorAll<HTMLButtonElement>(s)].filter(b => !b.disabled && b.offsetParent), pick = <T,>(x: T[]) => x[Math.floor(rnd() * x.length)];
    const go = document.querySelector<HTMLButtonElement>("[data-testid=ag-go]"), ask = document.querySelector<HTMLElement>("[data-testid=ag-ask],[data-testid=ag-draft],[data-testid=ag-parents]"), title = ask?.querySelector("h2")?.textContent ?? "";
    if (document.querySelector("[data-testid=ag-final]")) return "完";
    if (ask) {
      if (go && !go.disabled && rnd() < .8) { go.click(); return title + " → " + go.textContent; }
      const tiles = q(".ag-tile[data-mark=ask],button.ag-canal[data-state=can]"), cards = q(".ag-hand .ag-card:not([data-off]):not([data-picked]),.ag-parent:not([data-picked])"), options = q(".ag-ask .ag-option,.ag-ask .ag-market .ag-step button,.ag-ask .ag-seg button[aria-pressed=false]"), rest = q(".ag-ask .ag-btn").filter(b => b !== go);
      const all = [...tiles, ...cards, ...options]; if (all.length && (rnd() < .92 || !rest.length)) { const b = pick(all); b.click(); return title + " · " + (b.dataset.tile ?? b.dataset.canal ?? b.dataset.card ?? b.textContent)!.slice(0, 24); }
      if (rest.length) { const b = pick(rest); b.click(); return title + " · " + b.textContent; }
      const undo = q("[data-testid=ag-undo-all]")[0] ?? q("[data-testid=ag-undo]")[0]; if (undo) { undo.click(); return "撤销：" + title; } return "";
    }
    const send = q("[data-testid=ag-send]")[0]; if (send) { const name = send.closest("section")!.querySelector("h2")!.textContent; send.click(); return "派人去" + name; }
    const spaces = q(".ag-space[data-open]"); if (spaces.length) { pick(spaces).click(); return "看行动格"; } return "";
  }, Array.from({ length: 12 }, rnd));
  stuck.set(p, /·/.test(did) ? (stuck.get(p) ?? 0) + 1 : 0); return did;
}
const wait = (p: Page, s: string) => p.locator(s).first().waitFor();
async function settings(p: Page) {
  if (set !== "family" && set !== "team" && set !== "water") await p.click("[data-testid=ag-full]"); else await p.click("[data-testid=ag-family]");
  if (set === "team") { await p.click("[data-testid=ag-family]"); for (const n of [3, 4]) { await p.click("[data-testid=ag-add-bot]"); await p.locator(".ag-people-list li:not(.add)").nth(n - 1).waitFor(); } await p.locator(".ag-switch", { hasText: "两人一队" }).click(); await p.click("[data-testid=ag-swap]"); await p.click("[data-testid=ag-swap]"); }
  if (set === "old") await p.click("[data-testid=ag-old]");
  if (set === "water") await p.locator(".ag-switch", { hasText: "灌溉" }).click();
  if (set === "all") for (const t of ["沼泽农夫", "父母", "四季"]) await p.locator(".ag-switch", { hasText: t }).first().click();
  if (set === "draft") await p.locator(".ag-first-pick select").first().selectOption("9"); await p.waitForTimeout(300);
}
const pages: Page[] = [];
if (only === "party") {
  const a = await phone("房主"), b = await phone("玩家"); pages.push(a, b);
  for (const p of pages) await p.addInitScript(n => localStorage.setItem("party:name", n), p === a ? "阿禾" : "小麦");
  await a.goto(base + "/?party=new"); await wait(a, ".party-lobby"); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await wait(b, ".party-lobby");
  await a.locator('.party-games button[data-game="ag"]').click(); await a.waitForTimeout(300); await shot(a, "00-派对房-房主选游戏"); await a.locator(".party-detail .party-start-button").click();
  await wait(a, "[data-testid=ag-start]"); await wait(b, ".ag-app"); await settings(a); await check(a, "派对房房间"); await shot(a, "02-派对房-房主"); await shot(b, "03-派对房-玩家"); await a.click("[data-testid=ag-start]");
} else {
  const a = await phone("房主"); pages.push(a); await a.goto(base + "/?game=ag"); await shot(a, "01-入口"); await a.fill("input[autocomplete=nickname]", "阿禾"); await a.click("text=开一桌"); await wait(a, "[data-testid=ag-code]"); const code = await a.locator("[data-testid=ag-code]").textContent(); await wait(a, "[data-testid=ag-start]");
  if (only !== "solo") { const b = await phone("玩家"); pages.push(b); await b.goto(base + "/?game=ag"); await b.fill("input[autocomplete=nickname]", "小麦"); await b.fill("input[placeholder=房号]", code!); await b.click("text=进朋友的桌"); await wait(b, "text=等房主开始"); await shot(b, "02-房间-玩家"); }
  await settings(a); await check(a, "房间"); await shot(a, "02-房间-房主"); await a.click("[data-testid=ag-start]");
}
for (const p of pages) await wait(p, ".ag-play,.ag-early");
const trail: string[] = []; let idle = 0, steps = 0, round = "";
while (Date.now() < until) {
  let moved = false;
  for (const [n, p] of pages.entries()) {
    const kind = await p.evaluate(() => (document.querySelector(".ag-ask h2,.ag-draft h2")?.textContent ?? "") + "|" + (document.querySelector<HTMLElement>(".ag-ask")?.dataset.kind ?? "")); const did = await step(p); if (!did) continue;
    if (did === "完") { moved = true; idle = 99; break; }
    moved = true; steps++; trail.push(n + did); const [title, k] = kind.split("|"); if (title && !asked.has(title)) { asked.set(title, steps); await check(p, title); await shot(p, `q-${String(asked.size).padStart(2, "0")}-${k || "x"}-${title.replace(/[^\u4e00-\u9fa5]/g, "").slice(0, 10)}`); }
    if (process.env.AG_TRACE) console.log(n, did); await p.waitForTimeout(60);
    const r = await p.evaluate(() => document.querySelector(".ag-rounds i[data-now]")?.textContent ?? ""); if (r && r !== round) { round = r; await check(p, "第" + r + "轮"); if (/^(1|7|13)$/.test(r)) for (const x of pages) await tour(x, "第" + r + "轮"); if (/^(1|4|7|10|14)$/.test(r)) for (const [m, x] of pages.entries()) await shot(x, `r${r.padStart(2, "0")}-${m ? "玩家" : "房主"}`); }
  }
  if (idle >= 99) break; if (moved) idle = 0; else if (++idle > 200) { errors.push("卡住了，第 " + round + " 轮：" + JSON.stringify(await Promise.all(pages.map(p => p.evaluate(() => ({ 问: document.querySelector(".ag-ask h2")?.textContent, 灰: [...document.querySelectorAll<HTMLButtonElement>(".ag-dock button:disabled")].map(b => b.textContent), 亮: [...document.querySelectorAll<HTMLButtonElement>(".ag-dock button:enabled")].map(b => b.textContent), 状态: document.querySelector(".ag-status")?.textContent, 断: document.querySelector(".ag-offline,.ag-error")?.textContent })))) + "｜" + trail.slice(-8).join("；"))); await shot(pages[0], "stuck-0"); if (pages[1]) await shot(pages[1], "stuck-1"); break; } else await pages[0].waitForTimeout(120);
}
const done = await pages[0].locator("[data-testid=ag-final]").count(); if (done) for (const [n, p] of pages.entries()) { await wait(p, "[data-testid=ag-final]"); await check(p, "结算"); await shot(p, "z-结算-" + (n ? "玩家" : "房主")); }
if (done && only === "party") for (const [n, p] of pages.entries()) { await p.locator(".party-result").waitFor({ timeout: 25000 }); await shot(p, "zz-派对房结算-" + (n ? "玩家" : "房主")); }
console.log(JSON.stringify({ set, only, done: !!done, round, steps, asked: [...asked.keys()], errors: [...new Set(errors)].slice(0, 12), layout: [...layout].slice(0, 30) }, null, 1));
await browser.close(); server.kill(); process.exit(errors.length || !done ? 1 : 0);
