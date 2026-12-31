// 永恒牌浏览器验收：先 npm run build 再运行。全部用点击玩，每一步照电脑玩家的主意点出来。
//   normal：两个人（390×844 和 360×640）打完一局，中途刷新，再看结算。
//   party：派对房选游戏、打完一局、回派对结算。
//   wide：一个人带两个电脑，电脑横屏。  solo：一个人管三个魔像。
//   tale：单人故事模式打两局（ED_WIDE=1 用电脑横屏）。
//   stage-X：X 是 P A B C D E F，一个人带电脑打那一章（ED_LEVEL 指定难度）。
// ED_ONLY 用逗号隔开，默认全部；ED_OUT、ED_PORT、ED_SECONDS、ED_PACE、PW_CHROME 可改。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { rank } from "../packages/eternal-decks/src/bot.ts";
import { LEVELS, waiting, type Level, type State } from "../packages/eternal-decks/src/engine.ts";
import { doMove } from "./ed-stage/play.ts";

const only = process.env.ED_ONLY?.split(","), PORT = Number(process.env.ED_PORT ?? 7100 + Math.floor(Math.random() * 800)), base = `http://127.0.0.1:${PORT}`, out = process.env.ED_OUT ?? join(tmpdir(), "ed-screens"), SECONDS = Number(process.env.ED_SECONDS ?? 300); mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "ed-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", ED_PACE: process.env.ED_PACE ?? "0.25" }; for (const k of ["ED", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), errors = new Set<string>(), layout = new Set<string>(), taken = new Set<string>(), seen = new Set<string>(), results: string[] = [];
const open = async (who: string, width = 390, height = 844, name = "阿满") => {
  const p = await (await browser.newContext({ viewport: { width, height }, isMobile: width < 1000, hasTouch: true })).newPage(); await p.addInitScript(n => { (globalThis as Record<string, unknown>).__name = (f: unknown) => f; try { localStorage.setItem("zl:nickname", n); } catch { /* */ } }, name).catch(() => {}); await p.addInitScript("globalThis.__name = f => f"); p.setDefaultTimeout(15_000);
  p.on("pageerror", e => errors.add(`${who} 页面报错：${e.stack ?? e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404|ERR_TUNNEL/.test(m.text())) errors.add(`${who} 控制台：${m.text()}`); }); p.on("response", r => { if (r.status() >= 400 && !/pwa-lantern-192/.test(r.url())) errors.add(`${who} HTTP ${r.status()}：${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.png`, timeout: 8000 }).catch(() => {}); };
/** 按钮和字：不出屏、不太小、没被盖住、字没伸出框，几大块没叠在一起 */
const check = async (p: Page, where: string) => { for (const x of await p.evaluate(() => {
  const moving = (e: Element | null): boolean => !!e && (e.getAnimations().some(a => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity) || moving(e.parentElement)), bad: string[] = [], W = innerWidth, H = innerHeight, root = document.querySelector(".ed"); if (!root) return ["没有画面"]; if (document.documentElement.scrollWidth > W + 1) bad.push("能横着滑");
  const top = [...root.querySelectorAll(".ed-mask")].at(-1), scope = top ?? root, show = !!root.querySelector(".ed-show");
  for (const e of scope.querySelectorAll<HTMLElement>("button, h1, h2, .ed-hint, .ed-prize, .ed-name b, .ed-panel, .ed-panel small, .ed-reward small, .ed-sleep b, .ed-pile b, .ed-bank b, .ed-field b, .ed-gems span, .ed-act button")) {
    const r = e.getBoundingClientRect(); if (!r.width || !e.checkVisibility() || moving(e) || e.closest(".ed-fx")) continue; const name = `${e.className || e.tagName}「${(e.getAttribute("aria-label") ?? e.textContent ?? "").slice(0, 14)}」`; let q: HTMLElement | null = e, rolls = false; while (q && q !== root) { if (/auto|scroll/.test(getComputedStyle(q).overflowY) && q.scrollHeight > q.clientHeight + 1) rolls = true; q = q.parentElement; }
    if (!rolls && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) bad.push(`出屏 ${name} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    if (e.tagName === "BUTTON" && !rolls && !show && !(e as HTMLButtonElement).disabled) { const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (hit && !e.contains(hit) && !hit.contains(e) && !hit.closest(".ed-hand, .ed-fx, .ed-bubble")) bad.push(`被盖住 ${name} ← ${hit.className || hit.tagName}`); if (Math.min(r.width, r.height) < 28) bad.push(`太小 ${name} ${Math.round(r.width)}×${Math.round(r.height)}`); }
    if (e.tagName !== "BUTTON" && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== "inline" && !e.matches(".ed-name b, .ed-sleep b, .ed-pile b, .ed-bank b")) bad.push(`字伸出 ${name} ${e.scrollWidth - e.clientWidth}`);
    if (e.childElementCount === 0 && e.textContent && parseFloat(getComputedStyle(e).fontSize) < 11.9) bad.push(`字太小 ${name}`);
  }
  for (const e of scope.querySelectorAll<HTMLElement>(".ed-body, .ed-front, .ed-final-in, .ed-ask, .ed-act")) { const r = e.getBoundingClientRect(); if (r.height && !moving(e) && r.bottom > H + 1) bad.push(`滚动区出屏 ${e.className} ${Math.round(r.bottom - H)}`); }
  const t = root.querySelector(".ed-table"); if (t && !top && W < H) { const k = [...t.children].filter(e => e.getBoundingClientRect().height && !e.matches(".ed-show, .ed-fx")); for (let i = 1; i < k.length; i++) { const a = k[i - 1].getBoundingClientRect(), b = k[i].getBoundingClientRect(); if (b.top < a.bottom - 1) bad.push(`${k[i - 1].className} 压到 ${k[i].className} ${Math.round(a.bottom - b.top)}`); } }
  return bad; })) { const k = `${where}：${x}`; if (!layout.has(k)) { layout.add(k); if (layout.size < 25) await shot(p, `问题-${layout.size}`); } } };
const state = (code: string): State | null => { try { return JSON.parse(readFileSync(join(data, "ed", code + ".json"), "utf8")).state; } catch { return null; } };
/** seats[i] 是第几部手机坐哪一席；一人管三席时传同一部 */
async function play(code: string, seats: Map<number, [Page, string]>, where: string, mid?: () => Promise<void>) {
  const t0 = Date.now(); let still = Date.now(), last = "", n = 0, miss = 0; const pages = [...new Map([...seats.values()].map(x => [x[0], x[1]])).entries()];
  while (true) {
    const s = state(code); if (s?.result) return true; if (Date.now() - t0 > SECONDS * 1000) { errors.add(`${where} ${SECONDS} 秒没打完`); return false; } if (!s) { await pages[0][0].waitForTimeout(200); continue; }
    const key = `${s.seq}:${s.turn}:${s.step}`; if (key !== last) { last = key; still = Date.now(); } if (Date.now() - still > 45_000) { errors.add(`${where} 卡住：${s.step} 席 ${s.seat} ${JSON.stringify(s.ask)}`); for (const [p, tag] of pages) await shot(p, `${tag}卡住`); return false; }
    const w = waiting(s).find(i => seats.has(i)); if (w === undefined) { await pages[0][0].waitForTimeout(120); continue; } const [p, tag] = seats.get(w)!; if (await p.locator(".ed-table[data-busy], .ed-show").count() || !await p.locator(".ed-table").count()) { await p.waitForTimeout(80); continue; }
    await check(p, `${tag}${s.step}${s.ask ? "-" + s.ask.k : ""}`); await shot(p, `${tag}${s.step}${s.ask ? "-" + s.ask.k : ""}`); const l = rank(s, w); if (!l.length) { await p.getByTestId("ed-stuck").click(); await p.getByTestId("ed-giveup-yes").click(); await p.waitForTimeout(300); continue; } const m = l[miss % 3]?.move ?? l[0].move; seen.add(m.type + ("recipe" in m && m.recipe ? "-" + m.recipe : ""));
    try { await doMove(p, m, 30); miss = 0; } catch (e) { const now = state(code); if (now && `${now.seq}:${now.turn}:${now.step}` === key) { miss++; if (miss === 3) errors.add(`${where} 点不出来：${JSON.stringify(m)} ${String(e).split("\n")[0]}`); if (miss === 1) await shot(p, `${tag}没点成-${n}`); if (await p.getByTestId("ed-gem").count() && await p.getByText("不做了").count()) await p.getByText("不做了").click().catch(() => {}); } }
    await p.waitForTimeout(120); if (++n === 6 && mid) await mid(); if (n % 8 === 7) for (const [q, t] of pages) { await check(q, `${t}牌桌`); await shot(q, `${t}第${n}步`); }
  }
}
/** 普通房的文件，派对局找自己房间时要跳过 */
const normals = new Set<string>();
const code = async (p: Page) => (await p.getByTestId("ed-code").textContent())!.trim(), ended = async (p: Page, tag: string) => { await p.getByTestId("ed-final").waitFor({ timeout: 25_000 }).catch(() => errors.add(tag + " 没出结算")); await p.waitForTimeout(1200); await shot(p, tag + "结算"); await check(p, tag + "结算"); };
const pick = async (p: Page, stage: string, level?: Level) => { await p.getByTestId("ed-stage").click(); await p.getByTestId("ed-stage-" + stage).click(); if (level) await p.locator(".ed-picker .ed-seg button", { hasText: LEVELS[level].name }).click(); await p.waitForTimeout(250); await check(p, "选章" + stage); await p.getByTestId("ed-pick").click(); await p.waitForTimeout(250); };
const enter = async (p: Page) => { await p.goto(base + "/?game=ed"); await p.locator(".ed-poster").waitFor(); await p.waitForTimeout(350); const w = p.viewportSize()!.width; await shot(p, `入口-${w}`); await check(p, `入口-${w}`); await p.getByRole("button", { name: "开一桌" }).click(); return code(p); };
const jobs: Record<string, () => Promise<void>> = {
  async normal() {
    const a = await open("房主"), b = await open("朋友", 360, 640, "小葵"), c = await enter(a); normals.add(c + ".json"); await b.goto(base + "/?game=ed"); await b.waitForTimeout(400); await shot(b, "入口小屏"); await check(b, "入口小屏"); await b.getByLabel("朋友的房号").fill(c); await b.getByRole("button", { name: "进朋友的桌" }).click(); await a.getByText("小葵").first().waitFor(); await a.waitForTimeout(300);
    for (const [p, t] of [[a, "候场-房主"], [b, "候场-朋友"]] as const) { await shot(p, t); await check(p, t); } await a.getByTestId("ed-start").click(); for (const p of [a, b]) await p.locator(".ed-table").waitFor();
    const ok = await play(c, new Map([[0, [a, "主-"]], [1, [b, "友-"]]]), "两人局", async () => { await b.reload(); await b.locator(".ed-table").waitFor(); }); if (ok) { await ended(a, "主-"); await ended(b, "友-"); await a.locator("[data-testid=ed-again], [data-testid=ed-next]").click(); await a.locator(".ed-table").waitFor({ timeout: 8000 }).catch(() => errors.add("下一局没开起来")); } results.push(`两人局${ok ? "打完" : "没打完"}`); await a.context().close(); await b.context().close();
  },
  async wide() { const a = await open("电脑屏", 1440, 900), c = await enter(a); await a.getByTestId("ed-add-bot").first().click(); await a.waitForTimeout(300); await a.getByTestId("ed-add-bot").first().click(); await a.waitForTimeout(400); await shot(a, "宽-候场"); await check(a, "宽-候场"); await a.getByTestId("ed-start").click(); await a.locator(".ed-table").waitFor(); const ok = await play(c, new Map([[0, [a, "宽-"]]]), "宽屏局"); if (ok) await ended(a, "宽-"); results.push(`宽屏局${ok ? "打完" : "没打完"}`); await a.context().close(); },
  async solo() { const a = await open("单人", 375, 667), c = await enter(a); await a.getByTestId("ed-start").click(); await a.locator(".ed-table").waitFor(); const x: [Page, string] = [a, "单-"], ok = await play(c, new Map([[0, x], [1, x], [2, x]]), "单人局"); if (ok) await ended(a, "单-"); results.push(`单人局${ok ? "打完" : "没打完"}`); await a.context().close(); },
  /** 故事模式：开一趟，打完一章，看记录纸、圆片、收藏，中途刷新，再接下一局 */
  async tale() {
    const wide = !!process.env.ED_WIDE, a = await open("故事", wide ? 1366 : 360, wide ? 768 : 640), c = await enter(a); await a.getByRole("button", { name: "故事模式" }).click(); await a.getByTestId("ed-tale").waitFor(); await a.waitForTimeout(300); await shot(a, "故-候场"); await check(a, "故-候场"); await a.getByTestId("ed-start").click(); await a.locator(".ed-table").waitFor();
    const x: [Page, string] = [a, "故-"], all = new Map([[0, x], [1, x], [2, x]]), mid = async () => { await a.reload(); await a.locator(".ed-table").waitFor(); await a.waitForTimeout(500); };
    for (let k = 0; k < 2; k++) { if (!await play(c, all, "故事第 " + (k + 1) + " 局", k ? undefined : mid)) return; await ended(a, `故-第${k + 1}局-`); if (!k) { await a.locator("[data-testid=ed-again], [data-testid=ed-next]").click(); await a.locator(".ed-table").waitFor(); } }
    await a.getByTestId("ed-lobby").click(); await a.getByTestId("ed-tale").click(); await a.getByTestId("ed-paper").waitFor(); await a.waitForTimeout(300); await shot(a, "故-记录纸"); await check(a, "故-记录纸"); results.push("故事两局打完"); await a.context().close();
  },
  async party() {
    const a = await open("派对房主"), b = await open("派对玩家", 360, 640, "小葵"); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor(); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await a.waitForTimeout(600); await a.locator('.party-games button[data-game="ed"]').click(); await a.waitForTimeout(400); await shot(a, "派对-选游戏"); await a.locator(".party-detail .party-start-button").click();
    for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {}); for (const p of [a, b]) await p.locator(".ed-crew").waitFor({ timeout: 20_000 }); await a.waitForTimeout(400); await shot(a, "派对-候场-房主"); await shot(b, "派对-候场-玩家"); await check(a, "派对候场"); await check(b, "派对候场小屏"); await a.getByTestId("ed-start").click(); for (const p of [a, b]) await p.locator(".ed-table").waitFor(); await a.waitForTimeout(500); const room = readdirSync(join(data, "ed")).filter(f => f.endsWith(".json") && readFileSync(join(data, "ed", f), "utf8").includes("小葵") && !normals.has(f)).at(-1)!.slice(0, -5);
    const ok = await play(room, new Map([[0, [a, "派主-"]], [1, [b, "派友-"]]]), "派对局"); if (ok) { for (const p of [a, b]) await p.locator(".party-result").waitFor({ timeout: 40_000 }).catch(() => errors.add("没回派对结算")); await a.waitForTimeout(500); await shot(a, "派对-结算"); } results.push(`派对局${ok ? "打完" : "没打完"}`); await a.context().close(); await b.context().close();
  },
};
for (const s of "PABCDEF") jobs["stage-" + s] = async () => { const small = "BDF".includes(s), a = await open(s + "关", small ? 360 : 390, small ? 640 : 844), c = await enter(a), lv = process.env.ED_LEVEL as Level | undefined; for (let i = 0; i < 3; i++) { await a.getByTestId("ed-add-bot").first().click(); await a.waitForTimeout(250); } await pick(a, s, lv); await a.getByTestId("ed-start").click(); await a.locator(".ed-table").waitFor(); const ok = await play(c, new Map([[0, [a, s + "-"]]]), s + " 关"); if (ok) await ended(a, s + "-"); results.push(`${s} 关${ok ? state(c)?.result?.win ? "过了" : "打完没过" : "没打完"}`); await a.context().close(); };
const todo = Object.entries(jobs).filter(([k]) => !only || only.includes(k)), run = async () => { for (let j = todo.shift(); j; j = todo.shift()) { const [k, f] = j; await f().catch(e => { errors.add(`${k} 中断：${String((e as Error).stack ?? e).slice(0, 500)}`); }); } }; await Promise.all([run(), run(), run()]);
console.log(results.join("，")); console.log("用到：" + [...seen].join("、")); console.log(`版式 ${layout.size} 条\n` + [...layout].slice(0, 50).join("\n")); console.log(`报错 ${errors.size} 条\n` + [...errors].slice(0, 12).join("\n"));
const text = readFileSync(join(data, "server.log"), "utf8"); if (/Error|错误/.test(text)) console.log("服务器：" + text.split("\n").filter(l => /Error|错误/.test(l)).slice(0, 5).join("\n"));
await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(errors.size || layout.size ? 1 : 0);
