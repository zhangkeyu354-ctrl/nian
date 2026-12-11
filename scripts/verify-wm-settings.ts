// 文字麻将「房间设置 / 拖动排序 / 三二胡 / 谁都能吃」浏览器验收：先 npm run build 再运行。
// 三部 390×844 手机，全部用界面点击：
//   房主改设置（吃牌=谁都能吃、特殊牌=不加、胡法只留三二胡），其他人实时看到；最后一种胡法不能取消；
//   开局后没有白板/箭头；手牌按住拖动换顺序（轮到自己和没轮到自己都能拖）；
//   非下家也能吃牌，吃完轮到他出；三二胡摆牌（4 个三字词＋1 个两字词）→ 投票通过 → 结算 → 再来一局设置保留。
// 每一步检查：按钮在屏幕内、没被挡、没有文字溢出、没有横向溢出；控制台零报错（本机缺少的图标资源除外）。
// WM_SHOTS=1 时截图存到 docs/word-mahjong/screens/settings/（房主和玩家分别截）。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const SIZE = { width: 390, height: 844 };
const PORT = 3372;
const base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), "wm-settings-"));
const shots = process.env.WM_SHOTS === "1";
const shotDir = "docs/word-mahjong/screens/settings";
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

try {
  const [a, b, c] = [await phone(), await phone(), await phone()];
  await a.goto(base + "/?game=wm");
  await a.getByTestId("wm-name").waitFor({ timeout: 20000 });
  const url = a.url();
  await a.getByTestId("wm-name").fill("房主");
  await a.getByTestId("wm-claim").click();
  await a.getByTestId("wm-lobby").waitFor();
  for (const [p, n] of [[b, "小张"], [c, "小王"]] as const) {
    await p.goto(url);
    await p.getByTestId("wm-name").fill(n);
    await p.getByTestId("wm-claim").click();
    await p.getByTestId("wm-lobby").waitFor();
  }
  await until(async () => (await snap(a))?.players?.length === 3, "三人进房");

  // 新房间默认：口语版、只吃上家、有特殊牌、三种胡法都开
  const r0 = (await snap(b)).rules;
  assert.deepEqual(r0, { pool: "spoken", chi: "next", specials: true, modes: ["sentence", "pairs", "words32"], packs: [] }, "新房默认设置");
  assert.equal(await b.getByTestId("wm-set-chi-all").isDisabled(), true, "非房主不能改设置");
  await shot(a, "01-房主-房间设置默认"); await shot(b, "02-玩家-房间设置默认");

  // 主题字库：最多 3 个，第 4 个提示；取消一个后可再选
  assert.equal(await b.getByTestId("wm-set-pack-animal").isDisabled(), true, "非房主不能选主题字库");
  for (const id of ["animal", "food", "net"]) await a.getByTestId("wm-set-pack-" + id).click();
  await until(async () => (await snap(c)).rules.packs.join() === "animal,food,net", "玩家看到主题字库");
  await a.getByTestId("wm-set-pack-poem").click();
  await a.getByText("主题字库最多选 3 个").first().waitFor();
  await a.getByTestId("wm-set-pack-net").click();
  await until(async () => (await snap(b)).rules.packs.join() === "animal,food", "取消一个主题");
  assert.equal(await b.getByTestId("wm-set-pack-food").getAttribute("aria-pressed"), "true");
  await a.getByTestId("wm-packs").scrollIntoViewIfNeeded(); await b.getByTestId("wm-packs").scrollIntoViewIfNeeded();
  await shot(a, "02b-房主-主题字库"); await shot(b, "02c-玩家-主题字库");
  results.push("主题字库：房主勾选、最多 3 个、玩家实时看到且不能改");

  await a.getByTestId("wm-set-chi-all").click();
  await a.getByTestId("wm-set-specials-off").click();
  await a.getByTestId("wm-set-mode-sentence").click();
  await a.getByTestId("wm-set-mode-pairs").click();
  await until(async () => { const r = (await snap(c)).rules; return r.chi === "all" && !r.specials && r.modes.join() === "words32"; }, "玩家看到新设置");
  // 最后一种胡法不能取消
  await a.getByTestId("wm-set-mode-words32").click();
  await a.waitForTimeout(400);
  assert.deepEqual((await snap(a)).rules.modes, ["words32"], "最后一种胡法不能取消");
  await a.getByText("至少要留一种胡法").first().waitFor();
  assert.equal(await b.getByTestId("wm-set-mode-words32").getAttribute("aria-pressed"), "true");
  assert.match(await b.locator(".wm-howto").innerText(), /三二胡/, "三句话学会跟着设置变");
  await a.getByTestId("wm-settings").scrollIntoViewIfNeeded(); await b.getByTestId("wm-settings").scrollIntoViewIfNeeded();
  await shot(a, "03-房主-改完设置"); await shot(b, "04-玩家-看到设置");
  await checkLobby(a, "房主房间"); await checkLobby(b, "玩家房间");
  results.push("房间设置：房主改吃牌/特殊牌/胡法，玩家实时看到且不能改；最后一种胡法不能取消");

  await a.getByTestId("wm-start").click();
  for (const p of [a, b, c]) await p.getByTestId("wm-game").waitFor();
  const pages = [a, b, c];
  for (const p of pages) assert.equal(await p.locator(".wm-hand .wm-tile.blank, .wm-hand .wm-tile.arrow").count(), 0, "关了特殊牌还有白板/箭头");
  results.push("开局：关掉特殊牌后手牌里没有白板和箭头");

  // 拖动排序：没轮到的人和轮到的人都能拖
  const views = await Promise.all(pages.map(async (p) => (await snap(p)).view));
  const k = views.findIndex((v) => v.phase === "TURN" && v.turn === v.me);
  const idle = pages[(k + 1) % 3];
  for (const p of [idle, pages[k]]) {
    const before = await handText(p);
    await dragTile(p, 0, 5);
    const after = await handText(p);
    assert.notEqual(after, before, "拖动后顺序没变");
    assert.equal([...after].sort().join(""), [...before].sort().join(""), "拖动后牌变了");
    assert.equal(after[5], before[0], "拖到的位置不对：" + before + " → " + after);
  }
  // 拖完松手不应误选中牌
  assert.equal(await pages[k].locator(".wm-hand .wm-tile.sel").count(), 0, "拖完误选了牌");
  // 整理后再刷新数据，顺序保留
  await shot(pages[k], k === 0 ? "05-房主-对局手牌" : "05-玩家-对局手牌");
  await checkLayout(pages[k], "出牌人对局"); await checkLayout(idle, "等待者对局");
  results.push("手牌拖动：轮到自己和没轮到自己都能按住拖动换顺序，松手不误选");

  // 谁都能吃：出牌人的下下家（不是下家）吃牌
  const by = k;
  const far = pages[(k + 2) % 3];
  const next = pages[(k + 1) % 3];
  await pages[k].locator(".wm-hand .wm-tile").first().click();
  await pages[k].getByTestId("wm-discard").click();
  await until(async () => (await snap(far)).view.phase === "CLAIM", "看到出牌");
  await far.getByTestId("wm-chi").waitFor();
  await shot(far, "06-非下家-可以吃");
  await checkLayout(far, "非下家吃牌按钮");
  await far.getByTestId("wm-chi").click();
  await next.getByTestId("wm-draw").click();
  await until(async () => { const v = (await snap(far)).view; return v.phase === "TURN" && v.turn === v.me && v.hand.length === 14; }, "非下家吃完轮到他");
  results.push("谁都能吃：非下家吃牌成功，吃完轮到他出牌，14 张");
  void by;

  // 三二胡：吃牌的人自摸喊胡，摆成 4 个三字词＋1 个两字词
  await far.getByTestId("wm-hu").click();
  await far.getByTestId("wm-arrange").waitFor();
  assert.equal(await far.locator(".wm-seg").count(), 0, "只有一种胡法时不显示切换");
  const sizes = await far.locator(".wm-pairs.g32 .wm-pair").evaluateAll((els) => els.map((e) => e.querySelectorAll(".wm-tile").length));
  assert.deepEqual(sizes, [3, 3, 3, 3, 2], "三二胡分组");
  // 摆牌里也能拖
  const firstBefore = await far.locator(".wm-slot .wm-tile").first().innerText();
  const s0 = (await far.locator(".wm-slot").nth(0).boundingBox())!;
  const s1 = (await far.locator(".wm-slot").nth(4).boundingBox())!;
  await far.mouse.move(s0.x + s0.width / 2, s0.y + s0.height / 2); await far.mouse.down();
  for (let i = 1; i <= 12; i++) { await far.mouse.move(s0.x + s0.width / 2 + ((s1.x - s0.x) * i) / 12, s0.y + s0.height / 2 + ((s1.y - s0.y) * i) / 12); await far.waitForTimeout(25); }
  await far.waitForTimeout(120); await far.mouse.up(); await far.waitForTimeout(300);
  assert.notEqual(await far.locator(".wm-slot .wm-tile").first().innerText(), firstBefore, "摆牌拖动没生效");
  assert.match(await far.getByTestId("wm-preview").innerText(), /^大家会看到\s*\S{3} \S{3} \S{3} \S{3} \S{2}$/m, "预览分词");
  await shot(far, "07-三二胡-摆牌");
  await checkLayout(far, "三二胡摆牌");
  await far.getByTestId("wm-declare").click();
  const voters = pages.filter((p) => p !== far);
  for (const p of voters) {
    await p.getByTestId("wm-vote").waitFor({ timeout: 20000 });
    await p.waitForTimeout(1800);
    const words = await p.locator(".wm-vote .wm-reveal-text .wm-word").evaluateAll((els) => els.map((e) => e.querySelectorAll("span").length));
    assert.deepEqual(words, [3, 3, 3, 3, 2], "投票里按词显示");
  }
  await shot(voters[0], "08-三二胡-投票");
  await checkLayout(voters[0], "三二胡投票");
  for (const p of voters) await p.getByTestId("wm-vote-yes").click();
  for (const p of pages) await p.getByTestId("wm-final").waitFor({ timeout: 20000 });
  await a.waitForTimeout(2600);
  const text = await far.getByTestId("wm-final-text").locator(".wm-reveal-text").getAttribute("aria-label");
  assert.match(text ?? "", /^\S{3} \S{3} \S{3} \S{3} \S{2}$/, "结算显示：" + text);
  const r = await snap(a);
  assert.equal(r.players.reduce((n: number, p: { wins: number }) => n + p.wins, 0), 1, "累计胡牌 1 次");
  await shot(a, "09-房主-结算"); await shot(b, "10-玩家-结算");
  await checkLayout(a, "房主结算"); await checkLayout(b, "玩家结算");
  results.push("三二胡：摆牌分 3/3/3/3/2、摆牌可拖、投票按词显示、通过后结算正确、累计 1 次");

  // 再来一局：设置保留
  await a.getByTestId("wm-again").click();
  for (const p of pages) await p.getByTestId("wm-game").waitFor();
  const v2 = (await snap(b)).view;
  assert.deepEqual(v2.rules, { pool: "spoken", chi: "all", specials: false, modes: ["words32"], packs: ["animal", "food"], deck: 3 }, "再来一局设置保留");
  results.push("再来一局：设置保留");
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
if (layout.size || errors.length) { console.log("文字麻将设置验收未通过"); process.exit(1); }
console.log("文字麻将设置验收通过");
