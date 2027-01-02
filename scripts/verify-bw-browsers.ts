// 百万美金浏览器验收：先 npm run build 再运行。全部在网页上点着玩：
//   normal：两部手机加两个电脑，建房、加入、看规则和菜单、新版整局打完、中途刷新、再来一局、换成旧版。
//   party：派对房选游戏、打完一局、回派对结算。
//   many：电脑上 9 人新版、横屏 8 人旧版；two：平板上 3 个人、每人两个身份，各打完一局。
// 每换一种画面就量版式，控制台不许报错。BW_ONLY 只跑几种，BW_OUT 换截图目录，BW_FAST 加快（默认 3 倍），BW_VIDEO=目录 录像。
import { strict as assert } from "node:assert";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium, type Page } from "playwright";
import type { BwSnapshot } from "../packages/millions/src/protocol.ts";
import { measure } from "./bw-measure.ts";
import { chrome, folder, serve } from "./bw-server.ts";

const only = process.env.BW_ONLY?.split(","), out = process.env.BW_OUT ?? "docs/bw/screens", video = process.env.BW_VIDEO; mkdirSync(out, { recursive: true });
const server = await serve(folder(), { NODE_ENV: "test", BW_FAST: process.env.BW_FAST ?? "3" }), base = server.base, browser = await chromium.launch(chrome());
const errors = new Set<string>(), layout = new Set<string>(), results: string[] = [], taken = new Set<string>(), latest = new Map<Page, BwSnapshot>(), seen = new Set<string>();
const device = async (who: string, width = 390, height = 844) => {
  const touch = width < 1000, size = { width, height }, p = await (await browser.newContext({ viewport: size, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch, ...(video ? { recordVideo: { dir: `${video}/${who}`, size: touch ? { width: width * 2, height: height * 2 } : size } } : {}) })).newPage(); await p.addInitScript("globalThis.__name = f => f"); p.setDefaultTimeout(10_000);
  p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "bw:update" ? a[1] : a[0]?.snapshot; if (s?.players && "problem" in s) latest.set(p, s); } catch { /* 别的消息 */ } }));
  p.on("pageerror", e => errors.add(`${who} 页面报错：${e.stack ?? e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404|TUNNEL/.test(m.text())) errors.add(`${who} 控制台：${m.text()}`); }); p.on("response", r => { if (r.status() >= 400 && r.url().startsWith(base) && !r.url().endsWith("pwa-lantern-192.png")) errors.add(`${who} HTTP ${r.status()}：${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.jpg`, type: "jpeg", quality: 86 }).catch(() => {}); }, snap = async (p: Page, name: string) => { if (taken.has(name)) return; await p.waitForTimeout(260); for (const x of await measure(p)) layout.add(`${name}：${x}`); await shot(p, name); };
const view = (p: Page) => latest.get(p)?.view ?? null, mine = (p: Page) => { const s = latest.get(p)!; return s.players.findIndex(x => x.id === s.mySeat); };
const press = async (p: Page, id: string) => { const b = p.getByTestId(id); if (!await b.count() || !await b.isEnabled().catch(() => false)) return false; try { await b.click({ timeout: 700 }); seen.add(id); return true; } catch { return false; } };
const any = <T>(l: T[]) => l[Math.random() * l.length | 0];
const tap = async (p: Page, css: string, pick = Math.random()) => { const l = p.locator(css), n = await l.count(); if (!n) return false; try { await l.nth(pick * n | 0).click({ timeout: 700 }); return true; } catch { return false; } };
/** 看这台设备现在能做什么，照着点。谈判时出价、开价、改口、说话、退出都会碰到 */
async function step(p: Page) {
  const v = view(p); if (!v || v.phase === "over") return; const me = mine(p), w = p.viewportSize()!.width; if (!v.waiting.includes(me)) return;
  switch (v.phase) {
    case "choose": { await snap(p, "挑身份-" + w); for (let i = 0; i < 2 && !await p.locator('[data-testid="bw-choose"]:not([disabled])').count(); i++) await tap(p, '.bw-pick li button[aria-pressed="false"]:not([disabled])'); await press(p, "bw-choose"); break; }
    case "say": await snap(p, "报身份-" + w); if (Math.random() < .2) await press(p, "bw-say-none"); else if (await tap(p, '[data-testid^="bw-say-"]:not([data-testid="bw-say-none"])')) seen.add("bw-say"); break;
    case "vote": await press(p, any(["bw-yes", "bw-no"])); break; case "name": await snap(p, "点名-" + w); if (await tap(p, '[data-testid^="bw-name-"]')) seen.add("bw-name"); break; case "steal": await snap(p, "偷钱-" + w); if (await tap(p, '[data-testid^="bw-steal-"]')) seen.add("bw-steal"); break;
    case "tally": await press(p, "bw-next"); break;
    case "talk": {
      if (v.ready[me]) return; const roll = Math.random(), slots = v.slots.flatMap((x, i) => x.who === me && x.fate === "in" ? [i] : []); if (!slots.length) return; const i = any(slots);
      if (roll < .25 && v.cash[me] > 0) { if (await tap(p, "button.bw-seat[data-can]")) { await snap(p, "出价-" + w); if (v.threats[me] > 0 && await press(p, "bw-peek")) break; if (!await press(p, "bw-bid")) await tap(p, '.bw-row button:has-text("返回")'); } }
      else if (roll < .35) { if (await press(p, "bw-open-ask-" + i)) { seen.add("bw-open-ask"); await press(p, "bw-ask"); } } else if (roll < .42) { if (await press(p, "bw-open-say-" + i)) await tap(p, '.bw-says [data-testid^="bw-say-"]'); } else if (roll < .5) { if (await press(p, "bw-words")) await tap(p, '[data-testid^="bw-word-"]'); }
      else if (roll < .6) { if (await p.getByTestId("bw-take-" + i).count()) { if (await press(p, "bw-take-" + i)) seen.add("bw-take"); } else if (Math.random() < .3 && await press(p, "bw-quit-" + i)) await press(p, "bw-quit-ok"); } else if (roll < .64) await press(p, "bw-vote"); else if (roll < .85) await press(p, "bw-ready"); break;
    }
  }
}
async function play(pages: Page[], tag: string, each?: (round: number) => Promise<void>, limit = 280_000) {
  const from = Date.now(); let was = -1, moved = from;
  while (view(pages[0])?.phase !== "over") {
    const v = view(pages[0])!; if (v.step !== was) { was = v.step; moved = Date.now(); if (v.phase === "target") await shot(pages[0], tag + "-target"); if (["line", "call", "split", "tally"].includes(v.phase)) await snap(pages[0], `${tag}-${v.phase}${v.phase === "call" && v.call ? "-" + v.call.role + "-" + v.call.kind : ""}`); }
    if (v.phase === "talk") await each?.(v.round); for (const p of pages) await step(p); await pages[0].waitForTimeout(60);
    if (Date.now() - from > limit) throw Error(tag + " 超过时间没打完"); if (Date.now() - moved > 65_000) throw Error(`${tag} 65 秒没有动静：${v.phase}`);
  }
  await pages[0].waitForTimeout(100);
}
const bots = async (p: Page, upTo: number) => { for (let n = await p.locator(".bw-people li:not(.add)").count(); n < upTo; n++) { await p.getByTestId("bw-add-bot").click(); await p.locator(`.bw-people li:not(.add):nth-child(${n + 1})`).waitFor(); } }, open = async (p: Page, name: string) => { await p.goto(base + "/?game=bw"); await p.locator(".bw-form input").first().fill(name); await p.getByRole("button", { name: "开一桌" }).click(); await p.locator(`.bw-people b:has-text("${name}")`).waitFor({ timeout: 20_000 }); };
const start = async (host: Page, ...ps: Page[]) => { await host.locator('[data-testid="bw-start"]:not([disabled])').click(); for (const p of [host, ...ps]) { await p.locator(".bw-table").waitFor({ timeout: 15_000 }); for (let i = 0; i < 60 && !view(p); i++) await p.waitForTimeout(50); } }, quit = (...ps: Page[]) => Promise.all(ps.map(p => p.context().close()));
async function normal() {
  const a = await device("手机-房主"), b = await device("手机-玩家", 360, 640); await a.goto(base + "/?game=bw"); await a.locator(".bw-entry").waitFor({ timeout: 20_000 }); await a.waitForTimeout(1500); await snap(a, "01-入口"); await open(a, "房主小张"); assert(await a.getByTestId("bw-start").isDisabled(), "一个人不能开始"); await a.getByTestId("bw-talk-60").click();
  await b.goto(`${base}/?game=bw&room=${await a.getByTestId("bw-code").textContent()}`); await b.locator(".bw-sit input").fill("玩家小李"); await b.locator(".bw-sit .bw-btn").click(); await a.locator('.bw-people b:has-text("玩家小李")').waitFor(); await bots(a, 4); await snap(a, "02-候场-房主"); await snap(b, "03-候场-玩家"); assert.equal(await b.getByTestId("bw-start").count(), 0);
  await a.getByRole("button", { name: "规则", exact: true }).click(); await snap(a, "04-规则"); await a.keyboard.press("Escape"); await a.getByRole("button", { name: "菜单", exact: true }).click(); await snap(a, "05-菜单"); await a.keyboard.press("Escape"); await start(a, b); await snap(a, "06-亮目标"); let again = false;
  await play([a, b], "07-手机", async n => { if (!again && n > 0) { again = true; await b.reload(); await b.locator(".bw-table").waitFor(); assert.equal(await b.locator(".bw-return").count(), 0, "刷新后还在自己座位"); await snap(b, "08-刷新接回"); await a.getByRole("button", { name: "记录", exact: true }).click(); await snap(a, "09-记录"); await a.keyboard.press("Escape"); } });
  for (const p of [a, b]) await p.getByTestId("bw-finale").waitFor(); await a.waitForTimeout(1800); await snap(a, "10-收工"); await a.getByTestId("bw-again").click(); await b.locator(".bw-table").waitFor(); for (let i = 0; i < 60 && latest.get(a)!.match !== 2; i++) await a.waitForTimeout(50); await play([a, b], "11-第二局"); await a.getByTestId("bw-lobby").click(); await b.locator(".bw-lobby").waitFor(); await a.getByTestId("bw-edition-old").click(); await b.locator('[data-testid="bw-edition-old"][aria-pressed="true"]').waitFor(); 
  results.push("普通房：建房、加入、规则、菜单、记录、刷新接回、两局打完、换成旧版"); await quit(a, b);
}
async function party() {
  const a = await device("派对-房主"), b = await device("派对-玩家"), c = await device("派对-第三人"), d = await device("派对-第四人"), all = [a, b, c, d]; await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor({ timeout: 20_000 }); for (const p of all.slice(1)) { await p.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await p.locator(".party-lobby").waitFor(); }
  await a.locator('.party-games button[data-game="bw"]').click(); await a.waitForTimeout(400); await shot(a, "20-派对房-选游戏"); await a.locator(".party-detail .party-start-button").click(); for (const p of all) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 5000 }).catch(() => {}); for (const p of all) await p.locator(".bw-lobby").waitFor({ timeout: 20_000 }); await snap(a, "21-派对房-候场"); await start(a, b, c, d);
  await play(all, "22-派对房", async n => { if (n >= 0) await snap(a, "23-派对房-牌桌"); }); for (const p of all) await p.locator(".party-result").waitFor({ timeout: 30_000 }); await a.waitForTimeout(600); await shot(a, "24-派对房-结算"); results.push("派对房：四人选游戏、整局打完、回派对结算"); await quit(...all);
}
async function solo(tag: string, n: number, w: number, h: number, edition: "new" | "old") {
  const a = await device(tag, w, h); await open(a, "我"); await a.getByTestId("bw-edition-" + edition).click(); await bots(a, n); await a.getByTestId("bw-talk-60").click(); await snap(a, `30-${tag}-候场`); await start(a);
  await play([a], "31-" + tag, async () => snap(a, `32-${tag}-谈判`)); await a.getByTestId("bw-finale").waitFor(); await a.waitForTimeout(1800); await snap(a, `33-${tag}-收工`); results.push(`${tag}：打完，${view(a)!.round + 1} 轮`); await quit(a);
}
const jobs: [string, () => Promise<void>][] = [["normal", normal], ["party", party], ["many", () => solo("九人新版", 9, 1366, 768, "new")], ["many", () => solo("横屏八人旧版", 8, 844, 390, "old")], ["two", () => solo("三人两身份", 3, 768, 1024, "new")]], fails: unknown[] = [];
await Promise.all(jobs.filter(([k]) => !only || only.includes(k)).map(([, f]) => f().catch(e => { fails.push(e); })));
if (fails.length) { let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${out}/卡住-${++i}.png` }).catch(() => {}); }
await browser.close(); await server.stop();
for (const r of results) console.log("✓", r); console.log("用到过：", [...seen].join("、")); for (const l of layout) console.log("版式：", l); for (const e of errors) console.log("报错：", e);
if (fails.length) { console.error(...fails); console.error("服务器最后几行：", readFileSync(server.log, "utf8").slice(-600)); } process.exit(fails.length || errors.size || layout.size ? 1 : 0);
