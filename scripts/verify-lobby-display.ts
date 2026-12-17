// 大厅与派对房「游戏卡片」显示检查（2026-12-10，Claude）
// 上线新游戏 / 改大厅、派对房样式前必须跑：npm run verify:lobby
// 用手机竖屏（390×844）打开首页和派对房，逐张检查游戏卡片，发现问题就列出来并以失败退出。
// 检查项：
//  1. 每款游戏都有大厅封面图 public/assets/hall/<id>-card.webp 和 <id>-wide.webp（没有会退回内置封面，容易撑坏排版）
//  2. 封面图是 4:3（card）
//  3. 同一列表里所有卡片宽度一致、封面尺寸一致（防止某张卡被撑大或套框变小）
//  4. 卡片文字（游戏名、人数状态）没有被截断成「…」
//  5. 不出现「4–4 人」这种上下限相同的写法
//  6. 页面没有横向溢出
//  7. 所有封面图滚动后都能加载出来，控制台没有报错
// 截图保存在 docs/lobby-check/ 方便人眼复查。
import { chromium, type Page } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const out = "docs/lobby-check";
mkdirSync(out, { recursive: true });
const problems: string[] = [];
const bad = (s: string) => problems.push(s);

// ---------- 1、2：封面文件 ----------
const hallSrc = readFileSync("apps/web/src/GameHall.tsx", "utf8");
const ids = [...hallSrc.matchAll(/\{\s*id:\s*"([a-z0-9-]+)"/g)].map(m => m[1]);
if (process.env.EK_LOCAL_PREVIEW === "1" && process.env.NODE_ENV !== "production") ids.push("ek");
const hallDir = "apps/web/public/assets/hall";
function webpSize(file: string): [number, number] | null {
  const b = readFileSync(file);
  const fmt = b.toString("ascii", 12, 16);
  if (fmt === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (fmt === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (fmt === "VP8L") { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  return null;
}
for (const id of ids) {
  for (const kind of ["card", "wide"]) {
    const f = join(hallDir, `${id}-${kind}.webp`);
    if (!existsSync(f)) { bad(`缺少大厅封面：${f}`); continue; }
    const s = webpSize(f);
    if (kind === "card" && s && Math.abs(s[0] / s[1] - 4 / 3) > 0.02) bad(`封面比例不是 4:3：${f}（${s[0]}×${s[1]}）`);
  }
}

// ---------- 启动本地服务器 ----------
const finder = createServer();
await new Promise<void>(r => finder.listen(0, "127.0.0.1", r));
const port = (finder.address() as any).port;
await new Promise<void>(r => finder.close(() => r()));
const base = `http://127.0.0.1:${port}`;
const root = mkdtempSync(join(tmpdir(), "lobby-check-"));
const env: Record<string, string> = { ...(process.env as any), PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1" };
for (const k of ["SK", "DU", "SS", "DBD", "RK", "DM", "MA", "CN", "RR", "XB", "DP", "KB", "ND", "TA", "BF"]) env[k + "_DATA_DIR"] = join(root, k.toLowerCase());
const child = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", "pipe", "pipe"] });
const delay = (ms: number) => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 60; i++) { try { if ((await fetch(base + "/")).ok) break; } catch {} await delay(500); }

async function scrollAll(page: Page) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h + 900; y += 500) { await page.evaluate(v => window.scrollTo(0, v), y); await delay(200); }
  await delay(1500);
}

async function checkCards(page: Page, where: string, cardSel: string, coverSel: string) {
  const info = await page.evaluate(([cardSel, coverSel]) => {
    const cards = [...document.querySelectorAll(cardSel)] as HTMLElement[];
    return cards.map(c => {
      const r = c.getBoundingClientRect();
      const cover = c.querySelector(coverSel) as HTMLElement | null;
      const cr = cover?.getBoundingClientRect();
      const texts = [...c.querySelectorAll("strong,small,b,h3,p")].filter(e => {
        const el = e as HTMLElement; return el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow === "ellipsis";
      }).map(e => (e as HTMLElement).innerText);
      const img = c.querySelector("img") as HTMLImageElement | null;
      return { name: c.dataset.game || c.innerText.split("\n")[0], w: Math.round(r.width), cw: Math.round(cr?.width ?? 0), ch: Math.round(cr?.height ?? 0),
        cut: texts, text: c.innerText, imgBroken: !!img && img.complete && img.naturalWidth === 0 };
    });
  }, [cardSel, coverSel]);
  if (!info.length) { bad(`${where}：一张游戏卡片都没找到（选择器 ${cardSel}）`); return; }
  const mode = (arr: number[]) => arr.sort((a, b) => arr.filter(v => v === a).length - arr.filter(v => v === b).length).pop()!;
  const W = mode(info.map(i => i.w)), CW = mode(info.map(i => i.cw)), CH = mode(info.map(i => i.ch));
  for (const i of info) {
    if (Math.abs(i.w - W) > 2) bad(`${where}「${i.name}」卡片宽 ${i.w}，其他卡是 ${W}`);
    if (Math.abs(i.cw - CW) > 2 || Math.abs(i.ch - CH) > 2) bad(`${where}「${i.name}」封面 ${i.cw}×${i.ch}，其他卡是 ${CW}×${CH}`);
    for (const t of i.cut) bad(`${where}「${i.name}」文字被截断：${t}`);
    const m = i.text.match(/(\d+)[–-](\d+)\s*人/);
    if (m && m[1] === m[2]) bad(`${where}「${i.name}」写成了「${m[0]}」，应写「${m[1]} 人」`);
    if (i.imgBroken) bad(`${where}「${i.name}」封面图加载失败`);
  }
}

async function checkOverflow(page: Page, where: string) {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (o > 1) bad(`${where}：页面横向溢出 ${o}px（手机上会左右晃）`);
}

const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { try { localStorage.setItem("party-name", "检查员"); } catch {} });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });

  // 首页
  await page.goto(base + "/"); await delay(2500); await scrollAll(page);
  await checkOverflow(page, "首页");
  await checkCards(page, "首页", ".cart", ".cart-art");
  await page.screenshot({ path: `${out}/home.png`, fullPage: true });

  // 派对房
  await page.goto(base + "/?party=new"); await delay(4000); await scrollAll(page);
  await checkOverflow(page, "派对房");
  await checkCards(page, "派对房", ".party-games button", ".party-cover");
  await page.screenshot({ path: `${out}/party.png`, fullPage: true });

  // 派对房详情面板：随便点一款没有官方封面的/新游戏，确认面板封面正常
  await page.evaluate(() => window.scrollTo(0, 0));
  const first = page.locator(".party-games button").first();
  await first.click(); await delay(800);
  const sheet = await page.evaluate(() => { const c = document.querySelector(".party-detail .party-cover")?.getBoundingClientRect(); return c ? [c.width, c.height] : null; });
  if (!sheet) bad("派对房：点游戏后详情面板没出现");
  else if (Math.abs(sheet[0] / sheet[1] - 16 / 9) > 0.05) bad(`派对房详情面板封面比例异常：${Math.round(sheet[0])}×${Math.round(sheet[1])}`);
  await page.screenshot({ path: `${out}/party-detail.png` });

  for (const e of errors.filter(e => !/404/.test(e) || !problems.some(p => p.startsWith("缺少大厅封面"))).slice(0, 10)) bad(`控制台报错：${e}`);
} finally {
  await browser.close();
  child.kill();
}

if (problems.length) {
  console.log(`\n发现 ${problems.length} 个显示问题：`);
  for (const p of problems) console.log("  ✗ " + p);
  console.log(`\n截图在 ${out}/，修完再跑一遍。`);
  process.exit(1);
}
console.log(`大厅与派对房显示检查通过（${ids.length} 款游戏）。截图在 ${out}/`);
