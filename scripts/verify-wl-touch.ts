// 森森不息手感检查：先 npm run build。直接摆好最挤的局面（10 张手牌、14 棵树），真的用手指点。
// 查玩家 2026-12-25 报的问题：点不到、装不下、没确认就把手牌打出去。
//   ① 手牌一眼看全，每一张都点得到；② 能放的树点哪里都行，提示不挡；③ 连点两下不会把牌打出去，隔开再点才算；
//   ④ 放弃能力要点两下；⑤ 正在看的牌不会被别人的回合关掉；⑥ 每一张牌点开后，说明和按钮都在屏幕里。
// PW_CHROME=<浏览器>；WL_ONLY=挤满 / 连点 / 每一张 只跑一段，WL_SIZE=844x390 只看一种屏幕；WL_OUT=<目录> 时另存截图。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { botMove, safeMove } from "../packages/woodland/src/bot.ts";
import { CARDS } from "../packages/woodland/src/data.ts";
import { apply, setup, viewFor, type State } from "../packages/woodland/src/engine.ts";

const out = process.env.WL_OUT, bad = new Set<string>(); if (out) mkdirSync(out, { recursive: true });
/** 让电脑自己打到 0 号位有这么多树、这么多手牌。固定种子，每次一样。 */
function table(n: number, trees: number, hand: number): State {
  for (let k = 5; k < 400; k++) {
    let seed = k; const rnd = (m: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * m); }, s = setup(n, rnd, 0, { packs: ["alpine", "edge"], rare: "off", caves: false });
    for (let i = 0; i < 900 && s.step !== "over"; i++) {
      const me = s.players[0], mine = s.actor === 0 && s.step === "turn" && me.trees.length >= trees; if (mine && me.hand.length === hand) return s;
      try { apply(s, s.actor, mine && me.hand.length < hand ? { type: "DRAW" } : botMove(viewFor(s, s.actor), rnd), rnd); } catch { apply(s, s.actor, safeMove(viewFor(s, s.actor)), rnd); }
    }
  } throw Error("摆不出这个局面");
}
const dir = mkdtempSync(join(tmpdir(), "wl-touch-")), rooms = join(dir, "wl"); mkdirSync(rooms, { recursive: true });
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; let made = 0;
function room(state: State) {
  const code = "T" + CHARS[Math.floor(made / 576)] + CHARS[Math.floor(made / 24) % 24] + CHARS[made++ % 24], now = Date.now(), players = state.players.map((_, i) => i ? { id: "bot-" + i, token: "bot" + i, name: "电脑·" + ["", "守林人", "采菇人", "观鸟客", "老护林员"][i], bot: true } : { id: "me", token: "mine", name: "小张" });
  writeFileSync(join(rooms, code + ".json"), JSON.stringify({ schema: 1, code, createdAt: now, updatedAt: now, version: 1, hostId: "me", players, state, settings: { pace: "slow", starterId: null, alpine: true, edge: true, rare: "off", caves: false }, match: 1 })); return code;
}
const one = ([w, h]: readonly [number, number]) => !process.env.WL_SIZE || process.env.WL_SIZE === `${w}x${h}`, SIZES = ([[360, 640], [390, 664], [390, 844], [667, 375], [844, 390], [820, 1180], [1366, 768], [1920, 1080]] as const).filter(one);
const crowded = structuredClone(table(2, 14, 10)), light = table(2, 3, 6), five = table(5, 7, 10);
const asking = (): State => { const s = structuredClone(light); s.step = "ask"; s.ask = { k: "raccoon" }; return s; }, waitingState = (): State => { const s = structuredClone(five); s.actor = 1; return s; };
const ids = CARDS.flatMap((c, id) => c && c.kind !== "winter" ? [id] : []), packs = Array.from({ length: Math.ceil(ids.length / 10) }, (_, i) => ids.slice(i * 10, i * 10 + 10));
const LOOKS = ([[360, 640], [390, 844], [667, 375], [844, 390]] as const).filter(one);
const codes = { crowd: SIZES.map(() => room(structuredClone(crowded))), five: room(five), sapling: [room(structuredClone(light)), room(structuredClone(light))], ask: room(asking()), wait: room(waitingState()), looks: LOOKS.map(() => packs.map(hand => { const s = structuredClone(light); s.players[0].hand = hand; return room(s); })) };

const PORT = 5600 + Math.floor(Math.random() * 300), base = `http://127.0.0.1:${PORT}`, env = { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", WL_DATA_DIR: rooms, DBD_DATA_DIR: join(dir, "dbd"), PARTY_DATA_DIR: join(dir, "party") };
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const phone = async (w: number, h: number) => { const p = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: w < 1000, hasTouch: true })).newPage(); p.setDefaultTimeout(8000); p.setDefaultNavigationTimeout(45000); await p.addInitScript(() => { const get = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { return k.startsWith("wl-seat-") ? "mine" : get.call(this, k); }; }); p.on("pageerror", e => bad.add("页面报错：" + e.message)); return p; };
/** 等林子和手牌缩放完再量 */
const settle = (p: Page) => p.evaluate(async () => { for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); await Promise.all((document.querySelector(".wl-forest")?.getAnimations() ?? []).map(a => a.finished.catch(() => 0))); });
const enter = async (p: Page, code: string) => { await p.goto(`${base}/?game=wl&room=${code}`); await p.locator(".wl-hand > button").first().waitFor({ timeout: 45000 }); await p.waitForTimeout(500); await settle(p); };
const shot = async (p: Page, name: string) => { if (out) await p.screenshot({ path: join(out, name + ".png") }); };
/** 每个按钮的正中间点下去，点到的是不是它自己 */
const reach = (p: Page, css: string) => p.evaluate(css => [...document.querySelectorAll<HTMLElement>(css)].flatMap(b => { const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 && b.contains(document.elementFromPoint(x, y)) ? [] : [b.getAttribute("aria-label") ?? b.textContent ?? "?"]; }), css);
const held = (p: Page) => p.locator(".wl-hand > button").count(), twice = async (p: Page, css: string) => { const r = (await p.locator(css).boundingBox())!, x = r.x + r.width / 2, y = r.y + r.height / 2; await p.touchscreen.tap(x, y); await p.waitForTimeout(90); await p.touchscreen.tap(x, y); };

async function crowdedTable() {
  await Promise.all(SIZES.map(async ([w, h], i) => {
    const p = await phone(w, h), tag = `${w}×${h}`; await enter(p, codes.crowd[i]); if (await held(p) !== 10) bad.add(tag + "：应该有 10 张手牌");
    for (const x of await reach(p, ".wl-hand > button")) bad.add(`${tag}：手牌点不到：${x}`); for (const x of await reach(p, ".wl-forest .wl-trunk")) bad.add(`${tag}：树点不到：${x}`); await shot(p, `手牌-${w}x${h}`);
    // 挑一张要付牌、有奖励、能住树根的，再挑一张别的
    for (const slot of ["bottom", "top", "left"]) {
      const card = p.locator(`.wl-hand > button:has([data-slot="${slot}"])`).first(); if (!await card.count()) continue; await card.tap(); await p.waitForTimeout(500);
      const half = p.locator(".wl-options .wl-btn.main:not(:disabled)").nth(slot === "bottom" ? 1 : 0); if (!await half.count()) { await p.locator(".wl-act .wl-btn").first().tap(); await p.waitForTimeout(500); continue; } await half.tap(); await p.waitForTimeout(600);
      for (const x of await reach(p, ".wl-spot")) bad.add(`${tag}：位置点不到：${x}`); for (const x of await reach(p, ".wl-hand > button")) bad.add(`${tag} 付牌时点不到：${x}`); await shot(p, `放牌-${slot}-${w}x${h}`);
      const tree = p.locator(".wl-tree[data-open] .wl-trunk").last(); if (await p.locator(".wl-tree[data-open]").count() > 1) { const r = (await tree.boundingBox())!; await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height * .55); await p.waitForTimeout(150); if (await p.locator('.wl-spot[aria-pressed="true"]').count() !== 1) bad.add(`${tag}：点树的中间没有选上`); }
      await p.locator(".wl-act .wl-btn", { hasText: "不放了" }).tap(); await p.waitForTimeout(500);
    } await p.context().close();
  }));
}
async function sapling() {
  for (const [i, [w, h]] of ([[390, 844], [844, 390]] as const).entries()) {
    const p = await phone(w, h), tag = `${w}×${h}`; await enter(p, codes.sapling[i]); const n = await held(p); await p.locator(".wl-hand > button").first().tap(); await p.waitForTimeout(600);
    await twice(p, '[data-testid="wl-sapling"]'); await p.waitForTimeout(1200); if (await held(p) !== n) bad.add(tag + "：连点两下「当树苗种」，没确认就打出去了");
    if (!await p.locator('[data-testid="wl-confirm"]').count()) { await p.locator(".wl-hand > button").first().tap(); await p.waitForTimeout(600); await p.locator('[data-testid="wl-sapling"]').tap(); await p.waitForTimeout(600); } if (!await p.locator(".wl-tree[data-ghost]").count()) bad.add(tag + "：确认前没有画出要种在哪"); await shot(p, `种树苗-确认前-${w}x${h}`);
    await p.locator('[data-testid="wl-confirm"]').tap(); await p.waitForFunction(k => document.querySelectorAll(".wl-hand > button").length < k, n).catch(() => bad.add(tag + "：点了确认却没种下")); await p.context().close();
  }
}
async function asks() {
  const p = await phone(390, 664); await enter(p, codes.ask); const b = '[data-testid="wl-cave"]', step = () => p.locator(b).count(); await twice(p, b); await p.waitForTimeout(700); if (!await step()) bad.add("浣熊：连点两下就放弃了能力"); else { await shot(p, "放弃能力-再点一次"); await p.locator(b).tap(); await p.locator(b).waitFor({ state: "detached" }).catch(() => bad.add("浣熊：再点一次应该放弃")); } await p.context().close();
}
async function keepLook() {
  const p = await phone(390, 664); await enter(p, codes.wait); await p.locator(".wl-hand > button").nth(1).tap(); await p.locator(".wl-look").waitFor(); const at = () => p.locator('.wl-seat[data-now]').getAttribute("data-seat"), from = await at(); await p.waitForFunction(s => document.querySelector(".wl-seat[data-now]")?.getAttribute("data-seat") !== s, from, { timeout: 25000 }); await p.waitForTimeout(500); if (!await p.locator(".wl-look").count()) bad.add("别人的回合一过，正在看的牌被关掉了"); await p.context().close();
}
async function everyCard() {
  const LANES = LOOKS.length > 1 ? 2 : 6; let seen = 0; await Promise.all(LOOKS.flatMap(([w, h], i) => Array.from({ length: LANES }, (_, x) => x).map(async lane => {
    const p = await phone(w, h); for (let k = lane; k < packs.length; k += LANES) { await enter(p, codes.looks[i][k]); for (const c of packs[k]) {
      await p.locator(`[data-hand="${c}"]`).evaluate(b => (b as HTMLElement).click()); await p.locator(".wl-look").waitFor().catch(() => bad.add(`牌 ${c} 点不开`)); await p.waitForTimeout(280); seen++;
      const worst = await p.evaluate(() => { const l = document.querySelector<HTMLElement>(".wl-look")!, d = document.querySelector(".wl-dock")!.getBoundingClientRect(), s = document.querySelector(".wl-stage")!.clientHeight, out: string[] = []; if (l.scrollHeight > l.clientHeight + 1) out.push(`说明放不下 ${l.scrollHeight}>${l.clientHeight}`); if (d.bottom > innerHeight + 1) out.push("操作台出屏"); if (s < 60) out.push(`森林只剩 ${s}px`); return out; }), name = CARDS[c].faces.map(f => f.sp).join("/");
      for (const x of worst) bad.add(`${w}×${h} 看 ${name}：${x}`); for (const x of await reach(p, ".wl-look .wl-btn, .wl-act .wl-btn")) bad.add(`${w}×${h} 看 ${name}：按钮点不到：${x}`);
      await p.waitForTimeout(200); await p.locator(".wl-act .wl-btn").first().evaluate(b => (b as HTMLElement).click()); await p.locator(".wl-look").waitFor({ state: "detached" }); await p.waitForTimeout(260);
    } } await p.context().close();
  }))); console.log(`看过 ${seen} 张次`);
}
for (const [name, run] of [["挤满的牌桌", crowdedTable], ["连点、放弃、看牌", () => Promise.all([sapling(), asks(), keepLook()])], ["每一张牌", everyCard]] as const) { if (process.env.WL_ONLY && !name.includes(process.env.WL_ONLY)) continue; const t = Date.now(); try { await run(); } catch (e) { bad.add(name + "：" + String(e).slice(0, 300)); } console.log(name, Math.round((Date.now() - t) / 1000) + " 秒"); }
await browser.close(); server.kill("SIGKILL"); rmSync(dir, { recursive: true, force: true });
for (const b of bad) console.log("✗", b); console.log(bad.size ? `${bad.size} 条问题` : "✓ 全部通过"); process.exit(bad.size ? 1 : 0);
