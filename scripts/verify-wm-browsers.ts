// 文字麻将浏览器验收：先 npm run build 再运行。两部 390×844 手机，全部用界面点击：
//   普通房：建房、加入、开局、出牌、吃、摸牌、自摸胡被否后照常出牌、弃牌胡（白板填字、箭头挪位）被同意、结算、再来一局；
//   派对房：建派对房、选文字麻将开局、出牌、自摸胡被同意、回派对房结算。
//   局中有人打开链接（被挡住）、局后加入、房主移出、解散房间。
// 每一步检查：按钮和手牌在屏幕内、没被挡、没有横向溢出；控制台零报错。
// WM_SHOTS=1 时截图存到 docs/word-mahjong/screens/（房主和玩家分别截）。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const SIZE = { width: 390, height: 844 };
const PORT = 3371;
const base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), "wm-verify-"));
const shots = process.env.WM_SHOTS === "1";
const shotDir = "docs/word-mahjong/screens";
if (shots) mkdirSync(`${shotDir}/progress`, { recursive: true });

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
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${shotDir}/${name}.png` });
};
/** 进度截图：动效进行中的瞬间，不额外等待 */
const pshot = async (p: Page, name: string, wait = 0) => {
  if (!shots) return;
  if (wait) await p.waitForTimeout(wait);
  await p.screenshot({ path: `${shotDir}/progress/${name}.png` });
};
const snap = (p: Page) => p.evaluate(() => JSON.parse((window as any).render_game_to_text?.() ?? "null"));

const opened: Page[] = [];
async function phone() {
  const ctx = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  opened.push(p);
  p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  return p;
}

const LAYOUT_JS = `(() => {
  const out = [];
  const vw = innerWidth, vh = innerHeight;
  const modal = document.querySelector(".wm-modal");
  const name = (el) => (el.getAttribute("data-testid") || el.className.toString().split(" ")[0]) + "「" + (el.textContent ?? "").trim().slice(0, 10) + "」";
  for (const el of Array.from(document.querySelectorAll(".wm-dock button, .wm-actions button, .wm-hand .wm-tile, .wm-top .wm-btn, .wm-modal .wm-btn, .wm-slot, .wm-status"))) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (modal && !modal.contains(el)) continue;
    if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) { out.push("出界 " + name(el)); continue; }
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (hit && !el.contains(hit) && !hit.contains(el) && !hit.closest(".feel-toast-wrap")) out.push("被挡 " + name(el) + " ← " + name(hit));
  }
  for (const el of Array.from(document.querySelectorAll(".wm-btn"))) {
    if (el.offsetWidth && el.scrollWidth > el.clientWidth + 2) out.push("文字溢出 " + name(el));
  }
  if (document.documentElement.scrollWidth > vw + 1 || vw > ${SIZE.width} + 1) out.push("横向溢出 " + document.documentElement.scrollWidth + "/" + vw);
  // 手牌字号：14 张不能挤到看不清
  const t = document.querySelector(".wm-hand .wm-tile");
  if (t && t.getBoundingClientRect().width < 40) out.push("手牌太小 " + Math.round(t.getBoundingClientRect().width));
  return out;
})()`;
const checkLayout = async (p: Page, where: string) => {
  await p.waitForTimeout(250);
  for (const x of (await p.evaluate(LAYOUT_JS)) as string[]) layout.add(`${where}：${x}`);
};

/** 等某个页面上出现条件 */
async function until<T>(fn: () => Promise<T | null | undefined | false>, what: string, ms = 20000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error("等待超时：" + what);
    await new Promise((r) => setTimeout(r, 150));
  }
}

/** 轮到出牌的人点第一张牌打出；下家点摸牌（或吃） */
async function turn(pages: Page[], opts: { chi?: boolean } = {}) {
  const views = await Promise.all(pages.map(async (p) => (await snap(p))?.view));
  const k = views.findIndex((v) => v?.phase === "TURN" && v.turn === v.me);
  assert.ok(k >= 0, "没人在出牌：" + views.map((v) => v?.phase).join(","));
  const p = pages[k];
  const before = views[k].eventNo;
  await p.locator(".wm-hand .wm-tile").first().click();
  await p.getByTestId("wm-discard").click();
  const other = pages[1 - k];
  await until(async () => (await snap(other))?.view?.phase === "CLAIM" && (await snap(other)).view.eventNo > before, "对方看到出牌");
  if (opts.chi) { await other.getByTestId("wm-chi").click(); await pshot(other, "2-吃牌飞过来", 120); }
  else await other.getByTestId("wm-draw").click();
  await until(async () => { const v = (await snap(other))?.view; return v?.phase === "TURN" && v.turn === v.me; }, "轮到下家");
  return 1 - k;
}

/** 在摆牌弹层里把箭头挪到不违规的位置、白板填字，然后提交 */
async function arrangeAndSubmit(p: Page, mode: "sentence" | "pairs") {
  await p.getByTestId("wm-arrange").waitFor();
  await p.getByTestId("wm-mode-" + mode).click();
  for (let k = 0; k < 2; k++) {
    const fill = p.getByTestId("wm-fill-" + k);
    if (await fill.count()) await fill.fill("好");
  }
  for (let guard = 0; guard < 6; guard++) {
    const err = await p.getByTestId("wm-preview").locator(".wm-error").count();
    if (!err) break;
    // 箭头在首位（或七小对里在词的第一个字）：点它，再点最后一张，挪到末尾
    const slots = p.locator(".wm-slot");
    const n = await slots.count();
    let idx = -1;
    for (let i = 0; i < n; i++) if (await slots.nth(i).locator(".wm-tile.arrow").count()) { if (mode === "sentence" ? i === 0 : i % 2 === 0) { idx = i; break; } }
    assert.ok(idx >= 0, "摆牌报错但找不到要挪的箭头：" + (await p.getByTestId("wm-preview").innerText()));
    await slots.nth(idx).click();
    await slots.nth(n - 1).click();
    await p.waitForTimeout(100);
  }
  assert.equal(await p.getByTestId("wm-preview").locator(".wm-error").count(), 0, "摆牌还有问题");
  await p.getByTestId("wm-declare").click();
}


async function playNormal() {
  const a = await phone();
  const b = await phone();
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
  await until(async () => (await snap(a))?.players?.length === 2, "两人都进房");
  await shot(a, "01-房主-房间"); await shot(b, "02-玩家-房间");
  await checkLayout(a, "普通房 房主房间"); await checkLayout(b, "普通房 玩家房间");
  await a.getByTestId("wm-start").click();
  await a.getByTestId("wm-game").waitFor(); await b.getByTestId("wm-game").waitFor();
  const pages = [a, b];
  await turn(pages);
  await turn(pages, { chi: true });
  results.push("普通房：出牌、下家摸牌、下家吃牌");
  await turn(pages);
  // 局中有人打开邀请链接：看到「这一局已经开始」，加入会被拒绝，等这局结束再进
  const c = await phone();
  await c.goto(url);
  await c.getByTestId("wm-name").fill("小王");
  await c.getByText("这一局已经开始").waitFor();
  await c.getByTestId("wm-claim").click();
  await c.locator(".wm-error").filter({ hasText: "已经开始" }).waitFor();
  await shot(c, "04b-局中加入-被挡在门外");
  results.push("局中加入：提示这局已开始、不能中途入座");
  await shot(a, "03-房主-对局"); await shot(b, "04-玩家-对局");
  await checkLayout(a, "普通房 房主对局"); await checkLayout(b, "普通房 玩家对局");
  await pshot(a, "1-对局中-手牌和桌面");

  // 自摸喊胡 → 对方「不算」→ 照常出牌
  let views = await Promise.all(pages.map(async (p) => (await snap(p)).view));
  let k = views.findIndex((v) => v.phase === "TURN" && v.turn === v.me);
  await pages[k].getByTestId("wm-hu").click();
  await shot(pages[k], k === 0 ? "05-房主-摆牌" : "05-玩家-摆牌");
  await checkLayout(pages[k], "摆牌弹层");
  await arrangeAndSubmit(pages[k], "pairs");
  const voter = pages[1 - k];
  await pshot(voter, "3-喊胡盖章", 250);
  await voter.getByTestId("wm-vote").waitFor();
  await pshot(voter, "4-全桌审判", 1600);
  await shot(voter, k === 0 ? "06-玩家-投票" : "06-房主-投票");
  await checkLayout(voter, "投票弹层");
  await voter.getByTestId("wm-vote-no").click();
  await pshot(pages[k], "5-被驳回", 300);
  await until(async () => { const v = (await snap(pages[k])).view; return v.phase === "TURN" && v.turn === v.me; }, "否决后回到出牌");
  assert.equal(await pages[k].getByTestId("wm-hu").isDisabled(), true, "被否的手牌不能原样再提");
  results.push("普通房：自摸七小对被投「不算」，回到出牌，原样不能再提");
  await pages[k].locator(".wm-hand .wm-tile").first().click();
  await pages[k].getByTestId("wm-discard").click();

  // 弃牌胡 → 摆一句话 → 对方同意 → 结算
  const caller = pages[1 - k];
  await until(async () => (await snap(caller)).view.phase === "CLAIM", "看到出牌");
  await caller.getByTestId("wm-claim-hu").click();
  await caller.getByTestId("wm-arrange").waitFor();
  await caller.getByTestId("wm-mode-sentence").click();
  // 加两个标点
  await caller.locator(".wm-gap").nth(3).click();
  await caller.getByTestId("wm-punct").getByRole("button", { name: "，" }).click();
  await caller.locator(".wm-gap").nth(13).click();
  await caller.getByTestId("wm-punct").getByRole("button", { name: "！" }).click();
  await shot(caller, k === 0 ? "07-玩家-弃牌胡摆牌" : "07-房主-弃牌胡摆牌");
  await arrangeAndSubmit(caller, "sentence");
  await pages[k].getByTestId("wm-vote").waitFor();
  await pages[k].getByTestId("wm-vote-yes").click();
  for (const p of pages) await p.getByTestId("wm-final").waitFor();
  await a.waitForTimeout(2400); // 等胡牌逐字亮完
  await pshot(a, "6-结算-句子卡");
  assert.equal(await a.getByTestId("wm-again").isEnabled(), true, "胡牌亮完后可以再来一局");
  const r = (await snap(a)).view.result;
  assert.equal(r.kind, "win");
  assert.ok(/，/.test(r.text) && /！$/.test(r.text), "标点进了胡牌内容：" + r.text);
  await shot(a, "08-房主-结算"); await shot(b, "09-玩家-结算");
  await checkLayout(a, "结算 房主"); await checkLayout(b, "结算 玩家");
  const winnerId = (await snap(a)).seats[r.who];
  results.push(`普通房：弃牌胡一句话「${r.text}」获同意，结算（先亮最后一手）`);
  // 这局结束后，刚才的人可以进来了；房主再把他移出
  await c.getByTestId("wm-claim").click();
  await c.getByTestId("wm-lobby").waitFor();
  await a.getByTestId("wm-lobby").waitFor();
  await until(async () => (await snap(a))?.players?.length === 3, "第三人入座");
  await shot(a, "09b-房主-三人房间");
  await a.locator("summary", { hasText: "移出玩家" }).click();
  await a.getByRole("button", { name: "移出 小王" }).click();
  await a.getByRole("button", { name: "确认移出 小王" }).click();
  await c.getByTestId("wm-claim").waitFor();
  await until(async () => (await snap(a))?.players?.length === 2, "移出后剩两人");
  results.push("局后加入成功、房主移出玩家，被移出的人回到加入页");
  await a.getByTestId("wm-start").click();
  await a.getByTestId("wm-game").waitFor();
  const s2 = await snap(a);
  assert.equal(s2.seats[s2.view.dealer], winnerId, "首胡者下局坐庄");
  assert.equal(s2.players.find((p: any) => p.playerId === winnerId).wins, 1);
  results.push("普通房：再来一局，首胡者坐庄，累计胡牌 1 次");
  // 房主解散房间
  a.once("dialog", (d) => void d.accept());
  await a.getByRole("button", { name: "解散房间" }).click();
  await b.getByText("房间已解散").waitFor({ timeout: 15000 });
  await shot(b, "09c-玩家-房间已解散");
  results.push("房主解散房间，玩家看到「房间已解散」");
  await a.context().close(); await b.context().close(); await c.context().close();
}

async function playParty() {
  const a = await phone();
  const b = await phone();
  await a.goto(base + "/?party=new");
  await a.locator(".party-lobby").waitFor({ timeout: 20000 });
  const code = new URL(a.url()).searchParams.get("party")!;
  await b.goto(base + "/?party=" + code);
  await b.locator(".party-lobby").waitFor();
  await a.locator('.party-games button[data-game="wm"]').click();
  await shot(a, "10-派对房-房主选游戏");
  await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 8000 }).catch(() => {});
  // 派对房开出的游戏房先进房间页（和牛头王一样），房主点开始
  await a.getByTestId("wm-lobby").waitFor({ timeout: 20000 });
  await b.getByTestId("wm-lobby").waitFor({ timeout: 20000 });
  await shot(a, "10b-派对房-房主房间"); await shot(b, "10c-派对房-玩家房间");
  await checkLayout(a, "派对房 房主房间"); await checkLayout(b, "派对房 玩家房间");
  await a.getByTestId("wm-start").click();
  await a.getByTestId("wm-game").waitFor({ timeout: 20000 });
  await b.getByTestId("wm-game").waitFor({ timeout: 20000 });
  await shot(a, "11-派对房-房主对局"); await shot(b, "12-派对房-玩家对局");
  await checkLayout(a, "派对房 房主对局"); await checkLayout(b, "派对房 玩家对局");
  const pages = [a, b];
  await turn(pages);
  await turn(pages);
  // 刷新回到座位
  await b.reload();
  await b.getByRole("button", { name: "我看懂了" }).click({ timeout: 5000 }).catch(() => {});
  await b.getByTestId("wm-game").waitFor({ timeout: 20000 });
  const views = await Promise.all(pages.map(async (p) => (await snap(p)).view));
  const k = views.findIndex((v) => v.phase === "TURN" && v.turn === v.me);
  await pages[k].getByTestId("wm-hu").click();
  await arrangeAndSubmit(pages[k], "sentence");
  await pages[1 - k].getByTestId("wm-vote").waitFor();
  await shot(pages[1 - k], "13-派对房-投票");
  await pages[1 - k].getByTestId("wm-vote-yes").click();
  for (const p of pages) await p.locator(".party-result").waitFor({ timeout: 30000 });
  await shot(a, "14-派对房-房主结算"); await shot(b, "15-派对房-玩家结算");
  results.push("派对房：选文字麻将开局、出牌、刷新回座位、自摸一句话获同意、回到派对房结算");
  await a.context().close(); await b.context().close();
}

let ok = false;
try {
  await playNormal();
  await playParty();
  console.log(results.map((x) => "✓ " + x).join("\n"));
  if (layout.size) console.log("排版问题：\n" + [...layout].join("\n"));
  if (errors.length) console.log("控制台报错：\n" + [...new Set(errors)].join("\n"));
  ok = !layout.size && !errors.length;
} catch (e) {
  console.error(e);
  mkdirSync(`${shotDir}/progress`, { recursive: true });
  for (const [i, p] of opened.entries()) if (!p.isClosed()) await p.screenshot({ path: `${shotDir}/失败-${i}.png` }).catch(() => {});
  console.log(results.map((x) => "✓ " + x).join("\n"));
  if (errors.length) console.log("控制台报错：\n" + [...new Set(errors)].join("\n"));
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? "文字麻将浏览器验收通过" : "文字麻将浏览器验收未通过");
process.exit(ok ? 0 : 1);
