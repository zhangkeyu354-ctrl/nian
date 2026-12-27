// 卡波浏览器验收：先 npm run build 再运行（npx tsx scripts/verify-cb-browsers.ts）。两部 390×844 手机，全部用界面点击：
//   普通房：建房、加入、改设置（打到 50 分）、开局看牌、摸牌/换牌/弃牌/技能/喊 Cabo、一局结算、刷新回座位、
//           局中有人打开链接（被挡住）、打到整场结束、再来一场、解散房间。
//   派对房：建派对房、选卡波、开局、打到整场结束、回派对房结算。
// 每一步检查：没有横向溢出、底栏按钮在屏幕内、自己的牌没被底栏挡住；控制台零报错（PWA 图标 404 除外）。
// CB_SHOTS=1 时截图存到 docs/cabo/screens/verify/（房主和玩家分别截）。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";

const SIZE = { width: 390, height: 844 };
const PORT = Number(process.env.CB_PORT ?? 3383);
const openingOnly = process.env.CB_OPENING_ONLY === "1";
const six = process.env.CB_SIX === "1";
const voice = process.env.CB_VOICE === "1";
const only = process.env.CB_ONLY; // normal / party：只跑一半，两半可以用不同 CB_PORT 同时跑
const base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), "cb-verify-"));
const shots = process.env.CB_SHOTS === "1";
const shotDir = process.env.CB_SHOT_DIR ?? "docs/cabo/screens/verify";
if (shots) mkdirSync(shotDir, { recursive: true });

const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(PORT), DBD_DATA_DIR: join(data, "dbd"), CB_DATA_DIR: join(data, "cb") },
  stdio: ["ignore", "inherit", "inherit"],
});
let healthy = false;
for (let i = 0; i < 240; i++) {
  try { if ((await fetch(base + "/api/health")).ok) { healthy = true; break; } } catch {}
  if (server.exitCode !== null) break;
  await new Promise((r) => setTimeout(r, 250));
}
if (!healthy) { server.kill(); throw new Error("卡波测试服务器未启动"); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [];
const layout = new Set<string>();
const results: string[] = [];
const opened: Page[] = [];
const shot = async (p: Page, name: string) => {
  if (!shots) return;
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${shotDir}/${name}.png` });
};
async function phone() {
  const ctx = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  opened.push(p);
  p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push("console: " + m.text()); });
  return p;
}

async function checkLayout(p: Page, where: string) {
  const bad: string[] = await p.evaluate(() => {
    const out: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横向溢出");
    if (document.querySelector(".cb-modal")) return out;
    const dock = document.querySelector(".cb-dock");
    const dt = dock?.getBoundingClientRect().top ?? innerHeight;
    for (const b of Array.from(document.querySelectorAll<HTMLElement>(".cb-dock button"))) {
      const r = b.getBoundingClientRect();
      if (r.width && (r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) out.push("底栏按钮出界：" + b.textContent);
    }
    for (const c of Array.from(document.querySelectorAll<HTMLElement>(".cb-me .cb-card"))) {
      const r = c.getBoundingClientRect();
      if (r.width && r.bottom > dt + 2) { out.push("自己的牌被底栏挡住"); break; }
    }
    return out;
  });
  for (const b of bad) layout.add(`${where}：${b}`);
}

const on = async (p: Page, id: string) => {
  const l = p.getByTestId(id);
  return (await l.count()) > 0 && (await l.isVisible()) && (await l.isEnabled());
};

/** 看界面上能做什么就做什么。k 控制打法：有时喊 Cabo、有时换牌、有时用技能 */
async function step(p: Page, k: number): Promise<boolean> {
  if (await p.getByTestId("cb-look").count() && await p.getByTestId("cb-look").isVisible()) {
    const cards = p.locator(".cb-me .cb-card");
    for (let i = 0; i < 3 && !(await p.getByTestId("cb-look").isEnabled()); i++) await cards.nth(i).click();
    await shot(p, "12-选中牌标识");
    await p.getByTestId("cb-look").click();
    return true;
  }
  for (const id of ["cb-ready", "cb-next", "cb-done"]) if (await on(p, id)) { await p.getByTestId(id).click(); return true; }
  if (await on(p, "cb-call") && k % 5 === 4) { await p.getByTestId("cb-call").click(); return true; }
  if (await on(p, "cb-draw")) {
    if (k % 7 === 3 && await on(p, "cb-take")) await p.locator(".cb-table .cb-pile").last().locator(".cb-card").last().click({ force: true }); // 最上面那张；直接点弃牌堆拿牌（牌在轻轻浮动，跳过稳定等待）
    else await p.locator(".cb-deck .cb-card").click({ force: true }); // 直接点牌堆摸牌
    return true;
  }
  if (await p.getByTestId("cb-replace").count() && await p.getByTestId("cb-replace").isVisible()) {
    if (await on(p, "cb-discard") && k % 2 === 0) await p.getByTestId("cb-discard").click();
    else { await p.locator(".cb-me .cb-card").nth(k % 4).click(); await p.getByTestId("cb-replace").click(); }
    return true;
  }
  if (await on(p, "cb-skip")) {
    const status = (await p.getByTestId("cb-status").textContent()) ?? "";
    if (status.startsWith("偷看")) await p.locator(".cb-me .cb-card").first().click();
    else if (status.startsWith("侦察")) await p.locator(".cb-opp .cb-card").first().click();
    else if (status.startsWith("交换") && k % 2 === 0) {
      await p.locator(".cb-me .cb-card").first().click();
      await p.locator(".cb-opp .cb-card").first().click();
      await p.getByTestId("cb-swap").click();
    } else await p.getByTestId("cb-skip").click();
    return true;
  }
  return false;
}

/** 两部手机轮流按界面操作，直到 until() 成立 */
async function drive(pages: Page[], until: () => Promise<boolean>, label: string, onEach?: (n: number) => Promise<void>) {
  let k = 0;
  for (let n = 0; n < 1500; n++) {
    if (await until()) return;
    let acted = false;
    for (const p of pages) {
      try { if (await step(p, k)) { acted = true; k++; await p.waitForTimeout(120); } } catch { /* 界面正在变，下一轮再试 */ }
    }
    if (onEach) await onEach(n);
    if (process.env.CB_DEBUG && n % 20 === 19) console.log(n, await Promise.all(pages.map(async (p) => (await p.getByTestId("cb-status").textContent().catch(() => "?")) + " | " + (await p.locator(".cb-dock button").allTextContents()).join("/"))));
    if (!acted) await pages[0].waitForTimeout(250);
  }
  throw new Error("一直没等到：" + label);
}

/** 两端真实点击：只传公开牌位，确认后仍显示，到所有人确认才清除。 */
async function openingEyes(a: Page, b: Page, label: string) {
  const selected = six ? [0, 2, 5] : [1, 3];
  const own = (p: Page) => p.locator(".cb-me .cb-card");
  const other = (p: Page) => p.locator(".cb-opp .cb-card");
  const check = async (p: Page, expected: number[]) => {
    await p.waitForFunction((idx) => {
      const cards = Array.from(document.querySelectorAll(".cb-opp .cb-card"));
      return cards.length > 0 && cards.every((c, i) => !!c.querySelector(".cb-eye") === idx.includes(i) && c.classList.contains("back") && !c.hasAttribute("data-v"));
    }, expected);
  };
  const look = async (p: Page) => {
    for (const i of selected) await own(p).nth(i).click();
    await p.getByTestId("cb-look").click();
    await p.getByTestId("cb-ready").waitFor();
  };
  await check(b, []);
  await look(a);
  await check(b, selected);
  await check(a, []);
  assert.equal(await own(a).locator(".cb-eye").count(), 0);
  await shot(a, label + "-本人记牌");
  await shot(b, label + "-客人看到小眼睛");
  await a.getByTestId("cb-ready").click();
  await check(b, selected);
  await b.reload();
  await b.getByTestId("cb-game").waitFor({ timeout: 20000 });
  await check(b, selected);
  await look(b);
  await check(a, selected);
  await shot(a, label + "-房主看到小眼睛");
  await b.getByTestId("cb-ready").click();
  await check(a, []);
  await check(b, []);
  await checkLayout(a, label); await checkLayout(b, label);
  results.push(label + "：双方只看见对方查看位置，点数不外泄；确认、刷新保持；全部确认后清除");
}

async function playNormal() {
  const a = await phone();
  const b = await phone();
  await a.goto(base + "/?game=cb");
  await a.waitForURL(/room=/);
  await a.getByTestId("cb-name").fill("房主小张");
  await a.getByTestId("cb-claim").click();
  await a.getByTestId("cb-lobby").waitFor();
  const url = a.url();
  await b.goto(url);
  await b.getByTestId("cb-name").fill("玩家小李");
  await b.getByTestId("cb-claim").click();
  await b.getByTestId("cb-lobby").waitFor();
  await a.getByTestId("cb-target-50").click();
  if (six) await a.getByTestId("cb-set-six").click();
  await a.waitForTimeout(300);
  await shot(a, "01-普通房-房主房间"); await shot(b, "02-普通房-玩家房间");
  await checkLayout(a, "房主房间"); await checkLayout(b, "玩家房间");
  results.push("普通房：建房、加入、房主改成打到 50 分");

  await a.getByTestId("cb-start").click();
  for (const p of [a, b]) await p.getByTestId("cb-game").waitFor({ timeout: 10000 });
  await shot(a, "03-普通房-房主看牌"); await shot(b, "04-普通房-玩家看牌");
  await checkLayout(a, "房主看牌"); await checkLayout(b, "玩家看牌");

  await openingEyes(a, b, "普通房" + (six ? "-六张" : "-四张"));
  if (openingOnly) { await a.context().close(); await b.context().close(); return; }
  let shotTurn = false;
  await drive([a, b], async () => (await a.getByTestId("cb-round").count()) > 0, "第一局结算", async () => {
    if (shotTurn) return;
    for (const [p, who] of [[a, "房主"], [b, "玩家"]] as const) {
      if (await on(p, "cb-draw")) { await checkLayout(p, who + "回合"); await shot(p, `05-普通房-${who}回合`); shotTurn = true; }
    }
  });
  await b.getByTestId("cb-round").waitFor({ timeout: 8000 });
  await shot(a, "06-普通房-房主一局结算"); await shot(b, "07-普通房-玩家一局结算");
  results.push("普通房：看牌、点牌堆摸牌、点弃牌堆拿牌、换牌、弃牌、技能、喊 Cabo，一局结算两边都弹出");

  // 刷新回座位
  await b.reload();
  await b.getByTestId("cb-game").waitFor({ timeout: 15000 });
  assert.equal(await b.getByTestId("cb-name").count(), 0, "刷新后不该再让玩家填昵称");
  results.push("普通房：玩家刷新后回到原座位");

  // 局中有人打开链接
  const c = await phone();
  await c.goto(url);
  await c.getByText("这一场已经开始").waitFor({ timeout: 10000 });
  await shot(c, "08-普通房-局中打开链接");
  results.push("普通房：局中打开链接的人看到「这一场已经开始」，进不了座位");
  await c.context().close();

  await drive([a, b], async () => (await a.getByTestId("cb-final").count()) > 0, "整场结算");
  await b.getByTestId("cb-final").waitFor({ timeout: 8000 });
  await checkLayout(a, "房主整场结算"); await checkLayout(b, "玩家整场结算");
  await shot(a, "09-普通房-房主整场结算"); await shot(b, "10-普通房-玩家整场结算");
  assert.equal(await b.getByTestId("cb-again").count(), 0, "玩家不该有「再来一场」");
  results.push("普通房：打到有人超过 50 分整场结束，名次和最后一局的牌都显示");

  await a.getByTestId("cb-again").click();
  for (const p of [a, b]) await p.getByTestId("cb-look").waitFor({ timeout: 10000 });
  results.push("普通房：房主点「再来一场」，两边都回到看牌");

  a.once("dialog", (d) => void d.accept());
  await a.getByTestId("cb-menu").click(); // 手机上记录、规则、音效、解散都收在「菜单」里
  await a.getByRole("button", { name: "解散房间" }).click();
  await b.getByText("房间已解散").waitFor({ timeout: 15000 });
  await shot(b, "11-普通房-玩家看到解散");
  results.push("普通房：房主解散房间，玩家看到「房间已解散」");
  await a.context().close(); await b.context().close();
}

async function playParty() {
  const a = await phone();
  const b = await phone();
  await a.goto(base + "/?party=new");
  await a.locator(".party-lobby").waitFor({ timeout: 20000 });
  const code = new URL(a.url()).searchParams.get("party")!;
  await b.goto(base + "/?party=" + code);
  await b.locator(".party-lobby").waitFor();
  if (voice) {
    await a.getByRole("button", { name: "房间设置", exact: true }).click();
    const pane = a.getByRole("dialog", { name: "房间设置" });
    await pane.getByLabel("房间类型").selectOption("voice");
    await pane.getByRole("button", { name: "保存房间信息" }).click();
    await pane.waitFor({ state: "hidden" });
    for (const p of [a, b]) await p.locator(".party-visibility").filter({ hasText: "语音房" }).waitFor();
  }
  await a.locator('.party-games button[data-game="cb"]').click();
  await shot(a, "20-房间-房主选游戏");
  await a.locator(".party-detail .party-start-button").click();
  for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 8000 }).catch(() => {});
  await a.getByTestId("cb-lobby").waitFor({ timeout: 20000 });
  await b.getByTestId("cb-lobby").waitFor({ timeout: 20000 });
  await shot(a, "21-房间-房主房间"); await shot(b, "22-房间-玩家房间");
  await checkLayout(a, "房间 房主房间"); await checkLayout(b, "房间 玩家房间");
  await a.getByTestId("cb-target-50").click();
  if (six) await a.getByTestId("cb-set-six").click();
  await a.getByTestId("cb-start").click();
  for (const p of [a, b]) await p.getByTestId("cb-game").waitFor({ timeout: 20000 });
  await shot(a, "23-房间-房主对局"); await shot(b, "24-房间-玩家对局");
  await checkLayout(a, "房间 房主对局"); await checkLayout(b, "房间 玩家对局");
  await openingEyes(a, b, (voice ? "语音房" : "派对房") + (six ? "-六张" : "-四张"));
  if (openingOnly) { await a.context().close(); await b.context().close(); return; }
  let reloaded = false;
  await drive([a, b], async () => (await a.locator(".party-result").count()) > 0, "房间结算", async (n) => {
    if (reloaded || n < 6) return;
    reloaded = true;
    await b.reload();
    await b.getByRole("button", { name: "我看懂了" }).click({ timeout: 4000 }).catch(() => {});
    await b.getByTestId("cb-game").waitFor({ timeout: 20000 });
  });
  await b.locator(".party-result").waitFor({ timeout: 30000 });
  await shot(a, "25-房间-房主结算"); await shot(b, "26-房间-玩家结算");
  results.push("房间：选卡波开局、刷新回座位、打到整场结束、回到房间结算");
  await a.context().close(); await b.context().close();
}

let ok = false;
try {
  if (only !== "party") await playNormal();
  if (only !== "normal") await playParty();
  console.log(results.map((x) => "✓ " + x).join("\n"));
  if (layout.size) console.log("排版问题：\n" + [...layout].join("\n"));
  if (errors.length) console.log("控制台报错：\n" + [...new Set(errors)].join("\n"));
  ok = !layout.size && !errors.length;
} catch (e) {
  console.error(e);
  mkdirSync(shotDir, { recursive: true });
  for (const [i, p] of opened.entries()) if (!p.isClosed()) await p.screenshot({ path: `${shotDir}/失败-${i}.png` }).catch(() => {});
  console.log(results.map((x) => "✓ " + x).join("\n"));
  if (errors.length) console.log("控制台报错：\n" + [...new Set(errors)].join("\n"));
} finally {
  await browser.close();
  server.kill();
}
console.log(ok ? "卡波浏览器验收通过" : "卡波浏览器验收未通过");
process.exit(ok ? 0 : 1);
