// 时序谜局浏览器验收：先 npm run build 再运行。两部 390×844 手机加电脑，只用界面点击和拖动：
//   普通房：建房、加入、商量、看牌、放牌（点一次、拖一次）、中途刷新、揭晓，一直打到解开过、也卡住过，再去下一关、回准备页、选关。
//   派对房：选游戏、开局、打两关、结束这一桌、回派对结算。
//   满座：1 人加 3 个电脑，换几面最挤的钟和标记，八种屏幕量版式。标记：七枚都叠上能打完。
// 每换一种画面就检查：没有横向溢出，桌面和操作台一屏放下，牌和按钮不出屏，表盘上的字不压到邻格，字不小于 12px，控制台零报错。
// TT_ONLY=normal / party / crowd / tokens 只跑一段；TT_OUT、TT_SIZE=360x640 可改。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";
import { botMove } from "../packages/take-time/src/bot.ts";
import type { TtSnapshot } from "../packages/take-time/src/protocol.ts";

const PORT = Number(process.env.TT_PORT ?? 5600 + Math.floor(Math.random() * 300)), base = `http://127.0.0.1:${PORT}`, only = process.env.TT_ONLY;
const [width, height] = (process.env.TT_SIZE ?? "390x844").split("x").map(Number), out = process.env.TT_OUT ?? "docs/take-time/screens";
mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "tt-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", TT_PACE: ".08" };
for (const k of ["TT", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] });
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [], layout = new Set<string>(), results: string[] = [], taken = new Set<string>(), latest = new Map<Page, TtSnapshot>();
const phone = async (who: string) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 700, hasTouch: true })).newPage();
  await p.addInitScript(`globalThis.__name = f => f`); p.setDefaultTimeout(8000); p.setDefaultNavigationTimeout(45000);
  // 只听服务器发给这部手机的画面：按它自己看得到的来出牌
  p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "tt:update" ? a[1] : a[0]?.snapshot; if (s?.players && "book" in s) latest.set(p, s); } catch { /* 别的消息 */ } }));
  p.on("pageerror", e => errors.push(`${who} 页面报错：${e.stack ?? e.message}`));
  p.on("console", m => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(`${who} 控制台：${m.text()}`); });
  p.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("pwa-lantern-192.png")) errors.push(`${who} HTTP ${r.status()}：${r.url()}`); });
  return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.waitForTimeout(150); await p.screenshot({ path: `${out}/${name}.png` }); };
async function check(p: Page, where: string) {
  await p.waitForFunction(() => !document.querySelector(".tt-board")?.getAnimations().some(a => a.playState === "running"), null, { timeout: 3000 }).catch(() => {});
  const bad = await p.evaluate(() => {
    const out: string[] = [], root = document.querySelector<HTMLElement>(".tt-app"); if (!root) return out;
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横向溢出"); if (root.getBoundingClientRect().bottom > innerHeight + 1) out.push("底边超出屏幕");
    const dock = document.querySelector<HTMLElement>(".tt-dock"), stage = document.querySelector<HTMLElement>(".tt-stage")?.getBoundingClientRect();
    if (dock && (dock.getBoundingClientRect().bottom > innerHeight + 1 || !dock.matches(".tt-after") && dock.scrollHeight > dock.clientHeight + 1)) out.push("操作台放不下");
    if (stage) for (const el of document.querySelectorAll(".tt-pile > *")) { if ([el, el.parentElement!].some(x => x.getAnimations().some(a => a.playState === "running"))) continue; const r = el.getBoundingClientRect(); if (r.width && getComputedStyle(el.parentElement!).opacity !== "0" && (r.left < -1 || r.right > stage.right + 1 || r.top < stage.top - 6 || r.bottom > stage.bottom + 4)) out.push(`牌出了桌面：${el.parentElement!.getAttribute("data-at")} 号`); }
    const hand = [...document.querySelectorAll(".tt-hand-list > li")].map(x => x.getBoundingClientRect()); if (hand.some(r => r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight)) out.push("手牌出屏");
    const marks = [...document.querySelectorAll(".tt-marks")].map(x => x.getBoundingClientRect()); marks.forEach((a, i) => marks.forEach((b, k) => { if (k > i && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) out.push("表盘上的记号叠在一起"); }));
    for (const b of document.querySelectorAll<HTMLElement>(".tt-app button")) { const r = b.getBoundingClientRect(); if (!r.width || b.matches(".tt-wedge")) continue; if (r.left < -1 || r.right > innerWidth + 1) out.push(`按钮出屏：${b.textContent}`); if (b.scrollWidth > b.clientWidth + 2 && !b.matches(".tt-chips, .tt-talk")) out.push(`按钮字放不下：${b.textContent}`); if (r.height < 26 && !b.closest(".tt-people")) out.push(`按钮太小：${b.textContent} ${Math.round(r.height)}`); }
    for (const el of document.querySelectorAll<HTMLElement>(".tt-app *")) if (!el.closest("svg") && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12) { out.push(`字小于 12px：${el.className || el.tagName} ${el.textContent!.slice(0, 12)}`); break; }
    return [...new Set(out)];
  });
  for (const b of bad) layout.add(`${where}：${b}`);
}
/** 点表盘外圈的一个位置（0 在最上面，顺时针） */
const spot = async (p: Page, at: number, r = 1) => p.evaluate(([at, r]) => { const b = document.querySelector<HTMLElement>(".tt-board")!, o = b.getBoundingClientRect(), u = parseFloat(getComputedStyle(b).getPropertyValue("--u")), t = at * Math.PI / 3; return { x: o.left + Math.sin(t) * u * r, y: o.top - Math.cos(t) * u * r }; }, [at, r] as const);
const tapAt = async (p: Page, at: number) => { const o = await spot(p, at); await p.mouse.click(o.x, o.y); };
const down = async (p: Page, up: boolean) => { await p.getByTestId(up ? "tt-up" : "tt-down").click(); const sure = p.locator('[role="alertdialog"] .main, .tt-sheet .tt-btn.main'); await p.waitForTimeout(60); if (await sure.count()) await sure.first().click(); };
let dragged = false;
/** 轮到这部手机就走一步 */
async function step(p: Page, me: number): Promise<boolean> {
  const s = latest.get(p), v = s?.view; if (!v || v.step !== "place" || !v.wait.includes(me)) return false; const m = botMove(v, me, n => Math.floor(Math.random() * n), 6, 200)?.move; if (!m) return false; const before = v.seq;
  try {
    if (m.type === "DROP") { await tapAt(p, m.at); await down(p, false); }
    else if (m.type === "GIVE") { await p.locator(`[data-card="${m.card}"]`).click(); await down(p, m.up); }
    else if (m.type === "PLAY") {
      if (!dragged && v.turn === me && !await p.locator('.tt-hand-list li[data-on]').count()) { dragged = true; const b = (await p.locator(`[data-card="${m.card}"]`).boundingBox())!, t = await spot(p, m.at); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(t.x + 5, t.y - 30, { steps: 5 }); assert(await p.locator(".tt-drag").count(), "拖着牌时应该有一张跟着手指"); await p.mouse.move(t.x, t.y, { steps: 3 }); await p.mouse.up(); assert(await p.locator(`.tt-wedge[data-at="${m.at}"][data-on]`).count(), "松手应该停在那个时段"); }
      else { if (!await p.locator(`.tt-hand-list li[data-on] [data-card="${m.card}"]`).count()) await p.locator(`[data-card="${m.card}"]`).click(); if (!await p.locator(`.tt-wedge[data-at="${m.at}"][data-on]`).count()) await tapAt(p, m.at); }
      await down(p, m.up);
    }
    for (let i = 0; i < 40 && (latest.get(p)!.view?.seq ?? 0) === before && latest.get(p)!.view?.step === "place"; i++) await p.waitForTimeout(50);
  } catch (e) { if (e instanceof assert.AssertionError) throw e; if (process.env.TT_DEBUG) console.log(String(e).slice(0, 300)); await p.keyboard.press("Escape"); }
  return true;
}
const seatOf = (p: Page) => { const s = latest.get(p)!; return s.players.findIndex(x => x.id === s.mySeat); };
/** 从商量打到揭晓前最后一张 */
async function place(pages: Page[], mid?: () => Promise<void>) {
  const from = Date.now(); let did = false;
  while (latest.get(pages[0])!.view?.step !== "over") { for (const p of pages) await step(p, seatOf(p)); if (!did && latest.get(pages[0])!.view!.placed.length >= 5) { did = true; await mid?.(); } await pages[0].waitForTimeout(60); if (Date.now() - from > 90_000) throw Error("90 秒没放完：" + JSON.stringify(latest.get(pages[0])!.wait)); }
}
const look = async (p: Page) => { await p.getByTestId("tt-look").click(); await p.locator(".tt-sheet .tt-btn.main").click(); await p.waitForFunction(() => !document.querySelector('[data-testid="tt-look"]')); };
const done = (p: Page) => p.getByTestId("tt-after").waitFor({ timeout: 25_000 });
const skip = async (p: Page) => { await p.locator(".tt-skip").click({ timeout: 4000 }).catch(() => {}); await done(p); };

async function normal() {
  const a = await phone("房主"), b = await phone("玩家"); await a.goto(base + "/?game=tt"); await a.locator(".tt-entry").waitFor({ timeout: 20000 }); await a.waitForTimeout(700); await check(a, "入口"); await shot(a, "01-入口");
  await a.locator(".tt-form input").first().fill("房主小张"); await a.getByRole("button", { name: "开一桌" }).click(); await a.locator('.tt-people b:has-text("房主小张")').waitFor(); assert(await a.getByTestId("tt-start").isDisabled(), "一个人不能开始");
  await b.goto(`${base}/?game=tt&room=${await a.getByTestId("tt-code").textContent()}`); await b.locator(".tt-sit input").fill("玩家小李"); await b.locator(".tt-sit .tt-btn").click(); await a.locator('.tt-people b:has-text("玩家小李")').waitFor(); assert.equal(await b.getByTestId("tt-start").count(), 0);
  await a.waitForTimeout(500); await check(a, "准备"); await check(b, "玩家准备"); await shot(a, "02-普通房-房主准备"); await shot(b, "03-普通房-玩家准备"); await a.getByTestId("tt-start").click(); for (const p of [a, b]) await p.locator('.tt-table[data-step="talk"]').waitFor(); await a.waitForTimeout(1200);
  await a.getByTestId("tt-aims").click(); await b.locator(".tt-tag").first().waitFor(); await tapAt(b, 1); await b.getByRole("button", { name: "目标加一" }).click(); await b.locator(".tt-talk").click(); await b.locator(".tt-phrases button").first().click(); await b.waitForTimeout(800); await b.locator(".tt-say input").fill("我来放后面"); await b.locator(".tt-say .main").click(); await b.locator(".tt-chat li").nth(1).waitFor(); await b.waitForTimeout(300); await check(b, "说话"); await shot(b, "05-普通房-玩家商量"); await b.locator(".tt-sheet header button").click(); await a.locator(".tt-talk:has-text('我来放后面')").waitFor(); await check(a, "商量"); await shot(a, "04-普通房-房主商量");
  await look(a); assert(await a.locator("[data-card]").count() === 4, "两个人先拿 4 张"); assert.equal(await b.locator("[data-card]").count(), 0, "没看牌就看不到"); await shot(b, "06-普通房-别人先看牌"); await look(b);
  let reload = false, open = false, jam = false; const mid = async () => { if (reload) return; reload = true; await check(a, "放牌"); await shot(a, "07-普通房-房主放牌"); await shot(b, "08-普通房-玩家放牌"); await b.reload(); await b.locator(".tt-table").waitFor({ timeout: 15000 }); assert.equal(await b.locator(".tt-return").count(), 0, "刷新后还在自己座位"); };
  for (let k = 0; k < 24 && !(open && jam); k++) {
    // 先随便放一局，保证看到卡住的样子
    await place([a, b], mid); const pass = latest.get(a)!.view!.result!.pass, fresh = pass ? !open : !jam; if (pass) open = true; else jam = true;
    if (fresh) { await a.waitForFunction(() => document.querySelectorAll(".tt-chain b").length && [...document.querySelectorAll(".tt-chain b")].filter(x => x.textContent !== "·").length >= 4, null, { timeout: 9000 }); await check(a, "揭晓"); await shot(a, pass ? "10-普通房-翻开（过关）" : "10-普通房-翻开（没过）"); await done(a); await done(b); await a.waitForTimeout(800); await check(a, pass ? "解开了" : "没解开"); await check(b, pass ? "玩家解开了" : "玩家没解开"); await shot(a, pass ? "11-普通房-房主解开了" : "13-普通房-房主没解开"); await shot(b, pass ? "12-普通房-玩家解开了" : "14-普通房-玩家没解开"); } else { await skip(a); await skip(b); }
    if (open && jam) break; if (pass) await a.locator(".tt-row").getByRole("button", { name: "再打一次" }).click(); else await a.getByTestId("tt-retry").click(); for (const p of [a, b]) await p.locator('.tt-table[data-step="talk"]').waitFor(); await a.getByTestId("tt-aims").click(); await a.waitForTimeout(150); await look(a); await look(b);
  }
  assert(open && jam, `应该解开过也卡住过（${open}、${jam}）`); await a.locator(".tt-row").getByRole("button", { name: "选关" }).click(); await a.locator(".tt-levels").waitFor(); assert(await a.getByTestId("tt-level-1-2").isEnabled()); assert(await a.getByTestId("tt-level-1-3").isDisabled()); await a.waitForTimeout(300); await check(a, "选关"); await shot(a, "15-选关"); await a.getByTestId("tt-level-1-2").click(); await b.locator('.tt-table[data-step="talk"]').waitFor(); assert.match((await b.locator(".tt-top h1").textContent())!, /1-2/);
  await a.getByRole("button", { name: "规则", exact: true }).click(); await a.waitForTimeout(300); await check(a, "规则"); await shot(a, "16-规则"); await a.locator(".tt-sheet > header button").click(); await a.locator(".tt-chips").click(); await a.waitForTimeout(250); await check(a, "本关规则"); await a.locator(".tt-sheet > header button").click();
  await look(a); await look(b); await place([a, b]); await skip(a); await a.getByTestId("tt-lobby").click(); for (const p of [a, b]) await p.locator(".tt-lobby").waitFor(); results.push("普通房：建房、加入、商量、拖牌、中途刷新、解开和没解开、选关、下一关、回准备页"); await a.context().close(); await b.context().close();
}
const bots = async (p: Page, upTo: number) => { for (let n = await p.locator(".tt-people li:not(.add)").count(); n < upTo; n++) { await p.getByTestId("tt-add-bot").click(); await p.locator(`.tt-people li:not(.add):nth-child(${n + 1})`).waitFor(); } };
const partyRoom = async (a: Page) => { await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20000 }); }, pickGame = async (a: Page) => { await a.locator('.party-games button[data-game="tt"]').click(); await a.waitForTimeout(300); await shot(a, "20-派对房-房主选游戏"); await a.locator(".party-detail .party-start-button").click(); };
async function party() {
  const a = await phone("房主"), b = await phone("玩家"); await partyRoom(a); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await pickGame(a);
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {});
  for (const p of [a, b]) await p.locator(".tt-lobby").waitFor({ timeout: 20000 }); await bots(a, 3); await a.waitForTimeout(400); await check(a, "派对房准备"); await shot(a, "21-派对房-房主准备"); await shot(b, "22-派对房-玩家准备"); await a.getByTestId("tt-start").click();
  for (let k = 0; k < 2; k++) {
    for (const p of [a, b]) await p.locator('.tt-table[data-step="talk"]').waitFor(); await a.waitForTimeout(900); if (!k) { await check(a, "派对房商量"); await shot(a, "23-派对房-房主商量"); } await a.getByTestId("tt-aims").click(); await a.waitForTimeout(150); await look(a); await look(b);
    await place([a, b], async () => { await check(b, "派对房放牌"); await shot(a, "24-派对房-房主放牌"); await shot(b, "25-派对房-玩家放牌"); }); await skip(a); await skip(b); assert.equal(await a.locator(".party-result").count(), 0, "一关打完不该结束"); if (!k) { await check(a, "派对房看结果"); await shot(a, "26-派对房-房主看结果"); await shot(b, "27-派对房-玩家看结果"); const n = a.getByTestId("tt-next"); if (await n.count()) await n.click(); else await a.getByRole("button", { name: "先去下一关" }).click(); }
  }
  await a.getByTestId("tt-finish").click(); await a.locator(".tt-sheet .tt-btn.main").click(); for (const p of [a, b]) await p.locator(".party-result").waitFor({ timeout: 20000 }); await a.waitForTimeout(600); await shot(a, "28-派对房-房主结算"); await shot(b, "29-派对房-玩家结算"); results.push("派对房：选游戏、打两关、结束这一桌、回派对结算"); await a.context().close(); await b.context().close();
}
/** 准备页打开自由选关，挑一面钟、几枚标记 */
async function setUp(a: Page, clock: string, tokens: string[]) {
  if (!await a.getByTestId("tt-free").count()) await a.locator(".tt-more").click(); if (await a.getByTestId("tt-free").getAttribute("aria-checked") !== "true") { await a.getByTestId("tt-free").click(); await a.locator('[data-testid="tt-free"][aria-checked="true"]').waitFor(); }
  await a.getByTestId("tt-pick").click(); await a.getByTestId("tt-level-" + clock).click(); await a.locator(`.tt-now b:text-is("${clock.replace("M", "幻")}")`).waitFor(); await a.waitForTimeout(100);
  for (const on = a.locator('.tt-tokens [aria-pressed="true"]'); await on.count();) { await on.first().click(); await a.waitForTimeout(150); }
  for (const t of tokens) { await a.getByTestId("tt-token-" + t).click(); await a.locator(`[data-testid="tt-token-${t}"][aria-pressed="true"]`).waitFor(); }
}
const SIZES = [[360, 640], [390, 664], [390, 844], [390, 500], [667, 375], [844, 390], [1366, 768], [1920, 1080]];
const sweep = async (a: Page, tag: string) => { for (const [w, h] of SIZES) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(350); await check(a, `${tag} ${w}×${h}`); await shot(a, `40-${tag}-${w}x${h}`); } await a.setViewportSize({ width, height }); await a.waitForTimeout(250); };
async function crowd() {
  const a = await phone("满座"); await partyRoom(a); await pickGame(a); await a.locator(".tt-lobby").waitFor({ timeout: 20000 }); await a.getByRole("button", { name: "我看懂了" }).click({ timeout: 2500 }).catch(() => {}); await bots(a, 4); await setUp(a, "7-3", ["span", "pass"]); await sweep(a, "满座准备"); await a.getByTestId("tt-start").click(); await a.locator('.tt-table[data-step="talk"]').waitFor(); await a.waitForTimeout(1000); await a.getByTestId("tt-aims").click(); await a.waitForTimeout(200); await tapAt(a, 2); await sweep(a, "满座商量"); await look(a);
  await place([a], async () => { await sweep(a, "满座放牌"); }); await skip(a); await sweep(a, "满座结果"); results.push("满座：4 人在派对房，准备、商量、放牌、结果各量八种屏幕"); await a.context().close();
}
async function tokens() {
  const a = await phone("标记"), b = await phone("标记二"); await a.goto(base + "/?game=tt"); await a.locator(".tt-form input").first().fill("甲"); await a.getByRole("button", { name: "开一桌" }).click(); await a.locator(".tt-people b").first().waitFor(); await b.goto(`${base}/?game=tt&room=${await a.getByTestId("tt-code").textContent()}`); await b.locator(".tt-sit input").fill("乙"); await b.locator(".tt-sit .tt-btn").click(); await bots(a, 3);
  for (const [clock, list] of [["9-2", ["span", "sun", "pass", "blind", "axis", "wrap", "bird"]], ["8-4", ["pass", "wrap"]], ["10-4", ["blind", "span"]], ["M-4", ["pass", "sun"]]] as [string, string[]][]) {
    await setUp(a, clock, list); await a.getByTestId("tt-start").click(); for (const p of [a, b]) await p.locator('.tt-table[data-step="talk"]').waitFor(); await a.waitForTimeout(900); await check(a, `${clock} 标记商量`); await look(a); await look(b); await place([a, b], async () => { await check(a, `${clock} 标记放牌`); await shot(a, `50-标记-${clock}-放牌`); }); await done(a); await a.waitForTimeout(500); await check(a, `${clock} 标记结果`); await shot(a, `51-标记-${clock}-结果`); await a.getByTestId("tt-lobby").click(); await a.locator(".tt-lobby").waitFor();
  } results.push("标记：七枚叠着、转盘、红针、沙影雀都能打完"); await a.context().close(); await b.context().close();
}
process.on("SIGTERM", () => { server.kill("SIGKILL"); process.exit(1); });
let fail: unknown;
try { for (const [k, f] of Object.entries({ normal, party, crowd, tokens })) if (!only || only === k) await f(); } catch (e) { fail = e; let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${out}/卡住-${only ?? ""}${++i}.png` }).catch(() => {}); }
await browser.close(); server.kill("SIGKILL");
for (const r of results) console.log("✓", r);
for (const l of layout) console.log("版式：", l);
for (const e of new Set(errors)) console.log("报错：", e);
if (fail) { console.error(fail); console.error("服务器最后几行：", readFileSync(join(data, "server.log"), "utf8").split("关闭此窗口即停止服务器。").pop()); }
rmSync(data, { recursive: true, force: true });
process.exit(fail || errors.length || layout.size ? 1 : 0);
