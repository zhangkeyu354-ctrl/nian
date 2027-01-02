// 巫师飞塔浏览器验收：先 npm run build 再运行。全部用点击玩，只看屏幕上有什么就点什么。
//   normal：两部手机（390×844 和 360×640）带一个电脑打完一局，中途刷新，再来一局。
//   wide：电脑 1280×720 一个人带五个电脑，扩展全开；short：手机横过来 844×390，单人；party：派对房选游戏、打完、回派对结算。
// WFT_ONLY 用逗号隔开，默认 normal,wide,short,party；WFT_OUT 截图放哪，WFT_PACE 演出和倒计时的倍率（默认 0.2），WFT_SECONDS 每局最多几秒，WFT_SIZE=1440x900 换 wide 的尺寸。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

const only = (process.env.WFT_ONLY ?? "normal,wide,short,party").split(","), PORT = Number(process.env.WFT_PORT ?? 7100 + Math.floor(Math.random() * 800)), base = `http://127.0.0.1:${PORT}`, out = process.env.WFT_OUT ?? "/tmp/wft-verify", SECONDS = Number(process.env.WFT_SECONDS ?? 420), [WW, WH] = (process.env.WFT_SIZE ?? "1280x720").split("x").map(Number); mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "wft-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", WFT_PACE: process.env.WFT_PACE ?? "0.2" }; for (const k of ["WFT", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch({ ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), errors = new Set<string>(), layout = new Set<string>(), taken = new Set<string>(), seen = new Set<string>(), results: string[] = [];
const open = async (who: string, width = 390, height = 844, name = "阿满") => {
  const p = await (await browser.newContext({ viewport: { width, height }, isMobile: width < 1000, hasTouch: width < 1000, deviceScaleFactor: Number(process.env.WFT_SCALE ?? 1) })).newPage(); await p.addInitScript("globalThis.__name = f => f"); await p.addInitScript(n => { try { localStorage.setItem("zl:nickname", n); localStorage.setItem("wft-lite", "1"); } catch { /* 空白页 */ } }, name);
  p.on("pageerror", e => errors.add(`${who} 页面报错：${e.stack ?? e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404|ERR_TUNNEL/.test(m.text())) errors.add(`${who} 控制台：${m.text()}`); }); p.on("response", r => { if (r.status() >= 400 && r.url().startsWith(base) && !/pwa-lantern/.test(r.url())) errors.add(`${who} ${r.status()} ${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.png`, timeout: 8000 }).catch(() => {}); };
/** 按钮和字：不出屏、不太小、没被盖住、字没伸出框 */
const check = async (p: Page, where: string) => { for (const x of await p.evaluate(() => {
  const moving = (e: Element | null): boolean => !!e && (e.getAnimations().some(a => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity) || moving(e.parentElement)), bad: string[] = [], W = innerWidth, H = innerHeight, root = document.querySelector(".wft-app"); if (!root) return ["没有画面"]; if (document.documentElement.scrollWidth > W + 1) bad.push("能横着滑");
  const top = [...root.querySelectorAll(".wft-mask, .wft-over")].at(-1), scope = top ?? root;
  for (const e of scope.querySelectorAll<HTMLElement>("button, h1, h2, p, b, small, span, label")) {
    const r = e.getBoundingClientRect(); if (!r.width || !e.textContent?.trim() && e.tagName !== "BUTTON" || !e.checkVisibility({ checkOpacity: true }) || moving(e)) continue; const name = `${e.className || e.tagName}「${(e.getAttribute("aria-label") ?? e.textContent ?? "").slice(0, 14)}」`;
    let q: HTMLElement | null = e, rolls = false; while (q && q !== root) { const c = getComputedStyle(q); if (/auto|scroll/.test(c.overflowY) && q.scrollHeight > q.clientHeight + 1 || /auto|scroll/.test(c.overflowX) && q.scrollWidth > q.clientWidth + 1) rolls = true; q = q.parentElement; }
    if (!rolls && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) bad.push(`出屏 ${name} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    if (e.tagName === "BUTTON" && !rolls && !(e as HTMLButtonElement).disabled && !e.closest(".wft-hand")) { const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (hit && !e.contains(hit) && !hit.contains(e)) bad.push(`被盖住 ${name} ← ${hit.className || hit.tagName}`); }
    if (e.tagName === "BUTTON" && !rolls && Math.min(r.width, r.height) < 27) bad.push(`按钮太小 ${name} ${Math.round(r.width)}×${Math.round(r.height)}`);
    if (e.tagName !== "BUTTON" && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== "inline") bad.push(`字伸出 ${name} ${e.scrollWidth - e.clientWidth}`);
    if (e.childElementCount === 0 && e.textContent && parseFloat(getComputedStyle(e).fontSize) < 10.9) bad.push(`字太小 ${name}`);
  } return bad; })) { const k = `${where}：${x}`; if (!layout.has(k)) { layout.add(k); if (layout.size < 20) await shot(p, `问题-${layout.size}`); } } };
const at = (p: Page) => p.evaluate(() => { const t = document.querySelector<HTMLElement>(".wft-table"); return { over: !!document.querySelector(".wft-over, .party-result"), step: t?.dataset.step ?? "", quiet: !!t && !t.dataset.busy && t.dataset.ready === "true", say: document.querySelector<HTMLElement>(".wft-say")?.innerText ?? "", key: (t?.innerText ?? "").replace(/\d+\n/g, "") }; });
/** 每步只看屏幕上有什么就点什么：先点亮着的按钮，再点桌面上能点的地方，再挑一张牌 */
async function turn(p: Page, n: number) {
  const b = (css: string) => p.locator(css + ":enabled");
  for (const css of ["[data-testid=wft-roll]", "[data-testid=wft-go]", "[data-testid=wft-cast]", "[data-testid=wft-guess]", "[data-testid=wft-dump-yes]"]) if (await b(css).count()) { await b(css).first().click({ timeout: 2500 }); return css.slice(17, -1); }
  if (await p.locator(".wft-sheet").count()) { const ok = p.locator(".wft-sheet [data-ok=true]"), c = await ok.count(); if (c) { await ok.nth(n % c).click({ timeout: 2500 }); return "法术书"; } await p.locator(".wft-sheet header button").click({ timeout: 2500 }); return "关书"; }
  const spots = await p.evaluate(() => { const c = document.querySelector("canvas.wft-cv") as HTMLCanvasElement & { spots?: () => { x: number; y: number }[] }, r = c.getBoundingClientRect(); return (c.spots?.() ?? []).map(q => ({ x: q.x + r.left, y: q.y + r.top })); });
  const pressed = await p.locator(".wft-hand button[aria-pressed=true], .wft-book button[aria-pressed=true]").count(), asked = /插手|女巫|送你|蛛网|换/.test((await at(p)).say);
  if (spots.length && (pressed || asked || !await b(".wft-hand button").count())) { for (let i = 0; i < spots.length; i++) { const q = spots[(n + i) % spots.length], clear = await p.evaluate(a => !!document.elementFromPoint(a.x, a.y)?.matches("canvas"), q); if (!clear) continue; await p.mouse.click(q.x, q.y); await p.waitForTimeout(160); const s = await at(p); return "点桌面" + (s.key ? "" : "?"); } seen.add("有点不到的目标"); }
  const btn = b(".wft-say .wft-btn"), c = await btn.count(); if (pressed && c) { await btn.nth(n % c).click({ timeout: 2500 }); return "按钮"; }
  if (n % 5 === 0) { const sp = b(".wft-book button[data-ok=true], .wft-tome"); if (await sp.count()) { await sp.first().click({ timeout: 2500 }); return "法术"; } }
  const cards = b(".wft-hand button"), k = await cards.count(); if (k) { await cards.nth(n % k).click({ timeout: 2500 }); return "选牌"; } if (c) { await btn.last().click({ timeout: 2500 }); return "按钮"; } return "";
}
/** fast：前面亲手点二十步，后面把时间让给电脑，不然无显卡的机器上要打很久 */
async function play(pages: [Page, string][], where: string, mid?: () => Promise<void>) {
  const t0 = Date.now(), still = pages.map(() => ({ at: Date.now(), key: "" })); let n = 0, step = 0;
  while (true) {
    for (const [i, [p, tag]] of pages.entries()) {
      const s = await at(p); if (s.over) { if (i === pages.length - 1) return true; continue; } if (Date.now() - t0 > SECONDS * 1000) { const fail = `${where} 点了 ${n} 下，${SECONDS} 秒内没打完`; results.push(fail); errors.add(fail); await shot(p, tag + "没打完"); return false; }
      if (s.say.includes("等你决定")) errors.add(`${where} 轮到自己决定却没有按钮`); if (s.key !== still[i].key) still[i] = { at: Date.now(), key: s.key }; if (Date.now() - still[i].at > 60_000) { errors.add(`${where} 卡住：${s.step} ${s.say}`); await shot(p, tag + "卡住"); return false; }
      const mine = await p.locator(".wft-say .wft-btn:enabled, .wft-hand button:enabled").count() > 0, k = `${tag}${s.step}-${s.say.split("\n")[0].replace(/[^\p{L}\d]/gu, "").slice(0, 10)}`; if (s.quiet && s.step && mine && !taken.has(k) && taken.size < 160) { await p.waitForTimeout(450); await shot(p, k); await check(p, k); }
      if (!s.quiet || !mine) continue; n++; try { seen.add(await turn(p, n)); } catch (e) { const now = await at(p); if (now.key === s.key) errors.add(`${where} 点不出来 ${s.step} ${s.say}：${String(e).split("\n").slice(0, 3).join(" ").slice(0, 400)}`); }
    }
    await pages[0][0].waitForTimeout(90); if (++step === 60 && mid) await mid();
  }
}
const enter = async (p: Page, tag: string) => { await p.goto(base + "/?game=wft"); await p.getByRole("button", { name: "开一桌" }).waitFor(); await p.waitForTimeout(400); await shot(p, tag + "入口"); await check(p, tag + "入口"); await p.getByRole("button", { name: "开一桌" }).click(); await p.getByTestId("wft-code").waitFor(); await p.locator(".wft-people li:not(.add)").first().waitFor(); return (await p.getByTestId("wft-code").textContent())!; };
const bots = async (p: Page, n: number) => { for (let i = 0; i < n; i++) { const now = await p.locator(".wft-people li:not(.add)").count(); await p.getByTestId("wft-add-bot").click(); await p.waitForFunction(k => document.querySelectorAll(".wft-people li:not(.add)").length > k, now); } };
const opts = async (p: Page, ...ids: string[]) => { for (const id of ids) { await p.getByTestId("wft-opt-" + id).click(); await p.waitForFunction(k => document.querySelector(`[data-testid="wft-opt-${k}"]`)?.getAttribute("aria-pressed") === "true", id); } };
const sheets = async (p: Page, tag: string) => { await p.locator(".wft-eye").last().click(); await p.waitForTimeout(400); await shot(p, tag + "菜单"); await check(p, tag + "菜单"); await p.locator(".wft-sheet").getByRole("button", { name: "规则" }).click(); await p.waitForTimeout(400); for (const t of ["怎么玩", "法术", "扩展", "选项"]) { await p.locator(".wft-sheet .wft-seg").getByRole("button", { name: t, exact: true }).click(); await p.waitForTimeout(150); await shot(p, tag + "规则-" + t); await check(p, tag + "规则-" + t); } await p.locator(".wft-sheet header button").last().click(); await p.waitForTimeout(150); };
const table = (p: Page) => p.locator(".wft-table[data-ready]").waitFor({ timeout: 40_000 });
const end = async (p: Page, tag: string) => { await p.waitForTimeout(1500); await shot(p, tag + "终局"); await check(p, tag + "终局"); };
const jobs: Record<string, () => Promise<void>> = {
  async normal() {
    const a = await open("房主"), b = await open("朋友", 360, 640, "小葵"), c = await enter(a, "主-"); await b.goto(base + "/?game=wft&room=" + c); await b.getByRole("button", { name: "坐下" }).waitFor(); await shot(b, "友-进房"); await b.getByRole("button", { name: "坐下" }).click(); await a.getByText("小葵").first().waitFor(); await bots(a, 1);
    for (const [p, t] of [[a, "主-候场"], [b, "友-候场"]] as const) { await shot(p, t); await check(p, t); } await a.getByTestId("wft-start").click(); for (const p of [a, b]) await table(p); await sheets(b, "友-");
    const ok = await play([[a, "主-"], [b, "友-"]], "三人局", async () => { await b.reload(); await table(b); }); if (ok) { await end(a, "主-"); await end(b, "友-"); await a.getByTestId("wft-again").click(); await a.waitForFunction(() => !document.querySelector(".wft-over"), undefined, { timeout: 15_000 }).catch(() => errors.add("下一局没开起来")); } results.push(`三人局${ok ? "打完" : "没打完"}`); await a.context().close(); await b.context().close();
  },
  async wide() { const a = await open("电脑", WW, WH); await enter(a, "宽-"); await bots(a, 5); await opts(a, "spells-random", "cast-master", "water-mixed", "hag", "raven", "magic"); await shot(a, "宽-候场"); await check(a, "宽-候场"); await a.getByTestId("wft-start").click(); await table(a); await sheets(a, "宽-"); const ok = await play([[a, "宽-"]], "六人局"); if (ok) await end(a, "宽-"); results.push(`六人局${ok ? "打完" : "没打完"}`); await a.context().close(); },
  async short() { const a = await open("横屏", 844, 390); await enter(a, "横-"); await shot(a, "横-候场"); await check(a, "横-候场"); await a.getByTestId("wft-start").click(); await table(a); await sheets(a, "横-"); const ok = await play([[a, "横-"]], "单人局"); if (ok) await end(a, "横-"); results.push(`单人局${ok ? "打完" : "没打完"}`); await a.context().close(); },
  async party() {
    const a = await open("派对房主"), b = await open("派对玩家", 360, 640, "小葵"); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor(); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await a.waitForTimeout(600); await a.locator('.party-games button[data-game="wft"]').click(); await a.waitForTimeout(400); await shot(a, "派对-选游戏"); await a.locator(".party-detail .party-start-button").click();
    for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {}); for (const p of [a, b]) await p.locator(".wft-lobby").waitFor({ timeout: 20_000 }); await a.waitForTimeout(500); await shot(a, "派主-候场"); await check(a, "派主-候场"); await check(b, "派友-候场"); await opts(a, "pace-fast"); /* 两个人乱点很难分出胜负，加两个电脑来收尾 */ await bots(a, 2); await a.getByTestId("wft-start").click(); for (const p of [a, b]) await table(p);
    const ok = await play([[a, "派主-"], [b, "派友-"]], "派对局"); if (ok) { for (const p of [a, b]) await p.locator(".party-result").waitFor({ timeout: 60_000 }).catch(() => errors.add("没回派对结算")); await a.waitForTimeout(500); await shot(a, "派对-结算"); } results.push(`派对局${ok ? "打完" : "没打完"}`); await a.context().close(); await b.context().close();
  },
};
await Promise.all(only.map(k => jobs[k]().catch(e => { errors.add(`${k} 中断：${String((e as Error).stack ?? e).slice(0, 500)}`); })));
console.log(results.join("，")); console.log("见过：" + [...seen].join("、")); console.log(`版式 ${layout.size} 条\n` + [...layout].slice(0, 45).join("\n")); console.log(`报错 ${errors.size} 条\n` + [...errors].slice(0, 12).join("\n"));
const text = readFileSync(join(data, "server.log"), "utf8"); if (/Error|错误/.test(text)) console.log("服务器：" + text.split("\n").filter(l => /Error|错误/.test(l)).slice(0, 5).join("\n"));
await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(errors.size || layout.size ? 1 : 0);
