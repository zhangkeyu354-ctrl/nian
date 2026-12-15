// 璀璨宝石浏览器验收：先 npm run build 再运行（npx tsx scripts/verify-gm-browsers.ts）。两部 390×844 手机 + 1 个人机，全部用界面点击：
//   建房、加入、加人机、开局、拿宝石（三色 / 两同色）、点牌买下 / 扣下、盲扣牌堆、退回多余宝石、选贵族、
//   刷新回座位、局中有人打开链接（只能观看等下一局）、打到结算、再来一局。
// 每一步检查：没有横向溢出、对局画面一屏放下（不用上下滚动）、底栏按钮在屏幕内；控制台零报错（PWA 图标 404 除外）。
// GM_SHOTS=1 时截图存到 docs/splendor/screens/（房主和玩家分别截）。
import { spawn } from "node:child_process";
import { openSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";
import { assertUiShot } from "./screenshot-check.ts";

const SIZE = { width: 390, height: 844 };
const PORT = 3391;
const base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), "gm-verify-"));
const shots = process.env.GM_SHOTS === "1";
const shotDir = "docs/splendor/screens";
if (shots) mkdirSync(shotDir, { recursive: true });

const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(PORT), DBD_DATA_DIR: join(data, "dbd"), GM_DATA_DIR: join(data, "gm") },
  // GM_SERVER_LOG=文件 时把服务器输出留下来查崩溃
  stdio: process.env.GM_SERVER_LOG ? ["ignore", openSync(process.env.GM_SERVER_LOG, "w"), openSync(process.env.GM_SERVER_LOG, "a")] : "ignore",
});
for (let i = 0; i < 80; i++) {
  try { if ((await fetch(base + "/api/health")).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 250));
}
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [];
const layout = new Set<string>();
const done: string[] = [];
const shot = async (p: Page, name: string) => {
  if (!shots) return;
  await p.waitForTimeout(450);
  await p.evaluate(async () => {
    const urls = new Set<string>();
    for (const el of document.querySelectorAll("*")) {
      const bg = getComputedStyle(el).backgroundImage;
      for (const m of bg.matchAll(/url\(["']?([^"')]+)["']?\)/g)) urls.add(m[1]);
    }
    await Promise.all([...urls].map(async (src) => { const im = new Image(); im.src = src; await im.decode(); }));
  });
  await assertUiShot(p, `${shotDir}/${name}.png`);
};
async function phone() {
  const ctx = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  p.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("/assets/pwa-lantern-192.png")) errors.push(`HTTP ${r.status()}: ${r.url()}`); });
  p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push("console: " + m.text()); });
  return p;
}
async function checkLayout(p: Page, where: string) {
  const bad: string[] = await p.evaluate(() => {
    const out: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横向溢出");
    if (document.querySelector(".gm-modal")) return out;
    const game = document.querySelector(".gm-game");
    if (game && document.documentElement.scrollHeight > innerHeight + 2) out.push(`对局画面要上下滚动（页高 ${document.documentElement.scrollHeight}，屏高 ${innerHeight}）`);
    for (const b of Array.from(document.querySelectorAll<HTMLElement>(".gm-dock button"))) {
      const r = b.getBoundingClientRect();
      if (r.width && (r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) out.push("底栏按钮出界：" + b.textContent);
    }
    for (const c of Array.from(document.querySelectorAll<HTMLElement>(".gm-market .gm-card:not(.back)"))) {
      // 用 offsetWidth 量真实尺寸（新牌翻入动画中途会缩放，不算）
      const w = c.offsetWidth;
      if (w && w < 52) { out.push(`牌太小（${w}px 宽）`); break; }
    }
    return out;
  });
  for (const b of bad) layout.add(`${where}：${b}`);
}
type Snap = { mySeat: string | null; seats: string[]; stage: string; view: { me: number; turn: number; phase: string; bank: Record<string, number>; players: { gems: Record<string, number>; reserved: unknown[] }[] } | null };
const snapOf = async (p: Page): Promise<Snap | null> => JSON.parse((await p.evaluate(() => (window as unknown as { render_game_to_text?: () => string }).render_game_to_text?.() ?? "null")) || "null");

const seen = new Set<string>();
/** 轮到这部手机就用界面做一步；返回是否做了 */
async function step(p: Page, who: string, k: number): Promise<boolean> {
  const s = await snapOf(p);
  const v = s?.view;
  if (!v || v.phase === "FINISHED" || v.turn !== v.me) return false;
  if (v.phase === "DISCARD") {
    const modal = p.locator(".gm-modal .gm-discard");
    await modal.waitFor({ timeout: 4000 });
    if (!seen.has("discard")) { seen.add("discard"); await shot(p, `${who}-07-退回宝石`); done.push("退回多余宝石"); }
    for (let i = 0; i < 10 && !(await p.getByTestId("gm-discard").isEnabled()); i++) await p.locator(".gm-step button:enabled:has-text('＋')").first().click();
    await p.getByTestId("gm-discard").click();
    return true;
  }
  if (v.phase === "NOBLE") {
    await p.locator(".gm-noble-pick .gm-noble").first().click();
    done.push("选贵族");
    return true;
  }
  if (v.phase === "FORT") {
    const target = p.locator(".gm-market .gm-card.fort-target");
    await target.first().waitFor({ timeout: 4000 });
    await target.nth(k % Math.max(1, await target.count())).click();
    await p.locator(".gm-modal").waitFor();
    if (!seen.has("fort")) { seen.add("fort"); await shot(p, `${who}-09-放要塞`); }
    const btn = p.locator(".gm-modal .gm-primary, .gm-modal .gm-fort-from button");
    if (await btn.count()) await btn.first().click();
    else { await p.locator(".gm-modal .gm-ghost:has-text('关闭')").click(); return false; }
    done.push("放要塞");
    return true;
  }
  if (v.phase === "POST_GEM") {
    if (!seen.has("postgem")) { seen.add("postgem"); await shot(p, `${who}-11-贸易站送宝石`); }
    await p.locator("[data-testid^=gm-postgem-]").first().click();
    done.push("贸易站送宝石");
    return true;
  }
  if (v.phase === "CONQUEST") {
    await p.locator(".gm-modal").waitFor();
    if (!seen.has("conq")) { seen.add("conq"); await shot(p, `${who}-10-征服`); }
    await p.locator(".gm-modal .gm-primary").first().click();
    done.push("征服");
    return true;
  }
  await checkLayout(p, `${who} 对局`);
  if (!seen.has("game-" + who)) { seen.add("game-" + who); await shot(p, `${who}-03-对局`); }
  // 有买得起的牌：点开看面板再买
  const buyable = p.locator(".gm-market .gm-card:has(.gm-card-tag)");
  if ((await buyable.count()) && k % 4 !== 3) {
    await buyable.first().click();
    await p.locator(".gm-modal").waitFor();
    if (!seen.has("sheet")) { seen.add("sheet"); await shot(p, `${who}-05-买牌面板`); }
    await p.locator(".gm-modal .gm-primary").click();
    done.push("买牌");
    return true;
  }
  // 自己保留的牌买得起就买
  const mine = v.players[v.me];
  if (mine.reserved.length && k % 5 === 1) {
    await p.locator(".gm-me-reserved .gm-card").first().click();
    await p.locator(".gm-modal").waitFor();
    const buy = p.locator(".gm-modal .gm-primary");
    if (await buy.isEnabled()) { await buy.click(); done.push("买保留的牌"); return true; }
    await p.locator(".gm-modal .gm-ghost:has-text('关闭')").click();
  }
  // 偶尔扣牌（明牌 / 盲扣）
  if (mine.reserved.length < 3 && k % 7 === 2) {
    await p.locator(".gm-market .gm-card:not(.back):not(.empty):not(.held)").nth(k % 4).click();
    await p.locator(".gm-modal").waitFor();
    await p.locator(".gm-modal button:has-text('扣下这张')").click();
    done.push("扣明牌");
    return true;
  }
  if (mine.reserved.length < 3 && k % 11 === 5) {
    await p.locator(".gm-market .gm-card.back").first().click();
    await p.locator(".gm-modal").waitFor();
    if (!seen.has("deck")) { seen.add("deck"); await shot(p, `${who}-06-盲扣面板`); }
    await p.locator(".gm-modal .gm-primary").click();
    done.push("盲扣牌堆");
    return true;
  }
  // 拿宝石：有时两同色
  const colors = ["white", "blue", "green", "red", "black"].filter((c) => v.bank[c] > 0);
  const two = ["white", "blue", "green", "red", "black"].find((c) => v.bank[c] >= 4);
  if (two && k % 3 === 0) {
    await p.getByTestId("gm-bank-" + two).click();
    await p.getByTestId("gm-bank-" + two).click();
    done.push("拿两个同色");
  } else if (colors.length) {
    const want = colors.slice(k % 2, (k % 2) + Math.min(3, colors.length));
    for (const c of want.length === Math.min(3, colors.length) ? want : colors.slice(0, 3)) await p.getByTestId("gm-bank-" + c).click();
    done.push("拿三色");
  } else {
    await p.locator(".gm-dock button:has-text('跳过')").click();
    return true;
  }
  if (!seen.has("pick")) { seen.add("pick"); await shot(p, `${who}-04-选宝石`); }
  await p.getByTestId("gm-take").click();
  return true;
}

try {
  const host = await phone();
  const guest = await phone();
  await host.goto(base + "/?game=gm");
  await host.waitForURL(/room=/);
  const url = host.url();
  await shot(host, "房主-01-进房");
  await host.getByTestId("gm-name").fill("小张");
  await host.getByTestId("gm-claim").click();
  await host.getByTestId("gm-lobby").waitFor();
  await guest.goto(url);
  await guest.getByTestId("gm-name").fill("小月");
  await guest.getByTestId("gm-claim").click();
  await guest.getByTestId("gm-lobby").waitFor();
  await host.getByTestId("gm-add-bot").click();
  await host.waitForTimeout(300);
  await shot(host, "房主-02-房间");
  await checkLayout(host, "房间");
  if (process.env.GM_POSTS) {
    await host.locator(".gm-switch").filter({ hasText: "贸易站模块" }).click();
    await guest.locator(".gm-switch.on").filter({ hasText: "贸易站模块" }).waitFor();
    await checkLayout(host, "房间（开贸易站）");
    await shot(guest, "玩家-02c-贸易站已开");
    done.push("开贸易站模块");
  }
  if (process.env.GM_FORTS) {
    await host.locator(".gm-switch").filter({ hasText: "要塞模块" }).click();
    await guest.locator(".gm-switch.on").filter({ hasText: "要塞模块" }).waitFor();
    await shot(guest, "玩家-02b-要塞已开");
    await checkLayout(host, "房间（开要塞）");
    await checkLayout(guest, "房间（开要塞，客人）");
    done.push("开要塞模块");
  }
  await host.getByTestId("gm-start").click();
  await host.getByTestId("gm-game").waitFor();
  await guest.getByTestId("gm-game").waitFor();
  await host.waitForTimeout(450);
  await shot(host, "房主-025-开局发牌");
  await host.waitForTimeout(1700);
  await shot(host, "房主-026-开局先手");
  done.push("建房、加入、加人机、开局");

  let k = 0;
  let refreshed = false;
  let spectated = false;
  let retries = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 8 * 60_000) {
    const hs = await snapOf(host);
    if (hs?.view?.phase === "FINISHED") break;
    let acted = false;
    for (const [p, who] of [[host, "房主"], [guest, "玩家"]] as const) {
      try {
        if (await step(p, who, k++)) { acted = true; await p.waitForTimeout(250); }
      } catch (e) {
        if (++retries > 40) throw e;
        if (retries <= 3) console.log("界面重试：", String(e).split("\n")[0]);
        await p.keyboard.press("Escape").catch(() => {});
        const close = p.locator(".gm-modal .gm-ghost:has-text('关闭')");
        if (await close.count()) await close.first().click().catch(() => {});
        await p.waitForTimeout(300);
      }
    }
    if (!refreshed && k > 12) {
      await guest.reload();
      await guest.getByTestId("gm-game").waitFor();
      refreshed = true;
      done.push("刷新回到座位");
    }
    if (!spectated && k > 16) {
      const late = await phone();
      await late.goto(url);
      await late.getByTestId("gm-name").waitFor();
      assert.ok(await late.locator(".gm-note").isVisible(), "局中打开链接应提示等下一局");
      await shot(late, "旁人-局中打开链接");
      await late.context().close();
      spectated = true;
      done.push("局中有人打开链接被挡住");
    }
    if (!acted) await host.waitForTimeout(400);
  }
  await host.waitForTimeout(700);
  await shot(host, "房主-075-结束横幅");
  await host.getByTestId("gm-final").waitFor({ timeout: 15_000 });
  await guest.getByTestId("gm-final").waitFor({ timeout: 15_000 });
  await shot(host, "房主-08-结算");
  await shot(guest, "玩家-08-结算");
  await checkLayout(host, "结算");
  done.push("打到结算");
  await host.getByTestId("gm-again").click();
  await host.getByTestId("gm-game").waitFor();
  await guest.getByTestId("gm-game").waitFor();
  done.push("再来一局");
} finally {
  await browser.close();
  server.kill();
}
const uniq = [...new Set(done)];
console.log("完成：" + uniq.join("、"));
console.log(layout.size ? "布局问题：\n" + [...layout].join("\n") : "布局：没有问题");
console.log(errors.length ? "控制台报错：\n" + [...new Set(errors)].join("\n") : "控制台：零报错");
if (layout.size || errors.length) process.exit(1);
