// 德国心脏病看图：先 npm run build。每种局面在七种屏幕上拍一张，并量出屏、互相压住、牌太小、误触距离。
// HG_SCENES=经典6,结算 只拍几种，HG_SIZES=390x844 只拍几种屏幕，HG_OUT 换目录，PW_CHROME 换浏览器。
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { LOOKS, room } from "./hg-fixtures.ts";
import { measure } from "./hg-measure.ts";
import { chrome, folder, serve } from "./hg-server.ts";

const out = process.env.HG_OUT ?? "docs/halli-galli/looks", dir = folder(); mkdirSync(out, { recursive: true });
const sizes = (process.env.HG_SIZES ?? "360x640,390x844,430x932,844x390,768x1024,1366x768,1920x1080").split(",").map(x => x.split("x").map(Number)), scenes = process.env.HG_SCENES?.split(",") ?? Object.keys(LOOKS), bad: string[] = [];
/** 每张截图用自己的房间，免得一处按了铃别处也变 */
const plan = sizes.flatMap(([w, h]) => scenes.map(scene => ({ w, h, scene, code: room(join(dir, "hg"), LOOKS[scene]()) })));
const server = await serve(dir, { HG_QUIET_BOTS: "1" }), browser = await chromium.launch(chrome());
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
