// 买单：两台手机真点屏幕打完整局，查按钮被挡、横向溢出、文字截断、页面报错。先 npm run build，再 npm run verify:lc-browsers [场景,…]
import { chromium, type Locator, type Page } from "playwright";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CASES: Record<string, { bots: number; rules?: string[]; own?: boolean; sizes: [number, number][] }> = {
  three: { bots: 1, sizes: [[390, 844], [360, 640]] },
  eight: { bots: 6, rules: ["short"], sizes: [[360, 640], [390, 844]] },
  blind: { bots: 3, rules: ["short", "blind"], sizes: [[844, 390], [667, 375]] },
  own: { bots: 2, own: true, sizes: [[390, 844], [360, 640]] },
  desk: { bots: 3, rules: ["short"], sizes: [[1366, 768], [820, 1180]] },
};
const only = process.argv[2]?.split(",") ?? Object.keys(CASES), port = Number(process.env.LC_PORT ?? 3471), base = `http://127.0.0.1:${port}`, out = process.env.LC_SHOTS ?? "output/lc-browsers", limit = Number(process.env.LC_LIMIT_MS ?? 240_000);
mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "lc-"));
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(port), WT_DISABLE: "1", LC_TEST_PACE: process.env.LC_TEST_PACE ?? "0.25", DBD_DATA_DIR: join(data, "rooms") }, stdio: ["ignore", "ignore", "inherit"] });
process.on("exit", () => server.kill());
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => process.exit(1));
const chrome = process.env.PW_CHROME ?? "/opt/pw-browsers/chromium";
const browser = await chromium.launch(existsSync(chrome) ? { executablePath: chrome } : {});
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 80; i++) { if (await fetch(base).then((r) => r.ok, () => false)) break; await wait(250); }

/** 牌桌上能点的东西是否真的点得到、有没有超出屏幕 */
const audit = (p: Page) => p.evaluate(() => {
  const bad: string[] = [], W = innerWidth, H = innerHeight;
  if (document.documentElement.scrollWidth > W + 1) bad.push("横向溢出 " + (document.documentElement.scrollWidth - W));
  const game = document.querySelector(".lc-game"), scene = document.querySelector(".lc-scene"), dialog = document.querySelector("dialog[open]");
  if (!game || dialog) return bad;
  if (document.documentElement.scrollHeight > H + 1) bad.push("牌桌能上下滚 " + (document.documentElement.scrollHeight - H));
  for (const el of (scene ?? game).querySelectorAll<HTMLElement>(scene ? ".lc-choices button,.lc-receipt" : ".lc-hand .lc-card,.lc-act button,.lc-tools button,.lc-slip,.lc-p,.lc-top-card")) {
    if (el.closest(".lc-fly,.lc-moment") || document.querySelector(".lc-hand .held")) continue;
    // 还在动的（发牌、出纸、开屏遮罩）等它停下再量
    if (document.getAnimations().some((a) => { const f = a.effect as KeyframeEffect | null, t = f?.target; return a.playState === "running" && !!t && !f!.pseudoElement && t.contains(el); })) continue;
    const r = el.getBoundingClientRect(), label = (el.textContent ?? "").slice(0, 14);
    if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) bad.push(`出屏 ${label} ${Math.round(r.top)}-${Math.round(r.bottom)}/${H}`);
    if (el.matches("button:not(:disabled)")) {
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (hit && !el.contains(hit) && !hit.closest(".lc-pop,.lc-scene") && !!hit.closest(".lc-world")) bad.push(`被挡 ${label} ← ${hit.className}`);
    }
    if (el.matches(".lc-hand .lc-card") && r.height < 70) bad.push(`手牌太矮 ${Math.round(r.height)}`);
  }
  for (const el of (scene ?? game).querySelectorAll<HTMLElement>(".lc-name,.lc-act button,.lc-need,.lc-money,.lc-say,.lc-choices button")) {
    // 量文字本身，按钮上扫过的光不算
    const text = document.createRange(); text.selectNodeContents(el);
    if (el.clientWidth && text.getBoundingClientRect().width > el.getBoundingClientRect().width + 2) bad.push("字放不下 " + (el.textContent ?? "").slice(0, 16));
  }
  if (document.querySelectorAll(".lc-last").length > 1) bad.push("最近一步那行重复了");
  return bad;
});
/** 真的触摸事件：按住手牌拖到桌面中间再松手 */
async function drag(p: Page, card: Locator, mid: () => Promise<void>) {
  const c = await card.boundingBox(), t = await p.locator(".lc-lanes").boundingBox();
  if (!c || !t) return;
  const cdp = await p.context().newCDPSession(p), x0 = c.x + c.width / 2, y0 = c.y + c.height / 2, x1 = t.x + t.width / 2, y1 = t.y + t.height / 2;
  const at = (type: "touchStart" | "touchMove" | "touchEnd", k: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k }] });
  await at("touchStart", 0);
  for (let k = 1; k <= 8; k++) { await at("touchMove", k / 8); await wait(12); }
  await mid();
  await at("touchEnd", 1);
  await cdp.detach();
}
const errors: string[] = [], problems = new Map<string, number>();
async function play(id: string) {
  const c = CASES[id], pages: Page[] = [];
  for (const [i, [width, height]] of c.sizes.entries()) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: width < 800 || height < 500 });
    await ctx.addInitScript("globalThis.__name = (f) => f");
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${id}/${i} ${e.message}`));
    p.on("console", (m) => { if (m.type() === "error" && !/assets\/hall|404/.test(m.text())) errors.push(`${id}/${i} ${m.text()}`); });
    pages.push(p);
  }
  const [a, b] = pages, tid = (p: Page, t: string) => p.locator(`[data-testid="${t}"]`);
  await a.goto(base + "/?game=lc");
  await tid(a, "lc-name").fill("阿杰很长的名字呀呀");
  await a.screenshot({ path: `${out}/${id}-join.png` });
  await tid(a, "lc-claim").click();
  await tid(a, "lc-lobby").waitFor();
  await b.goto(a.url());
  await tid(b, "lc-name").fill("小满");
  await tid(b, "lc-claim").click();
  await tid(b, "lc-lobby").waitFor();
  for (let i = 0; i < c.bots; i++) { await tid(a, "lc-add-bot").click(); await wait(80); }
  for (const r of c.rules ?? []) await tid(a, "lc-rule-" + r).click();
  if (c.own) await tid(a, "lc-when-own").click();
  await wait(200);
  if (c.own && (await tid(b, "lc-when-own").getAttribute("aria-checked")) !== "true") errors.push("买单时机没有同步给别人");
  await b.screenshot({ path: `${out}/${id}-lobby-guest.png`, fullPage: true });
  await a.screenshot({ path: `${out}/${id}-lobby.png`, fullPage: true });
  await tid(a, "lc-start").click();
  for (const p of pages) { await tid(p, "lc-guide-next").waitFor(); if (p === a) await p.screenshot({ path: `${out}/${id}-guide.png` }); for (let i = 0; i < 3; i++) await tid(p, "lc-guide-next").click(); }
  const t0 = Date.now(), shots = new Set<string>(); let steps = 0, reloaded = false, drags = 0, dropped = 0;
  const shot = async (p: Page, i: number, name: string, max = 2) => { for (let k = 1; k <= max; k++) { const key = `${id}-${i}-${name}${k}`; if (!shots.has(key)) { shots.add(key); await p.screenshot({ path: `${out}/${key}.png` }); return; } } };
  const over = async (p: Page) => (await tid(p, "lc-results").count()) > 0;
  const turn = async (p: Page, i: number) => {
    while (!(await over(p))) {
      if (Date.now() - t0 > limit) throw Error(`${id} 超时没打完`);
      for (const x of await audit(p)) { const k = `${id}/${i} ${x}`; if (!problems.has(k)) await p.screenshot({ path: `${out}/${id}-${i}-problem${problems.size}.png` }); problems.set(k, (problems.get(k) ?? 0) + 1); }
      const act = await p.evaluate((own) => {
        const q = (s: string) => document.querySelector<HTMLButtonElement>(s), on = (t: string) => { const e = q(`[data-testid="${t}"]`); return !!e && !e.disabled; };
        if (q(".lc-scene")) for (const t of ["lc-see-result", "lc-tip", "lc-pay-split", "lc-pay-half", "lc-sort", "lc-next", "lc-pay-all"]) if (on(t)) return t;
        if (q(".lc-scene")) return q(".lc-choices .pal") ? "pal" : q(".lc-stamp") ? "stamp" : "scene";
        if (on("lc-cleanup")) return "cleanup";
        if (!q(".my-turn") && own && on("lc-call")) return "bad-call";
        if (q(".my-turn") && own && on("lc-call") && Math.random() < 0.3) return "call";
        if (!q(".my-turn")) return q(".lc-moment") ? "moment" : "";
        const cards = [...document.querySelectorAll<HTMLElement>(".lc-hand .lc-card:not(.no)")];
        return cards.length ? "card:" + cards[Math.floor(Math.random() * cards.length)].dataset.card : "call";
      }, !!c.own);
      if (act === "bad-call") { problems.set(id + " 不是自己回合却能买单", 1); await wait(60); continue; }
      if (act === "" ) { if (Math.random() < 0.05) await shot(p, i, "wait"); await wait(60); continue; }
      if (act === "scene" || act === "moment" || act === "stamp") { if (Math.random() < 0.3) await shot(p, i, act, 3); await wait(70); continue; }
      steps++;
      const click = (s: string) => p.locator(s).first().click({ timeout: 1500 }).catch(() => {});
      if (act === "pal") { await shot(p, i, "pal"); await click(".lc-choices .pal"); }
      else if (act === "cleanup") { await click(".lc-hand .lc-card"); await shot(p, i, "cleanup"); await click('[data-testid="lc-cleanup"]'); }
      else if (act === "call") { await click('[data-testid="lc-call"]'); await shot(p, i, "forced"); await click('[data-testid="lc-call"]'); }
      else if (act.startsWith("card:")) {
        // 一半的菜用手指拖上桌，另一半点选再确认
        const id = act.slice(5), face = p.locator(`[data-card="${id}"]`).first();
        if (Math.random() < 0.5 && !(await face.evaluate((e) => e.matches(".t-burnt,.lc-up")).catch(() => true))) {
          await drag(p, face, () => shot(p, i, "drag", 2));
          await wait(350); drags++;
          if (!(await p.locator(`.lc-hand [data-card="${id}"]`).count())) dropped++;
          await wait(90); continue;
        }
        await click(`[data-card="${id}"]`);
        if (await p.locator(".lc-up").count()) { await click(".lc-up"); await shot(p, i, "up"); }
        if (await p.locator(".lc-lane.pick").count()) { await shot(p, i, "burnt"); await click(".lc-lane.pick"); }
        await wait(180); await shot(p, i, "select", 4);
        await click('[data-testid="lc-play"]');
        await wait(220); await shot(p, i, "fly", 3);
      } else { if (act !== "lc-sort") await shot(p, i, act); await click(`[data-testid="${act}"]`); }
      await wait(90);
      if (i === 1 && !reloaded && steps > 25) { reloaded = true; await p.reload(); await tid(p, "lc-game").or(tid(p, "lc-results")).waitFor(); }
    }
  };
  await Promise.all(pages.map(turn));
  await wait(500);
  for (const [i, p] of pages.entries()) await p.screenshot({ path: `${out}/${id}-${i}-result.png`, fullPage: true });
  if (await a.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) problems.set(id + " 结算页横向溢出", 1);
  await tid(a, "lc-again").click();
  await tid(b, "lc-game").waitFor({ timeout: 5000 });
  console.log(id, "打完", Math.round((Date.now() - t0) / 1000) + " 秒", steps, "次操作，拖牌", dropped + "/" + drags);
  if (drags > 4 && dropped < drags * 0.7) errors.push(`${id} 拖牌经常没出成 ${dropped}/${drags}`);
  for (const p of pages) await p.context().close();
}
const results = await Promise.allSettled(only.map(play));
for (const r of results) if (r.status === "rejected") errors.push(String(r.reason));
for (const [k, n] of problems) console.log("问题", k, "×" + n);
for (const e of new Set(errors)) console.log("报错", e);
await browser.close(); server.kill();
console.log(problems.size || errors.length ? "没通过" : "全部通过");
process.exit(problems.size || errors.length ? 1 : 0);
