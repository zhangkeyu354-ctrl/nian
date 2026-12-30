// 夺心魔虫浏览器验收：先 npm run build 再运行。全部用点击玩。
//   normal：两个人（手机竖屏，其中一台 360×640）打到分出输赢，中途刷新一次，再来一局。
//   party：派对房选游戏、打完一局、回派对结算。
//   wide：一个人和电脑打，电脑横屏。
// MB_ONLY、MB_OUT、MB_PORT、MB_SIZE、MB_SECONDS、PW_CHROME 可改。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import type { MbSnapshot } from "../packages/mindbug/src/protocol.ts";

const only = process.env.MB_ONLY, PORT = Number(process.env.MB_PORT ?? 7100 + Math.floor(Math.random() * 800)), base = `http://127.0.0.1:${PORT}`, out = process.env.MB_OUT ?? join(tmpdir(), "mb-screens"), SECONDS = Number(process.env.MB_SECONDS ?? 420); mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "mb-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", MB_PACE: process.env.MB_PACE ?? "0.35" };
for (const k of ["MB", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), rng = (n: number) => Math.floor(Math.random() * n), errors = new Set<string>(), layout = new Set<string>(), latest = new Map<Page, MbSnapshot>(), taken = new Set<string>(), seen = new Set<string>(), results: string[] = [];
const open = async (who: string, width = 390, height = 844, name = "") => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 1000 ? 2 : 1, isMobile: width < 1000, hasTouch: true })).newPage(); await p.addInitScript("globalThis.__name = f => f"); if (name) await p.addInitScript(n => { try { localStorage.setItem("zl:nickname", n); } catch { /* */ } }, name); p.setDefaultTimeout(20_000);
  p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "mb:update" ? a[1] : a[0]?.snapshot; if (s?.settings) latest.set(p, s); } catch { /* 别的消息 */ } }));
  p.on("pageerror", e => errors.add(`${who} 页面报错：${e.stack ?? e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404|ERR_TUNNEL/.test(m.text())) errors.add(`${who} 控制台：${m.text()}`); });
  p.on("response", r => { if (r.status() >= 400 && !/pwa-lantern-192/.test(r.url())) errors.add(`${who} HTTP ${r.status()}：${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.png`, timeout: 8000 }).catch(() => {}); };
/** 能点的东西和字：不出屏、不太小、没被别的盖住、字没伸出自己的框 */
const check = async (p: Page, where: string) => { for (const x of await p.evaluate(() => {
  const moving = (e: Element | null): boolean => !!e && (e.getAnimations().some(a => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity) || moving(e.parentElement));
  const bad: string[] = [], W = innerWidth, H = innerHeight, root = document.querySelector(".mb")!; if (!root) return ["没有画面"]; if (document.documentElement.scrollWidth > W + 1) bad.push("能横着滑");
  const top = [...root.querySelectorAll(".mb-mask:not([hidden]), .mb-end")].at(-1), scope = top ?? root;
  for (const e of scope.querySelectorAll<HTMLElement>("button, .mb-tip, .mb-who b, .mb-name, h2, .mb-hint, .mb-say, .mb-choice p, .mb-life b, .mb-text")) {
    const r = e.getBoundingClientRect(); if (!r.width || !e.checkVisibility() || moving(e)) continue; const name = `${e.className || e.tagName} ${(e.getAttribute("aria-label") ?? e.textContent ?? "").slice(0, 14)}`, roll = e.closest(".mb-body, .mb-form, .mb-shelf, .mb-log") as HTMLElement | null, rolls = !!roll && roll.scrollHeight > roll.clientHeight + 1;
    if (!rolls && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) bad.push(`出屏 ${name} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    if (e.classList.contains("mb-say")) continue;
    if (e.tagName === "BUTTON" && !rolls && !(e as HTMLButtonElement).disabled) { const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (hit && !e.contains(hit) && !hit.contains(e) && !hit.closest(".mb-float, .mb-say, .mb-flying")) bad.push(`被盖住 ${name} ← ${hit.className || hit.tagName}`); const cx = r.left + r.width / 2, cy = r.top + r.height / 2, reach = (x: number, y: number) => { const h = document.elementFromPoint(x, y); return !!h && (e === h || e.contains(h)); }; if (Math.min(r.width, r.height) < 31 && !e.matches(".mb-count") /* 牌堆用透明边放大了点按范围 */ && hit && e.contains(hit) && !(reach(cx - 15, cy) && reach(cx + 15, cy) && reach(cx, cy - 15) && reach(cx, cy + 15))) bad.push(`太小 ${name} ${Math.round(r.width)}×${Math.round(r.height)}`); }
    if (e.tagName !== "BUTTON" && (e.scrollWidth > e.clientWidth + 2 || e.matches(".mb-text") && e.scrollHeight > e.clientHeight + 2) && !e.matches(".mb-who b")) bad.push(`字伸出 ${name}`);
  }
  const box = (q: string) => root.querySelector(q)?.getBoundingClientRect(); if (!top) for (const [a, b] of [[".mb-row:not([data-mine])", ".mb-row[data-mine]"], [".mb-row[data-mine]", ".mb-side[data-mine]"], [".mb-side[data-mine]", ".mb-hand"], [".mb-hand", ".mb-dock"]]) { const x = box(a), y = box(b); if (x && y && x.width && y.width && x.left < y.right - 2 && y.left < x.right - 2 && x.top < y.bottom && x.bottom > y.top + 6) bad.push(`${a} 压到 ${b} ${Math.round(x.bottom - y.top)}px`); }
  return bad; })) if (!layout.has(`${where}：${x}`)) { layout.add(`${where}：${x}`); if (layout.size < 30) await shot(p, `问题-${layout.size}`); } };
const click = (p: Page, q: string) => p.locator(q).first().click({ timeout: 900 }).then(() => true, () => false), count = (p: Page, q: string) => p.locator(q).count(), any = async (p: Page, q: string) => { const n = await count(p, q); return n ? p.locator(q).nth(rng(n)).click({ timeout: 900 }).then(() => true, () => false) : false; };
/** 看这块屏现在该做什么，像人一样点一步 */
async function step(p: Page, tag: string) {
  if (await count(p, "text=看好了")) await click(p, "text=看好了"); // 机器卡时点一下会被当成长按看大图
  const s = latest.get(p), v = s?.view; if (!v || v.win !== null || !v.ask) return; const me = s.players.findIndex(x => x.id === s.mySeat); if (v.ask.who !== me || !await count(p, `[data-ask="${v.ask.k}"]`)) return; const k = v.ask.k; seen.add(k); await p.waitForTimeout(80); await shot(p, `${tag}问-${k}`); await check(p, `${tag}${k}`);
  if (k === "act") {
    const can = await count(p, ".mb-row[data-mine] .mb-spot[data-can]"), hit = can && rng(3); await any(p, hit ? ".mb-row[data-mine] .mb-spot[data-can]" : ".mb-hand .mb-spot"); await p.waitForTimeout(120); await shot(p, tag + (hit ? "选中生物" : "选中手牌")); await check(p, tag + (hit ? "选中生物" : "选中手牌"));
    if (hit) { if (await count(p, ".mb-row:not([data-mine]) .mb-spot[data-can]") && rng(2)) { await any(p, ".mb-row:not([data-mine]) .mb-spot[data-can]"); seen.add("点名"); } if (await click(p, "[data-testid=mb-attack]")) seen.add("攻击"); } else if (await click(p, "[data-testid=mb-play]")) seen.add("打牌"); return;
  }
  if (await count(p, "[data-testid=mb-no]") && rng(2)) { await click(p, "[data-testid=mb-no]"); return; }
  for (let i = 0; i < 4 && await p.getByTestId("mb-yes").isDisabled().catch(() => false); i++) await any(p, ".mb-shelf .mb-spot[aria-pressed=false], .mb-row .mb-spot[data-can][aria-pressed=false], [data-ask=drop] .mb-hand .mb-spot[aria-pressed=false], [data-ask=give] .mb-hand .mb-spot[aria-pressed=false]"); if (await click(p, "[data-testid=mb-yes]")) seen.add(k + "+");
}
async function play(list: [Page, string][], where: string) {
  const t0 = Date.now(); let still = Date.now(), last = "", n = 0;
  while (true) { if (Date.now() - t0 > SECONDS * 1000) { errors.add(`${where} ${SECONDS} 秒没打完`); return false; } for (const [p, tag] of list) await step(p, tag); const v = latest.get(list[0][0])?.view; if (!v || v.win !== null) return true; if (n++ % 40 === 9) for (const [p, tag] of list) { await check(p, `${where}第 ${v.round} 回合`); await shot(p, `${tag}第${v.round}回合`); }
    const key = `${v.seq}:${v.asks}`; if (key !== last) { last = key; still = Date.now(); } if (Date.now() - still > 60_000) { errors.add(`${where} 卡住：${JSON.stringify(v.ask)}`); for (const [p, tag] of list) await shot(p, `${tag}卡住`); return false; } await list[0][0].waitForTimeout(80); }
}
const ended = async (a: Page, tag: string) => { await a.locator(".mb-end").waitFor({ timeout: 15_000 }).catch(() => errors.add(tag + " 没出结算")); await a.waitForTimeout(900); await shot(a, tag + "结束"); await check(a, tag + "结束"); };
async function normal() {
  const a = await open("房主"), b = await open("朋友", 360, 640); await a.goto(base + "/?game=mb"); await a.locator(".mb-poster").waitFor(); await a.waitForTimeout(500); await shot(a, "入口"); await check(a, "入口"); await a.getByLabel("昵称").fill("阿满"); await a.getByRole("button", { name: "开一桌" }).click(); const code = (await a.getByTestId("mb-code").textContent())!;
  await b.goto(`${base}/?game=mb`); await b.waitForTimeout(400); await check(b, "入口小屏"); await b.getByLabel("昵称").fill("小葵"); await b.getByLabel("朋友的房号").fill(code); await b.getByRole("button", { name: "进朋友的桌" }).click(); await a.getByText("小葵").first().waitFor(); await a.waitForTimeout(400); await shot(a, "候场-房主"); await shot(b, "候场-朋友"); await check(a, "候场"); await check(b, "候场小屏");
  await a.getByTestId("mb-start").click(); for (const p of [a, b]) await p.locator(".mb-hand .mb-spot").first().waitFor(); await a.waitForTimeout(700); await shot(a, "开局-房主"); await a.getByLabel("菜单").first().click(); await a.waitForTimeout(300); await shot(a, "菜单"); await a.getByRole("button", { name: "怎么玩" }).click(); await a.waitForTimeout(400); await shot(a, "规则"); await check(a, "规则"); await a.keyboard.press("Escape"); await b.reload(); await b.locator(".mb-hand .mb-spot").first().waitFor();
  const ok = await play([[a, "主-"], [b, "友-"]], "两人局"); if (ok) { await ended(a, "主-"); await ended(b, "友-"); await a.getByRole("button", { name: "再来一局" }).click(); await a.waitForTimeout(1200); if (latest.get(a)?.view?.win !== null) errors.add("再来一局没开起来"); } results.push(`两人局${ok ? "打完" : "没打完"}`); await a.context().close(); await b.context().close();
}
/** 「怎么玩」三页都要整块在屏里，并且能滚到最后一行 */
const rules = async (p: Page, where: string) => {
  await p.getByLabel("菜单").first().click(); await p.getByRole("button", { name: "怎么玩" }).click();
  for (const tab of ["规则", "初遇", "新仆从"]) { await p.locator(".mb-rules, .mb-grid").first().waitFor(); await p.locator(".mb-seg button", { hasText: tab }).click(); await p.waitForTimeout(250); const bad = await p.evaluate(() => { const sheet = [...document.querySelectorAll(".mb-mask:not([hidden]) .mb-sheet")].at(-1)!, body = sheet.querySelector(".mb-body")!, box = document.querySelector(".mb")!.getBoundingClientRect(), r = sheet.getBoundingClientRect(); body.scrollTop = 1e6; const last = (body.querySelector(".mb-rules, .mb-grid") ?? body).lastElementChild!.getBoundingClientRect(), out = r.top < box.top - 1 || r.bottom > box.bottom + 1 || last.bottom > box.bottom + 1; body.scrollTop = 0; return out ? `抽屉 ${Math.round(r.top)}–${Math.round(r.bottom)}，最后一行到 ${Math.round(last.bottom)}，屏幕到 ${Math.round(box.bottom)}` : ""; }); if (bad) layout.add(`${where}：${tab} 滚不到底（${bad}）`); }
  await p.keyboard.press("Escape"); await p.waitForTimeout(200); await p.keyboard.press("Escape"); await p.waitForTimeout(200); await p.locator(".mb-mask:not([hidden])").first().waitFor({ state: "hidden", timeout: 2000 }).catch(() => errors.add(`${where}：抽屉关不掉`));
};
async function wide() {
  const [w, h] = (process.env.MB_SIZE ?? "1440x900").split("x").map(Number), a = await open("电脑屏", w, h, "阿满"), t = `宽${w}-`; await a.goto(base + "/?game=mb"); await a.locator(".mb").waitFor({ timeout: 8000 }); await a.waitForTimeout(600); await shot(a, t + "入口"); await check(a, t + "入口"); await a.getByRole("button", { name: "开一桌" }).click(); await a.getByTestId("mb-add-bot").click(); await a.waitForTimeout(500); await shot(a, t + "候场"); await check(a, t + "候场"); await a.getByTestId("mb-start").click(); await a.locator(".mb-hand .mb-spot").first().waitFor();
  await rules(a, t + "怎么玩");
  const ok = await play([[a, t]], `${w} 宽人机局`); if (ok) await ended(a, t); results.push(`${w} 宽人机局${ok ? "打完" : "没打完"}`); await a.context().close();
}
async function party() {
  const a = await open("派对房主", 390, 844, "阿满"), b = await open("派对玩家", 360, 640, "小葵"); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20_000 }); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await a.waitForTimeout(600); await a.locator('.party-games button[data-game="mb"]').click(); await a.waitForTimeout(400); await shot(a, "派对-选游戏"); await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {}); for (const p of [a, b]) await p.locator(".mb-crew").waitFor({ timeout: 20_000 }); await a.waitForTimeout(400); await shot(a, "派对-候场-房主"); await shot(b, "派对-候场-玩家"); await check(a, "派对候场"); await check(b, "派对候场小屏"); await a.getByTestId("mb-start").click(); for (const p of [a, b]) await p.locator(".mb-hand .mb-spot").first().waitFor(); await a.waitForTimeout(700); await shot(a, "派对-开局-房主"); await shot(b, "派对-开局-玩家");
  await rules(b, "派对小屏"); await b.setViewportSize({ width: 640, height: 360 }); await b.waitForTimeout(500); await shot(b, "派对-横屏"); await rules(b, "派对横屏"); await b.evaluate(() => { const [x, y] = [...document.querySelectorAll(".mb-side")].map(e => e.getBoundingClientRect()); return x.bottom > y.top + 1 && y.bottom > x.top + 1 && Math.abs(x.left - y.left) < 40; }).then(v => { if (v) layout.add("派对横屏：两块状态牌叠在一起"); }); await b.setViewportSize({ width: 360, height: 640 }); await b.waitForTimeout(400);
  const ok = await play([[a, "派主-"], [b, "派友-"]], "派对局"); if (ok) { for (const p of [a, b]) await p.locator(".party-result").waitFor({ timeout: 25_000 }).catch(() => errors.add("没回派对结算")); await a.waitForTimeout(500); await shot(a, "派对-结算"); } results.push(`派对局${ok ? "打完" : "没打完"}`); await a.context().close(); await b.context().close();
}
for (const [k, f] of Object.entries({ normal, wide, party })) if (!only || only === k) await f().catch(async e => { for (const [i, c] of browser.contexts().entries()) for (const p of c.pages()) await shot(p, `${k}-中断-${i}`); errors.add(`${k} 中断：${e.stack ?? e}`); });
console.log(results.join("，")); console.log("用到：" + [...seen].join("、")); console.log(`版式 ${layout.size} 条\n` + [...layout].slice(0, 45).join("\n")); console.log(`报错 ${errors.size} 条\n` + [...errors].slice(0, 12).join("\n"));
const text = readFileSync(join(data, "server.log"), "utf8"); if (/Error|错误/.test(text)) console.log("服务器：" + text.split("\n").filter(l => /Error|错误/.test(l)).slice(0, 5).join("\n"));
await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(errors.size || layout.size ? 1 : 0);
