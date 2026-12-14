/**
 * 通用电脑端显示与操作审查脚本（audit-desktop.ts）
 *
 * 用法：
 *   1. 先构建并启动本机服务器：
 *      npm run build
 *      npm run server   # 默认 127.0.0.1:3000，或设 PORT=3360
 *   2. 运行审查：
 *      # 查非游戏页面（大厅、派对房、公开大厅、我的、反馈、更新公告、状态页、打赏、加群）
 *      BASE_URL=http://127.0.0.1:3360 GAME=non-game npx tsx scripts/audit-desktop.ts
 *      # 查单款游戏（默认按该游戏最大人数，测普通房 + 派对房，全套桌面尺寸）
 *      BASE_URL=http://127.0.0.1:3360 GAME=hw npx tsx scripts/audit-desktop.ts
 *      # 查多款游戏或指定人数 / 模式 / 浏览器可执行文件
 *      BASE_URL=http://127.0.0.1:3360 GAME=un,cb,lt PLAYERS=8 MODE=both PW_EXEC="C:/path/to/chrome.exe" npx tsx scripts/audit-desktop.ts
 *      # 查全部 39 款游戏（建议分批，或设 SIZES=core 加快速度）
 *      BASE_URL=http://127.0.0.1:3360 GAME=all SIZES=full npx tsx scripts/audit-desktop.ts
 *
 * 环境变量：
 *   BASE_URL   服务器地址，默认 http://127.0.0.1:3000
 *   GAME       non-game | all | 单个或多个逗号分隔的游戏代号（如 hw,un,cb）
 *   PLAYERS    覆盖测试人数（不设时默认使用该游戏最大人数）
 *   MODE       both（默认）| party | normal
 *   SIZES      full（默认，全套 14 组桌面尺寸+缩放+书签栏+断点）| core（5 组核心尺寸）| sweep（含 1920->800 拖宽扫描）
 *   PW_EXEC    自定义 Chromium/Chrome 可执行文件路径
 *   OUT_DIR    输出目录，默认 docs/desktop-pass/screens
 */

import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { io as clientIo, type Socket } from "socket.io-client";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const GAME_ARG = (process.env.GAME ?? "non-game").trim();
const MODE = (process.env.MODE ?? "both") as "both" | "party" | "normal";
const SIZES_MODE = (process.env.SIZES ?? "full") as "full" | "core" | "sweep";
const PLAYERS_OVERRIDE = process.env.PLAYERS ? Number(process.env.PLAYERS) : null;
const OUT_DIR = resolve(process.env.OUT_DIR ?? "docs/desktop-pass/screens");
const REPORT_DIR = resolve("docs/desktop-pass/reports");
mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(REPORT_DIR, { recursive: true });

export interface ViewportSpec {
  label: string;
  width: number;
  height: number;
  dpr?: number;
  saveShot?: boolean;
}

const CORE_SIZES: ViewportSpec[] = [
  { label: "1920x1080", width: 1920, height: 1080, saveShot: true },
  { label: "1366x768", width: 1366, height: 768, saveShot: true },
  { label: "1024x600", width: 1024, height: 600, saveShot: true },
  { label: "2560x1440", width: 2560, height: 1440, saveShot: true },
  { label: "960x560", width: 960, height: 560, saveShot: true },
];

const FULL_SIZES: ViewportSpec[] = [
  ...CORE_SIZES,
  { label: "1536x864", width: 1536, height: 864 },
  { label: "1440x900", width: 1440, height: 900 },
  { label: "1280x720", width: 1280, height: 720 },
  { label: "1024x768", width: 1024, height: 768 },
  { label: "1366x728-bmk", width: 1366, height: 728 }, // 书签栏少 ~40px
  { label: "1280x680-bmk", width: 1280, height: 680 },
  { label: "959x560-bp", width: 959, height: 560 }, // 960 断点下
  { label: "960x559-bp", width: 960, height: 559 }, // 560 高度断点下
  { label: "1093x614-z125", width: 1093, height: 614, dpr: 1.25 }, // 1366x768 @ 125%
  { label: "910x512-z150", width: 910, height: 512, dpr: 1.5 }, // 1366x768 @ 150%
];

function getSizes(): ViewportSpec[] {
  if (SIZES_MODE === "core") return CORE_SIZES;
  if (SIZES_MODE === "sweep") {
    const sweep: ViewportSpec[] = [];
    for (let w = 1920; w >= 800; w -= 80) sweep.push({ label: `sweep-${w}x800`, width: w, height: 800 });
    return [...FULL_SIZES, ...sweep];
  }
  return FULL_SIZES;
}

export interface GameSpec {
  id: string;
  partyId?: string; // 若派对房代号不同（如 crime-scene -> cs）
  title: string;
  min: number;
  max: number;
  online: string;
  bots?: boolean;
}

export const ALL_GAMES: GameSpec[] = [
  { id: "un", title: "UNO", min: 2, max: 10, online: "/?game=un", bots: true },
  { id: "cb", title: "卡波", min: 2, max: 5, online: "/?game=cb", bots: true },
  { id: "lt", title: "骗子酒馆", min: 2, max: 8, online: "/?game=lt", bots: true },
  { id: "wm", title: "文字麻将", min: 2, max: 8, online: "/?game=wm", bots: true },
  { id: "hw", title: "画物语", min: 3, max: 12, online: "/?game=hw", bots: true },
  { id: "nm", title: "牛头王", min: 1, max: 10, online: "/?game=nm", bots: true },
  { id: "tp", title: "传情画意", min: 3, max: 10, online: "/?game=tp" },
  { id: "itb", title: "我是大老板", min: 3, max: 6, online: "/?game=itb", bots: true },
  { id: "sc", title: "幸运四叶草", min: 3, max: 6, online: "/?game=sc" },
  { id: "fl", title: "Flip 7", min: 2, max: 10, online: "/?game=fl", bots: true },
  { id: "hd", title: "犯人在跳舞", min: 3, max: 8, online: "/?game=hd", bots: true },
  { id: "sp", title: "狗运当骰", min: 1, max: 4, online: "/?game=sp", bots: true },
  { id: "dc", title: "截码战", min: 4, max: 8, online: "/?game=dc" },
  { id: "tw", title: "双胞胎", min: 3, max: 8, online: "/?game=tw" },
  { id: "dd", title: "秒懂", min: 3, max: 7, online: "/?game=dd", bots: true },
  { id: "nn", title: "忍者之夜", min: 4, max: 11, online: "/?game=nn", bots: true },
  { id: "ps", title: "奥秘小队", min: 4, max: 6, online: "/?game=ps", bots: true },
  { id: "tc", title: "巨嘴鸟", min: 2, max: 4, online: "/?game=tc", bots: true },
  { id: "ww", title: "一智千金", min: 3, max: 7, online: "/?game=ww" },
  { id: "md", title: "喵电感应", min: 3, max: 6, online: "/?game=md" },
  { id: "jx", title: "JinxO", min: 4, max: 8, online: "/?game=jx" },
  { id: "ba", title: "双黑A五十K", min: 4, max: 4, online: "/?game=ba", bots: true },
  { id: "crime-scene", partyId: "cs", title: "犯罪现场", min: 4, max: 12, online: "/?game=crime-scene" },
  { id: "ma", title: "魔法运动员", min: 2, max: 8, online: "/?game=ma", bots: true },
  { id: "sk", title: "骷髅王", min: 2, max: 8, online: "/?game=sk", bots: true },
  { id: "du", title: "反转王牌", min: 2, max: 6, online: "/?game=du", bots: true },
  { id: "bf", title: "魔王试炼", min: 2, max: 4, online: "/?game=bf", bots: true },
  { id: "ta", title: "我们之中的威胁", min: 4, max: 8, online: "/?game=ta" },
  { id: "kb", title: "卡里巴湖", min: 2, max: 8, online: "/?game=kb", bots: true },
  { id: "nd", title: "脑洞量表", min: 4, max: 9, online: "/?game=nd" },
  { id: "ss", title: "汽水走私犯", min: 3, max: 8, online: "/?game=ss", bots: true },
  { id: "rk", title: "拉密", min: 2, max: 6, online: "/?game=rk", bots: true },
  { id: "xb", title: "瞎掰王", min: 3, max: 10, online: "/?game=xb" },
  { id: "wt", title: "女巫镇", min: 4, max: 12, online: "/?game=wt", bots: true },
  { id: "fa", title: "纽约伪画家", min: 3, max: 10, online: "/?game=fa" },
  { id: "rr", title: "眼疾手快", min: 2, max: 6, online: "/?game=rr" },
  { id: "dm", title: "请留遗言", min: 4, max: 10, online: "/?game=dm" },
  { id: "dbd", title: "黎明杀机", min: 3, max: 5, online: "/?online=1" },
  { id: "cn", title: "行动代号", min: 4, max: 16, online: "/?game=cn" },
];

export interface DesktopFinding {
  severity: "P0" | "P1" | "P2";
  code: string;
  game: string;
  roomType: "normal" | "party" | "non-game";
  phase: string;
  role: "host" | "guest" | "user";
  players: number;
  size: string;
  detail: string;
  shot?: string;
}

const PRIMARY_BTN_RE =
  /^(开始|开始游戏|开始对局|开始牌局|开始发牌|开始比赛|开始这一局|准备|我准备好了|取消准备|确认|提交|出牌|打出|投票|继续|下一轮|画好了|发送|胡|碰|吃|杠|过|摸牌|翻牌|要牌|停牌|收手|下注|叫牌|结束回合|锁定|完成|选好|揭示|结算|再来一局|创建房间|开房间)/;

async function auditViewport(
  page: Page,
  meta: Omit<DesktopFinding, "severity" | "code" | "detail" | "shot">,
  shotPath?: string
): Promise<DesktopFinding[]> {
  const raw = await page.evaluate((primarySource: string) => {
    const primaryRe = new RegExp(primarySource);
    const W = document.documentElement.clientWidth;
    const H = window.innerHeight;
    const findings: Array<{ severity: "P0" | "P1" | "P2"; code: string; detail: string }> = [];

    // 1. 页面横向溢出
    const docSW = document.documentElement.scrollWidth;
    if (docSW > W + 2) {
      findings.push({ severity: "P1", code: "H_OVERFLOW", detail: `页面横向溢出 scrollWidth=${docSW} > clientWidth=${W}` });
    }

    // 2. 固定高度 overflow:hidden 容器内容被裁切（画物语同类 bug 检测）
    const hiddenRoots = [...document.querySelectorAll<HTMLElement>("*")].filter((el) => {
      const cs = getComputedStyle(el);
      if (cs.overflowY !== "hidden" && cs.overflow !== "hidden") return false;
      const r = el.getBoundingClientRect();
      if (r.height < H * 0.65 || r.width < W * 0.5) return false;
      return el.scrollHeight > el.clientHeight + 8;
    });
    for (const el of hiddenRoots.slice(0, 3)) {
      findings.push({
        severity: "P0",
        code: "CLIPPED_CONTAINER",
        detail: `overflow:hidden 容器内容超高被裁切: ${el.tagName}.${String(el.className).slice(0, 40)} scrollH=${el.scrollHeight} > clientH=${el.clientHeight}`,
      });
    }

    // 3. 主要操作按钮可见性 / 屏幕内 / 未被遮挡
    const btns = [...document.querySelectorAll<HTMLElement>("button, a[role='button'], a.hall-primary")];
    const docCanScrollY = document.documentElement.scrollHeight > H + 12 && getComputedStyle(document.body).overflowY !== "hidden" && getComputedStyle(document.documentElement).overflowY !== "hidden";
    for (const btn of btns) {
      const cs = getComputedStyle(btn);
      if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) < 0.08) continue;
      if (btn.closest(".party-bar")) continue;
      const text = (btn.innerText || btn.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
      if (!text || !primaryRe.test(text)) continue;
      const r = btn.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      // 是否被 overflow:hidden 祖先裁切（遇到可纵向滚动的祖先如 .party-game-frame 则停下，因为用户可滚到它）
      let cur = btn.parentElement;
      let clippedBy: string | null = null;
      let scrollableAncestor = false;
      while (cur && cur !== document.documentElement) {
        const pcs = getComputedStyle(cur);
        if ((pcs.overflowY === "auto" || pcs.overflowY === "scroll") && cur.scrollHeight > cur.clientHeight + 4) {
          scrollableAncestor = true;
          break;
        }
        if (pcs.overflowY === "hidden" || pcs.overflowY === "clip") {
          const pr = cur.getBoundingClientRect();
          if (r.bottom > pr.bottom + 2 || r.top < pr.top - 2) {
            clippedBy = `${cur.tagName}.${String(cur.className).slice(0, 32)}`;
            break;
          }
        }
        cur = cur.parentElement;
      }
      if (clippedBy) {
        findings.push({
          severity: "P0",
          code: "BTN_CLIPPED",
          detail: `主按钮「${text.slice(0, 18)}」被不可滚祖先 ${clippedBy} 裁切 (btnBottom=${Math.round(r.bottom)}, H=${H})`,
        });
      } else if (r.bottom > H + 2 || r.top < -2 || r.right > W + 2 || r.left < -2) {
        const canScroll = docCanScrollY || scrollableAncestor;
        const isLockedGame = !canScroll;
        findings.push({
          severity: isLockedGame ? "P0" : "P1",
          code: "BTN_OFFSCREEN",
          detail: `主按钮「${text.slice(0, 18)}」超出首屏 (${Math.round(r.left)},${Math.round(r.top)}..${Math.round(r.right)},${Math.round(r.bottom)} / ${W}x${H}, canScroll=${canScroll})`,
        });
      } else {
        // 屏幕内时检查中心点是否被其他元素挡住
        const cx = Math.min(W - 1, Math.max(1, r.left + r.width / 2));
        const cy = Math.min(H - 1, Math.max(1, r.top + r.height / 2));
        const topEl = document.elementFromPoint(cx, cy) as HTMLElement | null;
        if (topEl && topEl !== btn && !btn.contains(topEl) && !topEl.contains(btn)) {
          const tcs = getComputedStyle(topEl);
          if (tcs.pointerEvents !== "none") {
            findings.push({
              severity: "P0",
              code: "BTN_COVERED",
              detail: `主按钮「${text.slice(0, 18)}」被 ${topEl.tagName}.${String(topEl.className).slice(0, 32)} 挡住`,
            });
          }
        }
      }
    }

    // 4. 按钮/标题文字溢出或异常竖排换行
    let textIssues = 0;
    for (const el of btns) {
      if (textIssues >= 4) break;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.height < 12) continue;
      const txt = (el.innerText || "").replace(/\s+/g, " ").trim();
      if (!txt) continue;
      if (cs.textOverflow !== "ellipsis" && cs.overflowX !== "auto" && cs.overflowX !== "scroll" && el.scrollWidth > el.clientWidth + 4) {
        findings.push({
          severity: "P1",
          code: "TEXT_OVERFLOW",
          detail: `按钮文字横向溢出「${txt.slice(0, 18)}」scrollW=${el.scrollWidth} > clientW=${el.clientWidth}`,
        });
        textIssues++;
      } else if (txt.length <= 5 && r.height > 64 && r.width < 110 && !el.closest(".cart, [data-game]")) {
        findings.push({
          severity: "P1",
          code: "BTN_WRAP",
          detail: `短按钮异常换行「${txt}」(${Math.round(r.width)}x${Math.round(r.height)})`,
        });
        textIssues++;
      }
    }

    // 5. 大屏宽度利用率检查（>= 1920 时主内容仍被锁死在极窄手机条）
    if (W >= 1920) {
      const root = (document.querySelector(".party-game > *") ?? document.querySelector("#root > *")) as HTMLElement | null;
      if (root) {
        const inner = [...root.children].find((c) => {
          const r = c.getBoundingClientRect();
          return r.height > H * 0.4 && r.width > 200;
        }) as HTMLElement | undefined;
        const target = inner ?? root;
        const tr = target.getBoundingClientRect();
        if (tr.width > 200 && tr.width < 600) {
          findings.push({
            severity: "P2",
            code: "NARROW_ON_WIDE",
            detail: `${W}px 大屏上主区仅宽 ${Math.round(tr.width)}px (${Math.round((tr.width / W) * 100)}%)，两侧大片留白`,
          });
        }
      }
    }

    return findings;
  }, PRIMARY_BTN_RE.source);

  const hasP0P1 = raw.some((f) => f.severity === "P0" || f.severity === "P1");
  let savedShot: string | undefined;
  if (shotPath && (hasP0P1 || shotPath.endsWith(".always.png"))) {
    const finalPath = shotPath.replace(/\.always\.png$/, ".png");
    await page.screenshot({ path: finalPath });
    savedShot = finalPath;
  }

  return raw.map((f) => ({
    ...meta,
    ...f,
    shot: savedShot,
  }));
}

async function connectSocket(): Promise<Socket> {
  const s = clientIo(BASE, { transports: ["websocket"] });
  await new Promise<void>((res, rej) => {
    const t = setTimeout(() => rej(new Error("socket connect timeout")), 6000);
    s.once("connect", () => { clearTimeout(t); res(); });
  });
  return s;
}

async function dismissIntros(p: Page) {
  for (let i = 0; i < 4; i++) {
    let acted = false;
    for (const sel of ['button[aria-label="跳过教学"]', '[data-testid="xb-tutorial-skip"]', ".cs-tutorial .cs-close"]) {
      const loc = p.locator(sel).first();
      if (await loc.isVisible().catch(() => false)) {
        await loc.click().catch(() => {});
        acted = true;
      }
    }
    const btn = p.getByRole("button", { name: /^(我看懂了|跳过教学|跳过引导|我知道了|知道了|关闭教学)$/ }).first();
    if (await btn.isVisible().catch(() => false)) {
      await btn.click().catch(() => {});
      acted = true;
    }
    if (!acted) break;
    await p.waitForTimeout(200);
  }
}

async function newDesktopContext(browser: Browser, width = 1440, height = 900, dpr = 1): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    permissions: ["microphone"],
  });
  ctx.setDefaultTimeout(7000);
  return ctx;
}

async function sweepSizes(
  page: Page,
  sizes: ViewportSpec[],
  meta: Omit<DesktopFinding, "severity" | "code" | "detail" | "shot" | "size">,
  shotPrefix: string
): Promise<DesktopFinding[]> {
  const all: DesktopFinding[] = [];
  for (const sz of sizes) {
    await page.setViewportSize({ width: sz.width, height: sz.height });
    await page.waitForTimeout(220);
    const shotPath = resolve(OUT_DIR, `${shotPrefix}-${sz.label}${sz.saveShot ? ".always.png" : ".png"}`);
    const found = await auditViewport(page, { ...meta, size: sz.label }, shotPath);
    all.push(...found);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  return all;
}

async function auditNonGamePages(browser: Browser, sizes: ViewportSpec[]): Promise<DesktopFinding[]> {
  const findings: DesktopFinding[] = [];
  const ctx = await newDesktopContext(browser, 1440, 900);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/favicon|ERR_|404|Failed to load resource/.test(m.text())) errors.push(m.text());
  });

  // 1. 大厅首页 + 卡带网格 + 详情底栏 + Esc 关闭
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);
  findings.push(...(await sweepSizes(page, sizes, { game: "hall", roomType: "non-game", phase: "grid", role: "user", players: 1 }, "non-game-hall")));

  // 点开第一个卡带详情底栏，检查宽屏弹窗形态 & Esc 是否可关闭
  await page.setViewportSize({ width: 1920, height: 1080 });
  const cart = page.locator('[data-testid="cart-un"]').first();
  if (await cart.isVisible().catch(() => false)) {
    await cart.click();
    await page.waitForTimeout(350);
    findings.push(...(await sweepSizes(page, CORE_SIZES, { game: "hall-detail", roomType: "non-game", phase: "detail-sheet", role: "user", players: 1 }, "non-game-hall-detail")));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    const stillOpen = await page.locator('[data-testid="hall-detail"]').isVisible().catch(() => false);
    if (stillOpen) {
      findings.push({
        severity: "P1",
        code: "ESC_NOT_CLOSE",
        game: "hall-detail",
        roomType: "non-game",
        phase: "detail-sheet",
        role: "user",
        players: 1,
        size: "1920x1080",
        detail: "大厅游戏详情弹窗按 Esc 无法关闭",
      });
      await page.locator(".hall-sheet-bg").click({ position: { x: 20, y: 20 } }).catch(() => {});
      await page.waitForTimeout(300);
    }
  }

  // 2. 反馈弹窗、更新公告、公开大厅、我的、加群、打赏
  const triggers: Array<{ id: string; re: RegExp; closeBg?: string }> = [
    { id: "public-lobby", re: /公开大厅|公开房/ },
    { id: "my-page", re: /^我的$/ },
    { id: "feedback", re: /反馈/ },
    { id: "notices", re: /更新|公告/ },
    { id: "wechat-group", re: /加群|微信群/ },
    { id: "support-tip", re: /支持|打赏|请喝/ },
  ];
  for (const t of triggers) {
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(600);
    const btn = page.locator("button, a").filter({ hasText: t.re }).first();
    if (await btn.isVisible().catch(() => false)) {
      const href = await btn.getAttribute("href");
      if (href && /^https?:\/\//.test(href)) {
        // 外链只记录存在，不跳出本站
        continue;
      }
      await btn.click().catch(() => {});
      await page.waitForTimeout(450);
      findings.push(...(await sweepSizes(page, CORE_SIZES, { game: t.id, roomType: "non-game", phase: "open", role: "user", players: 1 }, `non-game-${t.id}`)));
      // 测试 Esc 关闭
      if (["feedback", "notices", "wechat-group", "support-tip"].includes(t.id)) {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(250);
        const dialogOpen = await page.locator('[role="dialog"]').first().isVisible().catch(() => false);
        if (dialogOpen) {
          findings.push({
            severity: "P1",
            code: "ESC_NOT_CLOSE",
            game: t.id,
            roomType: "non-game",
            phase: "open",
            role: "user",
            players: 1,
            size: "1440x900",
            detail: `${t.id} 弹窗按 Esc 无法关闭`,
          });
        }
      }
    }
  }

  // 3. 状态页
  await page.goto(BASE + "/?status=1", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(800);
  findings.push(...(await sweepSizes(page, CORE_SIZES, { game: "status", roomType: "non-game", phase: "page", role: "user", players: 1 }, "non-game-status")));

  // 4. 派对房大厅
  await page.goto(BASE + "/?party=new", { waitUntil: "domcontentloaded" });
  await page.locator(".party-lobby").waitFor({ timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(600);
  findings.push(...(await sweepSizes(page, sizes, { game: "party-lobby", roomType: "party", phase: "lobby", role: "host", players: 1 }, "non-game-party")));

  if (errors.length) {
    findings.push({
      severity: "P0",
      code: "CONSOLE_ERROR",
      game: "non-game",
      roomType: "non-game",
      phase: "all",
      role: "user",
      players: 1,
      size: "all",
      detail: errors.slice(0, 5).join(" | "),
    });
  }
  await ctx.close();
  return findings;
}

async function auditPartyGame(browser: Browser, g: GameSpec, players: number, sizes: ViewportSpec[]): Promise<DesktopFinding[]> {
  const findings: DesktopFinding[] = [];
  const ctxH = await newDesktopContext(browser);
  const ctxG = await newDesktopContext(browser);
  const host = await ctxH.newPage();
  const guest = await ctxG.newPage();
  const errors: string[] = [];
  host.on("pageerror", (e) => errors.push(`H:${e.message}`));
  guest.on("pageerror", (e) => errors.push(`G:${e.message}`));
  host.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|404|Failed to load resource/.test(m.text())) errors.push(`H:${m.text()}`); });
  guest.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|404|Failed to load resource/.test(m.text())) errors.push(`G:${m.text()}`); });

  const extraSocks: Socket[] = [];
  try {
    await host.goto(BASE + "/?party=new", { waitUntil: "domcontentloaded" });
    await host.locator(".party-lobby").waitFor({ timeout: 10000 });
    const partyUrl = host.url();
    const partyCode = new URL(partyUrl).searchParams.get("party")!;
    await guest.goto(partyUrl, { waitUntil: "domcontentloaded" });
    await guest.locator(".party-lobby").waitFor({ timeout: 10000 });

    // 加入到最大人数（2 个真浏览器 + 其余 socket 成员）
    for (let i = 2; i < players; i++) {
      const es = await connectSocket();
      extraSocks.push(es);
      await es.timeout(8000).emitWithAck("party:join", { code: partyCode, name: `桌友${i + 1}` });
    }

    const partyGameId = g.partyId ?? g.id;
    const card = host.locator(`[data-game="${partyGameId}"]`).first();
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await host.waitForTimeout(400);
    const launch = host.getByRole("button", { name: /进入|开局|开始这局|确认/ }).first();
    if (await launch.isVisible().catch(() => false)) await launch.click().catch(() => {});

    await host.locator(".party-game").waitFor({ timeout: 15000 });
    await guest.locator(".party-game").waitFor({ timeout: 15000 });
    await host.waitForTimeout(1200);
    await dismissIntros(host);
    await dismissIntros(guest);

    // 准备页审查（房主 + 普通玩家）
    findings.push(...(await sweepSizes(host, sizes, { game: g.id, roomType: "party", phase: "prep", role: "host", players }, `${g.id}-party-prep-h`)));
    findings.push(...(await sweepSizes(guest, CORE_SIZES, { game: g.id, roomType: "party", phase: "prep", role: "guest", players }, `${g.id}-party-prep-g`)));

    // 尝试开局
    for (let attempt = 0; attempt < 5; attempt++) {
      for (const p of [host, guest]) {
        await dismissIntros(p);
        const prep = p.getByRole("button", { name: /^(准备|我准备好了|开始这一局)$/ }).first();
        if (await prep.isVisible().catch(() => false) && !(await prep.isDisabled().catch(() => true))) {
          await prep.click().catch(() => {});
        }
      }
      const startBtn = host.getByRole("button", { name: /^(开始|开始游戏|开始对局|开始牌局|开始发牌|开始比赛)(\s*[·(（→].*)?$/ }).first();
      if (await startBtn.isVisible().catch(() => false) && !(await startBtn.isDisabled().catch(() => true))) {
        await startBtn.scrollIntoViewIfNeeded().catch(() => {});
        await startBtn.click().catch(() => {});
      }
      await host.waitForTimeout(600);
    }
    await host.waitForTimeout(1200);
    await dismissIntros(host);
    await dismissIntros(guest);

    // 局中审查（房主 + 普通玩家）
    findings.push(...(await sweepSizes(host, sizes, { game: g.id, roomType: "party", phase: "mid", role: "host", players }, `${g.id}-party-mid-h`)));
    findings.push(...(await sweepSizes(guest, CORE_SIZES, { game: g.id, roomType: "party", phase: "mid", role: "guest", players }, `${g.id}-party-mid-g`)));
  } catch (err: any) {
    findings.push({
      severity: "P0",
      code: "RUN_ERROR",
      game: g.id,
      roomType: "party",
      phase: "flow",
      role: "host",
      players,
      size: "1440x900",
      detail: `派对房流程异常: ${err?.message ?? String(err)}`,
    });
  } finally {
    if (errors.length) {
      findings.push({
        severity: "P0",
        code: "CONSOLE_ERROR",
        game: g.id,
        roomType: "party",
        phase: "all",
        role: "host",
        players,
        size: "all",
        detail: errors.slice(0, 5).join(" | "),
      });
    }
    for (const s of extraSocks) s.close();
    await ctxH.close();
    await ctxG.close();
  }
  return findings;
}

async function auditNormalGame(browser: Browser, g: GameSpec, players: number, sizes: ViewportSpec[]): Promise<DesktopFinding[]> {
  const findings: DesktopFinding[] = [];
  const ctxH = await newDesktopContext(browser);
  const host = await ctxH.newPage();
  const errors: string[] = [];
  host.on("pageerror", (e) => errors.push(`H:${e.message}`));
  host.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|404|Failed to load resource/.test(m.text())) errors.push(`H:${m.text()}`); });

  try {
    await host.goto(BASE + g.online, { waitUntil: "domcontentloaded" });
    await host.waitForTimeout(1000);
    await dismissIntros(host);

    // 入口/建房页审查
    findings.push(...(await sweepSizes(host, CORE_SIZES, { game: g.id, roomType: "normal", phase: "entry", role: "host", players: 1 }, `${g.id}-normal-entry-h`)));

    // 填昵称并建房
    const nameInput = host.locator('input[type="text"], input:not([type])').first();
    if (await nameInput.isVisible().catch(() => false)) {
      const val = await nameInput.inputValue().catch(() => "");
      if (!val.trim()) await nameInput.fill("房主甲").catch(() => {});
    }
    const createBtn = host.getByRole("button", { name: /^(创建房间|开新房|新建房间|开房|创建新房间|创建对局|创建)/ }).first();
    if (await createBtn.isVisible().catch(() => false)) {
      await createBtn.click().catch(() => {});
      await host.waitForTimeout(1200);
      await dismissIntros(host);
      // 尽量加满人机（若支持人机）
      if (g.bots) {
        const addBot = host.getByRole("button", { name: /添加人机|\+ 人机|加人机|补人机/ }).first();
        for (let k = 0; k < players - 1; k++) {
          if (await addBot.isVisible().catch(() => false) && !(await addBot.isDisabled().catch(() => true))) {
            await addBot.click().catch(() => {});
            await host.waitForTimeout(180);
          } else break;
        }
      }
      findings.push(...(await sweepSizes(host, sizes, { game: g.id, roomType: "normal", phase: "prep", role: "host", players }, `${g.id}-normal-prep-h`)));

      // 如果可直接开始（如加满人机），开局并测局中
      const startBtn = host.getByRole("button", { name: /^(开始|开始游戏|开始对局|开始牌局|开始发牌|开始比赛)(\s*[·(（→].*)?$/ }).first();
      if (await startBtn.isVisible().catch(() => false) && !(await startBtn.isDisabled().catch(() => true))) {
        await startBtn.click().catch(() => {});
        await host.waitForTimeout(1400);
        await dismissIntros(host);
        findings.push(...(await sweepSizes(host, sizes, { game: g.id, roomType: "normal", phase: "mid", role: "host", players }, `${g.id}-normal-mid-h`)));
      }
    }
  } catch (err: any) {
    findings.push({
      severity: "P0",
      code: "RUN_ERROR",
      game: g.id,
      roomType: "normal",
      phase: "flow",
      role: "host",
      players,
      size: "1440x900",
      detail: `普通房流程异常: ${err?.message ?? String(err)}`,
    });
  } finally {
    if (errors.length) {
      findings.push({
        severity: "P0",
        code: "CONSOLE_ERROR",
        game: g.id,
        roomType: "normal",
        phase: "all",
        role: "host",
        players,
        size: "all",
        detail: errors.slice(0, 5).join(" | "),
      });
    }
    await ctxH.close();
  }
  return findings;
}

async function main() {
  const sizes = getSizes();
  const browser = await chromium.launch({
    executablePath: process.env.PW_EXEC || undefined,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });

  const allFindings: DesktopFinding[] = [];
  try {
    if (GAME_ARG === "non-game") {
      const f = await auditNonGamePages(browser, sizes);
      allFindings.push(...f);
      writeFileSync(resolve(REPORT_DIR, "non-game.json"), JSON.stringify(f, null, 2));
      console.log(`[non-game] P0=${f.filter((x) => x.severity === "P0").length} P1=${f.filter((x) => x.severity === "P1").length} P2=${f.filter((x) => x.severity === "P2").length}`);
    } else {
      const targets =
        GAME_ARG === "all"
          ? ALL_GAMES
          : GAME_ARG.split(",").map((id) => {
              const found = ALL_GAMES.find((x) => x.id === id.trim() || x.partyId === id.trim());
              if (!found) throw new Error(`未知游戏代号: ${id}`);
              return found;
            });

      for (const g of targets) {
        const players = PLAYERS_OVERRIDE ?? g.max;
        const gf: DesktopFinding[] = [];
        if (MODE === "both" || MODE === "normal") {
          gf.push(...(await auditNormalGame(browser, g, players, sizes)));
        }
        if (MODE === "both" || MODE === "party") {
          gf.push(...(await auditPartyGame(browser, g, players, sizes)));
        }
        allFindings.push(...gf);
        writeFileSync(resolve(REPORT_DIR, `${g.id}.json`), JSON.stringify(gf, null, 2));
        const p0 = gf.filter((x) => x.severity === "P0").length;
        const p1 = gf.filter((x) => x.severity === "P1").length;
        const p2 = gf.filter((x) => x.severity === "P2").length;
        console.log(`[${g.id} ${g.title} ${players}p] P0=${p0} P1=${p1} P2=${p2}`);
        for (const item of gf.filter((x) => x.severity === "P0").slice(0, 5)) {
          console.log(`  P0 ${item.roomType}/${item.phase}/${item.role}/${item.size} ${item.code}: ${item.detail}`);
        }
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
