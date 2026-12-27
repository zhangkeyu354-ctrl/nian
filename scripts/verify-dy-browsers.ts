// 小动物大眼萌浏览器验收：先 npm run build 再运行。全部用点击和拖动玩：
//   normal：两部手机加一个电脑，建房、加入、拖着放、点着放、中途刷新、看记录规则、说话，打到整局结束，再来一局、改玩法。
//   party：派对房选游戏、打完一局、回派对结算。
//   modes：五人小屏、横屏加孔雀、两两一队、电脑大小加两种扩展，各打完一局。
// 每换一种画面就量版式，控制台不许报错。DY_ONLY、DY_OUT、DY_PORT、DY_MODE、PW_CHROME 可改。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";
import { choose } from "../packages/collect/src/bot.ts";
import type { DySnapshot } from "../packages/collect/src/protocol.ts";
import { measure } from "./dy-measure.ts";

const only = process.env.DY_ONLY, PORT = Number(process.env.DY_PORT ?? 7100 + Math.floor(Math.random() * 800)), base = `http://127.0.0.1:${PORT}`, out = process.env.DY_OUT ?? "docs/collect/screens"; mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "dy-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", DY_PACE: process.env.DY_PACE ?? ".3" }; for (const k of ["FN", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), rng = (n: number) => Math.floor(Math.random() * n);
const errors = new Set<string>(), layout = new Set<string>(), results: string[] = [], taken = new Set<string>(), latest = new Map<Page, DySnapshot>(), seen = new Set<string>();
const device = async (who: string, width = 390, height = 844) => {
  const touch = width < 1000, p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch })).newPage(); await p.addInitScript("globalThis.__name = f => f");
  // 凑成的那一列亮起来以后，要一直亮到这轮结束或终局，中间不能又变回“快拦”“撑到你回合结束”
  await p.addInitScript(`{ let lit = 0; const look = () => { const t = document.querySelector(".dy-table"); if (!t) { lit = 0; return; } if (t.querySelector("[data-win] > .dy-row, li[data-win]")) lit = 1; else if (lit) { lit = 0; if (t.querySelector(".dy-flag[data-hot]")) console.error("亮过的那一列又变回去了"); } }; new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-win"] }); }`); p.setDefaultTimeout(10_000);
  // 只听服务器发给这台设备的画面：按它自己看得到的来玩
  p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "dy:update" ? a[1] : a[0]?.snapshot; if (s?.players && "wait" in s && (s.version >= (latest.get(p)?.version ?? 0) || s.code !== latest.get(p)?.code)) latest.set(p, s); } catch { /* 别的消息 */ } }));
  p.on("pageerror", e => errors.add(`${who} 页面报错：${e.stack ?? e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404|TUNNEL/.test(m.text())) errors.add(`${who} 控制台：${m.text()}`); }); p.on("response", r => { if (r.status() >= 400 && r.url().startsWith(base) && !r.url().endsWith("pwa-lantern-192.png")) errors.add(`${who} HTTP ${r.status()}：${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.png` }); }, check = async (p: Page, where: string) => { for (const x of await measure(p)) layout.add(`${where}：${x}`); }, snap = async (p: Page, name: string) => { await p.waitForTimeout(350); await check(p, name); await shot(p, name); };
const view = (p: Page) => latest.get(p)?.view ?? null, seat = (p: Page) => { const s = latest.get(p)!; return s.players.findIndex(x => x.id === s.mySeat); };
let dragged = 0;
/** 看这台设备现在该做什么，照着点一步。演出还没完就先等 */
async function step(p: Page) {
  const v = view(p), me = seat(p); if (!v || me < 0 || v.step === "over" || await p.locator(".dy-table").getAttribute("data-step").catch(() => "play") !== v.step || await p.locator(".dy-table").getAttribute("data-seq").catch(() => "") !== String(v.seq)) return;
  const was = latest.get(p)!.version, click = (id: string) => p.getByTestId(id).click({ timeout: 1500 }), once = async (name: string) => { if (!taken.has(name)) await snap(p, name); };
  try {
    if (v.step === "round") { if (v.ready.includes(me)) return; await once("40-这轮打完"); await click("dy-ready"); seen.add("看完结果"); } else {
      if (v.active !== me) return; const m = choose(v, me, rng);
      if (m.type === "DRAW") await click("dy-deck-" + m.deck);
      else if (m.type === "KEEP") {
        await once("41-翻出一张"); const own = v.rows[me].length;
        if (dragged < 6 && Math.random() < .3) { const a = (await p.locator(".dy-held .dy-slot").boundingBox())!, b = (await p.locator(".dy-mine").boundingBox())!; await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(a.x + 30, a.y + 40, { steps: 4 }); await p.mouse.move(b.x + b.width * (m.side === "l" ? .2 : .8), b.y + b.height / 2 + 20, { steps: 6 }); await p.waitForTimeout(80); await once("42-拖着放"); await p.mouse.up(); dragged++; seen.add("拖着放"); }
        else await click("dy-keep-" + (own ? m.side : "l"));
      } else if (m.type === "BACK") { await click("dy-deck-" + m.deck); await p.waitForTimeout(60); const yes = p.locator(".dy-two .main"); if (await yes.count()) { await yes.click({ timeout: 1500 }); seen.add("先问一句"); } }
      else if (m.type === "BITE" || m.type === "TRADE") { await click("dy-card-" + m.card); await once("43-选中一张"); await click("dy-deck-" + m.deck); }
      else if (m.type === "SWAP") { await click("dy-card-" + m.card); await click("dy-swap"); }
      else if (m.type === "SHIFT") { const row = v.rows.find(r => r.includes(m.card))!; await click("dy-card-" + m.card); await click("dy-card-" + row[m.to]); await p.waitForTimeout(260); await once("44-挪位预览"); await click("dy-shift"); }
      else if (m.type === "GUESS") { await click("dy-bet-" + m.kind); await once("45-鹦鹉猜牌"); await click("dy-deck-" + m.deck); }
      else if (m.type === "PUT" || m.type === "PAIR") await click("dy-deck-" + m.deck); else await click(m.type === "AGAIN" ? "dy-again-turn" : "dy-skip"); seen.add(m.type);
    }
    for (let i = 0; i < 25 && latest.get(p)!.version === was; i++) await p.waitForTimeout(40);
  } catch (e) { if (process.env.DY_DEBUG) console.log(v.step, String(e).slice(0, 700)); await p.mouse.up().catch(() => {}); await p.keyboard.press("Escape").catch(() => {}); }
}
async function play(pages: Page[], stop: () => boolean, each?: (v: NonNullable<DySnapshot["view"]>) => Promise<void>, limit = 400_000) {
  const from = Date.now(); let was = -1, moved = Date.now(); while (!stop()) { const v = view(pages[0])!; if (v.seq !== was) { was = v.seq; moved = Date.now(); } await each?.(v); for (const p of pages) await step(p); await pages[0].waitForTimeout(50); if (Date.now() - from > limit) throw Error("超过时间没打完"); if (Date.now() - moved > 30_000) throw Error(`30 秒没有动静：${v.step} 轮到 ${v.active}`); }
}
const bots = async (p: Page, upTo: number) => { for (let n = await p.locator(".dy-people li:not(.add)").count(); n < upTo; n++) { await p.getByTestId("dy-add-bot").click(); await p.locator(`.dy-people li:not(.add):nth-child(${n + 1})`).waitFor(); } }, open = async (p: Page, name: string) => { await p.goto(base + "/?game=dy"); await p.locator(".dy-form input").first().fill(name); await p.getByRole("button", { name: "开一桌" }).click(); await p.locator(`.dy-people b:has-text("${name}")`).waitFor({ timeout: 20_000 }); };
const started = async (...ps: Page[]) => { for (const p of ps) { await p.locator(".dy-table").waitFor(); for (let i = 0; i < 50 && !view(p); i++) await p.waitForTimeout(50); } }, quit = (...ps: Page[]) => Promise.all(ps.map(p => p.context().close())), over = (p: Page) => () => view(p)?.step === "over";

async function normal() {
  const a = await device("房主"), b = await device("玩家"); await a.goto(base + "/?game=dy"); await a.locator(".dy-entry").waitFor({ timeout: 20_000 }); await a.waitForTimeout(1200); await snap(a, "01-入口"); await open(a, "房主小张"); assert(await a.getByTestId("dy-start").isDisabled(), "一个人不能开始");
  await b.goto(`${base}/?game=dy&room=${await a.getByTestId("dy-code").textContent()}`); await b.locator(".dy-sit input").fill("玩家小李"); await b.locator(".dy-sit .dy-btn").click(); await a.locator('.dy-people b:has-text("玩家小李")').waitFor(); await bots(a, 3); await snap(a, "02-房主准备"); await snap(b, "03-玩家准备"); assert.equal(await b.getByTestId("dy-start").count(), 0);
  await a.getByRole("button", { name: "规则", exact: true }).click(); for (let i = 0; i < 3; i++) { await a.locator(".dy-sheet .dy-seg button").nth(i).click(); await snap(a, `04-规则-${i + 1}`); } await a.keyboard.press("Escape");
  await a.getByTestId("dy-start").click(); await started(a, b); await a.waitForTimeout(500); await shot(a, "05-发牌"); let sheets = false, again = false;
  await play([a, b], over(a), async v => {
    if (!sheets && v.turn > 4) { sheets = true; for (const [n, t] of [["记录", "06-记录"], ["说话", "07-说话"]]) { await a.locator(".dy-side").getByRole("button", { name: n }).click(); await snap(a, t); if (n === "说话") await a.locator(".dy-talk button").first().click(); else await a.keyboard.press("Escape"); } await b.locator(".dy-say").first().waitFor(); await a.getByRole("button", { name: "房间", exact: true }).click(); await a.waitForTimeout(300); await snap(a, "09-房间"); await a.keyboard.press("Escape"); }
    if (!again && v.turn > 7) { again = true; await b.reload(); await b.locator(".dy-table").waitFor(); assert.equal(await b.locator(".dy-return").count(), 0, "刷新后还在自己座位"); await b.waitForTimeout(400); assert.equal(await b.locator(".dy-mine .dy-row .dy-slot").count(), view(b)!.rows[seat(b)].length, "刷新后牌列还在"); }
    if (await a.locator(".dy-banner").count()) await shot(a, "10-横幅"); if (await a.locator("[data-grab]").count()) await shot(a, "11-被动的牌"); if (await a.locator("[data-lit]").count()) await shot(a, "14-凑成");
  });
  for (const p of [a, b]) await p.locator(".dy-finale").waitFor({ timeout: 15_000 }); await a.waitForTimeout(2500); await snap(a, "12-打完"); await shot(b, "13-打完-玩家"); await a.getByRole("button", { name: "再来一局" }).click(); await started(a); await play([a, b], () => view(a)!.turn > 3 && view(a)!.step !== "over"); results.push("普通房：建房、加入、规则、点和拖、刷新接回、整局打完、再来一局"); await quit(a, b);
}
async function party() {
  const a = await device("房主"), b = await device("玩家"); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20_000 }); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await a.locator('.party-games button[data-game="dy"]').click(); await a.waitForTimeout(400); await shot(a, "20-派对房-选游戏"); await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {}); for (const p of [a, b]) await p.locator(".dy-lobby").waitFor({ timeout: 20_000 }); await bots(a, 4); await snap(a, "21-派对房-房主准备"); await snap(b, "22-派对房-玩家准备"); await a.getByTestId("dy-start").click(); await started(a, b);
  await play([a, b], over(a), async v => { if (v.turn > 5 && v.active === seat(a) && v.step === "draw" && !taken.has("23-派对房-轮到我")) { await a.locator('.dy-table[data-step="draw"]').waitFor().catch(() => {}); await snap(a, "23-派对房-轮到我"); await shot(b, "24-派对房-等别人"); } });
  for (const p of [a, b]) await p.locator(".party-result").waitFor({ timeout: 30_000 }); await a.waitForTimeout(600); await shot(a, "25-派对房-结算"); await shot(b, "26-派对房-结算-玩家"); results.push("派对房：选游戏、整局打完、回派对结算"); await quit(a, b);
}
/** 名字：人数、宽、高、要打开的开关 */
const MODES: Record<string, [number, number, number, string[]]> = { 五人小屏: [5, 360, 640, []], 横屏孔雀: [3, 844, 390, ["dy-opt-peacock"]], 两两一队: [4, 390, 664, ["dy-team"]], 电脑两扩展: [4, 1440, 900, ["dy-opt-peacock", "dy-opt-mantis"]] };
async function modes() {
  await Promise.all(Object.entries(MODES).map(async ([k, [n, w, h, opts]]) => {
    if (process.env.DY_MODE && process.env.DY_MODE !== k) return; const a = await device(k, w, h), hit = new Set<string>(); await open(a, "我"); await bots(a, n); for (const o of opts) { await a.getByTestId(o).click(); await a.locator(`[data-testid="${o}"][aria-pressed="true"]`).waitFor(); } await snap(a, `30-${k}-准备`);
    if (opts.includes("dy-team")) { const third = await a.locator(".dy-people li:nth-child(3) b").textContent(); await a.locator(".dy-people li:nth-child(2) button").click(); await snap(a, `30-${k}-换座位`); await a.locator(".dy-sheet .dy-talk button").nth(1).click(); await a.locator(`.dy-people li:nth-child(2) b:text-is("${third}")`).waitFor(); }
    await a.getByTestId("dy-start").click(); await started(a); const o = view(a)!.opts; assert.deepEqual([o.peacock, o.mantis, o.team], ["dy-opt-peacock", "dy-opt-mantis", "dy-team"].map(x => opts.includes(x)));
    await play([a], over(a), async v => { const t = v.active === seat(a) ? v.step : "别人"; if (hit.has(t) || v.turn < 6 || v.step === "over") return; if (t !== "别人" && await a.locator(".dy-table").getAttribute("data-step") !== v.step) return; hit.add(t); await snap(a, `31-${k}-${t}`); }); await a.locator(".dy-finale").waitFor({ timeout: 15_000 }); await a.waitForTimeout(2300); await snap(a, `32-${k}-打完`); results.push(`${k}：打完，${view(a)!.turn} 回合`); await quit(a);
  }));
}
process.on("SIGTERM", () => { server.kill("SIGKILL"); process.exit(1); });
let fail: unknown; try { for (const [k, f] of Object.entries({ normal, party, modes })) if (!only || only === k) await f(); } catch (e) { fail = e; let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${out}/卡住-${only ?? ""}${++i}.png` }).catch(() => {}); }
await browser.close(); server.kill("SIGKILL");
for (const r of results) console.log("✓", r); console.log("用到过：", [...seen].join("、")); for (const l of layout) console.log("版式：", l); for (const e of errors) console.log("报错：", e);
if (fail) { console.error(fail); console.error("服务器最后几行：", readFileSync(join(data, "server.log"), "utf8").slice(-1500)); }
rmSync(data, { recursive: true, force: true }); process.exit(fail || errors.size || layout.size ? 1 : 0);
