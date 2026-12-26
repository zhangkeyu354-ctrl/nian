// 德国心脏病看图：先 npm run build。每种局面在七种屏幕上拍一张，并量出屏、互相压住、牌太小、误触距离。
// HG_SCENES=经典6,结算 只拍几种，HG_SIZES=390x844 只拍几种屏幕，HG_OUT 换目录，PW_CHROME 换浏览器。
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { LOOKS, room } from "./hg-fixtures.ts";
import { chrome, folder, serve } from "./hg-server.ts";

const out = process.env.HG_OUT ?? "docs/halli-galli/looks", dir = folder(); mkdirSync(out, { recursive: true });
const sizes = (process.env.HG_SIZES ?? "360x640,390x844,430x932,844x390,768x1024,1366x768,1920x1080").split(",").map(x => x.split("x").map(Number)), scenes = process.env.HG_SCENES?.split(",") ?? Object.keys(LOOKS), bad: string[] = [];
/** 每张截图用自己的房间，免得一处按了铃别处也变 */
const plan = sizes.flatMap(([w, h]) => scenes.map(scene => ({ w, h, scene, code: room(join(dir, "hg"), LOOKS[scene]()) })));
const server = await serve(dir, { HG_QUIET_BOTS: "1" }), browser = await chromium.launch(chrome());
export const measure = (p: Page) => p.evaluate(() => {
  const bad: string[] = [], W = innerWidth, H = innerHeight, q = (s: string) => [...document.querySelectorAll<HTMLElement>(s)], box = (e: Element) => e.getBoundingClientRect(), app = q(".hg-app")[0], short = (e: HTMLElement) => (e.className || e.tagName) + " " + (e.textContent ?? "").slice(0, 12);
  if (document.documentElement.scrollWidth > W + 1) bad.push("能左右拖动"); if (box(app).bottom > H + 1) bad.push("比屏幕高");
  const blocks = [...q(".hg-pile").map((e, i) => [`第 ${i} 个牌堆`, e] as const), ...q(".hg-lab").map((e, i) => [`第 ${i} 个名字`, e] as const), ...q(".hg-bellbox").map(e => ["铃", e] as const), ...q(".hg-deck > span:first-of-type").map(e => ["暗牌", e] as const), ...q(".hg-deck > p").map(e => ["暗牌的字", e] as const), ...q(".hg-talk").map(e => ["说话", e] as const), ...q(".hg-zone > p").map(e => ["状态", e] as const)];
  for (const [n, e] of blocks) { const r = box(e); if (r.width && (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1)) bad.push(`${n}出屏 ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`); }
  blocks.forEach(([n, a], i) => blocks.slice(i + 1).forEach(([m, b]) => { const x = box(a), y = box(b), w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top); if (w > 2 && h > 2) bad.push(`${n}和${m}叠了 ${Math.round(w)}×${Math.round(h)}`); }));
  const note = q(".hg-note")[0]; if (note) { const r = box(note); if (r.left < 0 || r.right > W + 1 || r.bottom > H + 1) bad.push("提示出屏"); for (const [n, e] of blocks) if (/牌堆/.test(n)) { const y = box(e); if (Math.min(r.right, y.right) - Math.max(r.left, y.left) > 6 && Math.min(r.bottom, y.bottom) - Math.max(r.top, y.top) > 12) bad.push(`提示盖住${n}`); } }
  const pile = q(".hg-pile")[0]; if (pile) { const w = box(pile).width, n = q(".hg-pile").length, least = W < H ? n === 6 ? W >= 390 ? 135 : 100 : 120 : 88; if (w < least) bad.push(`牌只有 ${Math.round(w)} 宽`); const hot = box(q(".hg-hot")[0]), deck = q(".hg-deck")[0] && box(q(".hg-deck")[0]); if (deck) { const gap = Math.max(deck.left - 8 - hot.right, hot.left - deck.right - 8, deck.top - 8 - hot.bottom, hot.top - deck.bottom - 26); if (gap < 23) bad.push(`铃和暗牌的热区只隔 ${Math.round(gap)}`); } }
  for (const e of q(".hg-lab > span, .hg-lab > small, .hg-people b, .hg-prizes b, .hg-zone > p, .hg-rule > span, .hg-seg button, .hg-modes small, .hg-btn")) if (e.scrollWidth > e.clientWidth + 1 && !/站在门口|糯米团子/.test(e.textContent ?? "") && !e.closest(".hg-mask")) bad.push("字没写全：" + short(e));
  for (const i of q(".hg-app img") as HTMLImageElement[]) if (i.complete && !i.naturalWidth) bad.push("图没出来 " + i.src.split("/").pop());
  return [...new Set(bad)];
});
async function shoot({ w, h, scene, code }: (typeof plan)[number]) {
  const phone = Math.min(w, h) < 700, ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone }), p = await ctx.newPage(), say = (x: string) => bad.push(`${scene} ${w}×${h}：${x}`);
  p.on("pageerror", e => say("报错 " + e.message)); p.on("console", m => { if (m.type() === "error" && !/TUNNEL|ERR_|404/.test(m.text())) say("控制台 " + m.text().slice(0, 160)); });
  await p.addInitScript("globalThis.__name = f => f"); await p.addInitScript(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem("hg-muted", "1"); }, ["hg-seat-" + code, `seat-token-${code}-0`]);
  const snap = async (tag = "") => { for (const x of await measure(p)) say(tag + x); await p.screenshot({ path: `${out}/${scene}${tag}-${w}x${h}.jpg`, type: "jpeg", quality: 88 }); };
  try {
    await p.goto(server.base + "/?game=hg&room=" + code); await p.locator(".hg-table, .hg-finale, .hg-lobby").first().waitFor({ timeout: 20_000 }); await p.waitForLoadState("networkidle").catch(() => {});
    if (scene.startsWith("结算")) { await p.waitForTimeout(3400); await snap(); }
    else if (/^按|^最后/.test(scene)) { await p.getByTestId("hg-ring").dispatchEvent("pointerdown", { button: 0, pointerId: 1 }); await p.locator(".hg-note").first().waitFor({ timeout: 5000 }); await p.waitForTimeout(620); await snap("-讲原因"); await p.waitForTimeout(scene.startsWith("按错") ? 180 : 330); await p.screenshot({ path: `${out}/${scene}-飞牌-${w}x${h}.jpg`, type: "jpeg", quality: 88 }); if (scene.startsWith("最后")) { await p.locator('.hg-note[data-k="out"]').waitFor(); await p.waitForTimeout(250); await snap("-出局"); await p.locator('.hg-note[data-k="last"]').waitFor(); await p.waitForTimeout(400); await snap("-宣布"); } }
    else { await p.waitForTimeout(500); await snap(); if (scene.startsWith("候场")) { await p.locator(".hg-lobby").evaluate(e => e.scrollTo(0, 9999)); await p.waitForTimeout(150); await snap("-底下"); } }
  } catch (e) { say("没走通 " + String(e instanceof Error ? e.message : e).slice(0, 200)); await p.screenshot({ path: `${out}/坏了-${scene}-${w}x${h}.jpg`, type: "jpeg" }).catch(() => {}); }
  await ctx.close();
}
const jobs = [...plan]; await Promise.all(Array.from({ length: 5 }, async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await shoot(j); })); await browser.close(); await server.stop();
console.log(bad.length ? [...new Set(bad)].join("\n") : `没有问题，${plan.length} 种局面都看了`); process.exit(bad.length ? 1 : 0);
