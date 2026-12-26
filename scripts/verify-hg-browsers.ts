// 德国心脏病浏览器验收：先 npm run build 再运行。全部在网页上点着玩：
//   normal：两部手机加一个电脑，建房、加入、试铃、看规则和菜单、翻牌、抢铃、按错、说话、中途刷新，打到结束，再来一局、换玩法。
//   party：派对房选游戏、打完一局、回派对结算。
//   modes：小丑（电脑，用键盘）、极限（横屏，自动翻）、音乐派对（平板）、经典六人（小手机）各打完一局。
// 每换一种画面就量版式，控制台不许报错。时间上限调成 20 秒，到点后下一次铃结束。
// HG_ONLY、HG_OUT、HG_MODE、HG_LIMIT_MS、PW_CHROME 可改；HG_VIDEO=目录 会录像。
import { strict as assert } from "node:assert";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium, type Page } from "playwright";
import { DECKS } from "../packages/halli-galli/src/data.ts";
import { judge } from "../packages/halli-galli/src/judge.ts";
import type { HgSnapshot } from "../packages/halli-galli/src/protocol.ts";
import { measure } from "./hg-measure.ts";
import { chrome, folder, serve } from "./hg-server.ts";

const only = process.env.HG_ONLY, out = process.env.HG_OUT ?? "docs/halli-galli/screens", video = process.env.HG_VIDEO; mkdirSync(out, { recursive: true });
const server = await serve(folder(), { HG_LIMIT_MS: process.env.HG_LIMIT_MS ?? "20000" }), base = server.base, browser = await chromium.launch(chrome());
const errors = new Set<string>(), layout = new Set<string>(), results: string[] = [], taken = new Set<string>(), latest = new Map<Page, HgSnapshot>(), seen = new Set<string>();
const device = async (who: string, width = 390, height = 844) => {
  const touch = width < 1000, size = { width, height }, p = await (await browser.newContext({ viewport: size, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch, ...(video ? { recordVideo: { dir: `${video}/${who}`, size: touch ? { width: width * 2, height: height * 2 } : size } } : {}) })).newPage(); await p.addInitScript("globalThis.__name = f => f"); p.setDefaultTimeout(10_000);
  // 只听服务器发给这台设备的画面：按它自己看得到的来玩
  p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "hg:update" ? a[1] : a[0]?.snapshot; if (s?.players && "tally" in s && (s.version >= (latest.get(p)?.version ?? 0) || s.code !== latest.get(p)?.code)) latest.set(p, s); } catch { /* 别的消息 */ } }));
  p.on("pageerror", e => errors.add(`${who} 页面报错：${e.stack ?? e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404|TUNNEL/.test(m.text())) errors.add(`${who} 控制台：${m.text()}`); }); p.on("response", r => { if (r.status() >= 400 && r.url().startsWith(base) && !r.url().endsWith("pwa-lantern-192.png")) errors.add(`${who} HTTP ${r.status()}：${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.jpg`, type: "jpeg", quality: 88 }); }, snap = async (p: Page, name: string) => { await p.waitForTimeout(350); for (const x of await measure(p)) layout.add(`${name}：${x}`); await shot(p, name); };
const view = (p: Page) => latest.get(p)?.view ?? null, over = (p: Page) => () => !!view(p)?.over, seat = (p: Page) => { const s = latest.get(p)!; return s.players.findIndex(x => x.id === s.mySeat); };
/** 看这台设备现在能做什么，照着点一下。keys：用键盘 */
const rung = new Map<Page, string>(), wrong = new Map<Page, number>();
async function step(p: Page, keys: boolean, skill: number) {
  const v = view(p); if (!v || v.over) return; const me = seat(p); if (me < 0 || v.seats[me].out) return;
  const now = await p.evaluate(() => { const t = document.querySelector<HTMLElement>(".hg-table"); return t && { board: Number(t.dataset.board), locked: "locked" in t.dataset, go: !!t.querySelector(".hg-deck[data-go]") }; }).catch(() => null); if (!now) return;
  const press = async (id: string, key: string) => { try { if (keys) await p.keyboard.press(key); else await p.getByTestId(id).tap({ timeout: 1200, force: true }); } catch { /* 正好换了画面 */ } }, key = `${latest.get(p)!.match}-${now.board}`;
  if (!now.locked && now.board === v.board && rung.get(p) !== key) {
    const ok = judge(v.mode, v.seats.map(s => s.top === null ? null : DECKS[v.mode][s.top])).ok, slip = !ok && !wrong.get(p) && v.board > 6;
    if (ok && Math.random() < skill || slip) { rung.set(p, key); if (slip) wrong.set(p, 1); if (ok) await p.waitForTimeout(250 + Math.random() * 300); await press("hg-ring", "Space"); seen.add(ok ? "按对" : "按错"); return; } if (ok) rung.set(p, key);
  }
  if (now.go) { await press("hg-flip", "KeyF"); seen.add("翻牌"); await p.waitForTimeout(60); }
}
async function play(pages: Page[], tag: string, each?: (board: number) => Promise<void>, keys = false, limit = 150_000) {
  const from = Date.now(); let was = -1, moved = Date.now(); const stop = over(pages[0]);
  while (!stop()) {
    const v = view(pages[0])!; if (v.seq !== was) { was = v.seq; moved = Date.now(); } await each?.(v.board);
    for (const [i, p] of pages.entries()) await step(p, keys, i ? .5 : .8);
    const beat = await pages[0].locator(".hg-table").getAttribute("data-telling", { timeout: 500 }).catch(() => null); if (beat && !taken.has(`${tag}-${beat}`)) await snap(pages[0], `${tag}-${beat}`);
    await pages[0].waitForTimeout(40); if (Date.now() - from > limit) throw Error("超过时间没打完"); if (Date.now() - moved > 20_000) throw Error(`20 秒没有动静：轮到 ${v.turn}`);
  }
}
const bots = async (p: Page, upTo: number) => { for (let n = await p.locator(".hg-people li:not(.add)").count(); n < upTo; n++) { await p.getByTestId("hg-add-bot").click(); await p.locator(`.hg-people li:not(.add):nth-child(${n + 1})`).waitFor(); } }, pick = async (p: Page, id: string) => { await p.getByTestId(id).click(); await p.locator(`[data-testid="${id}"][aria-pressed="true"]`).waitFor(); };
const open = async (p: Page, name: string) => { await p.goto(base + "/?game=hg"); await p.locator(".hg-form input").first().fill(name); await p.getByRole("button", { name: "开一桌" }).click(); await p.locator(`.hg-people b:has-text("${name}")`).waitFor({ timeout: 20_000 }); };
const started = async (...ps: Page[]) => { for (const p of ps) { await p.locator(".hg-table").waitFor(); for (let i = 0; i < 50 && !view(p); i++) await p.waitForTimeout(50); } }, quit = (...ps: Page[]) => Promise.all(ps.map(p => p.context().close()));

async function normal() {
  const a = await device("手机-房主"), b = await device("手机-玩家"); await a.goto(base + "/?game=hg"); await a.locator(".hg-entry").waitFor({ timeout: 20_000 }); await a.waitForTimeout(900); await snap(a, "01-入口"); await open(a, "房主小张"); assert(await a.getByTestId("hg-start").isDisabled(), "一个人不能开始");
  await b.goto(`${base}/?game=hg&room=${await a.getByTestId("hg-code").textContent()}`); await b.locator(".hg-sit input").fill("玩家小李"); await b.locator(".hg-sit .hg-btn").click(); await a.locator('.hg-people b:has-text("玩家小李")').waitFor(); await bots(a, 3); await a.getByTestId("hg-try").tap(); await snap(a, "02-候场-房主"); await snap(b, "03-候场-玩家"); assert.equal(await b.getByTestId("hg-start").count(), 0);
  await a.getByRole("button", { name: "规则", exact: true }).click(); const tabs = a.locator(".hg-sheet .hg-seg button"); for (let i = 0; i < await tabs.count(); i++) { await tabs.nth(i).click(); await snap(a, `04-规则-${i + 1}`); } await a.keyboard.press("Escape"); await a.getByRole("button", { name: "菜单", exact: true }).click(); await snap(a, "05-菜单"); await a.keyboard.press("Escape");
  await a.getByTestId("hg-start").click(); await started(a, b); await a.waitForTimeout(900); await shot(a, "06-发牌"); let talked = false, again = false;
  await play([a, b], "07-手机", async board => {
    if (!talked && board > 5) { talked = true; await a.locator(".hg-talk").tap(); await snap(a, "08-说话"); await a.locator(".hg-lines button").nth(1).tap(); await b.locator(".hg-lab q").first().waitFor(); await shot(b, "09-听到说话"); }
    if (!again && board > 9) { again = true; await b.reload(); await b.locator(".hg-table").waitFor(); assert.equal(await b.locator(".hg-return").count(), 0, "刷新后还在自己座位"); assert.equal(await b.locator('.hg-seat[data-me]').count(), 1, "刷新后认得自己"); }
  });
  for (const p of [a, b]) await p.locator(".hg-finale").waitFor({ timeout: 15_000 }); await a.waitForTimeout(3300); await snap(a, "10-打完"); await a.getByTestId("hg-again").click(); await started(a, b); const match = latest.get(a)!.match; assert.equal(match, 2); await play([a, b], "11-第二局"); await a.locator(".hg-finale").waitFor({ timeout: 15_000 }); await a.waitForTimeout(600); await a.getByRole("button", { name: "换玩法、换人" }).click(); await a.locator(".hg-lobby").waitFor(); await b.locator(".hg-lobby").waitFor(); await pick(a, "hg-mode-extreme");
  results.push("普通房：建房、加入、规则、菜单、翻牌、抢铃、说话、刷新接回、两局打完、换玩法"); await quit(a, b);
}
async function party() {
  const a = await device("派对-房主"), b = await device("派对-玩家"); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20_000 }); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await a.locator('.party-games button[data-game="hg"]').click(); await a.waitForTimeout(400); await shot(a, "20-派对房-选游戏"); await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {}); for (const p of [a, b]) await p.locator(".hg-lobby").waitFor({ timeout: 20_000 }); await bots(a, 4); await snap(a, "21-派对房-候场"); await a.getByTestId("hg-start").click(); await started(a, b);
  await play([a, b], "22-派对房", async board => { if (board > 5 && !taken.has("23-派对房-牌桌")) await snap(a, "23-派对房-牌桌"); });
  for (const p of [a, b]) await p.locator(".party-result").waitFor({ timeout: 30_000 }); await a.waitForTimeout(600); await shot(a, "24-派对房-结算"); results.push("派对房：选游戏、整局打完、回派对结算"); await quit(a, b);
}
const MODES: Record<string, [string, number, number, number, boolean]> = { 小丑: ["junior", 4, 1440, 900, false], 极限: ["extreme", 5, 844, 390, true], 音乐派对: ["party", 3, 768, 1024, false], 六人: ["classic", 6, 360, 640, false] };
async function mode(k: string) {
  const [id, n, w, h, auto] = MODES[k], a = await device(k, w, h); await open(a, "我"); await bots(a, n); await pick(a, "hg-mode-" + id); if (auto) await pick(a, "hg-flip-auto"); await snap(a, `30-${k}-候场`); await a.getByTestId("hg-start").click(); await started(a); assert.equal(view(a)!.mode, id);
  await play([a], "31-" + k, async board => { if (board > 7 && !taken.has(`32-${k}-牌桌`)) await snap(a, `32-${k}-牌桌`); }, w > 1000); await a.locator(".hg-finale").waitFor({ timeout: 15_000 }); await a.waitForTimeout(3300); await snap(a, `33-${k}-打完`); results.push(`${k}：打完，翻了 ${view(a)!.board} 次`); await quit(a);
}
const jobs: [string, () => Promise<void>][] = [["normal", normal], ["party", party], ...Object.keys(MODES).filter(k => !process.env.HG_MODE || process.env.HG_MODE === k).map(k => ["modes", () => mode(k)] as [string, () => Promise<void>])], fails: unknown[] = [];
await Promise.all(jobs.filter(([k]) => !only || only === k).map(([, f]) => f().catch(e => { fails.push(e); })));
if (fails.length) { let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${out}/卡住-${++i}.png` }).catch(() => {}); }
await browser.close(); await server.stop();
for (const r of results) console.log("✓", r); console.log("用到过：", [...seen].join("、")); for (const l of layout) console.log("版式：", l); for (const e of errors) console.log("报错：", e);
if (fails.length) { console.error(...fails); console.error("服务器最后几行：", readFileSync(server.log, "utf8").slice(-600)); } process.exit(fails.length || errors.size || layout.size ? 1 : 0);
