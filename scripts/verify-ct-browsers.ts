// 卡坦岛浏览器验收：先 npm run build 再运行。全部用点击玩。
//   normal：三个真人（390×844、360×640、另一台 390×844），打到分出输赢，中途刷新一次，再来一局。
//   solo：一个人加电脑打一局，CT_SIZE=宽x高，CT_BOTS=几个电脑（2–5），CT_FIXED=1 用新手固定图。
//   party：派对房选游戏、加电脑、打完一局、回派对结算。
// CT_ONLY、CT_OUT、CT_PORT、CT_SECONDS、CT_GOAL（8/10/12）、PW_CHROME 可改。没有显卡的机器加 CT_SOFT=1。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import type { CtSnapshot } from "../packages/catan/src/protocol.ts";
import { listen, step } from "./ct-stage/play.ts";
const only = process.env.CT_ONLY, PORT = Number(process.env.CT_PORT ?? 7100 + Math.floor(Math.random() * 800)), base = `http://127.0.0.1:${PORT}`, out = process.env.CT_OUT ?? join(tmpdir(), "ct-screens"), SECONDS = Number(process.env.CT_SECONDS ?? 420), GOAL = process.env.CT_GOAL ?? "8"; mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "ct-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", CT_PACE: process.env.CT_PACE ?? "0.05" }; for (const k of ["CT", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: process.env.CT_SOFT ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [], ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}) }), errors = new Set<string>(), layout = new Set<string>(), latest = new Map<Page, CtSnapshot>(), taken = new Set<string>(), did = new Map<string, number>(), results: string[] = [];
/** CT_FAST=0 时照正常速度演动画，默认跳过，只看结果 */
const fast = process.env.CT_FAST === "0" ? "" : "globalThis.ctFast = true;" + (process.env.CT_SOFT ? "{ const raf = requestAnimationFrame.bind(window); let q = [], on = false; window.requestAnimationFrame = f => { q.push(f); if (!on) { on = true; setTimeout(() => raf(t => { on = false; const a = q; q = []; for (const g of a) g(t); }), 220); } return 1; }; }" : "");
const open = async (who: string, width: number, height: number, name: string) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 1000 && !process.env.CT_SOFT ? 2 : 1, isMobile: width < 1000, hasTouch: width < 1000 })).newPage(); await p.addInitScript(`${fast} globalThis.__name = f => f; try { localStorage.setItem("zl:nickname", ${JSON.stringify(name)}); } catch {}`); p.setDefaultTimeout(20_000); listen(p, s => latest.set(p, s));
  p.on("pageerror", e => errors.add(`${who} 页面报错：${e.stack ?? e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404|ERR_TUNNEL|ERR_INTERNET/.test(m.text())) errors.add(`${who} 控制台：${m.text()}`); }); p.on("response", r => { if (r.status() >= 400 && !/pwa-lantern-192/.test(r.url())) errors.add(`${who} HTTP ${r.status()}：${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.png`, timeout: 8000 }).catch(() => {}); };
/** 能点的东西和字：不出屏、不太小、没被别的盖住、字没伸出自己的框 */
const check = async (p: Page, where: string) => { for (const x of await p.evaluate(() => {
  const moving = (e: Element | null): boolean => !!e && (e.getAnimations().some(a => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity) || moving(e.parentElement)), bad: string[] = [], W = innerWidth, H = innerHeight, root = document.querySelector(".ct"); if (!root) return ["没有画面"]; if (document.documentElement.scrollWidth > W + 1) bad.push("能横着滑");
  const top = [...root.querySelectorAll(".ct-mask:not([hidden]), .ct-end")].at(-1), scope = top ?? root;
  // Unlike generic invisible controls, a resource card must never have a zero-sized box.
  if (!top) for (const e of root.querySelectorAll<HTMLElement>(".ct-hand .ct-res")) {
    const r = e.getBoundingClientRect(), label = e.querySelector<HTMLElement>("small"), art = e.querySelector<HTMLElement>("img");
    if (r.width < 28 || r.height < 42 || !label || label.getBoundingClientRect().height < 11 || !art || art.getBoundingClientRect().height < 22) bad.push(`资源牌塌缩 ${e.getAttribute("aria-label")} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }
  for (const e of scope.querySelectorAll<HTMLElement>("button, h2, h3, .ct-hint, .ct-who b, .ct-seat, .ct-make small, .ct-swap small")) {
    const r = e.getBoundingClientRect(); if (!r.width || !e.checkVisibility() || moving(e)) continue; const name = `${e.className || e.tagName} ${(e.getAttribute("aria-label") ?? e.textContent ?? "").slice(0, 14)}`, roll = e.closest(".ct-body, .ct-form") as HTMLElement | null, rolls = !!roll && roll.scrollHeight > roll.clientHeight + 1;
    if (!rolls && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) bad.push(`出屏 ${name} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    if (e.tagName === "BUTTON" && !rolls && !(e as HTMLButtonElement).disabled) { const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (hit && !e.contains(hit) && !hit.contains(e)) bad.push(`被盖住 ${name} ← ${hit.className || hit.tagName}`); if (Math.min(r.width, r.height) < 30 && !e.matches(".ct-minus")) bad.push(`太小 ${name} ${Math.round(r.width)}×${Math.round(r.height)}`); }
    if (e.tagName !== "BUTTON" && !e.matches(".ct-who b, .ct-seat") && e.scrollWidth > e.clientWidth + 2) bad.push(`字伸出 ${name}`);
  } return bad; })) if (!layout.has(`${where}：${x}`)) { layout.add(`${where}：${x}`); if (layout.size < 30) await shot(p, `问题-${layout.size}`); } };
async function play(list: [Page, string][], where: string, mid?: () => Promise<void>) {
  const t0 = Date.now(); let still = Date.now(), last = "", n = 0, once = !!mid;
  while (true) {
    if (Date.now() - t0 > SECONDS * 1000) { errors.add(`${where} ${SECONDS} 秒没打完`); return false; }
    for (const [p, tag] of list) { const s = latest.get(p); if (!s?.view) continue; const a = await step(p, s, 0); if (a) { const k = tag + a; did.set(a, (did.get(a) ?? 0) + 1); if (!taken.has(k)) { await p.waitForTimeout(150); await shot(p, k); await check(p, k); } } }
    const v = latest.get(list[0][0])?.view; if (!v || v.win !== null) return true; if (once && v.round === 3) { once = false; await mid!(); }
    if (n++ % 60 === 9) for (const [p, tag] of list) { await check(p, `${where}第 ${v.round} 轮`); await shot(p, `${tag}第${v.round}轮`); }
    const key = `${v.seq}:${v.asks}`; if (key !== last) { last = key; still = Date.now(); } if (Date.now() - still > 60_000) { errors.add(`${where} 卡住：${v.phase} 等 ${v.wait}`); for (const [p, tag] of list) await shot(p, `${tag}卡住`); return false; } await list[0][0].waitForTimeout(60);
  }
}
const ended = async (a: Page, tag: string) => { await a.locator(".ct-end").waitFor({ timeout: 25_000 }).catch(() => errors.add(tag + " 没出结算")); await a.waitForTimeout(900); await shot(a, tag + "结算"); await check(a, tag + "结算"); };
const pick = (p: Page, t: string) => p.getByRole("button", { name: t }).first().click();
/** 菜单、规则、记录：打开、能滚到底、关得掉 */
const sheets = async (p: Page, where: string) => {
  await p.getByLabel("菜单").first().click(); await p.waitForTimeout(400); await shot(p, where + "菜单"); await check(p, where + "菜单"); await p.getByText("怎么玩").last().click(); await p.locator(".ct-rules").waitFor(); await p.waitForTimeout(400); await shot(p, where + "规则"); await check(p, where + "规则");
  await p.evaluate(() => { document.querySelector(".ct-rules")!.closest(".ct-body")!.scrollTop = 1e6; }); await p.waitForTimeout(700); await shot(p, where + "规则底部");
  const bad = await p.evaluate(() => { const r = document.querySelector(".ct-rules")!.lastElementChild!.getBoundingClientRect(); return r.bottom > innerHeight + 1 ? Math.round(r.bottom) : 0; }); if (bad) layout.add(`${where}规则滚不到底 ${bad}`);
  for (let i = 0; i < 3 && await p.locator(".ct-sheet:visible").count(); i++) { await p.locator(".ct-sheet:visible [aria-label=关闭]").last().click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(300); } if (await p.locator(".ct-sheet:visible").count()) errors.add(where + " 抽屉关不掉");
};
async function normal() {
  const ps = [await open("房主", 390, 844, "阿满"), await open("小屏", 360, 640, "小葵"), await open("第三人", 390, 844, "老周")], [a, b, c] = ps; await a.goto(base + "/?game=ct"); await a.waitForTimeout(1200); await shot(a, "入口"); await check(a, "入口"); await pick(a, "开一桌"); await a.getByTestId("ct-add-bot").first().waitFor(); for (let i = 0; i < 50 && !latest.get(a)?.code; i++) await a.waitForTimeout(100); const code = latest.get(a)!.code;
  for (const [p, n] of [[b, "小屏"], [c, "第三人"]] as const) { await p.goto(`${base}/?game=ct&room=${code}`); await p.waitForTimeout(700); await shot(p, n + "进房"); const go = p.getByRole("button", { name: /^坐下/ }); if (await go.count()) await go.first().click().catch(() => {}); } for (let i = 0; i < 80 && (latest.get(a)?.players.length ?? 0) < 3; i++) await a.waitForTimeout(100); await pick(a, GOAL + " 分"); await a.waitForTimeout(400); for (const [p, n] of [[a, "候场-房主"], [b, "候场-小屏"]] as const) { await shot(p, n); await check(p, n); }
  await a.getByTestId("ct-start").click(); await a.locator(".ct-hand").waitFor(); await b.locator(".ct-hand").waitFor(); await sheets(b, "小屏"); const ok = await play([[a, "主-"], [b, "小-"], [c, "三-"]], "三人局", async () => { await b.reload(); await b.locator(".ct-hand").waitFor(); });
  if (ok) { for (const [p, t] of [[a, "主-"], [b, "小-"]] as const) await ended(p, t); await pick(a, "再来一局"); await a.waitForTimeout(1500); if (latest.get(a)?.view?.win !== null) errors.add("再来一局没开起来"); } results.push(`三人局${ok ? "打完" : "没打完"}`); for (const p of ps) await p.context().close();
}
async function solo() {
  const [w, h] = (process.env.CT_SIZE ?? "1440x900").split("x").map(Number), bots = Number(process.env.CT_BOTS ?? 3), a = await open(`${w}×${h}`, w, h, "阿满"), t = `${w}x${h}-`; await a.goto(base + "/?game=ct"); await a.waitForTimeout(1200); await shot(a, t + "入口"); await check(a, t + "入口"); await pick(a, "开一桌"); await a.getByTestId("ct-add-bot").first().waitFor(); for (let i = 0; i < bots; i++) { await a.getByTestId("ct-add-bot").first().click(); await a.waitForTimeout(250); }
  await pick(a, GOAL + " 分"); if (process.env.CT_FIXED) await pick(a, "新手固定图"); await a.waitForTimeout(400); await shot(a, t + "候场"); await check(a, t + "候场"); await a.getByTestId("ct-start").click(); await a.locator(".ct-hand").waitFor(); await sheets(a, t); const ok = await play([[a, t]], `${w}×${h} ${bots + 1} 人局`); if (ok) await ended(a, t); results.push(`${w}×${h} ${bots + 1} 人局${ok ? "打完" : "没打完"}`); await a.context().close();
}
async function party() {
  const a = await open("派对房主", 390, 844, "阿满"), b = await open("派对玩家", 360, 640, "小葵"); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor(); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await a.waitForTimeout(600); await a.locator('.party-games button[data-game="ct"]').click(); await a.waitForTimeout(500); await shot(a, "派对-选游戏"); await a.locator(".party-detail .party-start-button").click(); await a.waitForTimeout(1500);
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {}); for (const p of [a, b]) await p.locator(".ct-crew").waitFor(); while ((latest.get(a)?.players.length ?? 0) < 3) { await a.getByTestId("ct-add-bot").first().click(); await a.waitForTimeout(400); } await pick(a, GOAL + " 分").catch(() => {}); await a.waitForTimeout(400); await shot(a, "派对-候场-房主"); await shot(b, "派对-候场-玩家"); await check(a, "派对候场"); await check(b, "派对候场小屏"); await a.getByTestId("ct-start").click(); for (const p of [a, b]) await p.locator(".ct-hand").waitFor(); await sheets(b, "派对小屏");
  const ok = await play([[a, "派主-"], [b, "派小-"]], "派对局"); if (ok) { for (const p of [a, b]) await p.locator(".party-result").waitFor({ timeout: 30_000 }).catch(() => errors.add("没回派对结算")); await a.waitForTimeout(500); await shot(a, "派对-结算"); } results.push(`派对局${ok ? "打完" : "没打完"}`); await a.context().close(); await b.context().close();
}
for (const [k, f] of Object.entries({ normal, solo, party })) if (!only || only === k) await f().catch(async e => { for (const [i, c] of browser.contexts().entries()) for (const p of c.pages()) await shot(p, `${k}-中断-${i}`); errors.add(`${k} 中断：${e.stack ?? e}`); });
console.log(results.join("，")); console.log("做过：" + [...did].map(([k, n]) => k + n).join("、")); console.log(`版式 ${layout.size} 条\n` + [...layout].slice(0, 45).join("\n")); console.log(`报错 ${errors.size} 条\n` + [...errors].slice(0, 12).join("\n")); console.log("截图在 " + out);
const text = readFileSync(join(data, "server.log"), "utf8"); if (/Error|错误/.test(text)) console.log("服务器：" + text.split("\n").filter(l => /Error|错误/.test(l)).slice(0, 5).join("\n"));
await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(errors.size || layout.size ? 1 : 0);
