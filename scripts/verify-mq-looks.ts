// 化妆舞会看图：先 npm run build。每种局面在七种屏幕上拍一张，并量出屏、互相压住、字没写全。
// MQ_SCENES=轮到我12,结束4 只拍几种，MQ_SIZES=390x844 只拍几种屏幕，MQ_OUT 换目录。
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { LOOKS, room } from "./mq-fixtures.ts";
import { measure } from "./mq-measure.ts";
import { chrome, folder, serve } from "./mq-server.ts";

const out = process.env.MQ_OUT ?? "docs/mq/looks", dir = folder(); mkdirSync(out, { recursive: true });
const sizes = (process.env.MQ_SIZES ?? "360x640,390x844,430x932,844x390,768x1024,1366x768,1920x1080").split(",").map(x => x.split("x").map(Number)), scenes = process.env.MQ_SCENES?.split(",") ?? Object.keys(LOOKS), bad: string[] = [];
const plan = sizes.flatMap(([w, h]) => scenes.map(scene => ({ w, h, scene, code: room(join(dir, "mq"), LOOKS[scene]()) })));
const server = await serve(dir, { MQ_QUIET_BOTS: "1" }), browser = await chromium.launch(chrome());
async function shoot({ w, h, scene, code }: (typeof plan)[number]) {
  const phone = Math.min(w, h) < 700, ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone }), p = await ctx.newPage(), say = (x: string) => bad.push(`${scene} ${w}×${h}：${x}`);
  p.on("pageerror", e => say("报错 " + e.message)); p.on("console", m => { if (m.type() === "error" && !/TUNNEL|ERR_|404/.test(m.text())) say("控制台 " + m.text().slice(0, 160)); });
  await p.addInitScript("globalThis.__name = f => f"); await p.addInitScript(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem("mq-muted", "1"); }, ["mq-seat-" + code, `seat-token-${code}-0`]);
  const snap = async (tag = "") => { for (const x of await measure(p)) say(tag + x); await p.screenshot({ path: `${out}/${scene}${tag}-${w}x${h}.jpg`, type: "jpeg", quality: 86 }); };
  try {
    await p.goto(server.base + "/?game=mq&room=" + code); await p.locator(".mq-table, .mq-finale, .mq-lobby").first().waitFor({ timeout: 20_000 }); await p.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {}); await p.waitForTimeout(/亮面具/.test(scene) ? 1500 : /拿钱/.test(scene) ? 500 : 1200); await snap();
    if (scene === "候场自选12") { await p.locator(".mq-lobby").evaluate(e => e.scrollTo(0, 9999)); await p.waitForTimeout(200); await snap("-底下"); }
    if (scene === "轮到我12") { await p.getByTestId("mq-claim").click(); await p.waitForTimeout(250); await snap("-选角色"); await p.keyboard.press("Escape"); await p.getByTestId("mq-swap").click(); await p.locator('.mq-round [data-can]').nth(4).click(); await p.waitForTimeout(250); await snap("-换面具"); }
    if (scene === "轮到我4") { await p.getByRole("button", { name: "规则", exact: true }).click(); await p.waitForTimeout(250); await snap("-规则"); await p.keyboard.press("Escape"); await p.getByRole("button", { name: "记录", exact: true }).click(); await p.waitForTimeout(250); await snap("-记录"); }
  } catch (e) { say("没走通 " + String(e instanceof Error ? e.message : e).slice(0, 200)); await p.screenshot({ path: `${out}/坏了-${scene}-${w}x${h}.jpg`, type: "jpeg" }).catch(() => {}); }
  await ctx.close();
}
const jobs = [...plan]; await Promise.all(Array.from({ length: 5 }, async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await shoot(j); })); await browser.close(); await server.stop();
console.log(bad.length ? [...new Set(bad)].join("\n") : `没有问题，${plan.length} 种局面都看了`); process.exit(bad.length ? 1 : 0);
