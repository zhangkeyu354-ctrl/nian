// 文字麻将 8 人版 + 算分 + 局间换牌库 浏览器验收：先 npm run build 再运行。
// 两部 390×844 手机（房主、玩家），人多的局用人机补位：
//   一、双人局一句话自摸算分（+4/−4），结算后房主「改牌库」，再来一局生效；
//   二、5 人局（2 真人＋3 人机）能胡 2 个：第一个胡的离场，其余人接着打，胡满结束，结算列出两人和得分；
//   三、8 人局（2 真人＋6 人机）对局竖屏布局。
// 每一步检查遮挡、溢出、横向溢出、控制台报错；WM_SHOTS=1 截图到 docs/word-mahjong/screens/8p/。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const SIZE = { width: 390, height: 844 };
const PORT = 3374;
const base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), "wm-8p-"));
const shots = process.env.WM_SHOTS === "1";
const shotDir = "docs/word-mahjong/screens/8p";
if (shots) mkdirSync(shotDir, { recursive: true });

const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(PORT), DBD_DATA_DIR: join(data, "dbd"), WM_DATA_DIR: join(data, "wm") },
  stdio: "ignore",
});
for (let i = 0; i < 80; i++) {
  try { if ((await fetch(base + "/api/health")).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 250));
}
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [];
const layout = new Set<string>();
const results: string[] = [];
const shot = async (p: Page, name: string) => {
  if (!shots) return;
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${shotDir}/${name}.png` });
};
const snap = (p: Page) => p.evaluate(() => JSON.parse((window as any).render_game_to_text?.() ?? "null"));

async function phone() {
  const ctx = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  p.on("response", (r) => { if (r.status() >= 400 && !/pwa-lantern/.test(r.url())) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  return p;
}

/** 屏幕内的按钮/牌：不出界、不被挡、文字不溢出；整页不横向溢出 */
const LAYOUT_JS = `(() => {
  const out = [];
  const vw = innerWidth, vh = innerHeight;
  const modal = document.querySelector(".wm-modal");
  const name = (el) => (el.getAttribute("data-testid") || el.className.toString().split(" ")[0]) + "「" + (el.textContent ?? "").trim().slice(0, 10) + "」";
  for (const el of Array.from(document.querySelectorAll(".wm-btn, .wm-hand .wm-tile, .wm-slot, .wm-status"))) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (modal && !modal.contains(el)) continue;
    if (r.bottom < 0 || r.top > vh) continue; // 页面下方、要滚动才看到的不算
    if (r.left < -1 || r.right > vw + 1) { out.push("出界 " + name(el)); continue; }
    if (r.top < -1 || r.bottom > vh + 1) continue;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const atBottom = scrollY + vh >= document.documentElement.scrollHeight - 2;
    if (hit && hit.closest(".wm-dock") && !el.closest(".wm-dock") && !atBottom) continue; // 滚动中被底栏盖住是正常的，滚到底还被盖才算
    if (hit && !el.contains(hit) && !hit.contains(el) && !hit.closest(".feel-toast-wrap")) out.push("被挡 " + name(el) + " ← " + name(hit));
  }
  for (const el of Array.from(document.querySelectorAll(".wm-btn"))) {
    if (el.offsetWidth && (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 4)) out.push("文字溢出 " + name(el));
  }
  if (document.documentElement.scrollWidth > vw + 1) out.push("横向溢出 " + document.documentElement.scrollWidth + "/" + vw);
  return out;
})()`;
const checkLayout = async (p: Page, where: string) => {
  await p.waitForTimeout(300);
  for (const x of (await p.evaluate(LAYOUT_JS)) as string[]) layout.add(`${where}：${x}`);
};
/** 大厅可以滚动：每屏都检查一遍 */
const checkLobby = async (p: Page, where: string) => {
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h + 500; y += 500) { await p.evaluate((yy) => scrollTo(0, yy), Math.min(y, h)); await checkLayout(p, `${where}（滚到 ${Math.min(y, h)}）`); }
  await p.evaluate(() => scrollTo(0, 0));
};

async function until<T>(fn: () => Promise<T | null | undefined | false>, what: string, ms = 20000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error("等待超时：" + what);
    await new Promise((r) => setTimeout(r, 150));
  }
}

const handText = (p: Page) => p.locator(".wm-hand .wm-tile").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? e.getAttribute("title") ?? e.textContent).join(""));

/** 用手指拖：从第 from 张拖到第 to 张的位置 */
async function dragTile(p: Page, from: number, to: number) {
  const tiles = p.locator(".wm-hand .wm-drag");
  const a = (await tiles.nth(from).boundingBox())!;
  const b = (await tiles.nth(to).boundingBox())!;
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await p.mouse.down();
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    await p.mouse.move(a.x + a.width / 2 + ((b.x - a.x) * i) / steps, a.y + a.height / 2 + ((b.y - a.y) * i) / steps);
    await p.waitForTimeout(25);
  }
  await p.waitForTimeout(120);
  await p.mouse.up();
  await p.waitForTimeout(300);
}





/** 进一个新房间：a 建房当房主，b 加入；host 加 bots 个人机，关特殊牌（摆牌时不用填白板） */
async function room(bots: number): Promise<[Page, Page]> {
  // 每个房间用新手机：同一部手机回首页会被「回到上次的房间」带回旧房间
  const [a, b] = [await phone(), await phone()];
  await a.goto(base + "/?game=wm");
  await a.getByTestId("wm-name").waitFor({ timeout: 20000 });
  const url = a.url();
  await a.getByTestId("wm-name").fill("房主");
  await a.getByTestId("wm-claim").click();
  await a.getByTestId("wm-lobby").waitFor();
  await b.goto(url);
  await b.getByTestId("wm-name").fill("小张");
  await b.getByTestId("wm-claim").click();
  await b.getByTestId("wm-lobby").waitFor();
  for (let i = 0; i < bots; i++) await a.getByTestId("wm-add-bot").click(), await a.waitForTimeout(150);
  await until(async () => (await snap(a))?.players?.length === 2 + bots, "人齐");
  await a.getByTestId("wm-set-specials-off").click();
  await until(async () => (await snap(b)).rules.specials === false, "关特殊牌");
  return [a, b];
}

/** 不是自己出牌时自动表态（下家摸牌，其他人过），直到 cond 成立 */
async function drive(pages: Page[], cond: () => Promise<boolean>, what: string, ms = 120000) {
  const end = Date.now() + ms;
  while (!(await cond())) {
    if (Date.now() > end) throw new Error("等待超时：" + what);
    for (const p of pages) {
      for (const id of ["wm-draw", "wm-pass"]) {
        const btn = p.getByTestId(id);
        if (await btn.isVisible().catch(() => false)) await btn.click().catch(() => {});
      }
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}
const myTurn = async (p: Page) => { const v = (await snap(p))?.view; return !!v && v.phase === "TURN" && v.turn === v.me; };

/** 轮到自己时打一张 */
async function discardOne(p: Page) {
  await p.locator(".wm-hand .wm-tile").first().click();
  await p.getByTestId("wm-discard").click();
}

/** 轮到自己时自摸喊胡（一句话，原样交） */
async function selfHu(p: Page) {
  await p.getByTestId("wm-hu").click();
  await p.getByTestId("wm-arrange").waitFor();
  await p.getByTestId("wm-declare").click();
}

try {
  let [a, b] = await room(0);

  // ---------- 一、双人局：一句话自摸算分、结算后房主改牌库、再来一局生效 ----------
  await a.getByTestId("wm-start").click();
  for (const p of [a, b]) await p.getByTestId("wm-game").waitFor();
  const v0 = (await snap(a)).view;
  const [hu, other] = v0.turn === v0.me ? [a, b] : [b, a];
  await selfHu(hu);
  await other.getByTestId("wm-vote").waitFor({ timeout: 20000 });
  await other.waitForTimeout(1500);
  await other.getByTestId("wm-vote-yes").click();
  for (const p of [a, b]) await p.getByTestId("wm-final").waitFor({ timeout: 20000 });
  await a.waitForTimeout(2800);
  const s1 = await snap(a);
  const huName = hu === a ? "房主" : "小张";
  assert.deepEqual(s1.players.map((p: any) => [p.name, p.score]).sort(), [["小张", huName === "小张" ? 4 : -4], ["房主", huName === "房主" ? 4 : -4]].sort(), "双人一句话自摸：对方赔 4 分");
  assert.match(await a.getByTestId("wm-scores").innerText(), /本局 \+4/);
  assert.match(await a.locator(".wm-final-hero .wm-hint").innerText(), /一句话 · 自摸，在场每人赔 4 · \+4 分/);
  await shot(a, "01-双人-房主-结算"); await shot(b, "02-双人-玩家-结算");
  await checkLayout(a, "双人房主结算"); await checkLayout(b, "双人玩家结算");
  assert.equal(await b.getByTestId("wm-setup").count(), 0, "玩家不该有改牌库按钮");
  results.push("双人局：一句话自摸 +4 / −4，结算页显示本局得分和房间总分");

  await a.getByTestId("wm-setup").click();
  await a.getByTestId("wm-set-pack-animal").click();
  await until(async () => (await snap(a)).rules.packs.join() === "animal", "选上动物");
  await a.getByTestId("wm-set-pack-food").click();
  await until(async () => (await snap(b)).rules.packs.join() === "animal,food", "玩家看到新牌库");
  await shot(a, "03-双人-房主-改牌库");
  await checkLayout(a, "改牌库弹窗");
  await a.getByTestId("wm-setup-done").click();
  await a.getByTestId("wm-again").click();
  for (const p of [a, b]) await p.getByTestId("wm-game").waitFor();
  assert.deepEqual((await snap(b)).view.rules.packs, ["animal", "food"], "下一局用了新牌库");
  results.push("结算后房主点「改牌库」换主题字库，玩家实时看到，再来一局生效");

  // ---------- 二、5 人局（2 真人＋3 人机）：能胡 2 个，第一个胡的离场，其余人接着打 ----------
  [a, b] = await room(3);
  await a.getByTestId("wm-start").click();
  for (const p of [a, b]) await p.getByTestId("wm-game").waitFor();
  assert.equal((await snap(a)).view.wall, 170 - 5 * 13 - 1, "5 人局 170 张");
  await drive([a, b], () => myTurn(a), "轮到房主");
  await selfHu(a);
  await b.getByTestId("wm-vote").waitFor({ timeout: 20000 });
  await b.waitForTimeout(1500);
  await b.getByTestId("wm-vote-yes").click();
  await until(async () => (await snap(a)).view.hus?.length === 1 && (await snap(a)).view.phase !== "FINISHED", "第一个胡了还接着打");
  await a.getByTestId("wm-hus").waitFor();
  await a.waitForTimeout(1800);
  assert.match(await a.getByTestId("wm-status").innerText(), /你胡了 \+16 分/);
  await shot(a, "04-5人-房主-已胡看大家打"); await shot(b, "05-5人-玩家-有人胡了接着打");
  await checkLayout(a, "5 人局房主已胡"); await checkLayout(b, "5 人局玩家");
  results.push("5 人局：170 张；房主一句话自摸 +16（在场 4 人各赔 4）后离场，其余人接着打");
  await drive([a, b], () => myTurn(b), "轮到小张");
  await selfHu(b);
  await a.getByTestId("wm-vote").waitFor({ timeout: 20000 });
  await a.waitForTimeout(1500);
  await a.getByTestId("wm-vote-yes").click();
  for (const p of [a, b]) await p.getByTestId("wm-final").waitFor({ timeout: 20000 });
  await a.waitForTimeout(2800);
  const s2 = await snap(a);
  assert.equal(s2.view.hus.length, 2, "胡满 2 个结束");
  assert.deepEqual(s2.view.hus.map((h: any) => h.points), [16, 12], "房主自摸 4 人各赔 4，小张自摸 3 人各赔 4");
  await a.getByTestId("wm-final-later").waitFor();
  await shot(a, "06-5人-房主-结算"); await shot(b, "07-5人-玩家-结算");
  await a.getByTestId("wm-scores").scrollIntoViewIfNeeded(); await shot(a, "06b-5人-房主-结算总分");
  await checkLayout(a, "5 人房主结算"); await checkLayout(b, "5 人玩家结算");
  results.push("5 人局：胡满 2 个结束，结算列出两个人的句子、本局得分、房间总分");

  // ---------- 三、8 人局（2 真人＋6 人机）：竖屏布局 ----------
  [a, b] = await room(6);
  await a.getByTestId("wm-start").click();
  for (const p of [a, b]) await p.getByTestId("wm-game").waitFor();
  assert.equal((await snap(a)).view.wall, 272 - 8 * 13 - 1, "8 人局 272 张");
  await shot(a, "08-8人-开局-房主");
  // 跑两圈让大家桌上有牌
  let rounds = 0;
  await drive([a, b], async () => {
    for (const p of [a, b]) if (await myTurn(p)) { await discardOne(p).catch(() => {}); rounds++; }
    const v = (await snap(a)).view;
    return v.players.every((p: any) => p.discards.length >= 3);
  }, "大家打出 3 张", 180000);
  await a.waitForTimeout(800);
  await shot(a, "09-8人-对局-房主"); await shot(b, "10-8人-对局-玩家");
  await checkLayout(a, "8 人局房主"); await checkLayout(b, "8 人局玩家");
  const seatBoxes = await a.locator(".wm-table .wm-seat").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  assert.equal(seatBoxes.length, 8);
  results.push(`8 人局：272 张，对手两列排，大家各打出 3 张后两边都无遮挡、无溢出（自己出了 ${rounds} 张）`);
} catch (e) {
  console.error(e);
  errors.push("脚本失败：" + (e instanceof Error ? e.message : String(e)));
} finally {
  await browser.close();
  server.kill();
}
for (const x of results) console.log("✓ " + x);
if (layout.size) { console.log("显示问题："); for (const x of layout) console.log("  " + x); }
if (errors.length) { console.log("报错："); for (const x of errors) console.log("  " + x); }
if (layout.size || errors.length) { console.log("文字麻将 8 人版验收未通过"); process.exit(1); }
console.log("文字麻将 8 人版验收通过");
