/**
 * 电脑端 P1 专项真浏览器验收脚本（verify-desktop-p1.ts）
 *
 * 覆盖：
 *  第一批：
 *   1. 大厅游戏详情弹窗（1024×600 / 960×560）：首屏可见「开房间」、Esc 可关闭。
 *   2. 反馈弹窗（1024×600 / 960×560）：首屏可见「提交」、空内容 Esc 关闭、有草稿时 Esc/点遮罩不静默丢稿（出现放弃确认条）。
 *   3. 传情画意（Studio.tsx）与幸运四叶草（SoClover.tsx）：中文输入法组合态（compositionstart / isComposing）按 Enter 不误提交。
 *  第二批：
 *   4. 牛头王（10 人局，1024×600 / 960×560）：底栏不压盖下排手牌。
 *   5. 双黑A五十K（4 人局，960×560 / 1024×600 / 1366×768）：手牌与出牌/过牌按钮首屏完整可见。
 *   6. 卡波（5 人局，960×560 / 1024×600）：弃牌堆牌面不压住「弃牌堆」文字，手牌不溢出框外。
 *   7. Flip 7（10 人确定性 freeze 种子，844×390 / 859×390 / 860×390 / 932×430）：选人栏不压住自己状态栏（overlapMe=false），第 10 位可点击生效。
 *  手机竖屏回归：
 *   8. 390×844 竖屏回归：大厅详情、反馈弹窗、牛头王、双黑A五十K、卡波、Flip 7 均无横向溢出与控制台报错。
 *
 * 输出：docs/desktop-pass/reports/p1-verify.json + docs/desktop-pass/p1-evidence/*.png
 */

import { chromium, type Browser, type Page } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { io as clientIo, type Socket } from "socket.io-client";
import { createFL } from "../packages/flip7/src/index.ts";
import { gameScope } from "../packages/drawing-party/src/index.ts";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3361").replace(/\/$/, "");
const EVID_DIR = resolve("docs/desktop-pass/p1-evidence");
const REPORT_PATH = resolve("docs/desktop-pass/reports/p1-verify.json");
mkdirSync(EVID_DIR, { recursive: true });
mkdirSync(resolve("docs/desktop-pass/reports"), { recursive: true });

interface CheckResult {
  id: string;
  batch: "B1" | "B2" | "MOBILE_REG";
  game: string;
  size: string;
  players: number;
  role: string;
  action: string;
  expected: string;
  actual: string;
  passed: boolean;
  shot?: string;
}

const results: CheckResult[] = [];

function record(r: CheckResult) {
  results.push(r);
  console.log(`[${r.passed ? "PASS" : "FAIL"}] ${r.id} (${r.size}): ${r.actual}`);
}

async function connectSocket(): Promise<Socket> {
  const s = clientIo(BASE, { transports: ["websocket"] });
  await new Promise<void>((res, rej) => {
    const t = setTimeout(() => rej(new Error("socket connect timeout")), 6000);
    s.once("connect", () => { clearTimeout(t); res(); });
  });
  return s;
}

async function newPage(browser: Browser, width: number, height: number) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errs.push(`console.error: ${m.text()}`); });
  return { ctx, page, errs };
}

async function hOverflow(page: Page): Promise<number> {
  return page.evaluate(() => Math.round(document.documentElement.scrollWidth - window.innerWidth));
}

function findFLFreezeSeed(): number {
  const names = Array.from({ length: 10 }, (_, i) => `P${i + 1}`);
  for (let seed = 1; seed < 50000; seed++) {
    const st = createFL(names, { seed, target: 200 });
    if (st.pending && st.pending.card === "freeze" && st.pending.seat === 0) return seed;
  }
  throw new Error("未找到 Flip 7 freeze 种子");
}

// ============================================================
// Batch 1: 大厅详情弹窗 + 反馈弹窗（1024×600、960×560、390×844）
// ============================================================
async function verifyHallAndFeedback(browser: Browser) {
  for (const [w, h, batch] of [[1024, 600, "B1"], [960, 560, "B1"], [390, 844, "MOBILE_REG"]] as const) {
    const { ctx, page, errs } = await newPage(browser, w, h);
    try {
      await page.goto(BASE, { waitUntil: "domcontentloaded" });
      await page.locator("button.cart").first().waitFor({ timeout: 10000 });
      await page.waitForTimeout(300);

      // 1) 大厅详情弹窗
      await page.locator("button.cart").first().click();
      await page.locator('[data-testid="hall-detail"]').waitFor({ timeout: 5000 });
      await page.waitForTimeout(250);
      const detailShot = `docs/desktop-pass/p1-evidence/hall-detail-${w}x${h}.png`;
      await page.screenshot({ path: resolve(detailShot) });

      const primaryRect = await page.locator('[data-testid="hall-detail"] .hall-primary').first().boundingBox();
      const ov1 = await hOverflow(page);
      const btnInView = !!primaryRect && primaryRect.y >= 0 && primaryRect.y + primaryRect.height <= h + 2;

      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      const closedByEsc = (await page.locator('[data-testid="hall-detail"]').count()) === 0;

      record({
        id: `hall-detail-${w}x${h}`,
        batch,
        game: "大厅详情弹窗",
        size: `${w}×${h}`,
        players: 1,
        role: "访客",
        action: "点击首张游戏卡带打开详情，检查「开房间」首屏可达并按 Esc 关闭",
        expected: "主按钮在视口内、无横向溢出、Esc 关闭弹窗",
        actual: `btnBottom=${primaryRect ? Math.round(primaryRect.y + primaryRect.height) : -1}/${h}, closedByEsc=${closedByEsc}, hOverflow=${ov1}, errs=${errs.length}`,
        passed: btnInView && closedByEsc && ov1 <= 2 && errs.length === 0,
        shot: detailShot,
      });

      // 2) 反馈弹窗（空草稿 Esc 关闭 + 有草稿不静默丢稿）
      await page.getByRole("button", { name: /反馈/ }).first().click();
      await page.locator('[data-testid="fb-sheet"]').waitFor({ timeout: 5000 });
      await page.waitForTimeout(250);
      const fbShot = `docs/desktop-pass/p1-evidence/feedback-${w}x${h}.png`;
      await page.screenshot({ path: resolve(fbShot) });

      const submitRect = await page.locator('[data-testid="fb-send"]').boundingBox();
      const submitInView = !!submitRect && submitRect.y >= 0 && submitRect.y + submitRect.height <= h + 2;

      // 空内容按 Esc 直接关闭
      await page.keyboard.press("Escape");
      await page.waitForTimeout(250);
      const emptyEscClosed = (await page.locator('[data-testid="fb-sheet"]').count()) === 0;

      // 重新打开，输入草稿，按 Esc -> 弹出确认条而不是关闭
      await page.getByRole("button", { name: /反馈/ }).first().click();
      await page.locator('[data-testid="fb-text"]').waitFor({ timeout: 5000 });
      await page.locator('[data-testid="fb-text"]').fill("这是一段未提交的测试草稿");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(250);
      const confirmShownOnEsc = (await page.locator('[data-testid="fb-discard-confirm"]').count()) === 1;
      const stillOpen = (await page.locator('[data-testid="fb-sheet"]').count()) === 1;
      const fbConfirmShot = `docs/desktop-pass/p1-evidence/feedback-discard-${w}x${h}.png`;
      if (w === 1024) await page.screenshot({ path: resolve(fbConfirmShot) });

      // 点「继续编辑」保留草稿
      await page.locator('[data-testid="fb-discard-keep"]').click();
      await page.waitForTimeout(150);
      const draftKept = (await page.locator('[data-testid="fb-text"]').inputValue()) === "这是一段未提交的测试草稿";

      // 点遮罩 -> 再次提示 -> 点「放弃并关闭」关闭
      await page.locator(".hall-sheet-bg").click({ position: { x: 8, y: 8 } });
      await page.waitForTimeout(250);
      const confirmShownOnBackdrop = (await page.locator('[data-testid="fb-discard-confirm"]').count()) === 1;
      await page.locator('[data-testid="fb-discard-yes"]').click();
      await page.waitForTimeout(250);
      const closedAfterConfirm = (await page.locator('[data-testid="fb-sheet"]').count()) === 0;
      const ov2 = await hOverflow(page);

      record({
        id: `feedback-modal-${w}x${h}`,
        batch,
        game: "反馈弹窗",
        size: `${w}×${h}`,
        players: 1,
        role: "访客",
        action: "验证首屏提交键、空草稿 Esc 关闭、有草稿 Esc/遮罩防丢稿确认条",
        expected: "提交键在视口内、空草稿 Esc 关闭、有草稿需二次确认且继续编辑保留内容",
        actual: `submitBottom=${submitRect ? Math.round(submitRect.y + submitRect.height) : -1}/${h}, emptyEsc=${emptyEscClosed}, escConfirm=${confirmShownOnEsc && stillOpen}, draftKept=${draftKept}, maskConfirm=${confirmShownOnBackdrop}, finalClosed=${closedAfterConfirm}, hOverflow=${ov2}, errs=${errs.length}`,
        passed: submitInView && emptyEscClosed && confirmShownOnEsc && stillOpen && draftKept && confirmShownOnBackdrop && closedAfterConfirm && ov2 <= 2 && errs.length === 0,
        shot: w === 1024 ? fbConfirmShot : fbShot,
      });
    } finally {
      await ctx.close();
    }
  }
}

// ============================================================
// Batch 1: 幸运四叶草 (SoClover) + 传情画意 (Studio) IME isComposing 保护
// ============================================================
async function verifyIMEProtection(browser: Browser) {
  // 1) 幸运四叶草 SoClover（默认 3 人）
  const s1 = await connectSocket();
  const s2 = await connectSocket();
  const s3 = await connectSocket();
  const { ctx, page, errs } = await newPage(browser, 1024, 600);
  try {
    const cr: any = await s1.timeout(6000).emitWithAck("sc:create", {});
    if (!cr?.ok) throw new Error(`sc:create failed: ${JSON.stringify(cr)}`);
    const code = cr.code as string;
    const c1: any = await s1.timeout(6000).emitWithAck("sc:claim", { code, name: "房主甲" });
    const c2: any = await s2.timeout(6000).emitWithAck("sc:claim", { code, name: "玩家乙" });
    const c3: any = await s3.timeout(6000).emitWithAck("sc:claim", { code, name: "玩家丙" });
    let snap = c3.snapshot;
    const r3: any = await s3.timeout(6000).emitWithAck("sc:action", { code, token: c3.token, version: snap.version, seq: 1, action: { type: "READY_LOBBY" } });
    if (r3?.snapshot) snap = r3.snapshot;
    const r2: any = await s2.timeout(6000).emitWithAck("sc:action", { code, token: c2.token, version: snap.version, seq: 1, action: { type: "READY_LOBBY" } });
    if (r2?.snapshot) snap = r2.snapshot;
    const r1: any = await s1.timeout(6000).emitWithAck("sc:action", { code, token: c1.token, version: snap.version, seq: 1, action: { type: "READY_LOBBY" } });
    if (r1?.snapshot) snap = r1.snapshot;
    const st: any = await s1.timeout(6000).emitWithAck("sc:action", { code, token: c1.token, version: snap.version, seq: 2, action: { type: "START" } });
    if (!st?.ok) throw new Error(`sc:start failed: ${JSON.stringify(st)}`);

    await page.addInitScript(({ c, t }) => {
      localStorage.setItem(`sc:${c}`, t);
    }, { c: code, t: c1.token });
    await page.goto(`${BASE}/?game=sc&room=${code}`, { waitUntil: "domcontentloaded" });
    await page.locator(".sc-leaf button.empty").first().waitFor({ timeout: 10000 });
    await page.locator(".sc-leaf button.empty").first().click();
    const inp = page.locator(".sc-leaf input").first();
    await inp.waitFor({ timeout: 5000 });
    await inp.fill("四叶草");

    // 模拟中文输入法组合态下按 Enter：不应 blur 或提交
    const imeResult = await page.evaluate(() => {
      const el = document.querySelector(".sc-leaf input") as HTMLInputElement | null;
      if (!el) return { found: false, stayedFocused: false, blurredAfterEnd: false };
      el.focus();
      el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "si" }));
      el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 229, bubbles: true, cancelable: true }));
      const stayedFocused = document.activeElement === el;
      el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "四" }));
      el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 13, bubbles: true, cancelable: true }));
      const blurredAfterEnd = document.activeElement !== el;
      return { found: true, stayedFocused, blurredAfterEnd };
    });

    record({
      id: "ime-soclover-1024x600",
      batch: "B1",
      game: "幸运四叶草",
      size: "1024×600",
      players: 2,
      role: "房主",
      action: "在写线索输入框模拟 compositionstart + Enter(229)，再 compositionend + Enter(13)",
      expected: "组合态按 Enter 保持焦点不误提交；结束组合后按 Enter 正常完成输入",
      actual: `stayedFocused=${imeResult.stayedFocused}, blurredAfterEnd=${imeResult.blurredAfterEnd}, errs=${errs.length}`,
      passed: imeResult.found && imeResult.stayedFocused && imeResult.blurredAfterEnd && errs.length === 0,
    });
  } finally {
    await ctx.close();
    s1.disconnect();
    s2.disconnect();
    s3.disconnect();
  }

  // 2) 传情画意 tp/Table.tsx（3 人局进入写题阶段）
  const d1 = await connectSocket();
  const d2 = await connectSocket();
  const d3 = await connectSocket();
  const { ctx: dctx, page: dpage, errs: derrs } = await newPage(browser, 1024, 600);
  try {
    const cr: any = await d1.timeout(6000).emitWithAck("dp:create", { mode: "tp", count: 3, words: false });
    if (!cr?.ok) throw new Error(`dp:create failed: ${JSON.stringify(cr)}`);
    const code = cr.code as string;
    await d1.timeout(6000).emitWithAck("dp:join", { code, token: "" });
    await d2.timeout(6000).emitWithAck("dp:join", { code, token: "" });
    await d3.timeout(6000).emitWithAck("dp:join", { code, token: "" });
    const c1: any = await d1.timeout(6000).emitWithAck("dp:claim", { code, name: "画师一" });
    const c2: any = await d2.timeout(6000).emitWithAck("dp:claim", { code, name: "画师二" });
    const c3: any = await d3.timeout(6000).emitWithAck("dp:claim", { code, name: "画师三" });
    await d1.timeout(6000).emitWithAck("dp:action", { code, token: c1.token, op: "w0", scope: "lobby", action: { type: "WORDS", on: false } });
    await d1.timeout(6000).emitWithAck("dp:action", { code, token: c1.token, op: "r1", scope: "lobby", action: { type: "READY", ready: true } });
    await d2.timeout(6000).emitWithAck("dp:action", { code, token: c2.token, op: "r2", scope: "lobby", action: { type: "READY", ready: true } });
    await d3.timeout(6000).emitWithAck("dp:action", { code, token: c3.token, op: "r3", scope: "lobby", action: { type: "READY", ready: true } });
    const st: any = await d1.timeout(6000).emitWithAck("dp:action", { code, token: c1.token, op: "s1", scope: "lobby", action: { type: "START" } });
    if (!st?.ok) throw new Error(`dp:start failed: ${JSON.stringify(st)}`);
    const dpView = st.snapshot?.view;
    if (dpView?.phase === "THEME") {
      const scope = gameScope(dpView);
      const t1: any = await d1.timeout(6000).emitWithAck("dp:action", { code, token: c1.token, op: "t1", scope, action: { type: "THEME_VOTE", theme: 0 } });
      const t2: any = await d2.timeout(6000).emitWithAck("dp:action", { code, token: c2.token, op: "t2", scope, action: { type: "THEME_VOTE", theme: 0 } });
      const t3: any = await d3.timeout(6000).emitWithAck("dp:action", { code, token: c3.token, op: "t3", scope, action: { type: "THEME_VOTE", theme: 0 } });
      console.log("[DP theme votes]", t1?.ok, t2?.ok, t3?.ok, t3?.snapshot?.view?.phase);
    }
    d1.disconnect();

    await dpage.addInitScript(({ c, t }) => {
      localStorage.setItem(`dp-token-${c}`, t);
    }, { c: code, t: c1.token });
    await dpage.goto(`${BASE}/?game=tp&room=${code}`, { waitUntil: "domcontentloaded" });
    const inp = dpage.locator('textarea[aria-label="给朋友写个题目"]');
    await inp.waitFor({ timeout: 10000 });
    await dpage.waitForTimeout(300);
    await inp.fill("企鹅滑雪");

    const stayedBeforeSubmit = await dpage.evaluate(() => {
      const el = document.querySelector('textarea[aria-label="给朋友写个题目"]') as HTMLTextAreaElement | null;
      if (!el) return { found: false, beforeStillPresent: false };
      el.focus();
      el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "qi" }));
      el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 229, bubbles: true, cancelable: true }));
      return { found: true, beforeStillPresent: document.body.contains(el) };
    });
    await dpage.waitForTimeout(300);
    // 组合态按 Enter 后，输入阶段未被提交跳走，按钮仍在
    const stillInInputPhase = (await dpage.locator('textarea[aria-label="给朋友写个题目"]').count()) > 0;
    // 结束组合后按 Enter，应正常提交
    await dpage.evaluate(() => {
      const el = document.querySelector('textarea[aria-label="给朋友写个题目"]') as HTMLTextAreaElement | null;
      if (!el) return;
      el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "企鹅滑雪" }));
      el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 13, bubbles: true, cancelable: true }));
    });
    await dpage.waitForTimeout(500);
    const submittedAfterEnd = (await dpage.locator('textarea[aria-label="给朋友写个题目"][readonly]').count()) > 0; // 交了以后纸还在，只是不能再改

    record({
      id: "ime-studio-dp-1024x600",
      batch: "B1",
      game: "传情画意",
      size: "1024×600",
      players: 3,
      role: "房主",
      action: "在写题输入框模拟 compositionstart + Enter(229)，再 compositionend + Enter(13)",
      expected: "组合态按 Enter 不误提交；结束组合后按 Enter 正常提交进入等待",
      actual: `stillInInputPhase=${stillInInputPhase}, submittedAfterEnd=${submittedAfterEnd}, errs=${derrs.length}`,
      passed: stayedBeforeSubmit.found && stillInInputPhase && submittedAfterEnd && derrs.length === 0,
    });
  } finally {
    await dctx.close();
    d1.disconnect();
    d2.disconnect();
    d3.disconnect();
  }
}

// ============================================================
// Batch 2: 牛头王 nm (10人局，1024×600、960×560、390×844)
// ============================================================
async function verifySixNimmt(browser: Browser) {
  const s = await connectSocket();
  try {
    const cr: any = await s.timeout(6000).emitWithAck("nm:create", {});
    if (!cr?.ok) throw new Error(`nm:create failed: ${JSON.stringify(cr)}`);
    const code = cr.code as string;
    const cl: any = await s.timeout(6000).emitWithAck("nm:claim", { code, name: "牛王房主" });
    if (!cl?.ok) throw new Error(`nm:claim failed: ${JSON.stringify(cl)}`);
    const token = cl.token as string;
    for (let i = 0; i < 9; i++) {
      await s.timeout(6000).emitWithAck("nm:lobby", { code, token, action: { type: "ADD_BOT" } });
    }
    const st: any = await s.timeout(6000).emitWithAck("nm:lobby", { code, token, action: { type: "START" } });
    if (!st?.ok) throw new Error(`nm:start failed: ${JSON.stringify(st)}`);

    for (const [w, h, batch] of [[1024, 600, "B2"], [960, 560, "B2"], [390, 844, "MOBILE_REG"]] as const) {
      const { ctx, page, errs } = await newPage(browser, w, h);
      try {
        await page.addInitScript(({ c, t }) => {
          localStorage.setItem(`nm-seat-${c}`, t);
        }, { c: code, t: token });
        await page.goto(`${BASE}/?game=nm&room=${code}`, { waitUntil: "domcontentloaded" });
        await page.locator(".nm-handcard").first().waitFor({ timeout: 10000 });
        await page.waitForTimeout(350);

        const shot = `docs/desktop-pass/p1-evidence/nm-10p-${w}x${h}.png`;
        await page.screenshot({ path: resolve(shot) });

        const metrics = await page.evaluate(() => {
          const dock = document.querySelector(".nm-dock")?.getBoundingClientRect();
          const cards = Array.from(document.querySelectorAll(".nm-handcard")).map((el) => el.getBoundingClientRect());
          let maxCardBottom = 0;
          let overlapCount = 0;
          for (const c of cards) {
            if (c.bottom > maxCardBottom) maxCardBottom = c.bottom;
            if (dock && c.bottom > dock.top + 2 && c.top < dock.bottom && c.right > dock.left && c.left < dock.right) {
              overlapCount++;
            }
          }
          return {
            cards: cards.length,
            dockTop: dock ? Math.round(dock.top) : -1,
            dockBottom: dock ? Math.round(dock.bottom) : -1,
            maxCardBottom: Math.round(maxCardBottom),
            overlapCount,
            hOverflow: Math.round(document.documentElement.scrollWidth - window.innerWidth),
          };
        });

        record({
          id: `nm-10p-${w}x${h}`,
          batch,
          game: "牛头王",
          size: `${w}×${h}`,
          players: 10,
          role: "房主",
          action: "10 人局局中检查手牌与出牌底栏位置关系",
          expected: "10 张手牌完整呈现，底栏不压盖手牌，无横向溢出",
          actual: `cards=${metrics.cards}, maxCardBottom=${metrics.maxCardBottom}, dockTop=${metrics.dockTop}, overlapCount=${metrics.overlapCount}, hOverflow=${metrics.hOverflow}, errs=${errs.length}`,
          passed: metrics.cards >= 10 && metrics.overlapCount === 0 && metrics.hOverflow <= 2 && errs.length === 0,
          shot,
        });
      } finally {
        await ctx.close();
      }
    }
  } finally {
    s.disconnect();
  }
}

// ============================================================
// Batch 2: 双黑A五十K ba (4人局，960×560、1024×600、1366×768、390×844)
// ============================================================
async function verifyBlackA(browser: Browser) {
  const s = await connectSocket();
  try {
    const cr: any = await s.timeout(6000).emitWithAck("ba:create", {});
    if (!cr?.ok) throw new Error(`ba:create failed: ${JSON.stringify(cr)}`);
    const code = cr.code as string;
    const cl: any = await s.timeout(6000).emitWithAck("ba:claim", { code, name: "黑A房主" });
    if (!cl?.ok) throw new Error(`ba:claim failed: ${JSON.stringify(cl)}`);
    const token = cl.token as string;
    for (let i = 0; i < 3; i++) {
      const r: any = await s.timeout(6000).emitWithAck("ba:add-bot", { code, token });
      if (!r?.ok) throw new Error(`ba:add-bot failed: ${JSON.stringify(r)}`);
    }
    const st: any = await s.timeout(6000).emitWithAck("ba:ready", { code, token, ready: true, actionId: "ready-0" });
    if (!st?.ok) throw new Error(`ba:ready failed: ${JSON.stringify(st)}`);

    for (const [w, h, batch] of [[960, 560, "B2"], [1024, 600, "B2"], [1366, 768, "B2"], [390, 844, "MOBILE_REG"]] as const) {
      const { ctx, page, errs } = await newPage(browser, w, h);
      try {
        await page.addInitScript(({ c, t }) => {
          localStorage.setItem(`ba-seat-${c}`, t);
        }, { c: code, t: token });
        await page.goto(`${BASE}/?game=ba&room=${code}`, { waitUntil: "domcontentloaded" });
        await page.locator(".ba-actions button").first().waitFor({ timeout: 10000 });
        await page.waitForTimeout(350);

        const shot = `docs/desktop-pass/p1-evidence/ba-4p-${w}x${h}.png`;
        await page.screenshot({ path: resolve(shot) });

        const metrics = await page.evaluate(() => {
          const actions = document.querySelector(".ba-actions")?.getBoundingClientRect();
          const hand = document.querySelector(".ba-hand")?.getBoundingClientRect();
          const cards = document.querySelectorAll(".ba-hand .ba-card").length;
          return {
            cards,
            handBottom: hand ? Math.round(hand.bottom) : -1,
            actionsBottom: actions ? Math.round(actions.bottom) : -1,
            vh: window.innerHeight,
            hOverflow: Math.round(document.documentElement.scrollWidth - window.innerWidth),
          };
        });

        const inView = metrics.actionsBottom > 0 && metrics.actionsBottom <= metrics.vh + 4;
        record({
          id: `ba-4p-${w}x${h}`,
          batch,
          game: "双黑A五十K",
          size: `${w}×${h}`,
          players: 4,
          role: "房主",
          action: "4 人局局中检查手牌与出牌/过牌操作栏是否完整落在首屏内",
          expected: "手牌与出牌/过牌按钮均在视口内（bottom <= vh），无横向溢出",
          actual: `cards=${metrics.cards}, handBottom=${metrics.handBottom}, actionsBottom=${metrics.actionsBottom}/${metrics.vh}, hOverflow=${metrics.hOverflow}, errs=${errs.length}`,
          passed: metrics.cards >= 10 && (batch === "MOBILE_REG" ? metrics.hOverflow <= 2 : inView && metrics.hOverflow <= 2) && errs.length === 0,
          shot,
        });
      } finally {
        await ctx.close();
      }
    }
  } finally {
    s.disconnect();
  }
}

// ============================================================
// Batch 2: 卡波 cb (5人局，960×560、1024×600、390×844)
// ============================================================
async function verifyCabo(browser: Browser) {
  const s = await connectSocket();
  try {
    const cr: any = await s.timeout(6000).emitWithAck("cb:create", {});
    if (!cr?.ok) throw new Error(`cb:create failed: ${JSON.stringify(cr)}`);
    const code = cr.code as string;
    const cl: any = await s.timeout(6000).emitWithAck("cb:claim", { code, name: "卡波房主" });
    if (!cl?.ok) throw new Error(`cb:claim failed: ${JSON.stringify(cl)}`);
    const token = cl.token as string;
    for (let i = 0; i < 4; i++) {
      await s.timeout(6000).emitWithAck("cb:lobby", { code, token, action: { type: "ADD_BOT" } });
    }
    const st: any = await s.timeout(6000).emitWithAck("cb:lobby", { code, token, action: { type: "START" } });
    if (!st?.ok) throw new Error(`cb:start failed: ${JSON.stringify(st)}`);

    for (const [w, h, batch] of [[960, 560, "B2"], [1024, 600, "B2"], [390, 844, "MOBILE_REG"]] as const) {
      const { ctx, page, errs } = await newPage(browser, w, h);
      try {
        await page.addInitScript(({ c, t }) => {
          localStorage.setItem(`cb-seat-${c}`, t);
        }, { c: code, t: token });
        await page.goto(`${BASE}/?game=cb&room=${code}`, { waitUntil: "domcontentloaded" });
        await page.locator(".cb-table").waitFor({ timeout: 10000 });
        await page.waitForTimeout(450);

        const shot = `docs/desktop-pass/p1-evidence/cb-5p-${w}x${h}.png`;
        await page.screenshot({ path: resolve(shot) });

        const metrics = await page.evaluate(() => {
          const piles = Array.from(document.querySelectorAll(".cb-pile"));
          let pileLabelOverlap = false;
          for (const p of piles) {
            const card = p.querySelector(".cb-card")?.getBoundingClientRect();
            const lbl = p.querySelector("small")?.getBoundingClientRect();
            if (card && lbl && card.bottom > lbl.top + 1) pileLabelOverlap = true;
          }
          const me = document.querySelector(".cb-me")?.getBoundingClientRect();
          const row = document.querySelector(".cb-me .cb-row.mine")?.getBoundingClientRect();
          const meOverflow = !!(me && row && row.bottom > me.bottom + 2);
          return {
            pileCount: piles.length,
            pileLabelOverlap,
            meOverflow,
            hOverflow: Math.round(document.documentElement.scrollWidth - window.innerWidth),
          };
        });

        record({
          id: `cb-5p-${w}x${h}`,
          batch,
          game: "卡波",
          size: `${w}×${h}`,
          players: 5,
          role: "房主",
          action: "5 人局局中检查弃牌堆文字重叠与手牌框溢出",
          expected: "牌堆牌面不压盖文字，手牌不溢出 .cb-me，无横向溢出",
          actual: `piles=${metrics.pileCount}, pileLabelOverlap=${metrics.pileLabelOverlap}, meOverflow=${metrics.meOverflow}, hOverflow=${metrics.hOverflow}, errs=${errs.length}`,
          passed: metrics.pileCount >= 2 && !metrics.pileLabelOverlap && !metrics.meOverflow && metrics.hOverflow <= 2 && errs.length === 0,
          shot,
        });
      } finally {
        await ctx.close();
      }
    }
  } finally {
    s.disconnect();
  }
}

// ============================================================
// Batch 2: Flip 7 横屏 844×390 / 859×390 / 860×390 / 932×430 + 390×844 竖屏回归
// ============================================================
async function verifyFlip7Landscape(browser: Browser) {
  const seed = findFLFreezeSeed();
  console.log(`[FL P1] freeze seed=${seed}`);

  for (const [w, h, batch] of [
    [844, 390, "B2"],
    [859, 390, "B2"],
    [860, 390, "B2"],
    [932, 430, "B2"],
    [390, 844, "MOBILE_REG"],
  ] as const) {
    const s = await connectSocket();
    const { ctx, page, errs } = await newPage(browser, w, h);
    try {
      const cr: any = await s.timeout(6000).emitWithAck("fl:create", {});
      if (!cr?.ok) throw new Error(`fl:create failed: ${JSON.stringify(cr)}`);
      const code = cr.code as string;
      const cl: any = await s.timeout(6000).emitWithAck("fl:claim", { code, name: "P1" });
      if (!cl?.ok) throw new Error(`fl:claim failed: ${JSON.stringify(cl)}`);
      const token = cl.token as string;
      let snap = cl.snapshot;
      const ss: any = await s.timeout(6000).emitWithAck("fl:action", {
        code, token, version: snap.version, seq: snap.nextSeq, action: { type: "SET_COUNT", count: 10 },
      });
      snap = ss.snapshot;
      const rd: any = await s.timeout(6000).emitWithAck("fl:action", {
        code, token, version: snap.version, seq: snap.nextSeq, action: { type: "READY" },
      });
      snap = rd.snapshot;
      for (let i = 0; i < 9; i++) {
        const ab: any = await s.timeout(6000).emitWithAck("fl:action", {
          code, token, version: snap.version, seq: snap.nextSeq, action: { type: "ADD_BOT" },
        });
        snap = ab.snapshot;
      }
      const st: any = await s.timeout(6000).emitWithAck("fl:action", {
        code, token, version: snap.version, seq: snap.nextSeq, action: { type: "START", seed },
      });
      if (!st?.ok) throw new Error(`fl:start failed: ${JSON.stringify(st)}`);

      await page.addInitScript(({ c, t }) => {
        localStorage.setItem(`fl:${c}`, t);
      }, { c: code, t: token });
      await page.goto(`${BASE}/?game=fl&room=${code}`, { waitUntil: "domcontentloaded" });
      await page.locator(".fl-target").first().waitFor({ timeout: 10000 });
      await page.waitForTimeout(350);

      const shot = `docs/desktop-pass/p1-evidence/fl-10p-freeze-${w}x${h}.png`;
      await page.screenshot({ path: resolve(shot) });

      const metrics = await page.evaluate(() => {
        const me = document.querySelector(".fl-me")?.getBoundingClientRect();
        const bar = document.querySelector(".fl-actbar")?.getBoundingClientRect();
        const overlapMe = !!(me && bar && bar.top < me.bottom - 2 && bar.bottom > me.top + 2 && bar.left < me.right - 2 && bar.right > me.left + 2);
        const targets = document.querySelectorAll(".fl-target").length;
        return {
          targets,
          overlapMe,
          meRect: me ? `${Math.round(me.left)},${Math.round(me.top)}-${Math.round(me.right)},${Math.round(me.bottom)}` : "none",
          barRect: bar ? `${Math.round(bar.left)},${Math.round(bar.top)}-${Math.round(bar.right)},${Math.round(bar.bottom)}` : "none",
          hOverflow: Math.round(document.documentElement.scrollWidth - window.innerWidth),
        };
      });

      // 实点第 10 位玩家，验证服务端生效、选人面板消失
      const lastTarget = page.locator(".fl-target").nth(9);
      await lastTarget.scrollIntoViewIfNeeded();
      await lastTarget.click();
      await page.waitForTimeout(450);
      const targetsAfter = await page.locator(".fl-target").count();

      record({
        id: `fl-10p-freeze-${w}x${h}`,
        batch,
        game: "Flip 7",
        size: `${w}×${h}`,
        players: 10,
        role: "房主",
        action: batch === "MOBILE_REG"
          ? "390×844 手机竖屏回归：10 人局触发冻结选人并实点第 10 位生效（竖屏样式未改动）"
          : "10 人局触发冻结选人，验证选人栏不压住 .fl-me 并实点第 10 位生效",
        expected: batch === "MOBILE_REG"
          ? "10 个目标齐全、点第 10 位后继续游戏、无横向溢出与报错"
          : "10 个目标齐全、overlapMe=false、点第 10 位后目标栏消失继续游戏",
        actual: `targets=${metrics.targets}, overlapMe=${metrics.overlapMe}, me=[${metrics.meRect}], bar=[${metrics.barRect}], targetsAfter=${targetsAfter}, hOverflow=${metrics.hOverflow}, errs=${errs.length}`,
        passed: metrics.targets === 10 && (batch === "MOBILE_REG" || !metrics.overlapMe) && targetsAfter === 0 && metrics.hOverflow <= 2 && errs.length === 0,
        shot,
      });
    } finally {
      await ctx.close();
      s.disconnect();
    }
  }
}

async function main() {
  const execPath = process.env.PW_EXEC;
  const browser = await chromium.launch({
    headless: true,
    ...(execPath ? { executablePath: execPath } : {}),
  });
  try {
    await verifyHallAndFeedback(browser);
    await verifyIMEProtection(browser);
    await verifySixNimmt(browser);
    await verifyBlackA(browser);
    await verifyCabo(browser);
    await verifyFlip7Landscape(browser);
  } finally {
    await browser.close();
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;
  const summary = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE,
    total: results.length,
    passed,
    failed,
    results,
  };
  writeFileSync(REPORT_PATH, JSON.stringify(summary, null, 2), "utf8");
  console.log(`\n=== P1 VERIFY SUMMARY: ${passed}/${results.length} PASSED, ${failed} FAILED ===`);
  console.log(`Report written to ${REPORT_PATH}`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
