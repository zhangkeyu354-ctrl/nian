// 吸爆松饼浏览器验收：先 npm run build 再运行。全部用点击玩。
//   normal：两个人（手机竖屏）打到分出输赢，中途刷新一次，再来一局。
//   party：派对房选游戏、打完一局、回派对结算。
//   crowd：一个人加七个电脑，电脑横屏和手机竖屏都量。
// MT_ONLY、MT_OUT、MT_PORT、MT_STEPS、PW_CHROME 可改。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import type { MtSnapshot } from "../packages/muffin-time/src/protocol.ts";

const only = process.env.MT_ONLY, PORT = Number(process.env.MT_PORT ?? 7100 + Math.floor(Math.random() * 800)), base = `http://127.0.0.1:${PORT}`, out = process.env.MT_OUT ?? "docs/muffin-time/screens", LIMIT = Number(process.env.MT_STEPS ?? 900), SECONDS = Number(process.env.MT_SECONDS ?? 600); mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "mt-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", MT_PACE: process.env.MT_PACE ?? "0.35" };
for (const k of ["MT", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), rng = (n: number) => Math.floor(Math.random() * n), errors = new Set<string>(), layout = new Set<string>(), latest = new Map<Page, MtSnapshot>(), taken = new Set<string>(), seen = new Set<string>(), results: string[] = [];
const phone = async (who: string, width = 390, height = 844) => {
  const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 1000, hasTouch: true })).newPage(); await p.addInitScript("globalThis.__name = f => f"); p.setDefaultTimeout(8000);
  p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "mt:update" ? a[1] : a[0]?.snapshot; if (s?.settings) latest.set(p, s); } catch { /* 别的消息 */ } }));
  p.on("pageerror", e => errors.add(`${who} 页面报错：${e.stack ?? e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404|ERR_TUNNEL/.test(m.text())) errors.add(`${who} 控制台：${m.text()}`); });
  p.on("response", r => { if (r.status() >= 400 && !/pwa-lantern-192|assets\/mt\/c\//.test(r.url())) errors.add(`${who} HTTP ${r.status()}：${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string, again = false) => { if (taken.has(name) && !again) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.png`, timeout: 8000 }); };
/** 能点的东西和字：不出屏、不小于 11px、没被别的盖住、字没伸出自己的框 */
const check = async (p: Page, where: string) => { for (const x of await p.evaluate(() => {
  const bad: string[] = [], W = innerWidth, H = innerHeight, root = document.querySelector(".mt")!; if (document.documentElement.scrollWidth > W + 1) bad.push("能横着滑"); const top = [...root.querySelectorAll(".mt-mask:not([hidden]), .mt-veil, .mt-boom")].at(-1), scope = top ?? root;
  for (const e of scope.querySelectorAll<HTMLElement>("button, .mt-tip, .mt-name, .mt-goal, .mt-turn, .mt-pile small, h2, .mt-hint, .mt-what, .mt-title, .mt-cup i, .mt-cup em")) {
    const r = e.getBoundingClientRect(); if (!r.width || !e.checkVisibility({ visibilityProperty: true })) continue; const name = `${e.className || e.tagName} ${(e.getAttribute("aria-label") ?? e.textContent ?? "").slice(0, 14)}`, roll = e.closest(".mt-body, .mt-dock, .mt-hand, .mt-shelf, .mt-form, .mt-answer") as HTMLElement | null, rolls = !!roll && (roll.scrollHeight > roll.clientHeight + 1 || roll.scrollWidth > roll.clientWidth + 1);
    if (!rolls && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) bad.push(`出屏 ${name} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    if (e.tagName === "BUTTON" && !rolls && !(e as HTMLButtonElement).disabled) { const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (hit && !e.contains(hit) && !hit.contains(e)) bad.push(`被盖住 ${name} ← ${hit.className || hit.tagName}`); if (Math.min(r.width, r.height) < 31) bad.push(`太小 ${name} ${Math.round(r.width)}×${Math.round(r.height)}`); }
    if (e.tagName !== "BUTTON" && e.scrollWidth > e.clientWidth + 2 && !e.matches(".mt-name, .mt-turn")) bad.push(`字伸出 ${name}`); if (e.matches(".mt-cup em") && e.scrollHeight > e.clientHeight + 2) bad.push(`牌面字太多 ${e.textContent}`);
  }
  const box = (q: string) => root.querySelector(q)?.getBoundingClientRect(); if (!top) for (const [a, b] of [[".mt-others", ".mt-now"], [".mt-now", ".mt-me"], [".mt-me", ".mt-hand"], [".mt-hand", ".mt-dock"]]) { const x = box(a), y = box(b); if (x && y && x.width && y.width && x.left < y.right - 2 && y.left < x.right - 2 && x.top < y.bottom && x.bottom > y.top + 6) bad.push(`${a} 压到 ${b} ${Math.round(x.bottom - y.top)}px`); }
  return bad; })) if (!layout.has(`${where}：${x}`)) { layout.add(`${where}：${x}`); if (layout.size < 40) await shot(p, `问题-${layout.size}`); } };
const mine = (p: Page) => { const s = latest.get(p)!; return s.players.findIndex(x => x.id === s.mySeat); };
const any = async (p: Page, q: string) => { const l = p.locator(q), n = await l.count(); if (!n) return false; await l.nth(rng(n)).click({ timeout: 900, force: true }).catch(() => {}); return true; };
const visible = (p: Page, q: string) => p.locator(q).first().isVisible().catch(() => false);
/** 看这部手机现在该做什么，像人一样点一步 */
async function step(p: Page, tag: string) {
  const s = latest.get(p), v = s?.view; if (!v || v.win !== null) return; const me = mine(p);
  if (await visible(p, "[data-testid=mt-call]")) { await shot(p, tag + "可以喊"); await p.getByTestId("mt-call").click({ timeout: 900 }).catch(() => {}); seen.add("喊"); await p.waitForTimeout(700); await shot(p, tag + "松饼时间"); return; }
  const a = v.ask; if (v.waiting.includes(me) && a && !await visible(p, ".mt-boom")) {
    const k = a.k === "game" ? a.g : a.k === "pick" ? a.f : a.k; await p.waitForTimeout(120); await shot(p, `${tag}问-${k}`); await check(p, k);
    if (a.k === "drop") { for (let i = 0; i < 12 && await p.locator(".mt-hand button[aria-pressed=false]").count() && await p.getByTestId("mt-drop").isDisabled().catch(() => false); i++) await p.locator(".mt-hand button[aria-pressed=false]").first().click({ timeout: 700 }).catch(() => {}); await p.getByTestId("mt-drop").click({ timeout: 900 }).catch(() => {}); seen.add(k); return; }
    if (a.k === "window") { if (rng(4)) { await any(p, ".mt-row button[aria-pressed=false]"); await any(p, ".mt-answer .mt-people button"); await check(p, "反击选好"); const go = p.getByTestId("mt-counter"); if (await go.isEnabled().catch(() => false)) { await go.click({ timeout: 900 }).catch(() => {}); seen.add("反击"); return; } } await p.getByTestId("mt-pass").click({ timeout: 900 }).catch(() => {}); return; }
    seen.add(k); if (await visible(p, ".mt-buzz")) { for (let i = 0; i < 30 && await visible(p, ".mt-buzz"); i++) { const st = await p.locator(".mt-buzz").getAttribute("data-st").catch(() => null); if (st !== "wait") await p.locator(".mt-buzz").dispatchEvent("pointerdown").catch(() => {}); if (st === "sent") break; await p.waitForTimeout(150); } return; }
    for (const q of [".mt-sheet .mt-grid button", ".mt-sheet .mt-people button", ".mt-sheet .mt-seg button"]) await any(p, q); await any(p, ".mt-sheet .mt-go:not(:disabled), .mt-sheet .mt-opts .mt-alt:not(:disabled), .mt-sheet .mt-two button:not(:disabled)"); return;
  }
  if (v.turn !== me || a || v.busy) return; const start = v.seq;
  if (rng(3) || v.did) for (let t = 0; t < 4; t++) { // 挑一张牌打
    if (v.did && v.acts < 1) break; await any(p, ".mt-hand button:not([aria-pressed=true])"); await p.waitForTimeout(60); const name = await p.locator(".mt-hand button[aria-pressed=true] .mt-title").first().textContent().catch(() => ""); if (!name) continue;
    for (let i = 0; i < 4 && await p.getByTestId("mt-play").isDisabled().catch(() => false); i++) { for (const q of [".mt-dock .mt-seg button", ".mt-dock .mt-shelf button", ".mt-dock .mt-people button[aria-pressed=false]", ".mt-dock .mt-lines button"]) await any(p, q); if (await visible(p, ".mt-dock .mt-hint")) await any(p, ".mt-hand button[aria-pressed=false]"); }
    if (await visible(p, ".mt-dock .mt-people, .mt-dock .mt-seg, .mt-dock .mt-rows, .mt-dock .mt-lines, .mt-dock .mt-shelf")) { await shot(p, tag + "选-" + name); await check(p, "选-" + name); } else await shot(p, tag + "选中一张");
    const go = p.getByTestId("mt-play"); if (await go.isEnabled().catch(() => false)) { await go.click({ timeout: 900 }).catch(() => {}); seen.add("打牌"); return; } if (await visible(p, ".mt-dock .mt-alt")) await any(p, ".mt-dock .mt-alt");
  }
  if (await visible(p, ".mt-dock .mt-alt")) await any(p, ".mt-dock .mt-alt"); if (latest.get(p)?.view?.seq === start) await p.getByTestId("mt-draw").click({ timeout: 900 }).catch(() => {});
}
async function play(list: [Page, string][], where: string) {
  for (const [p] of list) p.setDefaultTimeout(700);
  const t0 = Date.now(); let still = 0, last = "";
  for (let i = 0; i < LIMIT; i++) { if (Date.now() - t0 > SECONDS * 1000) { console.log(`${where} 到点先停，第 ${latest.get(list[0][0])?.view?.round} 回合，${i} 步`); return false; } for (const [p, tag] of list) await step(p, tag); const v = latest.get(list[0][0])?.view; if (!v || v.win !== null) return true; if (i % 25 === 5) for (const [p, tag] of list) if (!await visible(p, ".mt-boom")) { await check(p, `${where} ${v.round} 回合`); await shot(p, `${tag}第${i}步`); }
    const key = `${v.seq}:${v.asks}:${v.turn}:${v.acts}`; still = key === last ? still + 1 : 0; last = key; if (still > 150) { errors.add(`${where} 卡住：${JSON.stringify(v.ask)} 等 ${v.waiting}`); await shot(list[0][0], where + "-卡住"); return false; } await list[0][0].waitForTimeout(90); }
  errors.add(`${where} ${LIMIT} 步没打完，用了 ${Math.round((Date.now() - t0) / 1000)} 秒`); return false;
}
const nick = async (p: Page, name: string) => { await p.addInitScript(n => { try { localStorage.setItem("dbd:nickname", n); } catch { /* */ } }, name); };
if (!only || only === "normal") {
  const a = await phone("房主"), b = await phone("朋友", 360, 640); await a.goto(base + "/?game=mt"); await a.locator(".mt-hero").waitFor(); await a.waitForTimeout(500); await shot(a, "入口"); await check(a, "入口"); await a.getByLabel("昵称").fill("阿满"); await a.getByRole("button", { name: "开一桌" }).click(); const code = (await a.getByTestId("mt-code").textContent())!;
  await b.goto(`${base}/?game=mt`); await b.getByLabel("昵称").fill("小葵"); await b.getByLabel("朋友的房号").fill(code); await b.getByRole("button", { name: "进朋友的桌" }).click(); await a.locator(".mt-crew li").nth(2).waitFor(); await a.waitForTimeout(400); await shot(a, "候场-房主"); await shot(b, "候场-朋友"); await check(a, "候场"); await check(b, "候场小屏");
  await a.getByTestId("mt-start").click(); await a.locator(".mt-hand button").first().waitFor(); await b.locator(".mt-hand button").first().waitFor(); await a.waitForTimeout(900); await shot(a, "开局-房主"); await shot(b, "开局-朋友"); await check(a, "开局"); await check(b, "开局小屏");
  await a.getByLabel("菜单").first().click(); await a.waitForTimeout(300); await shot(a, "菜单"); await a.getByRole("button", { name: "怎么玩" }).click(); await a.waitForTimeout(300); await shot(a, "规则"); await a.getByLabel("规则和图鉴").getByRole("button", { name: "反击" }).click(); await a.waitForTimeout(400); await shot(a, "图鉴"); await check(a, "图鉴"); await a.keyboard.press("Escape"); await b.reload(); await b.locator(".mt-hand button").first().waitFor();
  const ok = await play([[a, "主-"], [b, "友-"]], "两人局"); if (ok) { await a.waitForTimeout(1200); await shot(a, "结束-房主"); await shot(b, "结束-朋友"); await check(a, "结束"); await a.getByRole("button", { name: "再来一局" }).click(); await a.waitForTimeout(900); if (latest.get(a)?.view?.win !== null) errors.add("再来一局没开起来"); } results.push(`两人局${ok ? "打完" : "没打完"}`); await a.context().close(); await b.context().close();
}
if (!only || only === "crowd") {
  const a = await phone("电脑屏", ...((process.env.MT_SIZE ?? "1440x900").split("x").map(Number) as [number, number])); await nick(a, "阿满"); await a.goto(base + "/?game=mt"); await a.waitForTimeout(500); await shot(a, "宽-入口"); await a.getByLabel("昵称").fill("阿满"); await a.getByRole("button", { name: "开一桌" }).click(); await a.getByTestId("mt-code").waitFor(); const want = Number(process.env.MT_BOTS ?? 7); for (let i = 0; i < want; i++) { await a.getByTestId("mt-add-bot").click(); await a.waitForTimeout(150); } await a.waitForTimeout(400); await shot(a, "宽-候场"); await check(a, "宽候场"); await a.getByTestId("mt-start").click(); await a.locator(".mt-hand button").first().waitFor(); await a.waitForTimeout(900); await shot(a, "宽-开局"); await check(a, "宽开局");
  const ok = await play([[a, "宽-"]], `${want + 1}人局`); if (ok) { await a.waitForTimeout(1200); await shot(a, "宽-结束"); } results.push(`${want + 1} 人局${ok ? "打完" : "没打完"}`); await a.context().close();
}
if (!only || only === "party") {
  const a = await phone("派对房主"), b = await phone("派对玩家", 360, 640); await nick(a, "阿满"); await nick(b, "小葵"); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20_000 }); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await a.locator('.party-games button[data-game="mt"]').click(); await a.waitForTimeout(400); await shot(a, "派对-选游戏"); await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {}); for (const p of [a, b]) await p.locator(".mt-crew").waitFor({ timeout: 20_000 }); await a.waitForTimeout(400); await shot(a, "派对-候场-房主"); await shot(b, "派对-候场-玩家"); await check(a, "派对候场"); await check(b, "派对候场小屏"); await a.getByTestId("mt-start").click(); for (const p of [a, b]) await p.locator(".mt-hand button").first().waitFor(); await a.waitForTimeout(700); await shot(a, "派对-开局-房主"); await shot(b, "派对-开局-玩家"); await check(a, "派对开局"); await check(b, "派对开局小屏");
  const ok = await play([[a, "派主-"], [b, "派友-"]], "派对局"); if (ok) { for (const p of [a, b]) await p.locator(".party-result").waitFor({ timeout: 25_000 }).catch(() => errors.add("没回派对结算")); await a.waitForTimeout(500); await shot(a, "派对-结算"); } results.push(`派对局${ok ? "打完" : "没打完"}`); await a.context().close(); await b.context().close();
}
console.log(results.join("，")); console.log("用到：" + [...seen].join("、")); console.log(`版式 ${layout.size} 条\n` + [...layout].slice(0, 45).join("\n")); console.log(`报错 ${errors.size} 条\n` + [...errors].slice(0, 12).join("\n"));
const text = readFileSync(join(data, "server.log"), "utf8"); if (/Error|错误/.test(text)) console.log("服务器：" + text.split("\n").filter(l => /Error|错误/.test(l)).slice(0, 5).join("\n"));
await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(errors.size || layout.size ? 1 : 0);
