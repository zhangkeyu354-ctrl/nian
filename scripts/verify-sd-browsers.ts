// 璀璨宝石·对决浏览器验收：先 npm run build 再运行（npx tsx scripts/verify-sd-browsers.ts）。两部 390×844 手机，全部用界面点击：
//   建房、加入、开局、拿一条直线、用特权、补充棋盘、拿黄金扣牌（明牌 / 牌堆）、买牌、百搭放列、能力拿同色 / 拿对手的、
//   皇室卡、退回多余筹码、刷新回座位、局中有人打开链接被挡住、打到结算、再来一局；最后房主单独和人机再开一局看人机能走。
// 每一步检查：没有横向溢出、对局画面一屏放下、底栏按钮在屏幕内、牌不太小；控制台零报错（404 除外）。
// SD_SHOTS=1 时截图存到 docs/splendor/screens-duel/。SD_SMALL=1 用 360×740 的小屏再跑一遍。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";
import { assertUiShot } from "./screenshot-check.ts";
import { lines } from "../packages/splendor-duel/src/bot.ts";
import type { DuelView, Token } from "../packages/splendor-duel/src/index.ts";

const SIZE = process.env.SD_SMALL ? { width: 360, height: 740 } : { width: 390, height: 844 };
const PORT = 3393;
const base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(join(tmpdir(), "sd-verify-"));
const shots = process.env.SD_SHOTS === "1";
const shotDir = process.env.SD_SHOT_DIR ?? "docs/splendor/screens-duel";
if (shots) mkdirSync(shotDir, { recursive: true });

const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(PORT), DBD_DATA_DIR: join(data, "dbd"), SD_DATA_DIR: join(data, "sd"), GM_DATA_DIR: join(data, "gm") },
  stdio: process.env.SD_SERVER_LOG ? ["ignore", openSync(process.env.SD_SERVER_LOG, "w"), openSync(process.env.SD_SERVER_LOG, "a")] : "ignore",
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
    for (const b of Array.from(document.querySelectorAll<HTMLElement>(".gm-dock button, .sd-side button"))) {
      const r = b.getBoundingClientRect();
      if (r.width && (r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) out.push("按钮出界：" + b.textContent);
    }
    for (const c of Array.from(document.querySelectorAll<HTMLElement>(".sd-pyr .gm-card:not(.back)"))) {
      const w = c.offsetWidth;
      if (w && w < 44) { out.push(`牌太小（${w}px 宽，${c.className}，屏高 ${innerHeight}）`); break; }
    }
    const cell = document.querySelector<HTMLElement>(".sd-cell");
    if (cell && cell.offsetWidth < 30) out.push(`棋盘格太小（${cell.offsetWidth}px）`);
    return out;
  });
  for (const b of bad) layout.add(`${where}：${b}`);
}
type Snap = { mySeat: string | null; stage: string; view: DuelView | null };
const snapOf = async (p: Page): Promise<Snap | null> => JSON.parse((await p.evaluate(() => (window as unknown as { render_game_to_text?: () => string }).render_game_to_text?.() ?? "null")) || "null");

const seen = new Set<string>();
const once = async (p: Page, key: string, name: string) => { if (!seen.has(key)) { seen.add(key); await shot(p, name); } };
async function step(p: Page, who: string, k: number): Promise<boolean> {
  const s = await snapOf(p);
  const v = s?.view;
  if (!v || v.phase === "FINISHED" || v.turn !== v.me) return false;
  const me = v.players[v.me];
  const modal = p.locator(".gm-modal");
  switch (v.phase) {
    case "DISCARD":
      await p.locator(".gm-discard").waitFor({ timeout: 4000 });
      await once(p, "discard", `${who}-07-退回筹码`);
      for (let i = 0; i < 10 && !(await p.getByTestId("sd-discard").isEnabled()); i++) await p.locator(".gm-step button:enabled:has-text('＋')").first().click();
      await p.getByTestId("sd-discard").click();
      done.push("退回多余筹码");
      return true;
    case "JOKER":
      await once(p, "joker", `${who}-10-百搭放列`);
      await p.locator("[data-testid^=sd-joker-]").first().click();
      done.push("百搭放列");
      return true;
    case "STEAL":
      await once(p, "steal", `${who}-11-拿对手宝石`);
      await p.locator("[data-testid^=sd-steal-]").first().click();
      done.push("拿对手的宝石");
      return true;
    case "ROYAL":
      await once(p, "royal", `${who}-12-皇室卡`);
      await p.locator("[data-testid^=sd-royal-]").first().click();
      done.push("皇室卡");
      return true;
    case "MATCH":
      await once(p, "match", `${who}-13-能力拿同色`);
      await p.locator(".sd-cell.hint").first().click();
      if (await p.getByTestId("sd-pick").isVisible()) await p.getByTestId("sd-pick").click();
      done.push("能力拿同色");
      return true;
    case "TAKE_BOARD":
      await once(p, "takeboard", `${who}-14-皇室卡拿筹码`);
      await p.locator(".sd-cell.hint").first().click();
      if (await p.getByTestId("sd-pick").isVisible()) await p.getByTestId("sd-pick").click();
      done.push("皇室卡拿筹码");
      return true;
    case "TAKE_CF":
      await once(p, "takecf", `${who}-15-拿赝品商`);
      await p.locator("[data-testid^=sd-takecf-]").first().click();
      done.push("免费拿赝品商卡");
      return true;
    case "ENDPOWER":
      await once(p, "endpower", `${who}-16-回合结束能力`);
      await p.locator(".gm-modal .gm-act button").first().click();
      done.push("回合结束能力");
      return true;
    case "PEEK_DECK":
      await p.locator("[data-testid^=sd-peekdeck-]:enabled").last().click();
      done.push("偷看牌堆");
      return true;
    case "PEEK_CARD":
      await once(p, "peek", `${who}-17-偷看选牌`);
      await p.locator(".sd-peek-cards .gm-card").first().click();
      done.push("偷看后扣牌");
      return true;
    case "RESERVE":
      if (await p.getByTestId("sd-reserve-one").isVisible()) { await p.getByTestId("sd-reserve-one").click(); done.push("一次扣 2 张时只扣 1 张"); return true; }
      await p.locator(".sd-pyr .gm-card.sd-pickable:not(.back)").first().click();
      await modal.waitFor();
      await p.locator(".gm-modal .gm-primary").click();
      done.push("扣牌阶段点牌");
      return true;
  }
  await checkLayout(p, `${who} 对局`);
  await once(p, "game-" + who, `${who}-03-对局`);
  if (v.mustRefill) {
    await p.getByTestId("sd-refill").click();
    done.push("必须补充棋盘");
    return true;
  }
  // 用特权
  const priv = p.getByTestId("sd-priv");
  if (me.privileges > 0 && k % 3 === 1 && (await priv.isVisible())) {
    await priv.click();
    const cell = v.board.findIndex((t) => t && t !== "gold");
    await p.getByTestId("sd-cell-" + cell).click();
    await once(p, "priv", `${who}-08-用特权`);
    await p.getByTestId("sd-take").click();
    done.push("用特权");
    return true;
  }
  // 买赝品商卡
  const cfBuy = p.locator(".sd-cfrow .sd-cf.can");
  if ((await cfBuy.count()) && k % 3 === 0) {
    await cfBuy.first().click();
    await modal.waitFor();
    await once(p, "cfsheet", `${who}-18-赝品商面板`);
    await p.locator(".gm-modal .gm-primary").click();
    done.push("买赝品商卡");
    return true;
  }
  // 偶尔补充
  if (k % 9 === 4 && (await p.getByTestId("sd-refill").isEnabled())) {
    await p.getByTestId("sd-refill").click();
    done.push("补充棋盘");
    return true;
  }
  // 买得起就点开买
  const buyable = p.locator(".sd-pyr .gm-card:has(.gm-card-tag)");
  if ((await buyable.count()) && k % 4 !== 3) {
    await buyable.first().click();
    await modal.waitFor();
    await once(p, "sheet", `${who}-05-买牌面板`);
    await p.locator(".gm-modal .gm-primary").click();
    done.push("买牌");
    return true;
  }
  // 自己保留的买得起
  if (me.reserved.length && k % 5 === 1) {
    await p.locator(".gm-me-reserved .gm-card").first().click();
    await modal.waitFor();
    const buy = p.locator(".gm-modal .gm-primary");
    if (await buy.isEnabled()) { await buy.click(); done.push("买保留的牌"); return true; }
    await p.locator(".gm-modal .gm-ghost:has-text('关闭')").click();
  }
  // 拿黄金扣牌
  const hasGold = v.board.includes("gold");
  if (hasGold && me.reserved.length < 3 && k % 6 === 2) {
    if (k % 12 === 2) {
      await p.locator(".sd-pyr .gm-card.back").first().click();
      await modal.waitFor();
      await once(p, "deck", `${who}-06-盲扣牌堆`);
      await p.locator(".gm-modal .gm-primary").click();
      done.push("拿黄金盲扣牌堆");
    } else {
      await p.locator(".sd-pyr .gm-card:not(.back):not(.empty)").nth(k % 3).click();
      await modal.waitFor();
      await p.locator(".gm-modal button:has-text('拿 1 枚黄金')").click();
      done.push("拿黄金扣明牌");
    }
    return true;
  }
  // 拿一条直线：挑最长的那条（偶尔只拿 1 枚）
  const all = lines(v.board as (Token | null)[]).sort((a, b) => b.length - a.length);
  if (all.length) {
    const pick = all[k % 5 === 0 ? all.length - 1 : 0];
    for (const c of pick) await p.getByTestId("sd-cell-" + c).click();
    await once(p, "pick", `${who}-04-选直线`);
    await p.getByTestId("sd-take").click();
    done.push(pick.length === 3 ? "拿 3 枚一条线" : "拿宝石");
    return true;
  }
  if (hasGold && me.reserved.length < 3) {
    await p.getByTestId("sd-cell-" + v.board.indexOf("gold")).click();
    await p.getByTestId("sd-take").click();
    done.push("点黄金再扣牌");
    return true;
  }
  if (await p.getByTestId("sd-refill").isEnabled()) { await p.getByTestId("sd-refill").click(); return true; }
  await p.locator(".gm-dock button:has-text('跳过')").click();
  return true;
}

try {
  const host = await phone();
  const guest = await phone();
  await host.goto(base + "/?game=sd");
  await host.waitForURL(/room=/);
  const url = host.url();
  await shot(host, "房主-01-进房");
  await host.getByTestId("sd-name").fill("小张");
  await host.getByTestId("sd-claim").click();
  await host.getByTestId("sd-lobby").waitFor();
  await guest.goto(url);
  await guest.getByTestId("sd-name").fill("小月");
  await guest.getByTestId("sd-claim").click();
  await guest.getByTestId("sd-lobby").waitFor();
  await host.waitForTimeout(300);
  await shot(host, "房主-02-房间");
  await checkLayout(host, "房间");
  if (process.env.SD_CF) {
    await host.locator(".gm-switch").click();
    await guest.locator(".gm-switch.on").waitFor();
    await checkLayout(host, "房间（开赝品商）");
    await shot(guest, "玩家-02b-赝品商已开");
    done.push("开赝品商扩展");
  }
  await host.getByTestId("sd-start").click();
  await host.getByTestId("sd-game").waitFor();
  await guest.getByTestId("sd-game").waitFor();
  await host.waitForTimeout(500);
  await shot(host, "房主-025-开局发牌");
  await host.waitForTimeout(2000);
  await shot(host, "房主-026-开局先手");
  await shot(guest, "玩家-026-开局");
  done.push("建房、加入、开局");

  let k = 0;
  let refreshed = false;
  let spectated = false;
  let fails = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 9 * 60_000) {
    const hs = await snapOf(host);
    if (hs?.view?.phase === "FINISHED") break;
    let acted = false;
    for (const [p, who] of [[host, "房主"], [guest, "玩家"]] as const) {
      try {
        if (await step(p, who, k++)) { acted = true; await p.waitForTimeout(250); }
      } catch (e) {
        fails++;
        if (fails <= 3) console.log("界面重试：", String(e).split("\n")[0]);
        if (fails > 40) throw e;
        await p.keyboard.press("Escape").catch(() => {});
        const close = p.locator(".gm-modal .gm-ghost:has-text('关闭')");
        if (await close.count()) await close.first().click().catch(() => {});
        await p.waitForTimeout(300);
      }
    }
    if (!refreshed && k > 14) {
      await guest.reload();
      await guest.getByTestId("sd-game").waitFor();
      refreshed = true;
      done.push("刷新回到座位");
    }
    if (!spectated && k > 20) {
      const late = await phone();
      await late.goto(url);
      await late.getByTestId("sd-name").waitFor();
      assert.ok(await late.locator(".gm-note").isVisible(), "局中打开链接应提示等下一局");
      await late.context().close();
      spectated = true;
      done.push("局中有人打开链接被挡住");
    }
    if (!acted) await host.waitForTimeout(400);
  }
  await host.waitForTimeout(700);
  await shot(host, "房主-075-结束横幅");
  await host.getByTestId("sd-final").waitFor({ timeout: 15_000 });
  await guest.getByTestId("sd-final").waitFor({ timeout: 15_000 });
  await shot(host, "房主-08-结算");
  await shot(guest, "玩家-08-结算");
  await checkLayout(host, "结算");
  done.push("打到结算");
  await host.getByTestId("sd-again").click();
  await host.getByTestId("sd-game").waitFor();
  await guest.getByTestId("sd-game").waitFor();
  done.push("再来一局");

  // 单人和人机：开新房，加人机，看人机能自己走几步
  const solo = await phone();
  await solo.goto(base + "/?game=sd");
  await solo.waitForURL(/room=/);
  await solo.getByTestId("sd-name").fill("阿北");
  await solo.getByTestId("sd-claim").click();
  await solo.getByTestId("sd-add-bot").click();
  await solo.waitForTimeout(300);
  await solo.getByTestId("sd-start").click();
  await solo.getByTestId("sd-game").waitFor();
  let botMoved = false;
  for (let i = 0; i < 40 && !botMoved; i++) {
    const s = await snapOf(solo);
    if (s?.view?.log.some((e) => "by" in e && e.by !== s.view!.me)) botMoved = true;
    else { await step(solo, "单人", i).catch(() => {}); await solo.waitForTimeout(500); }
  }
  assert.ok(botMoved, "人机应该会自己行动");
  await shot(solo, "单人-人机行动后");
  done.push("和人机对战");
} finally {
  await browser.close();
  server.kill();
}
const uniq = [...new Set(done)];
console.log("完成：" + uniq.join("、"));
console.log(layout.size ? "布局问题：\n" + [...layout].join("\n") : "布局：没有问题");
console.log(errors.length ? "控制台报错：\n" + [...new Set(errors)].join("\n") : "控制台：零报错");
if (layout.size || errors.length) process.exit(1);
