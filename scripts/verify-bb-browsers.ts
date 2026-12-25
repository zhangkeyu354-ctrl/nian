// 炸弹克星浏览器验收：先 npm run build 再运行。390×844 手机，只用真的点按：
//   normal 两部手机加电脑：建房、加入、选关、看任务、打完、中途刷新、发表情、看规则、结算、下一关。party 派对房打完一局。
//   crowd 派对房坐满五人，换八种屏幕量版式。missions 一关一关打：BB_M=9,10,11 指定关，不写就全部；BB_BOTS 几个电脑。
// 每换一种画面就检查：没有横向溢出，线架、按钮不出屏、不被盖住，字不小于 12px，控制台零报错。
// BB_ONLY、BB_OUT、BB_SEED、BB_SIZE=360x640、BB_PACE=1（正常速度）、BB_ALL=1（每种画面都截图）、BB_DEBUG=1。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";
import { mission, MISSIONS } from "../packages/bomb-busters/src/engine.ts";

const PORT = Number(process.env.BB_PORT ?? 5000 + Math.floor(Math.random() * 500)), base = `http://127.0.0.1:${PORT}`, only = process.env.BB_ONLY;
const [width, height] = (process.env.BB_SIZE ?? "390x844").split("x").map(Number), out = process.env.BB_OUT ?? "docs/bomb-busters/screens";
mkdirSync(out, { recursive: true });
const pace = Number(process.env.BB_PACE ??= ".2"); // 演出和电脑一起调快
let seed = Number(process.env.BB_SEED ?? 7);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const data = mkdtempSync(join(tmpdir(), "bb-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1" };
for (const k of ["BB", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] });
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [], layout = new Set<string>(), results: string[] = [], taken = new Set<string>();
const phone = async (who: string) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: true })).newPage();
  await p.addInitScript(`globalThis.__name = f => f; globalThis.__bbPace = ${pace}`);
  p.setDefaultTimeout(8000); p.setDefaultNavigationTimeout(45000);
  p.on("pageerror", e => errors.push(`${who} 页面报错：${e.stack ?? e.message}`));
  p.on("console", m => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(`${who} 控制台：${m.text()}`); });
  p.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("pwa-lantern-192.png")) errors.push(`${who} HTTP ${r.status()}：${r.url()}`); });
  return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.waitForTimeout(150); await p.screenshot({ path: `${out}/${name}.png` }); };
async function check(p: Page, where: string) {
  const bad = await p.evaluate(() => {
    const out: string[] = [], root = document.querySelector<HTMLElement>(".bb-app"); if (!root) return out; const all = (q: string) => [...document.querySelectorAll<HTMLElement>(q)], box = (n: Element) => n.getBoundingClientRect(), short = innerWidth < 560 && innerHeight < 541;
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横向溢出"); if (box(root).bottom > innerHeight + 1) out.push("底边超出屏幕");
    const stands = document.querySelector<HTMLElement>(".bb-stands"), dock = document.querySelector<HTMLElement>(".bb-dock"), left = document.querySelector<HTMLElement>(".bb-left");
    if (dock && !short && (box(dock).bottom > innerHeight + 1 || dock.scrollHeight > dock.clientHeight + 1)) out.push("操作台放不下"); if (stands && !short && stands.scrollHeight > stands.clientHeight + 2) out.push(`线架要滚动 ${stands.scrollHeight - stands.clientHeight}px`); if (left && left.scrollHeight > left.clientHeight + 2) out.push(`左边放不下 ${left.scrollHeight - left.clientHeight}px`);
    for (const t of all(".bb-stand .bb-tile, .bb-num, .bb-go .bb-btn")) { const r = box(t); if (r.left < -1 || r.right > innerWidth + 1) { out.push(`出屏：${t.className}`); break; } }
    const rows = all(".bb-stand .bb-row").map(box); rows.forEach((r, i) => rows.forEach((q, j) => { if (i < j && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 4 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 3) out.push("线架叠在一起"); }));
    const plate = document.querySelector<HTMLElement>(".bb-plate"); if (plate && plate.scrollHeight > plate.clientHeight + 3) out.push(`面板的字放不下：${plate.textContent}`); if (plate && [...plate.children].some(c => box(c).right > box(plate).right + 1)) out.push(`面板右边被切掉：${plate.textContent}`); const more = document.querySelector<HTMLElement>(".bb-more"); if (more && more.scrollWidth > more.clientWidth + 1) out.push(`关名放不下：${more.textContent}`);
    for (const w of all(".bb-stands .bb-who")) if (w.scrollWidth > w.clientWidth + 2) out.push(`名牌放不下：${w.textContent}`);
    for (const b of all(".bb-app button")) { const r = box(b); if (!r.width || b.matches(".bb-tile") || b.closest(".bb-gears, .bb-chips, .bb-roles, .bb-picks[data-many]")) continue; if (r.left < -1 || r.right > innerWidth + 1) out.push(`按钮出屏：${b.textContent}`); if (b.scrollWidth > b.clientWidth + 2) out.push(`按钮字放不下：${b.textContent}`); }
    for (const el of all(".bb-app *")) if (!el.closest("svg, .bb-tags") && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12 && box(el).width) { out.push(`字小于 12px：${el.className || el.tagName} ${el.textContent!.slice(0, 12)}`); break; }
    return [...new Set(out)];
  });
  for (const b of bad) layout.add(`${where}：${b}`);
}
/** 几部手机各自看得见的线，合起来就是答案：验收要打到过关，不靠运气 */
const known = new Map<string, string>();
/** 这一刻界面上能点的挑一个，按真的坐标点下去 */
async function step(p: Page): Promise<string> {
  const see = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".bb-stand .bb-tile")].flatMap(t => t.dataset.k === "h" ? [] : [[t.dataset.wire!, t.dataset.k === "b" ? t.querySelector(".bb-body > b")!.textContent! : t.dataset.k!]])); for (const [k, v] of see) known.set(k, v);
  const did = await p.evaluate(([dice, list]) => {
    let k = 0; const rnd = () => (dice as number[])[k++ % 8], ans = new Map(list as [string, string][]), all = (s: string) => [...document.querySelectorAll<HTMLElement>(s)].filter(b => !(b as HTMLButtonElement).disabled && b.getClientRects().length > 0), hit = (b: HTMLElement | undefined) => { if (!b) return null; b.scrollIntoView({ block: "nearest", inline: "nearest" }); const t = b.matches(".bb-tile") ? b.querySelector(".bb-body")! : b, r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, what: `${b.className} ${b.getAttribute("aria-label") ?? b.textContent}` }; }, one = (s: string) => { const l = all(s); return hit(l[Math.floor(rnd() * l.length)]); };
    if (document.querySelector(".bb-mask")) { const go = all(".bb-gearcard ~ .main"); return go.length ? hit(go[0]) : one(".bb-sheet > header button"); }
    if (document.querySelector(".bb-brief")) return (rnd() < .3 ? one('.bb-roles button[aria-pressed="false"]') : null) ?? one('[data-testid="bb-ready"]'); const table = document.querySelector<HTMLElement>(".bb-table"); if (!table || table.dataset.playing) return null;
    const val = (t: HTMLElement) => ans.get(t.dataset.wire!) ?? t.querySelector('.bb-tags [data-k="n"]')?.textContent?.replace("黄", "y"), own = all('.bb-hand .bb-tile[data-state="ok"]'), their = all('.bb-stands .bb-tile[data-state="ok"]'), on = all('.bb-hand .bb-tile[data-state="on"]'), go = all('[data-testid="bb-go"]:not([disabled])'), turn = !!table.dataset.turn;
    if (go.length) return hit(go[0]); if (!turn) return rnd() < .02 ? one(".bb-gear[data-can]") : null;
    if (!on.length && !document.querySelector(".bb-dock[data-ask], .bb-go .bb-btn:not(.main)")) { const good = all('.bb-chip[data-tone="good"]'); if (good.length && rnd() < .8) return hit(good[0]); if (rnd() < .12) { const g = one(".bb-gear[data-can]"); if (g) return g; } const sure = own.find(o => their.some(t => val(t) && val(t) === val(o))); if (sure) return hit(sure); if (rnd() < .3) { const c = one('.bb-chip:not([data-tone="red"])'); if (c) return c; } }
    if (all(".bb-picks button").length && !document.querySelector('.bb-picks [aria-pressed="true"]')) return one(".bb-picks button"); if (all(".bb-seats button").length && !document.querySelector('.bb-seats [aria-pressed="true"]')) return one(".bb-seats button");
    if (/再点自己一根/.test(document.querySelector(".bb-line p")?.textContent ?? "")) { const l = own.filter(t => t.dataset.state !== "on"); if (l.length) return hit(l[Math.floor(rnd() * l.length)]); }
    if (document.querySelector('.bb-stands .bb-tile[data-state="on"]')) { if (all(".bb-vals button").length && !document.querySelector('.bb-vals [aria-pressed="true"]')) return one(".bb-vals button"); } const half = document.querySelector('.bb-stands .bb-tile[data-state="on"]')?.closest('.bb-row'); if (half) { const l = their.filter(t => half.contains(t)); if (l.length) return hit(l[Math.floor(rnd() * l.length)]); }
    const v = on.map(val), safe = their.filter(t => val(t) && v.includes(val(t))); if (on.length && safe.length) return hit(safe[0]);
    if (all(".bb-vals button").length && !document.querySelector('.bb-vals [aria-pressed="true"]')) return one(".bb-vals button"); 
    if (all(".bb-cell[data-pick], .bb-node:not(:disabled)[data-pick]").length) return one(".bb-cell[data-pick], .bb-node[data-pick]"); 
    if (own.length && (!on.length || !their.length || rnd() < .15)) return hit(own[Math.floor(rnd() * own.length)]); if (their.length) { const soft = their.filter(t => val(t) !== "r"); return hit((soft.length ? soft : their)[Math.floor(rnd() * (soft.length || their.length))]); } return one(".bb-chip") ?? one(".bb-go .bb-btn");
  }, [Array.from({ length: 8 }, rnd), [...known]] as [number[], [string, string][]]);
  if (!did) return ""; await p.touchscreen.tap(did.x, did.y); return did.what;
}
const title = (p: Page) => p.evaluate(() => document.querySelector(".bb-line p")?.textContent ?? document.querySelector(".bb-brief, .bb-final, .bb-lobby")?.className ?? ""), marks = (p: Page) => p.evaluate(() => { const t = document.querySelector<HTMLElement>(".bb-table"); return t ? t.dataset.seq + (document.querySelector(".bb-line p")?.textContent ?? "") : document.querySelector(".bb-app")?.getAttribute("data-bb-stage") + (document.querySelector(".bb-ready [data-ok]") ? "1" : ""); });
async function drive(pages: [Page, string][], until: () => Promise<boolean>, tag: string, each?: () => Promise<void>) {
  let idle = Date.now(), n = 0, heads = ""; const seen = new Set<string>(); known.clear();
  while (!await until()) {
    await each?.();
    for (const [p, who] of pages) {
      const head = await title(p), key = head.replace(/\d+/g, "#").replace(/(钳子|螺丝|电池|扳手|保险丝|胶布|房主小张|玩家小李|你)/g, "某"), hot = await p.locator(".bb-table[data-turn], .bb-brief").count();
      if (head && hot && !seen.has(who + key)) { seen.add(who + key); await check(p, `${tag}${who} ${head}`); if (process.env.BB_ALL) await shot(p, `${tag}${who}-${String(++n).padStart(2, "0")}-${key.replace(/[^\p{L}#]/gu, "").slice(0, 16)}`); }
      try { const did = await step(p); if (did && process.env.BB_DEBUG) console.log(Math.round(performance.now()), who, head, "→", did); } catch (e) { if (process.env.BB_DEBUG) console.log(who, String(e).slice(0, 160)); /* 画面正在变，下一圈再试 */ }
    }
    const now = (await Promise.all(pages.map(([p]) => marks(p)))).join(); if (now !== heads) { heads = now; idle = Date.now(); }
    await pages[0][0].waitForTimeout(30);
    if (Date.now() - idle > 25_000) { for (const [p, who] of pages) await p.screenshot({ path: `${out}/卡住-${tag}-${who}.png` }); throw new Error(tag + " 25 秒没有进展：" + now); }
  }
}
const myTurn = async (p: Page) => await p.locator('.bb-table[data-turn][data-step="turn"]').count() > 0, tap = async (p: Page, id: string) => { await p.getByTestId(id).click(); };
const pickMission = async (p: Page, m: number) => { await tap(p, "bb-mission"); await tap(p, "bb-m-" + m); await tap(p, "bb-pick"); await p.locator(".bb-mask").waitFor({ state: "detached" }); await p.locator(`.bb-ticket strong:has-text("第 ${m} 关")`).waitFor(); };
const bots = async (p: Page, upTo: number) => { for (let n = await p.locator(".bb-people li:not(.add)").count(); n < upTo; n++) { await tap(p, "bb-add-bot"); await p.locator(`.bb-people li:not(.add):nth-child(${n + 1})`).waitFor(); } };
const over = async (p: Page) => await p.locator(".bb-final").count() > 0;

async function normal() {
  const a = await phone("房主"), b = await phone("玩家"), m = Number(process.env.BB_M ?? 4);
  await a.goto(base + "/?game=bb"); await a.locator(".bb-entry").waitFor({ timeout: 20000 }); await a.waitForTimeout(900); await check(a, "入口"); await shot(a, "01-入口");
  await a.locator(".bb-form input").first().fill("房主小张"); await a.getByRole("button", { name: "开一桌" }).click(); await a.locator('.bb-people b:has-text("房主小张")').waitFor();
  await b.goto(`${base}/?game=bb&room=${await a.getByTestId("bb-code").textContent()}`); await b.locator(".bb-sit input").fill("玩家小李"); await b.locator(".bb-sit .bb-btn").click(); await a.locator('.bb-people b:has-text("玩家小李")').waitFor();
  await bots(a, 2 + Number(process.env.BB_BOTS ?? 2)); await tap(a, "bb-mission"); await a.waitForTimeout(400); await check(a, "选关"); await shot(a, "02-选关"); await a.locator(".bb-sheet > header button").click(); await pickMission(a, m); assert.equal(await b.getByTestId("bb-start").count(), 0);
  await a.waitForTimeout(500); await check(a, "准备"); await check(b, "玩家准备"); await shot(a, "03-普通房-房主准备"); await shot(b, "04-普通房-玩家准备");
  await tap(a, "bb-start"); for (const p of [a, b]) await p.locator(".bb-brief").waitFor(); await a.waitForTimeout(500); await check(a, "任务单"); await shot(a, "05-任务单");
  let table = false, reloaded = false;
  await drive([[a, "房主"], [b, "玩家"]], () => over(a), "普通房", async () => {
    if (!table && await myTurn(b)) { table = true; await shot(a, "06-普通房-房主牌桌"); await shot(b, "07-普通房-玩家牌桌"); await a.locator(".bb-talk").click(); await a.locator(".bb-emotes button").first().click(); await b.locator(".bb-emote").first().waitFor(); await shot(b, "08-普通房-表情"); }
    if (table && !reloaded) { reloaded = true; await b.reload(); await b.locator(".bb-table").waitFor({ timeout: 15000 }); assert.equal(await b.locator(".bb-return").count(), 0, "刷新后应该还在自己座位"); await a.getByRole("button", { name: "规则" }).click(); for (const [i, t] of ["怎么玩", "装备", "全部关卡"].entries()) { await a.getByRole("tab", { name: t }).click(); await a.waitForTimeout(250); await check(a, "规则-" + t); await shot(a, `09-规则-${i + 1}`); } await a.locator(".bb-sheet > header button").click(); }
  });
  assert(reloaded, "应该刷新过"); await b.locator(".bb-final").waitFor({ timeout: 20000 }); await a.waitForTimeout(600); await check(a, "结算"); await shot(a, "11-普通房-房主结算"); await shot(b, "12-普通房-玩家结算"); assert.equal(await b.locator(".bb-final .main").count(), 0);
  const win = await a.locator(".bb-final[data-win]").count() > 0; await tap(a, win ? "bb-next" : "bb-again"); await b.locator(".bb-brief").waitFor(); results.push(`普通房第 ${m} 关：建房、加入、选关、打完（${win ? "过了" : "没过"}）、中途刷新回到座位、表情、规则、结算、接着打`); await a.context().close(); await b.context().close();
}
const partyRoom = async (a: Page) => { await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20000 }); }, pickGame = async (a: Page) => { await a.locator('.party-games button[data-game="bb"]').click(); await a.waitForTimeout(300); await shot(a, "20-派对房-房主选游戏"); await a.locator(".party-detail .party-start-button").click(); };
async function party() {
  const a = await phone("房主"), b = await phone("玩家"); await partyRoom(a); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await pickGame(a);
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {});
  for (const p of [a, b]) await p.locator(".bb-lobby").waitFor({ timeout: 20000 }); await a.waitForTimeout(400); await check(a, "派对房准备"); await shot(a, "21-派对房-房主准备"); await shot(b, "22-派对房-玩家准备");
  await tap(a, "bb-start"); for (const p of [a, b]) await p.locator(".bb-brief").waitFor(); let table = false;
  await drive([[a, "房主"], [b, "玩家"]], async () => await a.locator(".party-result").count() > 0, "派对房", async () => { if (!table && await myTurn(a)) { table = true; await shot(a, "23-派对房-房主牌桌"); await shot(b, "24-派对房-玩家牌桌"); } });
  for (const p of [a, b]) await p.locator(".bb-final").waitFor({ timeout: 20000 }); await a.waitForTimeout(700); await check(a, "派对房结算"); await shot(a, "25-派对房-房主结算"); await shot(b, "26-派对房-玩家结算"); results.push("派对房：选游戏、开局、打完整局、回派对房结算"); await a.context().close(); await b.context().close();
}
async function crowd() {
  const a = await phone("满座"); await partyRoom(a); await pickGame(a); await a.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {}); await a.locator(".bb-lobby").waitFor({ timeout: 20000 }); await bots(a, Number(process.env.BB_BOTS ?? 4) + 1); await pickMission(a, Number(process.env.BB_M ?? 56)); await tap(a, "bb-start"); await a.locator(".bb-brief").waitFor();
  const sizes = [[360, 640], [390, 664], [390, 844], [390, 420], [667, 375], [844, 390], [1366, 768], [1920, 1080]]; for (const [w, h] of sizes) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(400); await check(a, `满座任务单 ${w}×${h}`); await shot(a, `39-任务单-${w}x${h}`); }
  await a.setViewportSize({ width, height }); const until = Date.now() + 30_000; while (Date.now() < until && !(await myTurn(a) && await a.locator(".bb-stands .bb-tile[data-cut]").count() > 3) && !await a.locator(".party-result").count()) { try { await step(a); } catch { /* 画面在变 */ } await a.waitForTimeout(30); }
  for (const [w, h] of sizes) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(400); await check(a, `满座 ${w}×${h}`); await shot(a, `40-满座-${w}x${h}`); 
    // 有没有「一次剪完」这类小按钮要看牌运，这里固定补两个再量一次
    await a.evaluate(() => { const acts = document.querySelector(".bb-acts"); if (!acts || acts.querySelector(".bb-chips, .bb-picks")) return; const d = document.createElement("div"); d.className = "bb-chips"; d.dataset.fake = "1"; for (const t of ["赌：剪完 2 根 7", "一次剪完 4 根 12"]) { const b = document.createElement("button"); b.className = "bb-chip"; b.textContent = t; d.append(b); } acts.prepend(d); }); await check(a, `满座带小按钮 ${w}×${h}`); await shot(a, `41-满座带小按钮-${w}x${h}`); await a.evaluate(() => document.querySelector("[data-fake]")?.remove()); }
  await a.keyboard.press("Escape"); await a.waitForTimeout(200); for (const [w, h] of [[360, 640], [390, 844], [844, 390]]) { await a.setViewportSize({ width: w, height: h }); await a.getByRole("button", { name: "规则", exact: true }).click(); await a.waitForTimeout(500); if (!await a.evaluate(() => { const b = document.querySelector(".bb-sheet > header button")!, r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 6)); })) layout.add(`满座 ${w}×${h}：弹层的关闭按钮被盖住`); await a.keyboard.press("Escape"); await a.waitForTimeout(200); }
  results.push("满座：5 人，八种屏幕版式"); await a.context().close();
}
async function missions() {
  const list = process.env.BB_M?.split(",").map(Number) ?? MISSIONS.map(m => m.id), a = await phone("我"), b = await phone("队友"); let won = 0;
  await a.goto(base + "/?game=bb"); await a.locator(".bb-form input").first().fill("房主小张"); await a.getByRole("button", { name: "开一桌" }).click(); await a.locator(".bb-lobby").waitFor(); await b.goto(`${base}/?game=bb&room=${await a.getByTestId("bb-code").textContent()}`); await b.locator(".bb-sit input").fill("玩家小李"); await b.locator(".bb-sit .bb-btn").click(); await a.locator('.bb-people b:has-text("玩家小李")').waitFor();
  for (const id of list) {
    const m = mission(id), n = m.max === 2 ? 2 : Math.max(m.min ?? 2, 2 + Number(process.env.BB_BOTS ?? 1)); await bots(a, n); while (await a.locator(".bb-people li:not(.add)").count() > n) { await a.getByRole("button", { name: "移走" }).last().click(); await a.waitForTimeout(150); }
    await pickMission(a, id); await tap(a, "bb-start"); await a.locator(".bb-brief").waitFor(); const t = Date.now();
    try { await drive([[a, "我"], [b, "队友"]], async () => await over(a) && await over(b), `第${id}关`); } catch (e) { errors.push(String(e)); if (!await over(a)) { console.log("✗ 第", id, "关卡住"); break; } }
    const win = await a.locator(".bb-final[data-win]").count() > 0; won += Number(win); await check(a, `第${id}关结算`); if (process.env.BB_ALL) await shot(a, `第${id}关-结算`); console.log(`第 ${id} 关 ${n} 人 ${win ? "过" : "没过"} ${Math.round((Date.now() - t) / 1000)} 秒：${await a.locator(".bb-final header p").textContent()}`); await tap(a, "bb-lobby"); await a.locator(".bb-lobby").waitFor();
  }
  results.push(`逐关 ${list.length} 关，过了 ${won} 关`); await a.context().close(); await b.context().close();
}
process.on("SIGTERM", () => { server.kill("SIGKILL"); process.exit(1); });
let fail: unknown;
try { if (!only || only === "normal") await normal(); if (!only || only === "party") await party(); if (!only || only === "crowd") await crowd(); if (only === "missions") await missions(); } catch (e) { fail = e; }
await browser.close(); server.kill("SIGKILL");
for (const r of results) console.log("✓", r);
for (const l of layout) console.log("版式：", l);
for (const e of new Set(errors)) console.log("报错：", e);
if (fail) { console.error(fail); console.error("服务器最后几行：", (readFileSync(join(data, "server.log"), "utf8").split("关闭此窗口即停止服务器。").pop())); }
rmSync(data, { recursive: true, force: true });
process.exit(fail || errors.length || layout.size ? 1 : 0);
