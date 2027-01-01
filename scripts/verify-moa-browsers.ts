// 现代艺术浏览器验收：先 npm run build 再运行。全部用点击玩，只看屏幕上有什么就点什么。
//   normal：两部手机（390×844 和 360×640）带一个电脑打完一局，中途刷新，再来一局。
//   wide：电脑 1280×720 一个人带四个电脑；short：手机横过来 844×390 带一个电脑；party：派对房选游戏、打完、回派对结算。
//   zoom：出价时点开手牌大图，四种屏幕上出价按钮都必须点得到。
// MOA_ONLY 用逗号隔开，默认 normal,wide,party,zoom；MOA_OUT 截图放哪，MOA_PACE 演出和倒计时的倍率（默认 0.25），MOA_SECONDS 每局最多几秒，MOA_SIZE=1440x900 换 wide 的尺寸。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

const only = (process.env.MOA_ONLY ?? "normal,wide,party,zoom").split(","), PORT = Number(process.env.MOA_PORT ?? 7100 + Math.floor(Math.random() * 800)), base = `http://127.0.0.1:${PORT}`, out = process.env.MOA_OUT ?? "/tmp/moa-verify", SECONDS = Number(process.env.MOA_SECONDS ?? 300), [WW, WH] = (process.env.MOA_SIZE ?? "1280x720").split("x").map(Number); mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "moa-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", MOA_PACE: process.env.MOA_PACE ?? "0.25" }; for (const k of ["MOA", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), errors = new Set<string>(), layout = new Set<string>(), taken = new Set<string>(), seen = new Set<string>(), results: string[] = [];
const open = async (who: string, width = 390, height = 844, name = "阿满") => {
  const p = await (await browser.newContext({ viewport: { width, height }, isMobile: width < 1000, hasTouch: width < 1000, deviceScaleFactor: Number(process.env.MOA_SCALE ?? 1) })).newPage(); await p.addInitScript("globalThis.__name = f => f"); await p.addInitScript(n => { try { localStorage.setItem("zl:nickname", n); } catch { /* 空白页 */ } }, name);
  p.on("pageerror", e => errors.add(`${who} 页面报错：${e.stack ?? e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404|ERR_TUNNEL/.test(m.text())) errors.add(`${who} 控制台：${m.text()}`); }); p.on("response", r => { if (r.status() >= 400 && r.url().startsWith(base) && !/pwa-lantern/.test(r.url())) errors.add(`${who} ${r.status()} ${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.png`, timeout: 8000 }).catch(() => {}); };
/** 按钮和字：不出屏、不太小、没被盖住、字没伸出框 */
const check = async (p: Page, where: string) => { for (const x of await p.evaluate(() => {
  const moving = (e: Element | null): boolean => !!e && (e.getAnimations().some(a => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity) || moving(e.parentElement)), bad: string[] = [], W = innerWidth, H = innerHeight, root = document.querySelector(".moa-app"); if (!root) return ["没有画面"]; if (document.documentElement.scrollWidth > W + 1) bad.push("能横着滑");
  const top = [...root.querySelectorAll(".moa-mask, .moa-zoom, .moa-end, .moa-cry")].at(-1), scope = top ?? root;
  for (const e of scope.querySelectorAll<HTMLElement>("button, h1, h2, p, b, small, span, label")) {
    const r = e.getBoundingClientRect(); if (!r.width || !e.textContent?.trim() && e.tagName !== "BUTTON" || !e.checkVisibility({ checkOpacity: true }) || moving(e)) continue; const name = `${e.className || e.tagName}「${(e.getAttribute("aria-label") ?? e.textContent ?? "").slice(0, 14)}」`;
    let q: HTMLElement | null = e, rolls = false; while (q && q !== root) { const c = getComputedStyle(q); if (/auto|scroll/.test(c.overflowY) && q.scrollHeight > q.clientHeight + 1 || /auto|scroll/.test(c.overflowX) && q.scrollWidth > q.clientWidth + 1) rolls = true; q = q.parentElement; }
    if (!rolls && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) bad.push(`出屏 ${name} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    if (e.tagName === "BUTTON" && !rolls && !(e as HTMLButtonElement).disabled && !e.closest(".moa-hand, .moa-gone")) { const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (hit && !e.contains(hit) && !hit.contains(e) && !hit.closest(".moa-fr")) bad.push(`被盖住 ${name} ← ${hit.className || hit.tagName}`); }
    if (e.tagName === "BUTTON" && !rolls && Math.min(r.width, r.height) < 27 && !e.closest(".moa-gone")) bad.push(`按钮太小 ${name} ${Math.round(r.width)}×${Math.round(r.height)}`);
    if (e.tagName !== "BUTTON" && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== "inline") bad.push(`字伸出 ${name} ${e.scrollWidth - e.clientWidth}`);
    if (e.childElementCount === 0 && e.textContent && parseFloat(getComputedStyle(e).fontSize) < 10.9) bad.push(`字太小 ${name}`);
  } return bad; })) { const k = `${where}：${x}`; if (!layout.has(k)) { layout.add(k); if (layout.size < 20) await shot(p, `问题-${layout.size}`); } } };
const at = (p: Page) => p.evaluate(() => { const t = document.querySelector<HTMLElement>(".moa-table"), a = document.querySelector<HTMLElement>(".moa-act"), last = document.querySelector(".moa-over, .party-result"); return { over: !!last, step: t?.dataset.step ?? "", mine: t?.dataset.mine === "true", type: document.querySelector(".moa-lab .moa-ty")?.textContent ?? "", kind: a?.dataset.kind ?? "", key: (t?.innerText ?? "") + (a?.innerText ?? "") }; });
const tap = async (p: Page, css: string) => { const b = p.locator(css).last(); await b.click({ timeout: 2500 }); };
/** 轮到谁，谁就照屏幕上有的按钮点：大概一半时候跟价 */
async function play(pages: [Page, string][], where: string, mid?: () => Promise<void>) {
  const t0 = Date.now(), still = pages.map(() => ({ at: Date.now(), key: "" })); let n = 0, step = 0;
  while (true) {
    for (const [i, [p, tag]] of pages.entries()) {
      const s = await at(p); if (s.over) { if (i === pages.length - 1) return true; continue; } if (Date.now() - t0 > SECONDS * 1000) { errors.add(`${where} ${SECONDS} 秒没打完`); await shot(p, tag + "没打完"); return false; }
      if (s.key !== still[i].key) still[i] = { at: Date.now(), key: s.key }; if (Date.now() - still[i].at > 45_000) { errors.add(`${where} 卡住：${s.step}`); await shot(p, tag + "卡住"); return false; }
      const k = `${tag}${s.step}-${s.type}${s.mine ? "-我" : ""}`; if (s.step && !taken.has(k)) { await p.waitForTimeout(s.step === "sold" ? 250 : 130); await shot(p, k); await check(p, k); } seen.add(s.step + (s.step === "bid" ? "-" + s.type : ""));
      if (!s.mine) continue; n++;
      try {
        if (s.step === "season") { await p.waitForTimeout(900); await shot(p, tag + "season-静"); await check(p, tag + "季末"); await tap(p, "[data-testid=moa-ready]"); }
        else if (s.step === "play" || s.step === "pair") { if (s.step === "pair" && n % 3 === 0) { await tap(p, "[data-testid=moa-no]"); continue; } const cards = p.locator(".moa-hand button:not([data-no])"), c = await cards.count(); if (!c) continue; await cards.nth(n % c).click({ timeout: 2500 }); await p.waitForTimeout(320); const q = `${tag}${s.step}-选好`; if (!taken.has(q)) { await shot(p, q); await check(p, q); } await tap(p, "[data-testid=moa-play]"); }
        else if (s.step === "price" || s.kind === "money") { const no = p.locator("[data-testid=moa-no]:enabled"); if (s.step === "bid" && n % 2 && await no.count()) await no.click({ timeout: 1500 }); else { if (n % 4 === 0 && await p.locator(".moa-act .sl").count()) await p.locator(".moa-act .sl").evaluate((e: HTMLInputElement) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!; set.call(e, String(Math.min(+e.max, +e.min + 6))); e.dispatchEvent(new Event("input", { bubbles: true })); }); else await p.locator(n % 3 ? ".moa-act button[aria-label=加一万]" : ".moa-act button[aria-label='加5万']").first().click({ timeout: 1000 }).catch(() => {}); await tap(p, ".moa-act .go"); } }
        else if (n % 2) await tap(p, ".moa-act .go"); else await tap(p, "[data-testid=moa-no]");
      } catch (e) { const now = await at(p); if (now.key === s.key) errors.add(`${where} 点不出来 ${s.step} ${s.type}：${String(e).replace(/\u001b\[\d+m/g, "").split("\n").filter((x, i) => !i || /intercepts|resolved|not enabled|not stable|detached/.test(x)).slice(0, 5).join(" ").replace(/\s+/g, " ").slice(0, 600)}`); }
    }
    await pages[0][0].waitForTimeout(90); if (++step === 90 && mid) await mid();
  }
}
const enter = async (p: Page, tag: string) => { await p.goto(base + "/?game=moa"); await p.getByRole("button", { name: "开一桌" }).waitFor(); await p.waitForTimeout(400); await shot(p, tag + "入口"); await check(p, tag + "入口"); await p.getByRole("button", { name: "开一桌" }).click(); await p.getByTestId("moa-code").waitFor(); await p.locator(".moa-people li:not(.add)").first().waitFor(); return (await p.getByTestId("moa-code").textContent())!; };
const bots = async (p: Page, n: number) => { for (let i = 0; i < n; i++) { const now = await p.locator(".moa-people li:not(.add)").count(); await p.getByTestId("moa-add-bot").click(); await p.waitForFunction(k => document.querySelectorAll(".moa-people li:not(.add)").length > k, now); } };
/** 菜单、规则、行情、某人、大图，逐个打开看一眼 */
const sheets = async (p: Page, tag: string) => { for (const [name, css] of [["行情", ".moa-mk button"], ["某人", ".moa-who button"], ["菜单", "[data-testid=moa-menu]"]] as const) { await p.locator(css).first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(350); if (!await p.locator(".moa-sheet").count()) continue; await shot(p, tag + "弹窗-" + name); await check(p, tag + "弹窗-" + name); if (name === "菜单") { await p.locator(".moa-sheet").getByRole("button", { name: "规则" }).click(); await p.waitForTimeout(350); await shot(p, tag + "弹窗-规则"); await check(p, tag + "弹窗-规则"); } await p.locator(".moa-sheet header button").last().click(); await p.waitForTimeout(150); } };
const end = async (p: Page, tag: string) => { await p.waitForTimeout(1500); await shot(p, tag + "终局"); await check(p, tag + "终局"); };
const jobs: Record<string, () => Promise<void>> = {
  async normal() {
    const a = await open("房主"), b = await open("朋友", 360, 640, "小葵"), c = await enter(a, "主-"); await b.goto(base + "/?game=moa&room=" + c); await b.getByRole("button", { name: "坐下" }).waitFor(); await shot(b, "友-进房"); await b.getByRole("button", { name: "坐下" }).click(); await a.getByText("小葵").first().waitFor(); await bots(a, 1);
    for (const [p, t] of [[a, "主-候场"], [b, "友-候场"]] as const) { await shot(p, t); await check(p, t); } await a.getByTestId("moa-start").click(); for (const p of [a, b]) await p.locator(".moa-table").waitFor(); await sheets(b, "友-");
    const ok = await play([[a, "主-"], [b, "友-"]], "三人局", async () => { await b.reload(); await b.locator(".moa-table").waitFor(); }); if (ok) { await end(a, "主-"); await end(b, "友-"); await a.getByTestId("moa-again").click(); await a.locator(".moa-table").waitFor({ timeout: 8000 }).catch(() => errors.add("下一局没开起来")); } results.push(`三人局${ok ? "打完" : "没打完"}`); await a.context().close(); await b.context().close();
  },
  async wide() { const a = await open("电脑", WW, WH); await enter(a, "宽-"); await bots(a, 4); await shot(a, "宽-候场"); await check(a, "宽-候场"); await a.getByTestId("moa-start").click(); await a.locator(".moa-table").waitFor(); await sheets(a, "宽-"); const ok = await play([[a, "宽-"]], "五人局"); if (ok) await end(a, "宽-"); results.push(`五人局${ok ? "打完" : "没打完"}`); await a.context().close(); },
  async short() { const a = await open("横屏", 844, 390); await enter(a, "横-"); await bots(a, 1); await a.getByTestId("moa-start").click(); await a.locator(".moa-table").waitFor(); await sheets(a, "横-"); const ok = await play([[a, "横-"]], "两人局"); if (ok) await end(a, "横-"); results.push(`两人局${ok ? "打完" : "没打完"}`); await a.context().close(); },
  /** 出价时点开手牌大图，操作条必须还点得到：2027-01-02 查出来过，慢一拍点到手牌，大图盖住出价按钮，出价白白超时 */
  async zoom() {
    await Promise.all([[390, 844], [360, 640], [844, 390], [1280, 720]].map(async ([w, h]) => {
      const p = await open(`大图 ${w}×${h}`, w, h), tag = `图${w}-`, left = new Set(["定价", "暗标"]); await enter(p, tag); await bots(p, 2); await p.getByTestId("moa-opt-first-host").click(); await p.getByTestId("moa-start").click(); await p.locator(".moa-table").waitFor();
      for (const t0 = Date.now(); left.size && Date.now() - t0 < SECONDS * 1000;) {
        const s = await at(p); if (s.over) break; await p.waitForTimeout(60); if (!s.mine) continue;
        const want = s.step === "price" ? "定价" : s.step === "bid" && s.type === "暗标" ? "暗标" : "";
        try {
          if (want && left.has(want) && s.kind === "money" && await p.locator(".moa-hand button").count()) {
            await p.locator(".moa-hand button").first().click({ timeout: 1500 }); await p.locator(".moa-zoom").waitFor({ timeout: 1500 }); await p.waitForTimeout(350); await shot(p, tag + "出价时看大图-" + want); await check(p, tag + "出价时看大图-" + want);
            await p.locator(".moa-act button[aria-label=加一万]").click({ timeout: 1000 }); await p.locator(".moa-act .go").click({ timeout: 1000 }); await p.waitForFunction(k => (document.querySelector(".moa-table") as HTMLElement)?.dataset.step !== k || !document.querySelector(".moa-table[data-mine]"), s.step, { timeout: 3000 }); left.delete(want);
          } else if (s.step === "play") { let c = p.locator(".moa-hand button:not([data-no])").first(); for (const t of left) { const x = p.locator(`.moa-hand button:not([data-no]):has-text("${t}")`); if (await x.count()) c = x.first(); } await c.click({ timeout: 1500 }); await tap(p, "[data-testid=moa-play]"); }
          else if (s.step === "season") await tap(p, "[data-testid=moa-ready]"); else if (await p.locator("[data-testid=moa-no]:enabled").count()) await tap(p, "[data-testid=moa-no]"); else await tap(p, ".moa-act .go");
        } catch (e) { if ((await at(p)).key === s.key) { errors.add(`大图 ${w}×${h} 挡住了${want || s.step}：${String(e).split("\n")[0]}`); await shot(p, tag + "挡住"); break; } }
      }
      results.push(`大图 ${w}×${h} ${left.size ? "没测到" + [...left].join("、") : "通过"}`); await p.context().close();
    }));
  },
  async party() {
    const a = await open("派对房主"), b = await open("派对玩家", 360, 640, "小葵"); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor(); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await a.waitForTimeout(600); await a.locator('.party-games button[data-game="moa"]').click(); await a.waitForTimeout(400); await shot(a, "派对-选游戏"); await a.locator(".party-detail .party-start-button").click();
    for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {}); for (const p of [a, b]) await p.locator(".moa-lobby").waitFor({ timeout: 20_000 }); await a.waitForTimeout(500); await shot(a, "派主-候场"); await check(a, "派主-候场"); await check(b, "派友-候场"); await a.getByTestId("moa-start").click(); for (const p of [a, b]) await p.locator(".moa-table").waitFor();
    const ok = await play([[a, "派主-"], [b, "派友-"]], "派对局"); if (ok) { for (const p of [a, b]) await p.locator(".party-result").waitFor({ timeout: 40_000 }).catch(() => errors.add("没回派对结算")); await a.waitForTimeout(500); await shot(a, "派对-结算"); } results.push(`派对局${ok ? "打完" : "没打完"}`); await a.context().close(); await b.context().close();
  },
};
await Promise.all(only.map(k => jobs[k]().catch(e => { errors.add(`${k} 中断：${String((e as Error).stack ?? e).slice(0, 500)}`); })));
console.log(results.join("，")); console.log("见过：" + [...seen].join("、")); console.log(`版式 ${layout.size} 条\n` + [...layout].slice(0, 45).join("\n")); console.log(`报错 ${errors.size} 条\n` + [...errors].slice(0, 12).join("\n"));
const text = readFileSync(join(data, "server.log"), "utf8"); if (/Error|错误/.test(text)) console.log("服务器：" + text.split("\n").filter(l => /Error|错误/.test(l)).slice(0, 5).join("\n"));
await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(errors.size || layout.size ? 1 : 0);
