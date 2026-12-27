// 化妆舞会浏览器验收：先 npm run build 再运行。全部在网页上点着玩：
//   normal：两部手机加两个电脑，建房、加入、看规则和菜单、整局打完、中途刷新、再来一局、换面具。
//   party：派对房选游戏、打完一局、回派对结算。
//   many：12 个人在电脑上、8 个人横屏，各打完一局；custom：平板上自选面具打完一局。
// 每换一种画面就量版式，控制台不许报错。MQ_ONLY 只跑几种，MQ_OUT 换截图目录，MQ_FAST 加快（默认 3 倍），MQ_VIDEO=目录 录像。
import { strict as assert } from "node:assert";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium, type Page } from "playwright";
import type { MqSnapshot } from "../packages/mascarade/src/protocol.ts";
import { measure } from "./mq-measure.ts";
import { chrome, folder, serve } from "./mq-server.ts";

const only = process.env.MQ_ONLY?.split(","), out = process.env.MQ_OUT ?? "docs/mq/screens", video = process.env.MQ_VIDEO; mkdirSync(out, { recursive: true });
const server = await serve(folder(), { NODE_ENV: "test", MQ_FAST: process.env.MQ_FAST ?? "3" }), base = server.base, browser = await chromium.launch(chrome());
const errors = new Set<string>(), layout = new Set<string>(), results: string[] = [], taken = new Set<string>(), latest = new Map<Page, MqSnapshot>(), seen = new Set<string>();
const device = async (who: string, width = 390, height = 844) => {
  const touch = width < 1000, size = { width, height }, p = await (await browser.newContext({ viewport: size, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch, ...(video ? { recordVideo: { dir: `${video}/${who}`, size: touch ? { width: width * 2, height: height * 2 } : size } } : {}) })).newPage(); await p.addInitScript("globalThis.__name = f => f"); p.setDefaultTimeout(10_000);
  p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "mq:update" ? a[1] : a[0]?.snapshot; if (s?.players && "problem" in s) latest.set(p, s); } catch { /* 别的消息 */ } }));
  p.on("pageerror", e => errors.add(`${who} 页面报错：${e.stack ?? e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404|TUNNEL/.test(m.text())) errors.add(`${who} 控制台：${m.text()}`); }); p.on("response", r => { if (r.status() >= 400 && r.url().startsWith(base) && !r.url().endsWith("pwa-lantern-192.png")) errors.add(`${who} HTTP ${r.status()}：${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.jpg`, type: "jpeg", quality: 86 }).catch(() => {}); }, snap = async (p: Page, name: string) => { if (taken.has(name)) return; await p.waitForTimeout(260); for (const x of await measure(p)) layout.add(`${name}：${x}`); await shot(p, name); };
const view = (p: Page) => latest.get(p)?.view ?? null, mine = (p: Page) => { const s = latest.get(p)!; return s.players.findIndex(x => x.id === s.mySeat); };
const press = async (p: Page, id: string) => { const b = p.getByTestId(id); if (!await b.count() || !await b.isEnabled().catch(() => false)) return false; try { await b.click({ timeout: 700 }); seen.add(id); return true; } catch { return false; } };
const any = <T>(l: T[]) => l[Math.random() * l.length | 0];
/** 看这台设备现在能做什么，照着点 */
async function step(p: Page) {
  const v = view(p); if (!v || v.phase === "over") return; const me = mine(p);
  if (!v.waiting.includes(me)) { if (v.claim && ["claim", "poll"].includes(v.phase) && Math.random() < .12) await press(p, any(["mq-pre-deny", "mq-pre-pass"])); return; }
  switch (v.phase) {
    case "memo": await press(p, "mq-ready"); break; case "look": await press(p, "mq-done"); break; case "peek": await press(p, any(["mq-real", "mq-fake"])); break; case "poll": await press(p, Math.random() < .25 ? "mq-deny" : "mq-pass"); break;
    case "act": {
      const roll = Math.random(); if (v.count >= 4 && roll < .72 && !v.barred.includes(me)) { if (!await press(p, "mq-claim")) return; const list = p.locator(".mq-roles button"), n = await list.count(); if (!n) return; await list.nth(Math.random() * n | 0).click({ timeout: 700 }).catch(() => {}); if (!taken.has("选角色-" + p.viewportSize()!.width)) await snap(p, "选角色-" + p.viewportSize()!.width); await press(p, "mq-say-role"); }
      else if (v.count >= 4 && roll > .88) await press(p, "mq-look"); else { if (!await press(p, "mq-swap")) return; const c = p.locator(".mq-round [data-can]"), n = await c.count(); if (n) await c.nth(Math.random() * n | 0).click({ timeout: 700 }).catch(() => {}); await press(p, any(["mq-real", "mq-fake"])); } break;
    }
    case "pick": { const k = v.pick; if (!k) return; if (k.skip && Math.random() < .3) { await press(p, "mq-skip"); break; } const c = p.locator('.mq-round [data-can][aria-pressed="false"]'); for (let i = 0; i < k.count; i++) await c.first().click({ timeout: 700 }).catch(() => {}); await press(p, k.real ? any(["mq-real", "mq-fake"]) : k.hide ? "mq-hide-" + any([1, 2, 3]) : "mq-ok"); seen.add("选人-" + k.role); break; }
    case "guess": if (v.guess!.role === "gamer") await press(p, "mq-guess-" + any([1, 2, 3])); else if (await press(p, "mq-guess")) { await p.locator(".mq-roles button").first().click({ timeout: 700 }).catch(() => {}); await press(p, "mq-say-role"); } break;
  }
}
async function play(pages: Page[], tag: string, each?: (count: number) => Promise<void>, limit = 280_000) {
  const from = Date.now(); let was = -1, moved = from;
  while (view(pages[0])?.phase !== "over") {
    const v = view(pages[0])!; if (v.step !== was) { was = v.step; moved = Date.now(); if (["swap", "reveal", "fx", "show", "told", "fine", "peek", "claim"].includes(v.phase)) await shot(pages[0], `${tag}-${v.phase}${v.phase === "fx" && v.fx?.k === "power" ? "-" + v.fx.role : ""}`); }
    await each?.(v.count); for (const p of pages) await step(p); await pages[0].waitForTimeout(60);
    if (Date.now() - from > limit) throw Error(tag + " 超过时间没打完"); if (Date.now() - moved > 25_000) throw Error(`${tag} 25 秒没有动静：${v.phase}`);
  }
  await pages[0].waitForTimeout(100);
}
const bots = async (p: Page, upTo: number) => { for (let n = await p.locator(".mq-people li:not(.add)").count(); n < upTo; n++) { await p.getByTestId("mq-add-bot").click(); await p.locator(`.mq-people li:not(.add):nth-child(${n + 1})`).waitFor(); } }, open = async (p: Page, name: string) => { await p.goto(base + "/?game=mq"); await p.locator(".mq-form input").first().fill(name); await p.getByRole("button", { name: "开一桌" }).click(); await p.locator(`.mq-people b:has-text("${name}")`).waitFor({ timeout: 20_000 }); };
const start = async (host: Page, ...ps: Page[]) => { await host.locator('[data-testid="mq-start"]:not([disabled])').click(); for (const p of [host, ...ps]) { await p.locator(".mq-table").waitFor({ timeout: 15_000 }); for (let i = 0; i < 60 && !view(p); i++) await p.waitForTimeout(50); } }, quit = (...ps: Page[]) => Promise.all(ps.map(p => p.context().close()));
async function normal() {
  const a = await device("手机-房主"), b = await device("手机-玩家", 360, 640); await a.goto(base + "/?game=mq"); await a.locator(".mq-entry").waitFor({ timeout: 20_000 }); await a.waitForTimeout(1500); await snap(a, "01-入口"); await open(a, "房主小张"); assert(await a.getByTestId("mq-start").isDisabled(), "一个人不能开始");
  await b.goto(`${base}/?game=mq&room=${await a.getByTestId("mq-code").textContent()}`); await b.locator(".mq-sit input").fill("玩家小李"); await b.locator(".mq-sit .mq-btn").click(); await a.locator('.mq-people b:has-text("玩家小李")').waitFor(); await bots(a, 4); await snap(a, "02-候场-房主"); await snap(b, "03-候场-玩家"); assert.equal(await b.getByTestId("mq-start").count(), 0);
  await a.getByRole("button", { name: "规则", exact: true }).click(); await snap(a, "04-规则"); await a.keyboard.press("Escape"); await a.getByRole("button", { name: "菜单", exact: true }).click(); await snap(a, "05-菜单"); await a.keyboard.press("Escape"); await start(a, b); await snap(a, "06-记面具"); let again = false;
  await play([a, b], "07-手机", async n => { if (!again && n > 5) { again = true; await b.reload(); await b.locator(".mq-table").waitFor(); assert.equal(await b.locator(".mq-return").count(), 0, "刷新后还在自己座位"); await snap(b, "08-刷新接回"); await a.getByRole("button", { name: "记录", exact: true }).click(); await snap(a, "09-记录"); await a.keyboard.press("Escape"); } });
  for (const p of [a, b]) await p.getByTestId("mq-finale").waitFor(); await a.waitForTimeout(1800); await snap(a, "10-散场"); await a.getByTestId("mq-again").click(); await b.locator(".mq-table").waitFor(); for (let i = 0; i < 60 && latest.get(a)!.match !== 2; i++) await a.waitForTimeout(50); await play([a, b], "11-第二局"); await a.getByTestId("mq-lobby").click(); await b.locator(".mq-lobby").waitFor(); await a.getByTestId("mq-set-B").click(); await b.locator('[data-testid="mq-set-B"][aria-pressed="true"]').waitFor();
  results.push("普通房：建房、加入、规则、菜单、记录、刷新接回、两局打完、换面具"); await quit(a, b);
}
async function party() {
  const a = await device("派对-房主"), b = await device("派对-玩家"), c = await device("派对-第三人"), d = await device("派对-第四人"), all = [a, b, c, d]; await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20_000 }); for (const p of all.slice(1)) { await p.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await p.locator(".party-lobby").waitFor(); }
  await a.locator('.party-games button[data-game="mq"]').click(); await a.waitForTimeout(400); await shot(a, "20-派对房-选游戏"); await a.locator(".party-detail .party-start-button").click(); for (const p of all) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 5000 }).catch(() => {}); for (const p of all) await p.locator(".mq-lobby").waitFor({ timeout: 20_000 }); await snap(a, "21-派对房-候场"); await start(a, b, c, d);
  await play(all, "22-派对房", async n => { if (n > 2) await snap(a, "23-派对房-牌桌"); }); for (const p of all) await p.locator(".party-result").waitFor({ timeout: 30_000 }); await a.waitForTimeout(600); await shot(a, "24-派对房-结算"); results.push("派对房：四人选游戏、整局打完、回派对结算"); await quit(...all);
}
async function solo(tag: string, n: number, w: number, h: number, set: "A" | "B" | "custom") {
  const a = await device(tag, w, h); await open(a, "我"); await bots(a, n); await a.getByTestId("mq-set-" + set).click(); if (set === "custom") { await a.getByTestId("mq-role-gamer").click(); await a.locator('[data-testid="mq-role-gamer"][aria-pressed="true"]').waitFor(); } await snap(a, `30-${tag}-候场`); await start(a);
  await play([a], "31-" + tag, async c => { if (c > 4) await snap(a, `32-${tag}-牌桌`); }); await a.getByTestId("mq-finale").waitFor(); await a.waitForTimeout(1800); await snap(a, `33-${tag}-散场`); results.push(`${tag}：打完，${view(a)!.count + 1} 个回合`); await quit(a);
}
const jobs: [string, () => Promise<void>][] = [["normal", normal], ["party", party], ["many", () => solo("十二人", 12, 1366, 768, "B")], ["many", () => solo("横屏八人", 8, 844, 390, "B")], ["custom", () => solo("自选六人", 6, 768, 1024, "custom")]], fails: unknown[] = [];
await Promise.all(jobs.filter(([k]) => !only || only.includes(k)).map(([, f]) => f().catch(e => { fails.push(e); })));
if (fails.length) { let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${out}/卡住-${++i}.png` }).catch(() => {}); }
await browser.close(); await server.stop();
for (const r of results) console.log("✓", r); console.log("用到过：", [...seen].join("、")); for (const l of layout) console.log("版式：", l); for (const e of errors) console.log("报错：", e);
if (fails.length) { console.error(...fails); console.error("服务器最后几行：", readFileSync(server.log, "utf8").slice(-600)); } process.exit(fails.length || errors.size || layout.size ? 1 : 0);
