import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "docs", "feel-polish");
const PORT = 4321;
const BASE = `http://127.0.0.1:${PORT}`;
const VIEWPORT = { width: 390, height: 844 };

const ALL_GAMES: Array<{ id: string; url: string; title: string }> = [
  { id: "sc", url: "/?game=sc", title: "幸运四叶草" },
  { id: "fl", url: "/?game=fl", title: "Flip 7" },
  { id: "hd", url: "/?game=hd", title: "犯人在跳舞" },
  { id: "sp", url: "/?game=sp", title: "狗运当骰" },
  { id: "dc", url: "/?game=dc", title: "截码战" },
  { id: "tw", url: "/?game=tw", title: "双胞胎" },
  { id: "dd", url: "/?game=dd", title: "秒懂" },
  { id: "nn", url: "/?game=nn", title: "忍者之夜" },
  { id: "ps", url: "/?game=ps", title: "奥秘小队" },
  { id: "tc", url: "/?game=tc", title: "巨嘴鸟" },
  { id: "ww", url: "/?game=ww", title: "一智千金" },
  { id: "md", url: "/?game=md", title: "喵电感应" },
  { id: "jx", url: "/?game=jx", title: "JinxO" },
  { id: "ba", url: "/?game=ba", title: "双黑A五十K" },
  { id: "cs", url: "/?game=crime-scene", title: "犯罪现场" },
  { id: "ma", url: "/?game=ma", title: "魔法运动员" },
  { id: "sk", url: "/?game=sk", title: "骷髅王" },
  { id: "du", url: "/?game=du", title: "反转王牌" },
  { id: "bf", url: "/?game=bf", title: "魔王试炼" },
  { id: "ta", url: "/?game=ta", title: "我们之中的威胁" },
  { id: "kb", url: "/?game=kb", title: "卡里巴湖" },
  { id: "nd", url: "/?game=nd", title: "脑洞量表" },
  { id: "ss", url: "/?game=ss", title: "汽水走私犯" },
  { id: "rk", url: "/?game=rk", title: "拉密" },
  { id: "xb", url: "/?game=xb", title: "瞎掰王" },
  { id: "wt", url: "/?game=wt", title: "女巫镇" },
  { id: "tp", url: "/?game=tp", title: "传情画意" },
  { id: "fa", url: "/?game=fa", title: "纽约伪画家" },
  { id: "rr", url: "/?game=rr", title: "眼疾手快" },
  { id: "dm", url: "/?game=dm", title: "请留遗言" },
  { id: "dbd", url: "/?online=1", title: "黎明杀机" },
  { id: "cn", url: "/?game=cn", title: "行动代号" },
];

async function waitHealth(url: string, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Server did not start in time");
}

async function saveVideo(page: Page, ctx: BrowserContext, dest: string) {
  const v = page.video();
  await ctx.close();
  if (!v) return;
  const src = await v.path();
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  try { fs.unlinkSync(src); } catch {}
}

async function recordFeelDemo(browser: Browser) {
  const dir = path.join(OUT, "feel-demo");
  fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: VIEWPORT, recordVideo: { dir, size: VIEWPORT } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/?view=feel`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-testid="feel-demo"]');
  await page.waitForTimeout(400);
  await page.click('[data-testid="demo-tap-primary"]');
  await page.waitForTimeout(900);
  await page.click('[data-testid="demo-reject"]');
  await page.waitForTimeout(500);
  await page.click('[data-testid="demo-turn-toggle"]');
  await page.waitForTimeout(450);
  await page.click('[data-testid="demo-score-up"]');
  await page.waitForTimeout(600);
  await page.click('[data-testid="demo-score-down"]');
  await page.waitForTimeout(600);
  await page.click('[data-testid="demo-phase-reveal"]');
  await page.waitForTimeout(500);
  await page.click('[data-testid="demo-stagger-replay"]');
  await page.waitForTimeout(700);
  await saveVideo(page, ctx, path.join(dir, "demo.webm"));
  return { errors };
}

async function recordHallAndParty(browser: Browser) {
  const dir = path.join(OUT, "hall-party");
  fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: VIEWPORT, recordVideo: { dir, size: VIEWPORT } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-testid="hall2"]');
  await page.waitForTimeout(400);
  // 点击卡片展开详情
  await page.click('[data-testid="cart-fl"]');
  await page.waitForSelector('[data-testid="hall-detail"]');
  await page.waitForTimeout(600);
  // 关闭详情
  await page.click(".hall-sheet-bg", { position: { x: 10, y: 10 } });
  await page.waitForTimeout(400);
  // 测试不存在的房号 → 拒绝轻提示 + 抖动
  await page.fill('[data-testid="hall-code"]', "ZZZZ");
  await page.click('[data-testid="hall-join"]');
  await page.waitForTimeout(800);
  // 切换大厅震动开关
  const toggle = page.locator('[data-testid="hall-haptic-toggle"]');
  await toggle.scrollIntoViewIfNeeded();
  await toggle.click();
  await page.waitForTimeout(350);
  await toggle.click();
  await page.waitForTimeout(350);
  await saveVideo(page, ctx, path.join(dir, "hall.webm"));
  return { errors };
}

async function recordGamePair(browser: Browser, game: { id: string; url: string; title: string }) {
  const dir = path.join(OUT, game.id);
  fs.mkdirSync(dir, { recursive: true });
  const hostCtx = await browser.newContext({ viewport: VIEWPORT, recordVideo: { dir, size: VIEWPORT } });
  const playerCtx = await browser.newContext({ viewport: VIEWPORT, recordVideo: { dir, size: VIEWPORT } });
  const hostPage = await hostCtx.newPage();
  const playerPage = await playerCtx.newPage();
  const errors: string[] = [];
  hostPage.on("pageerror", (e) => errors.push(`host: ${e.message}`));
  playerPage.on("pageerror", (e) => errors.push(`player: ${e.message}`));

  try {
    // 房主进入游戏入口并创建房间 / 演示交互
    await hostPage.goto(`${BASE}${game.url}`, { waitUntil: "domcontentloaded", timeout: 15000 });
    await hostPage.waitForTimeout(700);
    // 尝试填写昵称并点击创建房间
    const nameInput = hostPage.locator('input[placeholder*="昵称"], input[placeholder*="名字"], input[placeholder*="代号"]').first();
    if (await nameInput.isVisible().catch(() => false)) {
      await nameInput.fill("房主阿明").catch(() => {});
    }
    const createBtn = hostPage.locator('button:has-text("创建"), button:has-text("开房间"), button:has-text("开一局")').first();
    if (await createBtn.isVisible().catch(() => false) && await createBtn.isEnabled().catch(() => false)) {
      await createBtn.click().catch(() => {});
      await hostPage.waitForTimeout(1200);
    }
    // 点击加人机或准备等互动按钮（如有）
    const readyOrBot = hostPage.locator('button:has-text("准备"), button:has-text("人机"), button:has-text("规则")').first();
    if (await readyOrBot.isVisible().catch(() => false) && await readyOrBot.isEnabled().catch(() => false)) {
      await readyOrBot.click().catch(() => {});
      await hostPage.waitForTimeout(500);
    }
    const roomUrl = hostPage.url();
    await hostPage.waitForTimeout(500);

    // 普通玩家加入同一房间（如果已跳转带 room 参数）或打开入口
    const targetUrl = /room=/.test(roomUrl) ? roomUrl : `${BASE}${game.url}`;
    await playerPage.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 15000 });
    await playerPage.waitForTimeout(700);
    const pName = playerPage.locator('input[placeholder*="昵称"], input[placeholder*="名字"], input[placeholder*="代号"]').first();
    if (await pName.isVisible().catch(() => false)) {
      await pName.fill("玩家小红").catch(() => {});
    }
    const joinBtn = playerPage.locator('button:has-text("入座"), button:has-text("加入"), button:has-text("登舰"), button:has-text("准备")').first();
    if (await joinBtn.isVisible().catch(() => false) && await joinBtn.isEnabled().catch(() => false)) {
      await joinBtn.click().catch(() => {});
      await playerPage.waitForTimeout(900);
    }
    // 普通玩家点击规则/准备等按钮验证按压反馈
    const pAction = playerPage.locator('button:has-text("准备"), button:has-text("规则"), summary').first();
    if (await pAction.isVisible().catch(() => false)) {
      await pAction.click().catch(() => {});
      await playerPage.waitForTimeout(500);
    }
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  } finally {
    await saveVideo(hostPage, hostCtx, path.join(dir, "host.webm"));
    await saveVideo(playerPage, playerCtx, path.join(dir, "player.webm"));
  }
  return { id: game.id, title: game.title, errors };
}

async function runPerf4xCpu(browser: Browser) {
  const targets = [
    { name: "hall", url: "/" },
    { name: "feel-demo", url: "/?view=feel" },
    { name: "fl", url: "/?game=fl" },
    { name: "sc", url: "/?game=sc" },
    { name: "dc", url: "/?game=dc" },
    { name: "tw", url: "/?game=tw" },
    { name: "hd", url: "/?game=hd" },
    { name: "ba", url: "/?game=ba" },
  ];
  const results: Array<{ name: string; longTasksOver100ms: number; maxTaskMs: number; tapDelayMs: number }> = [];
  for (const t of targets) {
    const ctx = await browser.newContext({ viewport: VIEWPORT });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.addInitScript(() => {
      (window as any).__longTasks = [];
      try {
        const obs = new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (e.duration >= 100) (window as any).__longTasks.push(Math.round(e.duration));
          }
        });
        obs.observe({ entryTypes: ["longtask"] });
      } catch {}
    });
    await page.goto(`${BASE}${t.url}`, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.waitForTimeout(1200);
    const t0 = Date.now();
    const btn = page.locator("button").first();
    if (await btn.isVisible().catch(() => false)) {
      await btn.click({ force: true }).catch(() => {});
    }
    const tapDelayMs = Date.now() - t0;
    await page.waitForTimeout(400);
    const tasks: number[] = await page.evaluate(() => (window as any).__longTasks ?? []);
    results.push({
      name: t.name,
      longTasksOver100ms: tasks.length,
      maxTaskMs: tasks.length ? Math.max(...tasks) : 0,
      tapDelayMs,
    });
    await ctx.close();
  }
  return results;
}

async function runSlow3GCheck(browser: Browser) {
  const ctx = await browser.newContext({ viewport: VIEWPORT });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 400,
    downloadThroughput: (400 * 1024) / 8,
    uploadThroughput: (400 * 1024) / 8,
  });
  await page.goto(`${BASE}/?view=feel`, { waitUntil: "domcontentloaded", timeout: 25000 });
  await page.waitForSelector('[data-testid="demo-tap-primary"]');
  await page.click('[data-testid="demo-tap-primary"]');
  const busyText = await page.locator('[data-testid="demo-tap-primary"]').textContent();
  await page.waitForTimeout(900);
  await page.click('[data-testid="demo-reject"]');
  const toastVisible = await page.locator('[data-testid="feel-toast"]').isVisible();
  await ctx.close();
  return { busyText: busyText?.trim() ?? "", toastVisible };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const server = spawn(process.execPath, [path.join(ROOT, "node_modules", "tsx", "dist", "cli.mjs"), "apps/server/src/main.ts"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DBD_ALLOW_FIXED_SEED: "1" },
    stdio: "pipe",
  });
  try {
    await waitHealth(`${BASE}/api/health`);
    const browser = await chromium.launch({ headless: true });
    try {
      const demo = await recordFeelDemo(browser);
      const hall = await recordHallAndParty(browser);
      const games: Array<{ id: string; title: string; errors: string[] }> = [];
      for (const g of ALL_GAMES) {
        const res = await recordGamePair(browser, g);
        games.push(res);
        console.log(`[feel-polish] ${g.id} (${g.title}): errors=${res.errors.length}`);
      }
      const perf = await runPerf4xCpu(browser);
      const slow3g = await runSlow3GCheck(browser);
      const summary = { demo, hall, games, perf, slow3g, recordedAt: new Date().toISOString() };
      fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(summary, null, 2), "utf8");
      console.log(JSON.stringify({ demoErrors: demo.errors.length, hallErrors: hall.errors.length, gameCount: games.length, gamesWithErrors: games.filter((g) => g.errors.length > 0).length, perf, slow3g }, null, 2));
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
