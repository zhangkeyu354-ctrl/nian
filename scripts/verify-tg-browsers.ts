// 纸牌帮浏览器验收：先 npm run build 再运行。真手机大小的网页，全部用点击和拖动玩：
//   normal：两个人加一个电脑，建房、加入、拖筹码、抢筹码、中途刷新、看记录和规则，打到整局结束，再来一局、改设置。
//   party：派对房选游戏、打完一局、回派对结算。
//   crowd：一个人加九个电脑，每个阶段各量八种屏幕。
//   modes：四种难度、八种牌局、小丑、金库、工具都真打几场。TG_MODE=名字 只打一种，TG_PART=0/2 分两份并行。
// 每换一种画面就量版式，控制台不许报错。TG_ONLY、TG_OUT、TG_PORT、PW_CHROME 可改。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";
import { chipMove, exitMove, read } from "../packages/the-gang/src/bot.ts";
import type { TgSnapshot } from "../packages/the-gang/src/protocol.ts";
import { measure } from "./tg-measure.ts";

const only = process.env.TG_ONLY, PORT = Number(process.env.TG_PORT ?? 7100 + Math.floor(Math.random() * 800)), base = `http://127.0.0.1:${PORT}`, out = process.env.TG_OUT ?? "docs/the-gang/screens"; mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "tg-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", TG_PACE: process.env.TG_PACE ?? (only === "normal" ? ".45" : ".15") };
for (const k of ["TG", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
import { LOOKS, room } from "./tg-fixtures.ts";
const cases = new Map<string, string>();
if ((!only || only === "modes") && !process.env.TG_MODE && !process.env.TG_PART) {
  mkdirSync(env.TG_DATA_DIR, { recursive: true });
  for (const [scene, action] of Object.entries({ 小丑: "小丑", 传牌: "传牌", 提议: "同意专家", 专家挑牌: "专家挑牌", 猜点数: "一起猜", 工具: "亮牌工具" }))
    cases.set(action, room(env.TG_DATA_DIR, LOOKS[scene](), false));
}
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), rng = (n: number) => Math.floor(Math.random() * n);
const errors = new Set<string>(), layout = new Set<string>(), results: string[] = [], taken = new Set<string>(), latest = new Map<Page, TgSnapshot>();
const phone = async (who: string, width = 390, height = 844) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 1000, hasTouch: true })).newPage(); await p.addInitScript("globalThis.__name = f => f"); p.setDefaultTimeout(10_000);
  // 只听服务器发给这部手机的画面：按它自己看得到的来玩
  p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "tg:update" ? a[1] : a[0]?.snapshot; if (s?.players && "since" in s && (s.version >= (latest.get(p)?.version ?? 0) || s.code !== latest.get(p)?.code)) latest.set(p, s); } catch { /* 别的消息 */ } }));
  p.on("pageerror", e => errors.add(`${who} 页面报错：${e.stack ?? e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.add(`${who} 控制台：${m.text()}`); });
  p.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("pwa-lantern-192.png")) errors.add(`${who} HTTP ${r.status()}：${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.png` }); };
const check = async (p: Page, where: string) => { if (await p.locator(".tg-intro, .tg-finale").count()) return; for (const x of await measure(p)) layout.add(`${where}：${x}`); };
/** 弹窗和准备页：不出屏，字不小于 12px，按钮够大 */
const plain = async (p: Page, where: string) => { for (const x of await p.evaluate(() => { const bad: string[] = [], W = innerWidth; if (document.documentElement.scrollWidth > W + 1) bad.push("能横着滑"); for (const e of document.querySelectorAll<HTMLElement>(".tg-app *")) { const r = e.getBoundingClientRect(); if (!r.width || e.closest("svg, .tg-poster, .tg-air, .tg-vault")) continue; if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.replace(/[★·]/g, "").trim())) { if (parseFloat(getComputedStyle(e).fontSize) < 12) bad.push(`字太小：${e.textContent!.slice(0, 14)}`); if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== "inline") bad.push(`字放不下：${e.textContent!.slice(0, 14)}`); } if (e instanceof HTMLButtonElement && (r.height < 32 || r.right > W + 1 || r.left < -1)) bad.push(`按钮：${e.textContent!.slice(0, 14)} ${Math.round(r.width)}×${Math.round(r.height)}`); } return [...new Set(bad)]; })) layout.add(`${where}：${x}`); };
const clear = async (p: Page) => { for (const q of [".tg-intro", ".tg-finale"]) await p.locator(q).click({ timeout: 400 }).catch(() => {}); };
const seat = (p: Page) => { const s = latest.get(p)!; return s.players.findIndex(x => x.id === s.mySeat); }, view = (p: Page) => latest.get(p)?.view ?? null;
const main = (p: Page) => p.getByTestId("tg-main").click({ timeout: 1500 });
let missed = 0, dragged = false; const seen = new Set<string>(), fights = new Map<string, number>();
// 能点的手牌会一直轻轻晃，Playwright 等不到它停下，所以 force
/** 看这部手机现在该做什么，照着点一步 */
async function step(p: Page): Promise<void> {
  const v = view(p), me = seat(p); if (!v || me < 0 || v.step === "end" || v.step === "show") return; if (await p.locator(".tg-intro, .tg-finale").count()) { await clear(p); return; }
  try {
    if (v.step === "chips" && !v.plan && !v.task) {
      const key = `${v.heist}:${v.round}:${me}`, n = fights.get(key) ?? 0, r = read(v, me, rng, 60), m = chipMove(v, me, r.rank, n, () => true) ?? exitMove(v, me, r.rank, 0) ?? (v.waiting.includes(me) && !v.exits.some(c => c.hold === me) && v.exits.some(c => c.hold === null) && v.chips[4].some(c => c.hold === me) && Math.random() < .3 ? { type: "EXIT" as const, id: v.exits.findIndex(c => c.hold === null), from: null } : null); if (!m) return; fights.set(key, n + 1);
      if (m.type === "TAKE" && !dragged && (!only || only === "normal") && m.from === null) { dragged = true; const a = (await p.getByTestId("tg-chip-" + m.id).boundingBox())!, b = (await p.locator(".tg-mine").boundingBox())!; await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(a.x + 20, a.y + 60, { steps: 4 }); if (!await p.locator(".tg-fly.drag").count()) { await p.mouse.up(); dragged = false; const q = [a.x + a.width / 2, a.y + a.height / 2], on = await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.outerHTML.slice(0, 90), q); assert(++missed < 4, `拖了 4 次都没有筹码跟着手指，按下去的地方是 ${on}`); console.log("没拖起来，再拖一次；按下去的地方是", on); return; } await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 }); await p.mouse.up(); await p.waitForFunction(() => document.querySelector('[data-testid="tg-mine"] .tg-chip'), null, { timeout: 3000 }); seen.add("拖筹码"); return; }
      if (m.type !== "TAKE" && m.type !== "EXIT") return; if (m.type === "TAKE" && m.from !== null) seen.add("抢筹码"); if (m.type === "EXIT") seen.add("撤退");
      await p.getByTestId(`tg-${m.type === "TAKE" ? "chip" : "exit"}-${m.id}`).click({ timeout: 1500 }); await main(p); await p.waitForTimeout(60); return;
    }
    if (!v.waiting.includes(me)) return; const all = async (q: string) => p.locator(`${q}:not([disabled])`);
    if (v.plan) { await main(p); seen.add("同意专家"); return; }
    if (v.step === "joker") { const b = await all(".tg-row.big button"); if (await b.count()) await b.first().click(); else { await p.getByRole("button", { name: "重新翻两张" }).click(); return; } await main(p); seen.add("小丑"); return; }
    if (v.task || v.step === "pass") { await (await all(".tg-hand button")).first().click({ force: true }); await main(p); seen.add(v.task ? "专家挑牌" : "传牌"); return; }
    if (v.step === "vote") { await p.locator(".tg-board button").nth(rng(v.board.length)).click(); await main(p); seen.add("投票"); return; }
    if (v.step === "deal") { const b = p.locator(v.deal!.own ? ".tg-hand button" : ".tg-row.big button"); for (let i = 0; i < v.deal!.need; i++) if (await b.nth(i).getAttribute("aria-pressed") !== "true") await b.nth(i).click({ force: true }); await main(p); seen.add("荷官"); return; }
    if (v.step === "tool") { if (await p.locator('.tg-opts button[aria-pressed="true"]').count() === 0) { await p.locator(".tg-dock .tg-opts button").first().click(); await (await all(".tg-dock .tg-row.big button")).first().click(); } await main(p); seen.add("亮牌工具"); return; }
    if (v.step === "guess") { if (v.top === me) return; const b = p.locator(".tg-dock .tg-opts button"), i = v.votes.findIndex(x => x !== null), opts = v.ask === "rank" ? [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2] : [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]; await b.nth(i >= 0 ? opts.indexOf(v.votes[i]!) : v.ask === "rank" ? 0 : 8).click(); await main(p); seen.add("一起猜"); return; }
    if (v.step === "over") { if (v.done[me]) return; await main(p); return; } await main(p);
  } catch (e) { if (e instanceof assert.AssertionError) throw e; if (process.env.TG_DEBUG) console.log(v.step, String(e).slice(0, 900)); await p.keyboard.press("Escape").catch(() => {}); }
}
/** 一直玩到满足条件。each 每次换步骤时叫一次 */
async function play(pages: Page[], stop: () => boolean, each?: (v: NonNullable<TgSnapshot["view"]>) => Promise<void>, limit = 150_000) {
  const from = Date.now(); let was = "", moved = Date.now();
  while (!stop()) { const v = view(pages[0])!, k = [v.heist, v.round, v.step, v.shown, v.seq].join(); if (k !== was) { was = k; moved = Date.now(); } await each?.(v); for (const p of pages) await step(p); await pages[0].waitForTimeout(70); if (Date.now() - from > limit) throw Error("超过时间没打完：" + k); if (Date.now() - moved > 25_000) throw Error("25 秒没有动静：" + k + JSON.stringify(v.waiting)); }
}
const bots = async (p: Page, upTo: number) => { for (let n = await p.locator(".tg-people li:not(.add)").count(); n < upTo; n++) { await p.getByTestId("tg-add-bot").click(); await p.locator(`.tg-people li:not(.add):nth-child(${n + 1})`).waitFor(); } };
const open = async (p: Page, name: string) => { await p.goto(base + "/?game=tg"); await p.locator(".tg-form input").first().fill(name); await p.getByRole("button", { name: "开一桌" }).click(); await p.locator(`.tg-people b:has-text("${name}")`).waitFor({ timeout: 20_000 }); };
const started = async (...ps: Page[]) => { for (const p of ps) await p.locator(".tg-table").waitFor(); for (const p of ps) for (let i = 0; i < 50 && !view(p); i++) await p.waitForTimeout(50); }, quit = (...ps: Page[]) => Promise.all(ps.map(p => p.context().close()));

async function normal() {
  const a = await phone("房主"), b = await phone("玩家"); await a.goto(base + "/?game=tg"); await a.locator(".tg-entry").waitFor({ timeout: 20_000 }); await a.waitForTimeout(600); await plain(a, "入口"); await shot(a, "01-入口"); await open(a, "房主小张"); assert(await a.getByTestId("tg-start").isDisabled(), "一个人不能开始");
  await b.goto(`${base}/?game=tg&room=${await a.getByTestId("tg-code").textContent()}`); await b.locator(".tg-sit input").fill("玩家小李"); await b.locator(".tg-sit .tg-btn").click(); await a.locator('.tg-people b:has-text("玩家小李")').waitFor(); await bots(a, 4); await a.waitForTimeout(400); await plain(a, "准备"); await shot(a, "02-普通房-房主准备"); await shot(b, "03-普通房-玩家准备");
  await a.getByTestId("tg-more").click(); await a.waitForTimeout(200); await plain(a, "更多玩法"); await shot(a, "04-更多玩法"); await a.getByTestId("tg-flow").click(); await a.waitForTimeout(250); await plain(a, "选牌局"); await shot(a, "05-选牌局"); await a.keyboard.press("Escape"); assert.equal(await b.getByTestId("tg-start").count(), 0);
  for (let i = 0; i < 5; i++) { if (!i) await a.getByRole("button", { name: "规则", exact: true }).click(); await a.locator(".tg-tabs button").nth(i).click(); await a.waitForTimeout(150); await plain(a, `规则 ${i + 1}`); await shot(a, `06-规则-${i + 1}`); } await a.keyboard.press("Escape");
  await a.getByTestId("tg-start").click(); await a.locator(".tg-intro").waitFor(); await a.waitForTimeout(700); await shot(a, "07-开场"); await started(a, b); let again = false, sheets = false;
  await play([a, b], () => view(a)!.step === "end", async v => {
    if (v.step === "chips" && !await a.locator(".tg-intro").count()) { const k = `10-第${v.round}轮`; if (!taken.has(k)) { await a.waitForTimeout(900); await check(a, k); await shot(a, k); await shot(b, k + "-玩家"); } }
    if (!sheets && v.step === "chips" && v.round === 2) { sheets = true; await clear(a); for (const [n, t] of [["牌型", "11-牌型"], ["记录", "12-记录"], ["说话", "13-说话"]]) { await a.locator(".tg-side-tools").getByRole("button", { name: n }).click(); await a.waitForTimeout(280); await plain(a, t); await shot(a, t); if (n === "说话") await a.locator(".tg-phrases button").first().click(); else await a.keyboard.press("Escape"); } await b.locator(".tg-talk").first().waitFor(); }
    if (!again && v.step === "chips" && v.round === 3) { again = true; await b.reload(); await b.locator(".tg-table").waitFor(); assert.equal(await b.locator(".tg-return").count(), 0, "刷新后还在自己座位"); assert.equal(await b.locator(".tg-hand .tg-card").count(), 2, "刷新后手牌还在"); }
    if (v.step === "show" && v.shown >= 2) { await a.waitForTimeout(500); await check(a, "亮牌"); await shot(a, "14-亮牌"); }
    if (v.step === "over") { const k = v.result!.win ? "得手" : "失手"; if (!taken.has("16-" + k)) { if (await a.locator(".tg-verdict[data-on]").count()) return; await a.locator(".tg-finale, .tg-verdict[data-on]").first().waitFor({ timeout: 6000 }); if (!await a.locator(".tg-finale").count()) return; /* 演出刚被点掉，下一场再拍 */ await a.waitForTimeout(v.result!.win ? 2600 : 900); await shot(a, "15-演出-" + k); await clear(a); await a.locator(".tg-verdict[data-on]").waitFor(); await a.waitForTimeout(500); await check(a, k); await shot(a, "16-" + k); } }
  }); await clear(a); await a.locator(".tg-verdict[data-on]").waitFor(); await a.waitForTimeout(400); await check(a, "打完"); await shot(a, "17-打完"); await clear(b); await shot(b, "18-打完-玩家");
  await a.getByRole("button", { name: "再来一局" }).click(); await a.waitForFunction(() => !document.querySelector(".tg-table[data-show]")); await play([a, b], () => view(a)!.round >= 2); await a.getByRole("button", { name: "房间", exact: true }).click(); await a.waitForTimeout(250); await plain(a, "房间"); await shot(a, "19-房间"); results.push("普通房：建房、加入、规则、拖筹码、刷新接回、整局打完、再来一局"); await quit(a, b);
}
async function party() {
  const a = await phone("房主"), b = await phone("玩家"); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20_000 }); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await a.locator('.party-games button[data-game="tg"]').click(); await a.waitForTimeout(400); await shot(a, "20-派对房-选游戏"); await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {}); for (const p of [a, b]) await p.locator(".tg-lobby").waitFor({ timeout: 20_000 }); await bots(a, 5); await a.waitForTimeout(400); await plain(a, "派对房准备"); await shot(a, "21-派对房-房主准备"); await shot(b, "22-派对房-玩家准备"); await a.getByTestId("tg-start").click(); await started(a, b);
  await play([a, b], () => view(a)?.step === "end", async v => { const k = v.step === "chips" && v.round === 2 ? "23-派对房-拿筹码" : v.step === "over" ? "24-派对房-结果" : ""; if (k && !taken.has(k)) { await clear(a); await a.waitForTimeout(700); await clear(a); await check(a, k); await shot(a, k); await shot(b, k + "-玩家"); } });
  for (const p of [a, b]) await p.locator(".party-result").waitFor({ timeout: 25_000 }); await a.waitForTimeout(600); await shot(a, "25-派对房-结算"); await shot(b, "26-派对房-结算-玩家"); results.push("派对房：选游戏、整局打完、回派对结算"); await quit(a, b);
}
const SIZES = [[360, 640], [390, 664], [390, 844], [667, 375], [844, 390], [768, 1024], [1366, 768], [1920, 1080]];
async function crowd() {
  const a = await phone("满座"); await open(a, "我"); await bots(a, 10); await plain(a, "十人准备"); await a.getByTestId("tg-start").click(); await started(a); const did = new Set<string>();
  const sweep = async (tag: string) => { if (did.has(tag)) return; did.add(tag); for (const [w, h] of SIZES) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(260); await clear(a); await check(a, `十人${tag} ${w}×${h}`); await shot(a, `30-十人${tag}-${w}x${h}`); } await a.setViewportSize({ width: 390, height: 844 }); await a.waitForTimeout(200); };
  await play([a], () => did.size >= 4, async v => { if (await a.locator(".tg-intro, .tg-finale").count()) return; if (v.step === "chips" && v.round === 2) await sweep("第二轮"); if (v.step === "chips" && v.round === 4 && v.chips[4].filter(c => c.hold !== null).length > 5) await sweep("红筹码"); if (v.step === "show" && v.shown > 2) await sweep("亮牌"); if (v.step === "over") await sweep("结果"); }); results.push("满座：十个人，拿筹码、红筹码、亮牌、结果各量八种屏幕"); await quit(a);
}
type Mode = { n: number; heists: number; level?: string; flow?: string; on?: ("jokers" | "vaults" | "tools")[] };
const MODES: Record<string, Mode> = { 进阶: { n: 5, heists: 5, level: "adv" }, 专业: { n: 4, heists: 5, level: "pro" }, 神偷: { n: 6, heists: 5, level: "master" }, 奥马哈: { n: 6, heists: 2, flow: "omaha" }, 梭哈: { n: 7, heists: 2, flow: "stud" }, 香蕉船: { n: 9, heists: 2, flow: "banana" }, 投票: { n: 5, heists: 2, flow: "vote" }, 荷官一: { n: 5, heists: 3, flow: "dealer1" }, 荷官二: { n: 5, heists: 3, flow: "dealer2" }, 荷官三: { n: 4, heists: 3, flow: "dealer3" }, 小丑金库: { n: 8, heists: 4, on: ["jokers", "vaults"] }, 工具: { n: 5, heists: 4, on: ["tools"] } };
async function modes() {
  const [part, parts] = (process.env.TG_PART ?? "0/1").split("/").map(Number), list = Object.entries(MODES).filter(([k], i) => process.env.TG_MODE ? k === process.env.TG_MODE : i % parts === part);
  assert(list.length, "没有匹配的玩法");
  // 先用固定存档验证罕见操作。其余座位无人操作，版本递增才能证明服务器接受了这次点击。
  for (const [action, code] of cases) {
    const p = await phone(action);
    await p.addInitScript(c => localStorage.setItem("tg-seat-" + c, "seat-token-" + c + "0"), code);
    await p.goto(base + "/?game=tg&room=" + code);
    await p.locator(".tg-table").waitFor();
    const version = latest.get(p)!.version;
    seen.delete(action);
    for (let i = 0; i < 5 && !seen.has(action); i++) { await p.waitForTimeout(350); await step(p); }
    assert(seen.has(action), "没有实际操作：" + action);
    for (let i = 0; i < 30 && latest.get(p)!.version === version; i++) await p.waitForTimeout(100);
    assert(latest.get(p)!.version > version, "服务器未确认：" + action);
    results.push("固定局面：" + action);
    await p.context().close();
  }
  if (process.env.TG_ACTIONS_ONLY) { assert(cases.size); return; }
  for (const [k, m] of list) {
    const a = await phone(k), hit = new Set<string>(); await open(a, "我"); await bots(a, m.n); if (m.level) await a.getByTestId("tg-level-" + m.level).click(); if (m.flow || m.on) await a.getByTestId("tg-more").click(); if (m.flow) { await a.getByTestId("tg-flow").click(); await a.getByTestId("tg-flow-" + m.flow).click(); await a.locator(".tg-sheet").waitFor({ state: "detached" }); } for (const x of m.on ?? []) { await a.getByTestId("tg-" + x).click(); await a.locator(`[data-testid="tg-${x}"][aria-checked="true"]`).waitFor(); }
    await a.getByTestId("tg-start").click(); await started(a);
    const opts = view(a)!.opts;
    assert.equal(opts.level, m.level ?? "basic", k + " 难度不符");
    assert.equal(opts.flow, m.flow ?? "texas", k + " 牌局不符");
    for (const key of m.on ?? []) assert(opts[key], k + " 没有启用 " + key);
    const required = m.flow === "vote" ? "投票" : m.flow?.startsWith("dealer") ? "荷官" : null;
    if (required) seen.delete(required);
    await play([a], () => { const v = view(a)!; return v.step === "end" || v.heist >= m.heists && v.step === "over"; }, async v => { if (await a.locator(".tg-intro, .tg-finale").count()) return; const t = `${v.step}${v.step === "chips" ? v.round : ""}${v.plan ? "-提议" : v.task ? "-挑牌" : ""}`; if (hit.has(t)) return; hit.add(t); await a.waitForTimeout(500); if (await a.locator(".tg-intro, .tg-finale").count()) { hit.delete(t); return; } await check(a, `${k} ${t}`); await shot(a, `40-${k}-${t}`); }, 240_000);
    if (required) assert(seen.has(required), k + " 没有实际操作：" + required);
    results.push(`${k}：${m.n} 人打了 ${view(a)!.heist} 场`); await quit(a);
  }
}
process.on("SIGTERM", () => { server.kill("SIGKILL"); process.exit(1); });
let fail: unknown;
try { for (const [k, f] of Object.entries({ normal, party, crowd, modes })) if (!only || only === k) await f(); } catch (e) { fail = e; let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${out}/卡住-${only ?? ""}${++i}.png` }).catch(() => {}); }
await browser.close(); server.kill("SIGKILL");
for (const r of results) console.log("✓", r); console.log("用到过：", [...seen].join("、")); for (const l of layout) console.log("版式：", l); for (const e of errors) console.log("报错：", e);
if (fail) { console.error(fail); console.error("服务器最后几行：", readFileSync(join(data, "server.log"), "utf8").split("关闭此窗口即停止服务器。").pop()); }
rmSync(data, { recursive: true, force: true }); process.exit(fail || errors.size || layout.size ? 1 : 0);
