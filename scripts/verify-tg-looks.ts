// 纸牌帮画面检查：先 npm run build。直接把房间存档摆到各种局面，逐个屏幕量：有没有横向溢出、按钮点不点得到、字有没有被切。
// PW_CHROME=<浏览器>；TG_ONLY=名字,名字 只看几种局面；TG_SIZE=390x844 只看一种屏幕；TG_OUT=<目录> 时存截图；TG_WAIT=毫秒 多等一会儿再拍。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { measure } from "./tg-measure.ts";
import { chromium, type Page } from "playwright";
import { LOOKS, room } from "./tg-fixtures.ts";
const out = process.env.TG_OUT, bad = new Set<string>(); if (out) mkdirSync(out, { recursive: true });
const names = Object.keys(LOOKS).filter(k => !process.env.TG_ONLY || process.env.TG_ONLY.split(",").includes(k)), SIZES = ([[390, 844], [360, 640], [844, 390], [1440, 900]] as const).filter(([w, h]) => !process.env.TG_SIZE || process.env.TG_SIZE.split(",").includes(`${w}x${h}`));
const dir = mkdtempSync(join(tmpdir(), "tg-looks-")), rooms = join(dir, "tg"); mkdirSync(rooms, { recursive: true });
const jobs = names.flatMap(k => { const s = LOOKS[k](); return SIZES.map(([w, h]) => ({ k, w, h, code: room(rooms, structuredClone(s)) })); });
const PORT = 7100 + Math.floor(Math.random() * 800), base = `http://127.0.0.1:${PORT}`, server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", TG_DATA_DIR: rooms, DBD_DATA_DIR: join(dir, "dbd"), TG_PACE: "9999" }, stdio: "ignore" }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
// TG_POKE=次数：摆好局面以后把能点的按钮都点一遍，少点过的先点。报错、点不动、弹窗关不掉、页面没反应都算问题
const poke = Number(process.env.TG_POKE ?? 0), touched = new Set<string>();
async function pokeAll(p: Page, tag: string) {
  const n = new Map<string, number>(), trail: string[] = [];
  for (let i = 0; i < poke; i++) {
    const L = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".tg-app button:not(:disabled), .tg-app summary")].map((e, i) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y); return { i, ok: !/^(暂离|解散房间|离开.*|退出.*)$/.test((e.textContent ?? "").trim()) && r.width > 0 && !!hit && (e.contains(hit) || hit.closest("button") === e), x, y, k: e.dataset.testid ?? e.getAttribute("aria-label") ?? e.textContent ?? "" }; }).filter(b => b.ok));
    if (!L.length) { await p.waitForTimeout(400); continue; }
    const low = Math.min(...L.map(b => n.get(b.k) ?? 0)), pool = L.filter(b => (n.get(b.k) ?? 0) === low), b = pool[Math.floor(Math.random() * pool.length)];
    n.set(b.k, low + 1); touched.add(b.k.replace(/\d+/g, "#").slice(0, 24)); trail.push(b.k.slice(0, 16)); await p.mouse.click(b.x, b.y); if (i % 5 === 0) await p.mouse.click(b.x, b.y); await p.waitForTimeout(90);
    if (!await p.locator(".tg-app").count()) { bad.add(`${tag}：点了「${trail.slice(-3).join("」「")}」以后游戏画面没了`); return; }
  }
  for (let i = 0; i < 3; i++) { await p.keyboard.press("Escape"); await p.waitForTimeout(120); }
  await p.locator(".tg-intro, .tg-finale").waitFor({ state: "detached", timeout: 9000 }).catch(() => bad.add(`${tag}：演出一直不收`));
  const rules = p.locator(".tg-tools").getByText("规则", { exact: true }); await rules.click({ timeout: 4000 }).then(() => p.locator(".tg-sheet").waitFor({ timeout: 3000 })).catch(() => bad.add(`${tag}：点了一轮以后页面没反应，最后点的是「${trail.slice(-4).join("」「")}」`));
}
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
let at = 0; const work = async () => {
  while (at < jobs.length) {
    const { k, w, h, code } = jobs[at++], tag = `${k} ${w}×${h}`, ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w > 1000 ? 1 : 2, isMobile: w < 1000, hasTouch: true }), p = await ctx.newPage(); p.setDefaultTimeout(20000);
    p.on("pageerror", e => bad.add(`${tag}：报错 ${e.message.slice(0, 120)}`)); p.on("console", m => { if (m.type() === "error" && !/favicon|404/.test(m.text())) bad.add(`${tag}：${m.text().slice(0, 140)}`); });
    try { await ctx.addInitScript("globalThis.__name = f => f"); await ctx.addInitScript(([c, t]) => localStorage.setItem("tg-seat-" + c, t), [code, "seat-token-" + code + "0"] as const); await p.goto(`${base}/?game=tg&room=${code}`); await p.locator(".tg-table").waitFor(); await p.waitForTimeout(Number(process.env.TG_WAIT ?? (k === "开场挑战" ? 900 : 1100))); if (k !== "开场挑战" && await p.locator(".tg-intro").count()) await p.locator(".tg-intro").click({ timeout: 800 }).catch(() => {}); /* 开场自己收起也行 */ await p.waitForTimeout(250); for (const x of k === "开场挑战" ? [] : await measure(p)) bad.add(`${tag}：${x}`); if (out) await p.screenshot({ path: join(out, `${k}-${w}x${h}.png`) }); if (poke) await pokeAll(p, tag); } catch (e) { bad.add(`${tag}：${String(e).split("\n")[0]}`); if (out) await p.screenshot({ path: join(out, `${k}-${w}x${h}.png`) }).catch(() => {}); } await ctx.close();
  }
};
await Promise.all([work(), work(), work()]); await browser.close(); server.kill("SIGKILL"); rmSync(dir, { recursive: true, force: true });
if (poke) console.log(`点到 ${touched.size} 种按钮：${[...touched].join(" / ")}`);
console.log(bad.size ? [...bad].join("\n") : "", `\n${jobs.length} 张画面，${bad.size} 处问题`); process.exit(bad.size ? 1 : 0);
