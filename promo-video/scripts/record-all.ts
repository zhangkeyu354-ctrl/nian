/**
 * 「再来一局」宣传片 · 阶段一：真实网站多浏览器录制脚本
 *
 * 运行方式（在仓库根目录下）：
 *   npx tsx promo-video/scripts/record-all.ts
 *   npx tsx promo-video/scripts/record-all.ts --only=lt,un   # 只重录指定片段
 *
 * 严格遵循指令：
 * - 只连本地前端（npm run dev -> 127.0.0.1:5173）+ 本地后端（npm run server -> 127.0.0.1:3000）
 * - 手机视口 390×844，deviceScaleFactor 3（1170×2532 高清录制）
 * - 多浏览器 context 真实联机对战，全部由真实玩家昵称入座（无 AI 假界面）
 * - 每个片段导出一张关键帧截图到 promo-video/keyframes/，视频保存到 promo-video/recordings/
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { createGame, reduce } from "../../packages/game-engine/src/index.ts";
import { BASE_WORDS, createWM, DECK_VERSION } from "../../packages/word-mahjong/src/index.ts";
import type { GameState } from "../../packages/shared/src/types.ts";
import { clickUI } from "../../scripts/hotseat-driver.ts";
import { waitForBoardImages } from "../../scripts/screenshot-check.ts";

async function findFreePort(): Promise<number> {
  const srv = createServer();
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  const port = (srv.address() as { port: number }).port;
  await new Promise<void>((r) => srv.close(() => r()));
  return port;
}

const VIEWPORT = { width: 390, height: 844 };
const VIDEO_SIZE = { width: 1170, height: 2532 }; // 390*3 x 844*3
const API_PORT = await findFreePort();
const DEV_PORT = await findFreePort();
const DEV_BASE = `http://127.0.0.1:${DEV_PORT}`;
const API_BASE = `http://127.0.0.1:${API_PORT}`;

const ROOT_OUT = resolve("promo-video");
const REC_DIR = join(ROOT_OUT, "recordings");
const KEY_DIR = join(ROOT_OUT, "keyframes");
const TMP_VIDEO_DIR = join(ROOT_OUT, ".tmp", "raw-videos");
mkdirSync(REC_DIR, { recursive: true });
mkdirSync(KEY_DIR, { recursive: true });
mkdirSync(TMP_VIDEO_DIR, { recursive: true });

const onlyArg = process.argv.find((a) => a.startsWith("--only="))?.slice("--only=".length);
const ONLY = onlyArg ? new Set(onlyArg.split(",").map((s) => s.trim()).filter(Boolean)) : null;
const shouldRun = (id: string) => !ONLY || ONLY.has(id);

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface ClipMeta {
  id: string;
  title: string;
  video?: string;
  keyframe: string;
  durationMs?: number;
  keyframeAtMs?: number;
  note?: string;
}

const manifestPath = join(REC_DIR, "manifest.json");
const manifest: Record<string, ClipMeta> = existsSync(manifestPath)
  ? JSON.parse(readFileSync(manifestPath, "utf8"))
  : {};
function saveManifest() {
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}

// ---------- 本地前后端进程管理 ----------
const tempDataRoot = mkdtempSync(join(tmpdir(), "promo-video-data-"));
const seedFile = join(tempDataRoot, "next-seed.json");

function setNextSeed(cfg: { seed: number; start?: number; players?: number }) {
  writeFileSync(seedFile, JSON.stringify(cfg));
}
function clearNextSeed() {
  rmSync(seedFile, { force: true });
}

async function waitHttp(url: string, label: string, timeoutMs = 45000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await delay(300);
  }
  throw new Error(`${label} 启动超时 (${url})`);
}

async function startLocalStack(): Promise<{ stop: () => void }> {
  const hookUrl = pathToFileURL(resolve("promo-video/scripts/seed-hook.mjs")).href;
  const env: Record<string, string> = {
    ...(process.env as Record<string, string>),
    PORT: String(API_PORT),
    PROMO_API_PORT: String(API_PORT),
    PROMO_DEV_PORT: String(DEV_PORT),
    HOST: "127.0.0.1",
    DBD_ALLOW_FIXED_SEED: "1",
    WT_DISABLE: "1",
    PROMO_SEED_FILE: seedFile,
  };
  for (const k of ["SK", "DU", "SS", "DBD", "RK", "DM", "MA", "CN", "RR", "XB", "DP", "KB", "ND", "TA", "BF", "LT", "WM", "CB", "UN", "DC", "PARTY"]) {
    env[`${k}_DATA_DIR`] = join(tempDataRoot, k.toLowerCase());
  }

  console.log(`启动本地后端 (${API_BASE})...`);
  const server: ChildProcess = spawn(
    process.execPath,
    ["--import", "tsx", "--import", hookUrl, "apps/server/src/main.ts"],
    { env, stdio: ["ignore", "pipe", "pipe"] },
  );
  server.stderr?.on("data", (d) => {
    const t = String(d).trim();
    if (t && !/ExperimentalWarning/.test(t)) console.error("[server]", t);
  });
  await waitHttp(`${API_BASE}/api/health`, "本地后端");

  console.log(`启动本地前端 Vite dev (${DEV_BASE})...`);
  const viteBin = resolve("node_modules/vite/bin/vite.js");
  const web: ChildProcess = spawn(
    process.execPath,
    [viteBin, "--config", "promo-video/scripts/vite.promo.config.ts"],
    { env, stdio: ["ignore", "pipe", "pipe"] },
  );
  web.stderr?.on("data", (d) => {
    const t = String(d).trim();
    if (t && !/ExperimentalWarning|INEFFECTIVE_DYNAMIC_IMPORT/.test(t)) console.error("[vite]", t);
  });
  await waitHttp(`${DEV_BASE}/`, "本地前端");
  console.log("本地前后端均已就绪！\n");

  return {
    stop: () => {
      try { web.kill(); } catch {}
      try { server.kill(); } catch {}
    },
  };
}

// ---------- 浏览器辅助工具 ----------
async function helperPhone(browser: Browser, nickname?: string): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    permissions: ["microphone"],
  });
  if (nickname) {
    await ctx.addInitScript((n) => {
      try {
        localStorage.setItem("zl:nickname", n);
        localStorage.setItem("party-name", n);
      } catch {}
    }, nickname);
  }
  const page = await ctx.newPage();
  return { ctx, page };
}

interface RecorderHandle {
  ctx: BrowserContext;
  page: Page;
  captureKeyframe: (id: string) => Promise<number>;
  finish: (id: string, title: string, keyframeAtMs: number, note?: string) => Promise<void>;
}

async function openRecorder(
  browser: Browser,
  url: string,
  opts: {
    storageState?: Awaited<ReturnType<BrowserContext["storageState"]>>;
    initLocalStorage?: Record<string, string>;
  } = {},
): Promise<RecorderHandle> {
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    permissions: ["microphone"],
    storageState: opts.storageState,
    recordVideo: { dir: TMP_VIDEO_DIR, size: VIDEO_SIZE },
  });
  if (opts.initLocalStorage) {
    await ctx.addInitScript((kv) => {
      try {
        for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v);
      } catch {}
    }, opts.initLocalStorage);
  }
  const startedAt = Date.now();
  const page = await ctx.newPage();
  await page.goto(url);
  const video = page.video()!;

  return {
    ctx,
    page,
    captureKeyframe: async (id: string) => {
      const at = Date.now() - startedAt;
      await page.screenshot({ path: join(KEY_DIR, `${id}.png`), fullPage: false });
      return at;
    },
    finish: async (id: string, title: string, keyframeAtMs: number, note?: string) => {
      const durationMs = Date.now() - startedAt;
      const outVideo = join(REC_DIR, `${id}.webm`);
      await ctx.close();
      await video.saveAs(outVideo);
      try { await video.delete(); } catch {}
      manifest[id] = {
        id,
        title,
        video: `recordings/${id}.webm`,
        keyframe: `keyframes/${id}.png`,
        durationMs,
        keyframeAtMs,
        note,
      };
      saveManifest();
      console.log(`✓ [${id}] ${title} 已导出 (${(durationMs / 1000).toFixed(1)}s, 关键帧 @ ${(keyframeAtMs / 1000).toFixed(1)}s)`);
    },
  };
}

/** 将某个已入座的辅助手机无缝切换到 3x 高清录屏 context（按 token 自动重连回原座位） */
async function promoteToRecorder(
  browser: Browser,
  helper: { ctx: BrowserContext; page: Page },
  extraLocalStorage?: Record<string, string>,
): Promise<RecorderHandle> {
  const url = helper.page.url();
  const state = await helper.ctx.storageState();
  await helper.ctx.close();
  return openRecorder(browser, url, { storageState: state, initLocalStorage: extraLocalStorage });
}

async function until<T>(fn: () => Promise<T | null | undefined | false>, label: string, timeoutMs = 25000): Promise<T> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const v = await fn();
      if (v) return v;
    } catch {}
    await delay(140);
  }
  throw new Error(`等待超时：${label}`);
}

// ============================================================================
// 0. 大厅整页长截图（全部 39 款游戏封面）
// ============================================================================
async function recordHall(browser: Browser) {
  console.log("▶ [00-hall] 截取大厅 39 款游戏整页长截图...");
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  const page = await ctx.newPage();
  await page.goto(`${DEV_BASE}/`);
  await page.locator(".cart").first().waitFor({ timeout: 20000 });
  await delay(1500);

  const totalHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= totalHeight + 900; y += 420) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await delay(220);
  }
  await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll<HTMLImageElement>(".cart img")];
    await Promise.all(
      imgs.map((img) =>
        img.complete ? img.decode().catch(() => {}) : new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 2500); }),
      ),
    );
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await delay(800);

  const cartCount = await page.locator(".cart").count();
  const fullOut = join(REC_DIR, "00-hall-full.png");
  const keyOut = join(KEY_DIR, "00-hall.png");
  await page.screenshot({ path: fullOut, fullPage: true });
  await page.screenshot({ path: keyOut, fullPage: false });
  await ctx.close();

  manifest["00-hall"] = {
    id: "00-hall",
    title: `大厅整页长截图（共 ${cartCount} 款游戏）`,
    video: "recordings/00-hall-full.png",
    keyframe: "keyframes/00-hall.png",
    note: `390×844 @3x 长截图，实测 ${cartCount} 张游戏卡带`,
  };
  saveManifest();
  console.log(`✓ [00-hall] 大厅长截图已导出（${cartCount} 款游戏）`);
}

// ============================================================================
// 1. 骗子酒馆：有人喊「骗子！」→ 翻牌揭穿的瞬间
// ============================================================================
async function recordLT(browser: Browser) {
  console.log("▶ [01-lt] 录制骗子酒馆：扣牌吹牛 → 喊「骗子！」翻牌揭穿...");
  const names = ["阿猫", "小熊", "橙子", "松果"];
  const helpers = await Promise.all(names.map((n) => helperPhone(browser, n)));
  try {
    const host = helpers[0].page;
    await host.goto(`${DEV_BASE}/?game=lt`);
    await host.waitForURL(/room=/);
    const roomUrl = host.url();

    for (let i = 0; i < 4; i++) {
      const p = helpers[i].page;
      if (i > 0) await p.goto(roomUrl);
      await p.getByTestId("lt-name").fill(names[i]);
      await p.getByTestId("lt-claim").click();
      await p.getByTestId("lt-lobby").waitFor();
    }

    await host.getByTestId("lt-start").click();
    for (const h of helpers) await h.page.getByTestId("lt-game").waitFor();

    const snapOf = (p: Page) => p.evaluate(() => JSON.parse((window as any).render_game_to_text?.() ?? "null"));
    // 找当前先手座位对应的 helper
    const pageBySeat = new Map<number, { ctx: BrowserContext; page: Page }>();
    for (const h of helpers) {
      const s = await snapOf(h.page);
      pageBySeat.set(s.view.me, h);
    }

    const s0 = await snapOf(host);
    const seat0: number = s0.view.turn;
    const seat1 = (seat0 + 1) % 4;
    const seat2 = (seat0 + 2) % 4;

    // 第一位先扣 1 张牌热场
    const p0 = pageBySeat.get(seat0)!.page;
    await p0.getByTestId("lt-card").first().click();
    await p0.getByTestId("lt-play").click();
    await until(async () => (await snapOf(host))?.view?.turn === seat1, "轮到第二位");

    // 把第三位（即将喊「骗子！」揭穿的人）升级为 3x 录制视角
    const rec = await promoteToRecorder(browser, pageBySeat.get(seat2)!);
    await rec.page.getByTestId("lt-game").waitFor();
    await delay(650);

    // 第二位故意挑 2 张假牌（不是当前目标牌也不是小丑）扣到桌上
    const p1 = pageBySeat.get(seat1)!.page;
    const v1 = (await snapOf(p1)).view;
    const fakeIndices: number[] = [];
    v1.hand.forEach((c: { kind: string }, idx: number) => {
      if (c.kind !== v1.order && c.kind !== "J" && fakeIndices.length < 2) fakeIndices.push(idx);
    });
    const toPlay = fakeIndices.length > 0 ? fakeIndices : [0, 1];
    for (const idx of toPlay) {
      await p1.getByTestId("lt-card").nth(idx).click();
      await delay(160);
    }
    await p1.getByTestId("lt-play").click();

    // 等录制端轮到自己，稍作停顿后点击「揭穿 / 骗子！」
    await until(async () => (await snapOf(rec.page))?.view?.turn === seat2, "轮到录制者揭穿");
    await delay(750);
    await rec.page.getByTestId("lt-call").click();

    // 等待揭晓弹窗逐张翻牌、亮出「XX在吹牛！」与试毒酒杯
    await rec.page.locator(".lt-verdict.show").waitFor({ timeout: 10000 });
    await delay(1400); // 让酒杯试毒结果也亮出来
    const kfAt = await rec.captureKeyframe("01-lt");
    await delay(1100);
    await rec.finish("01-lt", "骗子酒馆：翻牌揭穿瞬间", kfAt, "4 真人入座，上家扣假牌后揭穿翻牌");
  } finally {
    for (const h of helpers) await h.ctx.close().catch(() => {});
  }
}

// ============================================================================
// 2. 黎明杀机：地图全景 → 掷骰 → 屠夫移动或救人的动作反馈
// ============================================================================
async function recordDBD(browser: Browser) {
  console.log("▶ [02-dbd] 录制黎明杀机：地图全景 → 掷骰 → 屠夫搬运挂钩反馈...");
  const replay = JSON.parse(readFileSync("docs/phase1/games/4111.replay.json", "utf8"));
  const names = ["阿猫", "小熊", "橙子", "松果", "栗子"];
  const helpers = await Promise.all(names.map((n) => helperPhone(browser, n)));
  try {
    for (const h of helpers) {
      await h.ctx.addInitScript(() => {
        localStorage.setItem(
          "dbd-visual-settings",
          JSON.stringify({ animations: true, art: true, sound: false, vibration: false }),
        );
      });
    }

    const host = helpers[0].page;
    const preset = [replay.options.mapId, ...replay.options.survivors, replay.options.killer].join(",");
    await host.goto(`${DEV_BASE}/?online=1&seed=${replay.options.seed}&preset=${preset}`);
    await host.getByTestId("create-room").click();
    await host.waitForURL(/room=/);
    const code = new URL(host.url()).searchParams.get("room")!;
    await host.getByTestId("invite").waitFor();

    let full: GameState = createGame(replay.options);
    const seats = [...new Set(Object.values(full.actors).map((a) => a.ownerId))];
    const order = [
      ...seats.filter((s) => full.actors[s]?.side !== "killer"),
      seats.find((s) => full.actors[s]?.side === "killer")!,
    ];

    const seatHelper = new Map<string, { ctx: BrowserContext; page: Page }>();
    for (const [i, seatId] of order.entries()) {
      const h = helpers[i];
      if (i !== 0) await h.page.goto(`${DEV_BASE}/?room=${code}`);
      await h.page.getByTestId("player-name").fill(names[i]);
      await h.page.getByTestId("seat-" + seatId).click();
      await h.page.getByTestId("board").waitFor();
      seatHelper.set(seatId, h);
    }

    const drainPage = async (p: Page) => {
      for (let i = 0; i < 60; i++) {
        const dice = p.getByTestId("ack-dice");
        const fb = p.getByTestId("ack-feedback");
        if (await dice.count()) await dice.click({ timeout: 1200 }).catch(() => {});
        else if (await fb.count()) await fb.click({ timeout: 1200 }).catch(() => {});
        else if (await p.locator(".dice-overlay").count()) await delay(80);
        else return;
      }
    };
    const stateText = async (p: Page) => JSON.parse(await p.evaluate(() => (window as any).render_game_to_text()));

    // 快进前 83 步（0..82），到达杀手移动 -> 抱起逃生者 -> 掷骰检定 -> 搬运挂钩前夕
    console.log("  快进黎明杀机对局至第 83 步高潮前...");
    const CLIMAX_START = 83;
    for (let i = 0; i < CLIMAX_START; i++) {
      const c = replay.commands[i];
      for (const h of seatHelper.values()) await drainPage(h.page);
      const ownerId = full.actors[c.actorId].ownerId;
      await clickUI(seatHelper.get(ownerId)!.page, c);
      full = reduce(full, c);
      for (const h of seatHelper.values()) {
        await until(async () => (await stateText(h.page))?.online?.version === i + 1, `DBD 同步命令 ${i}`);
      }
    }
    for (const h of seatHelper.values()) await drainPage(h.page);

    // 将杀手视角升级为 3x 高清录制器
    const killerOwnerId = full.actors[full.killerId].ownerId;
    const killerHelper = seatHelper.get(killerOwnerId)!;
    seatHelper.delete(killerOwnerId);
    const rec = await promoteToRecorder(browser, killerHelper, {
      "dbd-visual-settings": JSON.stringify({ animations: true, art: true, sound: false, vibration: false }),
    });
    await rec.page.getByTestId("board").waitFor();
    await waitForBoardImages(rec.page);
    await drainPage(rec.page);

    // 镜头 1：展示完整地图全景
    const resetMapBtn = rec.page.getByLabel("复位地图", { exact: true });
    if (await resetMapBtn.count()) {
      await resetMapBtn.click();
      await delay(1000);
    }
    const backToAct = rec.page.getByLabel("返回行动", { exact: true });
    if (await backToAct.count()) {
      await backToAct.click();
      await delay(300);
    }

    // 镜头 2 & 3：推进 83（杀手移动）、84（抱人）、85（选搬运路线+危险骰）、86（逃生者掷骰 -> 搬运挂钩大反馈！）
    let kfAt = 0;
    for (let i = CLIMAX_START; i <= 86; i++) {
      const c = replay.commands[i];
      const ownerId = full.actors[c.actorId].ownerId;
      const activePage = ownerId === killerOwnerId ? rec.page : seatHelper.get(ownerId)!.page;
      await clickUI(activePage, c);
      full = reduce(full, c);

      if (i === 83) {
        // 让杀手棋子沿路线移动动画完整呈现
        await delay(750);
      } else if (i === 86) {
        // 掷骰发生！全员同时看到黑/红骰子翻滚动画
        await rec.page.locator(".dice-overlay, [data-testid='ack-dice']").first().waitFor({ timeout: 8000 });
        await delay(1150); // 让骰子翻滚落定
        if (await rec.page.getByTestId("ack-dice").count()) {
          await rec.page.getByTestId("ack-dice").click().catch(() => {});
        }
        for (const h of seatHelper.values()) await drainPage(h.page);
        // 紧接着弹出搬运移动与挂上钩子的重大动作反馈
        await rec.page.locator("[data-testid='major-notice'], [data-testid='ack-feedback']").first().waitFor({ timeout: 6000 }).catch(() => {});
        await delay(450);
        kfAt = await rec.captureKeyframe("02-dbd");
        await delay(1000);
      } else {
        await delay(350);
      }
      for (const h of seatHelper.values()) await drainPage(h.page);
      if (i < 86) await drainPage(rec.page);
    }

    if (!kfAt) kfAt = await rec.captureKeyframe("02-dbd");
    await rec.finish("02-dbd", "黎明杀机：全景→掷骰→屠夫挂钩反馈", kfAt, "5 人联机真实回放 83-86 步");
  } finally {
    for (const h of helpers) await h.ctx.close().catch(() => {});
  }
}

// ============================================================================
// 3. 魔法运动员：赛道上几名选手连续掷骰、技能触发、冲线
// ============================================================================
async function recordMA(browser: Browser) {
  console.log("▶ [03-ma] 录制魔法运动员：连续掷骰、技能触发、冲线...");
  const names = ["阿猫", "小熊", "橙子", "松果"];
  const helpers = await Promise.all(names.map((n) => helperPhone(browser, n)));
  try {
    const host = helpers[0].page;
    await host.goto(`${DEV_BASE}/?game=ma`);
    await host.getByTestId("ma-create").click();
    await host.waitForURL(/room=/);
    const roomUrl = host.url();

    for (let i = 0; i < 4; i++) {
      const p = helpers[i].page;
      if (i > 0) await p.goto(roomUrl);
      await p.getByTestId("ma-name").fill(names[i]);
      await p.getByTestId("ma-claim").click();
      await p.getByTestId("ma-code").waitFor();
    }

    // 用随机发牌跳过冗长选秀，直接开赛
    await host.getByTestId("ma-deal-random").click();
    await host.getByTestId("ma-start").click();

    const stepMA = async (pages: Page[]): Promise<"pick" | "opt" | false> => {
      for (const p of pages) {
        const ok = p.getByTestId("ma-twist-ok");
        if (await ok.isVisible().catch(() => false)) {
          await ok.click().catch(() => {});
          return "opt";
        }
        const confirm = p.locator('[data-testid="ma-choose-confirm"]:not(.sending):not(:disabled)');
        if (await confirm.count()) {
          await confirm.click().catch(() => {});
          return "opt";
        }
        const allOptions = p
          .locator(".ma-decide.you .ma-options button:not(.sending):not(:disabled), .ma-cc.you .ma-options button:not(.sending):not(:disabled)")
          .filter({ visible: true });
        if (await allOptions.count()) {
          await allOptions.first().click({ timeout: 1500 }).catch(() => {});
          return "opt";
        }
        const pick = p.locator('[data-testid^="pick-"]:not(.sending):not(:disabled)', { hasText: /选它|派它上场/ }).first();
        if ((await pick.count()) && !(await p.locator(".ma-banner", { hasText: "你派出了" }).count())) {
          await pick.click({ timeout: 1500 }).catch(() => {});
          return "pick";
        }
      }
      return false;
    };

    // 先推进选人与前中段赛程（约 11 次掷骰/技能操作），直到选手们逼近终点线但尚未冲线
    let raceOpts = 0;
    for (let guard = 0; guard < 400 && raceOpts < 11; guard++) {
      if (await host.locator(".ma-ov-stats").isVisible().catch(() => false)) break;
      const res = await stepMA(helpers.map((h) => h.page));
      if (res === "opt") raceOpts++;
      await delay(res ? 140 : 120);
    }

    // 切换房主视角到 3x 高清录制器，录制中后段连续掷骰、技能触发直到冲线！
    const rec = await promoteToRecorder(browser, helpers[0]);
    await rec.page.locator(".ma-game").waitFor({ timeout: 15000 });
    await delay(450);

    const activePages = [rec.page, helpers[1].page, helpers[2].page, helpers[3].page];
    let recOpts = 0;
    let kfAt = 0;
    const isCleanFrame = async () =>
      rec.page.evaluate(() => {
        const txt = document.body.innerText || "";
        return !txt.includes("动画播放中") && !txt.includes("点屏幕跳过动画") && !document.querySelector(".ma-ov-die");
      });
    const recLoopStart = Date.now();
    for (let guard = 0; guard < 360; guard++) {
      const podium = await rec.page.locator(".ma-ov-podium").isVisible().catch(() => false);
      const stats = await rec.page.locator(".ma-ov-stats").isVisible().catch(() => false);
      if (podium || stats) {
        await delay(350);
        if (!kfAt && (await isCleanFrame())) kfAt = await rec.captureKeyframe("03-ma");
        if (stats) {
          await delay(900);
          break;
        }
      }
      const res = await stepMA(activePages);
      if (res === "opt") {
        recOpts++;
        await delay(380);
      } else {
        await delay(150);
      }
      if (Date.now() - recLoopStart > 16000 && kfAt) break;
    }

    if (!kfAt) kfAt = await rec.captureKeyframe("03-ma");
    await rec.finish("03-ma", "魔法运动员：连续掷骰、技能触发与冲线", kfAt, "4 人联机第 1 场冲线领奖台");
  } finally {
    for (const h of helpers) await h.ctx.close().catch(() => {});
  }
}

// ============================================================================
// 4. 文字麻将：手牌拖动 → 喊胡 → 大家投票通过
// ============================================================================
async function recordWM(browser: Browser) {
  console.log("▶ [04-wm] 录制文字麻将：手牌拖动 → 喊胡 → 大家投票通过...");
  const names = ["阿猫", "小熊", "橙子", "松果"];
  const helpers = await Promise.all(names.map((n) => helperPhone(browser, n)));
  try {
    const host = helpers[0].page;
    await host.goto(`${DEV_BASE}/?game=wm`);
    await host.getByTestId("wm-name").waitFor({ timeout: 20000 });
    const roomUrl = host.url();

    for (let i = 0; i < 4; i++) {
      const p = helpers[i].page;
      if (i > 0) await p.goto(roomUrl);
      await p.getByTestId("wm-name").fill(names[i]);
      await p.getByTestId("wm-claim").click();
      await p.getByTestId("wm-lobby").waitFor();
    }

    await host.getByTestId("wm-set-specials-off").click();
    await delay(250);
    // 已按 DECK_VERSION=4 实测锁定的 7/7 全常用真词种子 seed=13997
    const wmSeed = 13997;
    const wmWords = ["这时", "出去", "只有", "人们", "太好", "一个", "起来"];

    setNextSeed({ seed: wmSeed, start: 0, players: 4 });
    await host.getByTestId("wm-start").click();
    for (const h of helpers) await h.page.getByTestId("wm-game").waitFor();
    clearNextSeed();

    // 切换阿猫为 3x 高清录制视角
    const rec = await promoteToRecorder(browser, helpers[0]);
    await rec.page.getByTestId("wm-game").waitFor();
    await delay(550);

    // 动作 1：在手牌区平滑拖动字块排顺序（Q 弹字块探出眼睛 + FLIP 滑动）
    const dragHandTile = async (from: number, to: number) => {
      const tiles = rec.page.locator(".wm-hand .wm-drag");
      const a = (await tiles.nth(from).boundingBox())!;
      const b = (await tiles.nth(to).boundingBox())!;
      await rec.page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await rec.page.mouse.down();
      const steps = 16;
      for (let s = 1; s <= steps; s++) {
        await rec.page.mouse.move(
          a.x + a.width / 2 + ((b.x - a.x) * s) / steps,
          a.y + a.height / 2 + ((b.y - a.y) * s) / steps,
        );
        await delay(22);
      }
      await delay(100);
      await rec.page.mouse.up();
      await delay(320);
    };
    await dragHandTile(0, 5);
    await dragHandTile(9, 2);

    // 动作 2：点「胡」，切到「七小对」，排成 7 个真实好词并「交给全桌审判」
    await rec.page.getByTestId("wm-hu").click();
    await rec.page.getByTestId("wm-arrange").waitFor();
    await rec.page.getByTestId("wm-mode-pairs").click();
    await delay(200);

    const targetChars = [...wmWords.join("")];
    for (let pos = 0; pos < targetChars.length; pos++) {
      const cur = await rec.page.locator(".wm-arrange .wm-slot").evaluateAll((els) =>
        els.map((el) => (el.textContent ?? "").trim()[0] ?? ""),
      );
      if (cur[pos] === targetChars[pos]) continue;
      const j = cur.findIndex((ch, idx) => idx > pos && ch === targetChars[pos]);
      if (j > pos) {
        await rec.page.locator(`.wm-arrange .wm-slot[data-slot="${j}"]`).click();
        await rec.page.locator(`.wm-arrange .wm-slot[data-slot="${pos}"]`).click();
      }
    }
    await delay(450);
    await rec.page.getByTestId("wm-declare").click();

    // 「胡」字大红印章砸下瞬间截关键帧！
    await rec.page.locator(".wm-stamp").waitFor({ timeout: 5000 }).catch(() => {});
    await delay(240);
    const kfAt = await rec.captureKeyframe("04-wm");

    // 其余三位朋友依次投票「准了」
    await delay(450);
    for (let i = 1; i < 4; i++) {
      await helpers[i].page.getByTestId("wm-vote-yes").waitFor({ timeout: 10000 });
      await helpers[i].page.getByTestId("wm-vote-yes").click();
      await delay(260);
    }

    // 「准了」印章盖下 → 进入作文本「优」字结算完整亮出 14 个字
    await rec.page.getByTestId("wm-final").waitFor({ timeout: 10000 });
    await delay(2350);
    await rec.finish("04-wm", "文字麻将：拖动排牌→喊胡盖章→全票通过", kfAt, `7 个常用双字词：${wmWords.join(" ")}`);
  } finally {
    clearNextSeed();
    for (const h of helpers) await h.ctx.close().catch(() => {});
  }
}

// ============================================================================
// 5. 截码战：提交密码 → 对方猜对或猜错的揭晓瞬间
// ============================================================================
async function recordDC(browser: Browser) {
  console.log("▶ [05-dc] 录制截码战：锁定密码 → 截获与解码揭晓瞬间...");
  const names = ["阿猫", "小熊", "橙子", "松果"];
  const helpers = await Promise.all(names.map((n) => helperPhone(browser, n)));
  const CLUE_BANK = [
    "深夜食堂", "朋友圈", "放学路上", "冰镇快乐", "电影散场", "旧照片",
    "闹钟响了", "热气腾腾", "最后一排", "夏天傍晚", "爆米花", "老街口",
    "周末赖床", "捉迷藏", "口袋里", "下雪天", "旋转木马", "耳机里",
  ];
  let bankIdx = 0;

  try {
    const host = helpers[0].page;
    await host.goto(`${DEV_BASE}/?game=dc`);
    await host.locator("input").first().fill(names[0]);
    await host.click("text=创建房间");
    await host.waitForURL(/room=/);
    const roomUrl = host.url();

    // 从默认 6 人调成 4 人
    await host.click('[aria-label="减少人数"]');
    await host.click('[aria-label="减少人数"]');

    for (let i = 1; i < 4; i++) {
      const p = helpers[i].page;
      await p.goto(roomUrl);
      await p.locator("input").first().fill(names[i]);
      await p.click("button:has-text('入座')");
      await p.waitForSelector(".dc-teams");
    }
    for (const h of helpers) await h.page.click(".dc-dock-lobby >> text=准备");
    await delay(300);
    await host.click(".dc-dock-lobby >> text=开始");
    for (const h of helpers) await h.page.waitForSelector(".dc-keys");

    const submitCluesAndReadCodes = async () => {
      const codes: Array<number[] | null> = [null, null, null, null];
      for (const h of helpers) await h.page.waitForSelector(".dc-stage");
      await delay(250);
      for (let i = 0; i < 4; i++) {
        const p = helpers[i].page;
        if (await p.locator(".dc-clue-form").count()) {
          const myWords = await p.locator(".dc-keys .dc-key b").allTextContents();
          codes[i] = (await p.locator(".dc-code-card span").allTextContents()).map((s) => Number(s.trim()));
          const inputs = p.locator(".dc-clue-form input");
          for (let k = 0; k < 3; k++) {
            let phrase = CLUE_BANK[bankIdx++ % CLUE_BANK.length];
            while (myWords.some((w) => phrase.includes(w))) phrase = CLUE_BANK[bankIdx++ % CLUE_BANK.length];
            await inputs.nth(k).fill(phrase);
          }
          await p.click("text=发送情报");
        }
      }
      await host.waitForSelector(".dc-picker, .dc-guess", { timeout: 8000 });
      return codes;
    };

    const pickDigitsAndLock = async (p: Page, digits: number[], pauseMs = 80) => {
      const picker = p.locator(".dc-picker");
      if (!(await picker.count())) return false;
      if (await picker.locator("li").first().locator(".ds button").first().isDisabled()) return false;
      const lock = p.locator(".dc-dock .dc-primary");
      for (let r = 0; r < 3; r++) {
        await picker.locator("li").nth(r).locator(".ds button").nth(digits[r] - 1).click();
        await delay(pauseMs);
      }
      await delay(pauseMs);
      if (await lock.isEnabled()) {
        await lock.click();
        return true;
      }
      return false;
    };

    // 第 1 轮快速完成，进入有「截获对手」的第 2 轮
    const r1Codes = await submitCluesAndReadCodes();
    const r1WhiteCode = r1Codes[0] ?? r1Codes[2] ?? [1, 2, 3];
    const r1BlackCode = r1Codes[1] ?? r1Codes[3] ?? [2, 3, 4];
    for (let i = 0; i < 4; i++) {
      const p = helpers[i].page;
      const tab = p.locator(".dc-tabs button", { hasText: "解码我队" });
      if (await tab.count()) await tab.click();
      await pickDigitsAndLock(p, i % 2 === 0 ? r1WhiteCode : r1BlackCode, 60);
    }
    await host.waitForSelector(".dc-result", { timeout: 8000 });
    for (const h of helpers) {
      const btn = h.page.locator(".dc-dock button", { hasText: "继续" });
      if (await btn.count()) await btn.click();
    }

    // 第 2 轮：加密者交线索
    const r2Codes = await submitCluesAndReadCodes();
    const r2WhiteCode = r2Codes[0] ?? r2Codes[2] ?? [3, 1, 4];
    const r2BlackCode = r2Codes[1] ?? r2Codes[3] ?? [2, 4, 1];
    // 找白队本轮非加密者（既有「解码我队」也有「截获对手」）
    const heroIdx = r2Codes[0] === null ? 0 : 2;

    // 先让黑队两边都锁定，并让白队先把「解码我队」锁定，只留最后一步「截获对手」给录制镜头！
    for (const bIdx of [1, 3]) {
      const bp = helpers[bIdx].page;
      for (const [tabName, code] of [["解码我队", r2BlackCode], ["截获对手", r2WhiteCode]] as const) {
        const t = bp.locator(".dc-tabs button", { hasText: tabName });
        if (await t.count()) await t.click();
        await pickDigitsAndLock(bp, [...code], 50);
      }
    }
    {
      const hp = helpers[heroIdx].page;
      const t = hp.locator(".dc-tabs button", { hasText: "解码我队" });
      if (await t.count()) await t.click();
      await pickDigitsAndLock(hp, r2WhiteCode, 50);
    }

    // 切换白队解码手到 3x 高清录制视角！
    const rec = await promoteToRecorder(browser, helpers[heroIdx]);
    await rec.page.waitForSelector(".dc-stage", { timeout: 10000 });
    await delay(450);

    const interceptTab = rec.page.locator(".dc-tabs button", { hasText: "截获对手" });
    if (await interceptTab.count()) {
      await interceptTab.click();
      await delay(300);
    }

    // 在镜头前逐个点选破译出的对手 3 位密码并提交 -> 瞬间进入揭晓页（解码成功 + 截获成功！）
    await pickDigitsAndLock(rec.page, r2BlackCode, 280);

    await rec.page.waitForSelector(".dc-result", { timeout: 8000 });
    await delay(1150);
    const kfAt = await rec.captureKeyframe("05-dc");
    await delay(1250);
    await rec.finish("05-dc", "截码战：提交密码→截获揭晓瞬间", kfAt, "第 2 轮破译对手密码并触发双队揭晓");
  } finally {
    for (const h of helpers) await h.ctx.close().catch(() => {});
  }
}

// ============================================================================
// 6. UNO：连续出牌 → 叠加 +4 → 有人喊「UNO」
// ============================================================================
const UNO_SEED49_SCRIPT: Array<
  | { type: "PLAY"; actor: number; id: number; color?: "r" }
  | { type: "DRAW"; actor: number }
  | { type: "PASS"; actor: number }
  | { type: "UNO"; actor: number }
> = [
  { type: "PLAY", actor: 0, id: 72 },
  { type: "PLAY", actor: 2, id: 57 },
  { type: "PLAY", actor: 1, id: 73 },
  { type: "DRAW", actor: 0 },
  { type: "DRAW", actor: 2 },
  { type: "PLAY", actor: 1, id: 101, color: "r" },
  { type: "PLAY", actor: 0, id: 9 },
  { type: "DRAW", actor: 2 },
  { type: "PLAY", actor: 1, id: 6 },
  { type: "PLAY", actor: 0, id: 80 },
  { type: "PLAY", actor: 2, id: 95 },
  { type: "PLAY", actor: 0, id: 97 },
  { type: "PLAY", actor: 1, id: 87 },
  { type: "PLAY", actor: 2, id: 90 },
  { type: "PLAY", actor: 0, id: 76 },
  { type: "PLAY", actor: 1, id: 94 },
  { type: "PLAY", actor: 0, id: 70 },
  { type: "PLAY", actor: 2, id: 55 },
  { type: "PLAY", actor: 0, id: 61 },
  { type: "DRAW", actor: 1 },
  { type: "DRAW", actor: 2 },
  { type: "UNO", actor: 0 },
  { type: "PLAY", actor: 0, id: 100, color: "r" },
  { type: "DRAW", actor: 1 },
  { type: "PASS", actor: 1 },
  { type: "DRAW", actor: 2 },
  { type: "PASS", actor: 2 },
  { type: "DRAW", actor: 0 },
  { type: "PASS", actor: 0 },
  // ---- 以下 4 步进入高清录制镜头（索引 29..32） ----
  { type: "PLAY", actor: 1, id: 0 },
  { type: "PLAY", actor: 2, id: 105, color: "r" }, // 橙子打出 +4！
  { type: "UNO", actor: 0 },                       // 阿猫剩 2 张高喊 UNO！
  { type: "PLAY", actor: 0, id: 107, color: "r" }, // 阿猫反手叠出 +4 -> 桌面变成 +8！
];

async function recordUN(browser: Browser) {
  console.log("▶ [06-un] 录制 UNO：连续出牌 → 叠加 +4 (+8) → 喊「UNO!」...");
  const names = ["阿猫", "小熊", "橙子"];
  const helpers = await Promise.all(names.map((n) => helperPhone(browser, n)));
  try {
    const host = helpers[0].page;
    await host.goto(`${DEV_BASE}/?game=un`);
    await host.waitForURL(/room=/);
    const roomUrl = host.url();

    for (let i = 0; i < 3; i++) {
      const p = helpers[i].page;
      if (i > 0) await p.goto(roomUrl);
      await p.getByTestId("un-name").fill(names[i]);
      await p.getByTestId("un-claim").click();
      await p.getByTestId("un-lobby").waitFor();
    }

    // 关掉「+4 质疑」，保留默认开启的「叠加罚牌」和「+2 上接 +4」
    const challengeToggle = host.locator(".un-toggles li", { hasText: "质疑" }).locator(".un-switch");
    if ((await challengeToggle.getAttribute("aria-pressed")) === "true") {
      await challengeToggle.click();
      await delay(200);
    }

    setNextSeed({ seed: 49, start: 0, players: 3 });
    await host.getByTestId("un-start").click();
    for (const h of helpers) await h.page.getByTestId("un-game").waitFor();
    clearNextSeed();

    const execUnoStep = async (pages: Page[], step: (typeof UNO_SEED49_SCRIPT)[number], slow = false) => {
      const p = pages[step.actor];
      if (step.type === "PLAY") {
        if (!slow) await p.locator(".un-yourturn").waitFor({ timeout: 8000 });
        const card = p.locator(`[data-cid="${step.id}"]`);
        await card.waitFor({ timeout: 8000 });
        await card.click();
        if (step.color) {
          const colorBtn = p.getByTestId(`un-color-${step.color}`);
          await colorBtn.waitFor({ timeout: 5000 });
          if (slow) await delay(220);
          await colorBtn.click();
        }
      } else if (step.type === "UNO") {
        const unoBtn = p.getByTestId("un-uno");
        await until(async () => await unoBtn.isEnabled(), "UNO 按钮可点");
        await unoBtn.click({ force: true });
      } else if (step.type === "DRAW") {
        await p.getByTestId("un-draw").waitFor({ timeout: 8000 });
        await p.getByTestId("un-draw").click();
      } else if (step.type === "PASS") {
        await p.getByTestId("un-pass").waitFor({ timeout: 8000 });
        await p.getByTestId("un-pass").click();
      }
    };

    // 快进前 29 步铺垫
    const helperPages = helpers.map((h) => h.page);
    for (let i = 0; i < 29; i++) {
      await execUnoStep(helperPages, UNO_SEED49_SCRIPT[i], false);
      await delay(120);
    }

    // 切换阿猫（0 号位，手里仅剩 2 张牌含 1 张 +4）到 3x 高清录制器
    const rec = await promoteToRecorder(browser, helpers[0]);
    await rec.page.getByTestId("un-game").waitFor();
    await delay(550);

    const livePages = [rec.page, helpers[1].page, helpers[2].page];
    // 29: 小熊出牌
    await execUnoStep(livePages, UNO_SEED49_SCRIPT[29], true);
    await delay(720);
    // 30: 橙子甩出 万能+4！
    await execUnoStep(livePages, UNO_SEED49_SCRIPT[30], true);
    await delay(850);
    // 31: 阿猫点击发光 UNO! 按钮（屏幕爆出巨大 UNO! 徽章）
    await execUnoStep(livePages, UNO_SEED49_SCRIPT[31], true);
    await delay(320);
    // 32: 阿猫反手叠出自己的 万能+4 -> 桌面罚牌叠成 +8！
    await execUnoStep(livePages, UNO_SEED49_SCRIPT[32], true);
    await delay(280);
    const kfAt = await rec.captureKeyframe("06-un");
    await delay(1200);
    await rec.finish("06-un", "UNO：连续出牌→叠+4变+8→喊UNO!", kfAt, "阿猫剩 2 张牌喊 UNO 并反手叠 +4 到 +8");
  } finally {
    clearNextSeed();
    for (const h of helpers) await h.ctx.close().catch(() => {});
  }
}

// ============================================================================
// 7. 卡波：偷看、盲换 → 喊「Cabo」→ 翻牌结算
// ============================================================================
async function recordCB(browser: Browser) {
  console.log("▶ [07-cb] 录制卡波：偷看、盲换 → 喊「Cabo」→ 翻牌结算...");
  const names = ["阿猫", "小熊", "橙子"];
  const helpers = await Promise.all(names.map((n) => helperPhone(browser, n)));
  try {
    const host = helpers[0].page;
    await host.goto(`${DEV_BASE}/?game=cb`);
    await host.waitForURL(/room=/);
    const roomUrl = host.url();

    for (let i = 0; i < 3; i++) {
      const p = helpers[i].page;
      if (i > 0) await p.goto(roomUrl);
      await p.getByTestId("cb-name").fill(names[i]);
      await p.getByTestId("cb-claim").click();
      await p.getByTestId("cb-lobby").waitFor();
    }

    await host.getByTestId("cb-target-50").click();
    await delay(200);
    // seed=15, start=0：牌堆顶第 1 张为 7（偷看），第 2 张为 12（盲换）！
    setNextSeed({ seed: 15, start: 0, players: 3 });
    await host.getByTestId("cb-start").click();
    for (const h of helpers) await h.page.getByTestId("cb-game").waitFor();
    clearNextSeed();

    // 3 人先完成开局偷看 2 张牌
    for (const h of helpers) {
      const p = h.page;
      await p.getByTestId("cb-look").waitFor({ timeout: 8000 });
      await p.locator(".cb-me .cb-card").nth(0).click();
      await p.locator(".cb-me .cb-card").nth(1).click();
      await p.getByTestId("cb-look").click();
    }
    for (const h of helpers) {
      const rdy = h.page.getByTestId("cb-ready");
      if ((await rdy.count()) && (await rdy.isVisible())) await rdy.click().catch(() => {});
    }
    await until(async () => await host.getByTestId("cb-draw").isEnabled().catch(() => false), "开局准备完毕进入阿猫回合");

    // 切换阿猫为 3x 高清录制器
    const rec = await promoteToRecorder(browser, helpers[0]);
    await rec.page.getByTestId("cb-game").waitFor();
    await delay(450);

    const isOn = async (p: Page, id: string) => {
      const l = p.getByTestId(id);
      return (await l.count()) > 0 && (await l.isVisible()) && (await l.isEnabled());
    };

    // 1) 阿猫摸牌（7=偷看）→ 用技能偷看自己第 3 张暗牌
    await rec.page.locator(".cb-deck .cb-card").click({ force: true });
    await until(async () => await isOn(rec.page, "cb-discard"), "阿猫摸到 7");
    await delay(350);
    await rec.page.getByTestId("cb-discard").click();
    await delay(300);
    await rec.page.locator(".cb-me .cb-card").nth(2).click();
    await delay(750); // 让翻开偷看的牌面在镜头前停留
    if (await isOn(rec.page, "cb-done")) await rec.page.getByTestId("cb-done").click();

    // 2) 小熊摸牌（12=交换）→ 和阿猫盲换一张牌！
    const p1 = helpers[1].page;
    await until(async () => await isOn(p1, "cb-draw"), "轮到小熊");
    await p1.locator(".cb-deck .cb-card").click({ force: true });
    await until(async () => await isOn(p1, "cb-discard"), "小熊摸到 12");
    await p1.getByTestId("cb-discard").click();
    await delay(250);
    await p1.locator(".cb-me .cb-card").first().click();
    await p1.locator(".cb-opp .cb-card").first().click();
    await until(async () => await isOn(p1, "cb-swap"), "盲换可点");
    await p1.getByTestId("cb-swap").click();
    await delay(850); // 让录制端完整拍到盲换飞牌动画

    // 3) 橙子高喊「Cabo！」
    const p2 = helpers[2].page;
    await until(async () => await isOn(p2, "cb-call"), "轮到橙子喊 Cabo");
    await p2.getByTestId("cb-call").click();
    await delay(750);

    // 4) 阿猫、小熊快速走完最后 1 回合 → 全桌翻牌结算（cb-round）
    const quickFinishTurn = async (p: Page) => {
      await until(async () => await isOn(p, "cb-draw"), "最后一轮摸牌");
      await p.locator(".cb-deck .cb-card").click({ force: true });
      await delay(220);
      if (await isOn(p, "cb-discard")) await p.getByTestId("cb-discard").click();
      else {
        await p.locator(".cb-me .cb-card").first().click();
        await p.getByTestId("cb-replace").click();
      }
      await delay(220);
      if (await isOn(p, "cb-skip")) await p.getByTestId("cb-skip").click();
      if (await isOn(p, "cb-done")) await p.getByTestId("cb-done").click();
    };
    await quickFinishTurn(rec.page);
    await quickFinishTurn(p1);

    await rec.page.getByTestId("cb-round").waitFor({ timeout: 10000 });
    await delay(950);
    const kfAt = await rec.captureKeyframe("07-cb");
    await delay(1100);
    await rec.finish("07-cb", "卡波：偷看→盲换→喊Cabo→翻牌结算", kfAt, "完整呈现偷看、盲换、喊 Cabo 与全桌翻牌");
  } finally {
    clearNextSeed();
    for (const h of helpers) await h.ctx.close().catch(() => {});
  }
}

// ============================================================================
// 8. 派对房：多人入座、语音图标在跳动、房主选游戏后所有人一起进入
// ============================================================================
async function recordParty(browser: Browser) {
  console.log("▶ [08-party] 录制派对房：多人入座 + 语音波纹跳动 + 选游戏全员进入...");
  const guests: Array<{ ctx: BrowserContext; page: Page }> = [];
  const rec = await openRecorder(browser, `${DEV_BASE}/?party=new`, {
    initLocalStorage: { "party-name": "阿猫", "zl:nickname": "阿猫" },
  });
  try {
    await rec.page.locator(".party-lobby").waitFor({ timeout: 20000 });
    const code = new URL(rec.page.url()).searchParams.get("party")!;

    // 3 位朋友依次入座，触发 WebRTC 语音连接与声波圆环跳动
    for (const gName of ["小熊", "橙子", "松果"]) {
      const g = await helperPhone(browser, gName);
      guests.push(g);
      await g.page.goto(`${DEV_BASE}/?party=${code}`);
      await g.page.locator(".party-lobby").waitFor({ timeout: 15000 });
      await delay(550);
    }

    // 等待 WebRTC 语音接通并让假麦克风音频触发跳动波纹
    await rec.page
      .waitForFunction(() => {
        const peers = (window as any).__partyVoicePeers as Map<string, any> | undefined;
        return peers && peers.size >= 1 && [...peers.values()].some((p) => p.pc?.connectionState === "connected");
      }, undefined, { timeout: 15000 })
      .catch(() => {});
    await delay(1300);

    // 房主点选「骗子酒馆」弹出面板 -> 截关键帧（顶部 4 人语音头像跳动 + 底部选游戏面板同框！）
    const gameCard = rec.page.locator('.party-games button[data-game="lt"]');
    await gameCard.scrollIntoViewIfNeeded();
    await delay(300);
    await gameCard.click();
    await rec.page.locator(".party-detail .party-start-button").waitFor({ timeout: 8000 });
    await delay(650);
    const kfAt = await rec.captureKeyframe("08-party");

    // 点击「带大家进入游戏」-> 卡面放大转场，全员带着顶部派对语音栏一起进房！
    await rec.page.locator(".party-detail .party-start-button").click();
    await delay(2100);
    await rec.finish("08-party", "派对房：多人入座语音跳动→选游戏全员进入", kfAt, "4 人 WebRTC 语音实时跳动 + 带大家进入游戏转场");
  } finally {
    for (const g of guests) await g.ctx.close().catch(() => {});
    await rec.ctx.close().catch(() => {});
  }
}

// ============================================================================
// 主流程
// ============================================================================
const stack = await startLocalStack();
const browser = await chromium.launch({
  headless: true,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
  ],
  ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}),
});

const failures: string[] = [];
const tasks: Array<[string, () => Promise<void>]> = [
  ["hall", () => recordHall(browser)],
  ["lt", () => recordLT(browser)],
  ["dbd", () => recordDBD(browser)],
  ["ma", () => recordMA(browser)],
  ["wm", () => recordWM(browser)],
  ["dc", () => recordDC(browser)],
  ["un", () => recordUN(browser)],
  ["cb", () => recordCB(browser)],
  ["party", () => recordParty(browser)],
];

try {
  for (const [id, fn] of tasks) {
    if (!shouldRun(id)) continue;
    try {
      await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.stack || err.message : String(err);
      console.error(`✗ [${id}] 录制失败:\n${msg}\n`);
      failures.push(`${id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
} finally {
  clearNextSeed();
  await browser.close().catch(() => {});
  stack.stop();
}

if (failures.length) {
  console.error(`\n有 ${failures.length} 个片段失败（可用 --only=<id> 单独补录）：`);
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}
console.log("\n阶段一全部素材录制与关键帧导出完成！");
