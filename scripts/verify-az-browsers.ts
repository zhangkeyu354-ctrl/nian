// 花砖物语：两台手机真点屏幕，五款各打完一整局。先 npm run build，再 npm run verify:az-browsers [版本或场景,…]
// 每一下都点在屏幕坐标上：按钮被别的东西盖住、点不到、报错、横向溢出，都算失败。
import { chromium, type Page } from "playwright";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AZ_EDITIONS, type AzEdition } from "../packages/shared/src/az/index.ts";

const CASES: Record<string, { ed: AzEdition; config?: object; people?: number; bots?: number }> = {
  base: { ed: "base" }, pavilion: { ed: "pavilion" }, duel: { ed: "duel" }, sintra: { ed: "sintra" }, garden: { ed: "garden" },
  crystal: { ed: "base", config: { wall: "crystal", factory: "choc" }, bots: 1 }, double: { ed: "base", config: { wall: "gray", double: true } }, joker: { ed: "base", config: { joker: true } }, rainbow: { ed: "base", config: { wall: "gray", factory: "rainbow" }, bots: 2 },
  glaze: { ed: "pavilion", config: { board: "glazeP", goals: true }, bots: 1 }, random4: { ed: "duel", config: { tablets: "random4" } }, sideB: { ed: "sintra", config: { side: "B" }, bots: 1 }, cards: { ed: "garden", config: { wheel: "alt", cards: true }, bots: 1 },
};
const only = process.argv[2]?.split(",") ?? AZ_EDITIONS.map(e => e.id), limit = Number(process.env.AZ_LIMIT_MS ?? 300000), port = Number(process.env.AZ_PORT ?? 3461), base = `http://127.0.0.1:${port}`, out = process.env.AZ_SHOTS ?? "output/az-browsers";
mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(port), AZ_TEST_PACE: "0.05", DBD_DATA_DIR: join(mkdtempSync(join(tmpdir(), "az-")), "rooms") }, stdio: ["ignore", "ignore", "inherit"] });
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => { server.kill(); process.exit(1); });
server.on("exit", (c, s) => console.log("服务器退出", c, s));
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? (process.platform === "win32" ? undefined : "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome") });
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await wait(250); }

/** 找出现在能点的东西，带屏幕坐标；点不到（被盖住）的单独报出来 */
const targets = (p: Page) => p.evaluate(() => {
  const list: { x: number; y: number; w: number; label: string }[] = [], covered: string[] = [], main = document.querySelector(".az-main");
  if (document.querySelector(".az-result")) return { list, covered, over: true, sig: "over", wide: 0 };
  for (const el of main?.querySelectorAll<HTMLElement>("button:not(:disabled),.az-pc.open") ?? []) {
    if (el.matches(".az-info,.az-badge,.az-row.no")) continue;
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y), label = el.getAttribute("aria-label") ?? el.textContent ?? "";
    if (r.width < 4 || Number(getComputedStyle(el).opacity) < .05) continue;
    if (!hit || !(el === hit || el.contains(hit))) { covered.push(label + " ← " + (hit ? [hit, hit.parentElement!, hit.parentElement!.parentElement!].map(h => String(h.className) + "[" + (h.getAttribute("style") ?? "").slice(0, 60) + "]").join(" < ") : "屏幕外")); continue; }
    const go = el.matches(".az-btn.main"), cancel = /^(不|换一行|工匠回|转一下)/.test(label), stop = /停手/.test(label) && !!document.querySelector(".az-gar");
    list.push({ x, y, w: go ? 14 : stop ? 2.5 : cancel ? .25 : el.matches(".hot,.can,.open") ? 5 : 1, label });
  }
  return { list, covered, over: false, sig: (main?.textContent ?? "") + list.length, wide: document.documentElement.scrollWidth - innerWidth };
});

async function game(name: string) {
  const c = CASES[name], people = c.people ?? 2, bad: string[] = [], sizes = [[390, 844], [375, 667]];
  const pages = await Promise.all(sizes.slice(0, people).map(async ([width, height]) => {
    const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true }), p = await ctx.newPage(); p.setDefaultTimeout(15000);
    await p.addInitScript(() => { (window as any).flights = 0; addEventListener("DOMContentLoaded", () => new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => { if ((n as HTMLElement).classList?.contains("az-fly")) (window as any).flights++; }))).observe(document.body, { childList: true })); });
    p.on("pageerror", e => bad.push("报错 " + e.message)); p.on("console", m => { if (m.type() === "error" || /React|flushSync/.test(m.text())) bad.push("控制台 " + m.text().slice(0, 200)); }); return p;
  }));
  const [host, guest] = pages;
  const nick = (p: Page, n: string) => p.getByTestId("az-name").fill(n);
  await host.goto(base + "/?game=az"); await nick(host, "房主甲"); await host.getByTestId("az-create").tap(); await host.locator(".az-seat").first().waitFor();
  const code = new URL(host.url()).searchParams.get("room")!;
  if (guest) { await guest.goto(`${base}/?game=az&room=${code}`); await nick(guest, "客人乙"); await guest.getByRole("button", { name: "加入房间" }).tap().catch(() => bad.push("客人加入不了")); }
  if (c.bots) for (let i = 0; i < c.bots; i++) { await host.locator(".az-count [aria-pressed]").nth(people + i - 1).tap(); await host.getByRole("button", { name: /加.*人机|人机.*加/ }).first().tap(); await wait(400); }
  await pick(host, c); await wait(300);
  for (const p of pages) if (await p.getByRole("button", { name: "准备", exact: true }).count()) await p.getByRole("button", { name: "准备", exact: true }).tap();
  await host.getByRole("button", { name: "开始游戏" }).tap().catch(async () => { throw Error("开不了局：" + (await host.locator(".az-lobby").innerText()).slice(0, 200)); }); await Promise.all(pages.map(p => p.locator(".az-main").waitFor()));
  await Promise.all(pages.map(async p => { for (let i = 0; i < 3; i++) await p.locator(".az-guide .az-btn").first().tap({ timeout: 6000 }).catch(() => {}); }));
  const t0 = Date.now(); let taps = 0; const seen = new Map<string, number>();
  await Promise.all(pages.map(async (p, i) => {
    let same = 0, last = "";
    while (Date.now() - t0 < limit) {
      const s = await targets(p); if (s.over) return;
      const guide = p.locator(".az-guide .az-btn").last(); if (await guide.count()) { await guide.tap({ timeout: 6000 }).catch(() => {}); continue; }
      if (s.wide > 0) bad.push("横向溢出 " + s.wide);
      if (!s.list.length) { await wait(120); same = 0; continue; }
      for (const x of s.covered) seen.set(x, (seen.get(x) ?? 0) + 1);
      let r = Math.random() * s.list.reduce((a, b) => a + b.w, 0); const t = s.list.find(x => (r -= x.w) < 0) ?? s.list[0];
      await p.touchscreen.tap(t.x, t.y); taps++; await wait(60);
      same = s.sig === last ? same + 1 : 0; last = s.sig;
      if (same > 60) { bad.push(`第 ${i + 1} 台点了 60 下没反应，最后点「${t.label}」`); await p.screenshot({ path: `${out}/${name}-stuck.png` }); return; }
    }
    bad.push("超时没打完"); await p.screenshot({ path: `${out}/${name}-late.png` });
  }));
  for (const [x, n] of seen) if (n > (Number(process.env.AZ_COVER) || 12)) bad.push(`点不到 ×${n}：${x}`);
  const flights = await Promise.all(pages.map(p => p.evaluate(() => (window as any).flights as number)));
  if (flights.some(n => n < 25)) bad.push(`砖没飞起来：只飞了 ${flights.join("、")} 次`);
  if (!bad.length) for (const [i, p] of pages.entries()) { await p.locator(".az-rank").waitFor(); await wait(300); await p.screenshot({ path: `${out}/${name}-${i}-count.png` }); await p.getByRole("button", { name: "直接看总分" }).tap({ timeout: 2000 }).catch(() => {}); await wait(900); await p.screenshot({ path: `${out}/${name}-${i}-end.png` }); }
  console.log(`${bad.length ? "✗" : "✓"} ${name}：${taps} 下，飞砖 ${flights.join("／")}，${Math.round((Date.now() - t0) / 1000)} 秒`); for (const x of new Set(bad)) console.log("   " + x);
  for (const p of pages) await p.context().close(); return !bad.length;
}
/** 在房间页点出这个场景的设置 */
async function pick(p: Page, c: (typeof CASES)[string]) {
  const tap = async (n: string) => { await p.locator(".az-picker button", { has: p.locator("b", { hasText: new RegExp(`^${n}$`) }) }).tap(); await wait(250); };
  await tap(AZ_EDITIONS.find(e => e.id === c.ed)!.name);
  const NAMES: Record<string, string> = { crystal: "水晶镶嵌一", gray: "自由墙面", choc: "特殊工厂", rainbow: "彩虹工厂", glazeP: "琉璃亭 紫板", random4: "随机四块", B: "B 面", alt: "变体面" };
  const FLAGS: Record<string, string> = { double: "翻倍色标", joker: "百搭砖", goals: "目标奖励", cards: "奖励牌" };
  for (const [k, v] of Object.entries(c.config ?? {})) await tap(v === true ? FLAGS[k] : NAMES[v as string]);
}
const res = await Promise.all(only.map(n => game(n).catch(e => { console.log(`✗ ${n}：${String(e).slice(0, 400)}`); return false; })));
await browser.close(); server.kill(); process.exit(res.every(Boolean) ? 0 : 1);
