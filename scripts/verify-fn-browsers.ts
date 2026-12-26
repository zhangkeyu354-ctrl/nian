// 方鸟浏览器验收：先 npm run build 再运行。全部用点击和拖动玩：
//   normal：两部手机加一个电脑，建房、加入、拖着放、点着放、中途刷新、看记录规则收藏、说话，打到整局结束，再来一局、改玩法。
//   party：派对房选游戏、打完一局、回派对结算。
//   modes：高手、抢收藏、单人对罗宾、五人各打完一局；罗宾那局用电脑大小的窗口和鼠标。
// 每换一种画面就量版式，控制台不许报错。FN_ONLY、FN_OUT、FN_PORT、FN_MODE、PW_CHROME 可改。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";
import { choose } from "../packages/cubirds/src/bot.ts";
import type { FnSnapshot } from "../packages/cubirds/src/protocol.ts";
import { measure } from "./fn-measure.ts";

const only = process.env.FN_ONLY, PORT = Number(process.env.FN_PORT ?? 7100 + Math.floor(Math.random() * 800)), base = `http://127.0.0.1:${PORT}`, out = process.env.FN_OUT ?? "docs/cubirds/screens"; mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "fn-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", FN_PACE: process.env.FN_PACE ?? ".3" }; for (const k of ["FN", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), rng = (n: number) => Math.floor(Math.random() * n);
const errors = new Set<string>(), layout = new Set<string>(), results: string[] = [], taken = new Set<string>(), latest = new Map<Page, FnSnapshot>(), seen = new Set<string>();
const device = async (who: string, width = 390, height = 844) => {
  const touch = width < 1000, p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch })).newPage(); await p.addInitScript("globalThis.__name = f => f"); p.setDefaultTimeout(10_000);
  // 只听服务器发给这台设备的画面：按它自己看得到的来玩
  p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "fn:update" ? a[1] : a[0]?.snapshot; if (s?.players && "wait" in s && (s.version >= (latest.get(p)?.version ?? 0) || s.code !== latest.get(p)?.code)) latest.set(p, s); } catch { /* 别的消息 */ } }));
  p.on("pageerror", e => errors.add(`${who} 页面报错：${e.stack ?? e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404|TUNNEL/.test(m.text())) errors.add(`${who} 控制台：${m.text()}`); }); p.on("response", r => { if (r.status() >= 400 && r.url().startsWith(base) && !r.url().endsWith("pwa-lantern-192.png")) errors.add(`${who} HTTP ${r.status()}：${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.png` }); }, check = async (p: Page, where: string) => { for (const x of await measure(p)) layout.add(`${where}：${x}`); }, snap = async (p: Page, name: string) => { await p.waitForTimeout(350); await check(p, name); await shot(p, name); };
const view = (p: Page) => latest.get(p)?.view ?? null, seat = (p: Page) => { const s = latest.get(p)!; return s.players.findIndex(x => x.id === s.mySeat); };
let dragged = 0;
/** 看这台设备现在该做什么，照着点一步。演出还没完就先等 */
async function step(p: Page) {
  const v = view(p), me = seat(p); if (!v || me < 0 || v.active !== me || ["over", "round", "robin"].includes(v.step) || await p.locator(".fn-table").getAttribute("data-step").catch(() => "play") !== v.step) return;
  const m = choose(v, me, rng), was = latest.get(p)!.version, phone = (p.viewportSize()?.width ?? 0) < 1000;
  try {
    if (m.type === "LAY") {
      const pile = p.getByTestId("fn-stack-" + m.kind), end = p.getByTestId(`fn-end-${m.row}-${m.side}`);
      if (dragged < 6 && Math.random() < .3) {
        const a = (await pile.boundingBox())!, b = (await p.locator(`.fn-row[data-row="${m.row}"]`).boundingBox())!, x = b.x + b.width * (m.side === "l" ? .2 : .8); await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(a.x + 30, a.y - 20, { steps: 4 }); await p.mouse.move(x, b.y + b.height / 2 + 26, { steps: 6 }); await p.waitForTimeout(80); if (await p.locator(".fn-drag").count()) dragged++; await shot(p, "拖着放"); await p.mouse.up(); seen.add("拖着放");
      } else { await pile.click({ timeout: 1500 }); await p.waitForTimeout(120); if (phone) { await end.tap({ timeout: 1500 }); await p.waitForTimeout(120); if (!taken.has("选好位置")) await snap(p, "选好位置"); await p.getByTestId("fn-lay").tap({ timeout: 1500 }); } else { await end.click({ timeout: 1500 }); const sure = p.getByTestId("fn-lay"); if (await sure.count() && await sure.locator("small").count()) await sure.click({ timeout: 1500 }); } seen.add("点着放"); }
    } else if (m.type === "STEAL") { if (!taken.has("抢收藏")) await snap(p, "抢收藏"); await p.getByTestId("fn-steal").first().click({ timeout: 1500 }); await p.getByTestId("fn-take").click({ timeout: 1500 }); seen.add("抢收藏"); }
    else { if (m.type === "FLOCK" && !taken.has("成群")) await snap(p, "成群"); await p.getByTestId(m.type === "FLOCK" ? "fn-flock-" + m.kind : m.type === "DRAW" ? "fn-draw" : "fn-pass").click({ timeout: 1500 }); await p.waitForTimeout(60); const yes = p.locator(".fn-two .main"); if (await yes.count()) { await snap(p, "先问一句"); await yes.click({ timeout: 1500 }); seen.add("先问一句"); } seen.add({ FLOCK: "成群", DRAW: "摸牌", PASS: "不做" }[m.type]); }
    for (let i = 0; i < 25 && latest.get(p)!.version === was; i++) await p.waitForTimeout(40);
  } catch (e) { if (process.env.FN_DEBUG) console.log(v.step, String(e).slice(0, 700)); await p.mouse.up().catch(() => {}); await p.keyboard.press("Escape").catch(() => {}); }
}
async function play(pages: Page[], stop: () => boolean, each?: (v: NonNullable<FnSnapshot["view"]>) => Promise<void>, limit = 400_000) {
  const from = Date.now(); let was = -1, moved = Date.now(); while (!stop()) { const v = view(pages[0])!; if (v.seq !== was) { was = v.seq; moved = Date.now(); } await each?.(v); for (const p of pages) await step(p); await pages[0].waitForTimeout(50); if (Date.now() - from > limit) throw Error("超过时间没打完"); if (Date.now() - moved > 30_000) throw Error(`30 秒没有动静：${v.step} 轮到 ${v.active}`); }
}
const bots = async (p: Page, upTo: number) => { for (let n = await p.locator(".fn-people li:not(.add)").count(); n < upTo; n++) { await p.getByTestId("fn-add-bot").click(); await p.locator(`.fn-people li:not(.add):nth-child(${n + 1})`).waitFor(); } }, open = async (p: Page, name: string) => { await p.goto(base + "/?game=fn"); await p.locator(".fn-form input").first().fill(name); await p.getByRole("button", { name: "开一桌" }).click(); await p.locator(`.fn-people b:has-text("${name}")`).waitFor({ timeout: 20_000 }); };
const started = async (...ps: Page[]) => { for (const p of ps) { await p.locator(".fn-table").waitFor(); for (let i = 0; i < 50 && !view(p); i++) await p.waitForTimeout(50); } }, quit = (...ps: Page[]) => Promise.all(ps.map(p => p.context().close())), over = (p: Page) => () => view(p)?.step === "over";

async function normal() {
  const a = await device("房主"), b = await device("玩家"); await a.goto(base + "/?game=fn"); await a.locator(".fn-entry").waitFor({ timeout: 20_000 }); await a.waitForTimeout(1200); await snap(a, "01-入口"); await open(a, "房主小张"); assert(await a.getByTestId("fn-start").isDisabled(), "一个人不能开始");
  await b.goto(`${base}/?game=fn&room=${await a.getByTestId("fn-code").textContent()}`); await b.locator(".fn-sit input").fill("玩家小李"); await b.locator(".fn-sit .fn-btn").click(); await a.locator('.fn-people b:has-text("玩家小李")').waitFor(); await bots(a, 3); await snap(a, "02-房主准备"); await snap(b, "03-玩家准备"); assert.equal(await b.getByTestId("fn-start").count(), 0);
  await a.getByRole("button", { name: "规则", exact: true }).click(); for (let i = 0; i < 3; i++) { await a.locator(".fn-sheet .fn-seg button").nth(i).click(); await snap(a, `04-规则-${i + 1}`); } await a.keyboard.press("Escape");
  await a.getByTestId("fn-start").click(); await started(a, b); await a.waitForTimeout(500); await shot(a, "05-发牌"); let sheets = false, again = false;
  await play([a, b], over(a), async v => {
    if (!sheets && v.turn > 4) { sheets = true; for (const [n, t] of [["记录", "06-记录"], ["说话", "07-说话"]]) { await a.locator(".fn-side").getByRole("button", { name: n }).click(); await snap(a, t); if (n === "说话") await a.locator(".fn-talk button").first().click(); else await a.keyboard.press("Escape"); } await b.locator(".fn-say").first().waitFor(); await a.locator(".fn-foe").first().click(); await snap(a, "08-看收藏"); await a.keyboard.press("Escape"); await a.getByRole("button", { name: "房间", exact: true }).click(); await a.waitForTimeout(300); await snap(a, "09-房间"); await a.keyboard.press("Escape"); }
    if (!again && v.turn > 7) { again = true; await b.reload(); await b.locator(".fn-table").waitFor(); assert.equal(await b.locator(".fn-return").count(), 0, "刷新后还在自己座位"); assert.equal(await b.locator(".fn-hand .fn-card").count(), view(b)!.hand!.length, "刷新后手牌还在"); }
    if (await a.locator(".fn-show").count()) await shot(a, "10-成群亮相"); if (await a.locator(".fn-grab, [data-grab]").count()) await shot(a, "11-夹住");
  });
  for (const p of [a, b]) await p.locator(".fn-finale").waitFor({ timeout: 15_000 }); await a.waitForTimeout(2500); await snap(a, "12-打完"); await shot(b, "13-打完-玩家"); await a.getByRole("button", { name: "再来一局" }).click(); await started(a); await play([a, b], () => view(a)!.turn > 3 && view(a)!.step !== "over"); results.push("普通房：建房、加入、规则、点和拖、刷新接回、整局打完、再来一局"); await quit(a, b);
}
async function party() {
  const a = await device("房主"), b = await device("玩家"); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20_000 }); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await a.locator('.party-games button[data-game="fn"]').click(); await a.waitForTimeout(400); await shot(a, "20-派对房-选游戏"); await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {}); for (const p of [a, b]) await p.locator(".fn-lobby").waitFor({ timeout: 20_000 }); await bots(a, 4); await snap(a, "21-派对房-房主准备"); await snap(b, "22-派对房-玩家准备"); await a.getByTestId("fn-start").click(); await started(a, b);
  await play([a, b], over(a), async v => { if (v.turn > 5 && v.active === seat(a) && v.step === "lay" && !taken.has("23-派对房-轮到我")) { await a.locator('.fn-table[data-step="lay"]').waitFor().catch(() => {}); await snap(a, "23-派对房-轮到我"); await shot(b, "24-派对房-等别人"); } });
  for (const p of [a, b]) await p.locator(".party-result").waitFor({ timeout: 30_000 }); await a.waitForTimeout(600); await shot(a, "25-派对房-结算"); await shot(b, "26-派对房-结算-玩家"); results.push("派对房：选游戏、整局打完、回派对结算"); await quit(a, b);
}
const MODES: Record<string, [string, number, number, number]> = { 高手: ["expert", 3, 844, 390], 抢收藏: ["steal", 4, 390, 664], 罗宾: ["robin", 1, 1440, 900], 五人: ["standard", 5, 360, 640] };
async function modes() {
  for (const [k, [mode, n, w, h]] of Object.entries(MODES)) {
    if (process.env.FN_MODE && process.env.FN_MODE !== k) continue; const a = await device(k, w, h), hit = new Set<string>(); await open(a, "我"); if (n > 1) await bots(a, n); await a.getByTestId("fn-mode-" + mode).click(); await a.locator(`[data-testid="fn-mode-${mode}"][aria-pressed="true"]`).waitFor(); await snap(a, `30-${k}-准备`); await a.getByTestId("fn-start").click(); await started(a); assert.equal(view(a)!.opts.mode, mode);
    await play([a], over(a), async v => { const t = v.active === seat(a) ? v.step : "别人"; if (hit.has(t) || v.turn < 6 || v.step === "over") return; if (t !== "别人" && await a.locator(".fn-table").getAttribute("data-step") !== v.step) return; hit.add(t); await snap(a, `31-${k}-${t}`); }); await a.locator(".fn-finale").waitFor({ timeout: 15_000 }); await a.waitForTimeout(2300); await snap(a, `32-${k}-打完`); results.push(`${k}：打完，${view(a)!.turn} 回合`); await quit(a);
  }
}
process.on("SIGTERM", () => { server.kill("SIGKILL"); process.exit(1); });
let fail: unknown; try { for (const [k, f] of Object.entries({ normal, party, modes })) if (!only || only === k) await f(); } catch (e) { fail = e; let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${out}/卡住-${only ?? ""}${++i}.png` }).catch(() => {}); }
await browser.close(); server.kill("SIGKILL");
for (const r of results) console.log("✓", r); console.log("用到过：", [...seen].join("、")); for (const l of layout) console.log("版式：", l); for (const e of errors) console.log("报错：", e);
if (fail) { console.error(fail); console.error("服务器最后几行：", readFileSync(join(data, "server.log"), "utf8").slice(-1500)); }
rmSync(data, { recursive: true, force: true }); process.exit(fail || errors.size || layout.size ? 1 : 0);
