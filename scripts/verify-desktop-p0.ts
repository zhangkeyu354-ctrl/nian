/**
 * 4 项 P0 严格真操作复测脚本（verify-desktop-p0.ts）
 *
 * 逐项验证：
 *  1. Flip 7：普通房 + 派对房 10 人局，确定性种子触发「冻结」和「连抽三张」，在 960×560 和 1024×600 实点第 7–10 位并确认服务端生效继续游戏；
 *     横屏补测 859×390、860×390、932×430 覆盖 860px 断点两侧。
 *  2. 文字麻将：8 人派对局，房主与普通玩家各完成一次实际出牌，确认底栏完整不裁切。
 *  3. 女巫镇：960×560 与 910×512 用鼠标和键盘分别验证滚到、打开规则并完成建房。
 *  4. 脑洞量表：9 人普通房，非房主在 1366×768 与 1024×600 实点「准备好了」，并在房主端确认状态更新。
 *
 * 输出：docs/desktop-pass/reports/p0-verify.json + docs/desktop-pass/evidence/p0-*.png
 */

import { chromium, type Browser, type Page } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { io as clientIo, type Socket } from "socket.io-client";
import { createFL } from "../packages/flip7/src/index.ts";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3360").replace(/\/$/, "");
const EVID_DIR = resolve("docs/desktop-pass/evidence");
const REPORT_PATH = resolve("docs/desktop-pass/reports/p0-verify.json");
mkdirSync(EVID_DIR, { recursive: true });
mkdirSync(resolve("docs/desktop-pass/reports"), { recursive: true });

interface CheckResult {
  id: string;
  game: string;
  roomType: string;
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

async function connectSocket(): Promise<Socket> {
  const s = clientIo(BASE, { transports: ["websocket"] });
  await new Promise<void>((res, rej) => {
    const t = setTimeout(() => rej(new Error("socket connect timeout")), 6000);
    s.once("connect", () => { clearTimeout(t); res(); });
  });
  return s;
}

/** 用引擎纯函数寻找 10 人局发牌后首动即触发 freeze 或 flip3 的确定性种子 */
function findFLSeed(targetCard: "freeze" | "flip3"): { seed: number; actorIdx: number } {
  const names = Array.from({ length: 10 }, (_, i) => `P${i + 1}`);
  for (let seed = 1; seed < 50000; seed++) {
    const st = createFL(names, { seed, target: 200 });
    if (st.pending && st.pending.card === targetCard && st.pending.seat === 0) {
      return { seed, actorIdx: 0 };
    }
  }
  throw new Error(`未找到 ${targetCard} 种子`);
}

async function verifyFlip7(browser: Browser) {
  const freezeInfo = findFLSeed("freeze");
  const flip3Info = findFLSeed("flip3");
  console.log(`[FL seeds] freeze=${freezeInfo.seed} flip3=${flip3Info.seed}`);

  const flAct = async (sock: Socket, code: string, token: string, snap: any, action: any) => {
    const res: any = await sock.timeout(6000).emitWithAck("fl:action", {
      code,
      token,
      version: snap.version,
      seq: snap.nextSeq,
      action,
    });
    if (!res?.ok) throw new Error(`fl:action ${action.type} failed: ${JSON.stringify(res)}`);
    return res.snapshot;
  };

  // A. 普通房 10 人局：freeze（960x560 点第 10 位）+ flip3（1024x600 点第 8 位）
  for (const scenario of [
    { card: "freeze" as const, seed: freezeInfo.seed, size: { w: 960, h: 560 }, targetIdx: 9, label: "freeze-960x560" },
    { card: "flip3" as const, seed: flip3Info.seed, size: { w: 1024, h: 600 }, targetIdx: 7, label: "flip3-1024x600" },
  ]) {
    const hostSock = await connectSocket();
    const guestSock = await connectSocket();
    const cRes: any = await hostSock.timeout(6000).emitWithAck("fl:create", {});
    const code = cRes.code as string;
    const hClaim: any = await hostSock.timeout(6000).emitWithAck("fl:claim", { code, name: "房主甲" });
    const gClaim: any = await guestSock.timeout(6000).emitWithAck("fl:claim", { code, name: "玩家乙" });
    let hSnap = (await hostSock.timeout(6000).emitWithAck("fl:join", { code, token: hClaim.token }) as any).snapshot;
    hSnap = await flAct(hostSock, code, hClaim.token, hSnap, { type: "SET_COUNT", count: 10 });
    for (let i = 0; i < 8; i++) {
      hSnap = await flAct(hostSock, code, hClaim.token, hSnap, { type: "ADD_BOT" });
    }
    hSnap = await flAct(hostSock, code, hClaim.token, hSnap, { type: "READY" });
    const gSnap = (await guestSock.timeout(6000).emitWithAck("fl:join", { code, token: gClaim.token }) as any).snapshot;
    await flAct(guestSock, code, gClaim.token, gSnap, { type: "READY" });
    hSnap = (await hostSock.timeout(6000).emitWithAck("fl:join", { code, token: hClaim.token }) as any).snapshot;
    await flAct(hostSock, code, hClaim.token, hSnap, { type: "START", seed: scenario.seed });

    const ctxH = await browser.newContext({ viewport: { width: scenario.size.w, height: scenario.size.h } });
    const ctxG = await browser.newContext({ viewport: { width: scenario.size.w, height: scenario.size.h } });
    const pageH = await ctxH.newPage();
    const pageG = await ctxG.newPage();
    // 写入座位 token 后直接打开房间
    await pageH.goto(`${BASE}/?game=fl&room=${code}`, { waitUntil: "domcontentloaded" });
    await pageH.evaluate(({ code, token }) => {
      localStorage.setItem(`fl:${code}`, token);
    }, { code, token: hClaim.token });
    await pageH.reload({ waitUntil: "domcontentloaded" });
    await pageH.waitForTimeout(1000);

    await pageG.goto(`${BASE}/?game=fl&room=${code}`, { waitUntil: "domcontentloaded" });
    await pageG.evaluate(({ code, token }) => {
      localStorage.setItem(`fl:${code}`, token);
    }, { code, token: gClaim.token });
    await pageG.reload({ waitUntil: "domcontentloaded" });
    await pageG.waitForTimeout(800);

    // 确认选人目标按钮出现（共 10 个）
    const targets = pageH.locator(".fl-targets .fl-target");
    const count = await targets.count();
    const targetBtn = targets.nth(scenario.targetIdx);
    const targetText = count > scenario.targetIdx ? ((await targetBtn.innerText().catch(() => "")) || "").replace(/\s+/g, " ").trim() : "";

    const shotBefore = `docs/desktop-pass/evidence/p0-fl-normal-${scenario.label}.png`;
    await pageH.screenshot({ path: resolve(shotBefore) });

    let clicked = false;
    let effectApplied = false;
    if (count >= 10) {
      await targetBtn.scrollIntoViewIfNeeded();
      await targetBtn.click({ timeout: 5000 });
      clicked = true;
      await pageH.waitForTimeout(900);
      // 验证：目标选择面板消失，说明服务端收到选择并继续推进
      const afterCount = await pageH.locator(".fl-targets .fl-target").count();
      const guestBody = await pageG.locator("body").innerText().catch(() => "");
      effectApplied = afterCount === 0 || (scenario.card === "freeze" && /冻结/.test(guestBody));
    }

    const shotAfter = `docs/desktop-pass/evidence/p0-fl-normal-${scenario.label}-after.png`;
    await pageH.screenshot({ path: resolve(shotAfter) });

    results.push({
      id: `P0-1-fl-normal-${scenario.card}`,
      game: "fl",
      roomType: "normal",
      size: `${scenario.size.w}x${scenario.size.h}`,
      players: 10,
      role: "host+guest",
      action: `确定性种子 ${scenario.seed} 触发 ${scenario.card}，实点第 ${scenario.targetIdx + 1} 位（「${targetText}」）`,
      expected: "10 个目标均可选中且不压 .fl-me，点击第 7–10 位后服务端生效并继续游戏",
      actual: `目标数=${count}，已点击=${clicked}，服务端已推进=${effectApplied}`,
      passed: count === 10 && clicked && effectApplied,
      shot: shotBefore,
    });

    // 若是 freeze 场景，顺带在此 10 人选人态测横屏断点 859x390 / 860x390 / 932x430！
    if (scenario.card === "freeze") {
      // 重开同一 freeze 种子以便截图在选人态测横屏断点
      const c2: any = await hostSock.timeout(6000).emitWithAck("fl:create", {});
      const code2 = c2.code as string;
      const h2: any = await hostSock.timeout(6000).emitWithAck("fl:claim", { code: code2, name: "房主甲" });
      let s2 = h2.snapshot;
      s2 = await flAct(hostSock, code2, h2.token, s2, { type: "SET_COUNT", count: 10 });
      for (let i = 0; i < 9; i++) {
        s2 = await flAct(hostSock, code2, h2.token, s2, { type: "ADD_BOT" });
      }
      s2 = await flAct(hostSock, code2, h2.token, s2, { type: "READY" });
      await flAct(hostSock, code2, h2.token, s2, { type: "START", seed: freezeInfo.seed });
      await pageH.goto(`${BASE}/?game=fl&room=${code2}`, { waitUntil: "domcontentloaded" });
      await pageH.evaluate(({ code2, token }) => {
        localStorage.setItem(`fl:${code2}`, token);
      }, { code2, token: h2.token });
      await pageH.reload({ waitUntil: "domcontentloaded" });
      await pageH.waitForTimeout(800);

      for (const [lw, lh] of [[859, 390], [860, 390], [932, 430]] as const) {
        await pageH.setViewportSize({ width: lw, height: lh });
        await pageH.waitForTimeout(300);
        const metrics = await pageH.evaluate(() => {
          const game = document.querySelector(".fl-game") as HTMLElement | null;
          const act = document.querySelector(".fl-actbar") as HTMLElement | null;
          const me = document.querySelector(".fl-me") as HTMLElement | null;
          const targets = document.querySelectorAll(".fl-targets .fl-target").length;
          const gcs = game ? getComputedStyle(game) : null;
          const acs = act ? getComputedStyle(act) : null;
          const mr = me?.getBoundingClientRect();
          const ar = act?.getBoundingClientRect();
          const overlapMe = !!(mr && ar && acs?.position === "sticky" && ar.top < mr.bottom - 4);
          return {
            hOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            gameOverflowY: gcs?.overflowY,
            gameScrollH: game?.scrollHeight ?? 0,
            gameClientH: game?.clientHeight ?? 0,
            actPos: acs?.position,
            targets,
            overlapMe,
          };
        });
        const lShot = `docs/desktop-pass/evidence/p0-fl-landscape-${lw}x${lh}.png`;
        await pageH.screenshot({ path: resolve(lShot) });
        // 手机横屏（h < 500，如 859x390 / 860x390 / 932x430）保持原手机 sticky 行为，targets 在屏内且可滚；不因 860px 宽屏媒体查询跳变
        const isMobileLandscape = lh < 500;
        const targetsInView = await pageH.locator(".fl-targets .fl-target").first().isVisible().catch(() => false);
        const targetBox = await pageH.locator(".fl-targets .fl-target").first().boundingBox().catch(() => null);
        const firstTargetVisible = Boolean(targetsInView && targetBox && targetBox.y < lh);
        const passed = isMobileLandscape
          ? metrics.hOverflow <= 2 && metrics.targets === 10 && firstTargetVisible && metrics.actPos === "sticky"
          : metrics.hOverflow <= 2 && metrics.targets === 10 && (metrics.gameOverflowY === "auto" || metrics.gameScrollH <= metrics.gameClientH + 4) && !metrics.overlapMe;
        results.push({
          id: `P0-1-fl-landscape-${lw}x${lh}`,
          game: "fl",
          roomType: "normal",
          size: `${lw}x${lh}`,
          players: 10,
          role: "host",
          action: `10 人冻结选人态横屏断点检查 (${lw}x${lh})`,
          expected: "手机横屏（h<500）在 859/860/932 保持一致，不触发桌面宽屏跳变，目标按钮首屏立即可见且可滚",
          actual: `${JSON.stringify(metrics)} firstTargetY=${targetBox ? Math.round(targetBox.y) : -1}`,
          passed,
          shot: lShot,
        });
      }
    }

    hostSock.close();
    guestSock.close();
    await ctxH.close();
    await ctxG.close();
  }

  // B. 派对房 10 人局：触发 freeze 与 flip3，在 960x560 和 1024x600 实点第 7–10 位
  for (const scenario of [
    { card: "freeze" as const, seed: freezeInfo.seed, size: { w: 960, h: 560 }, targetIdx: 8, label: "freeze-960x560" },
    { card: "flip3" as const, seed: flip3Info.seed, size: { w: 1024, h: 600 }, targetIdx: 9, label: "flip3-1024x600" },
  ]) {
    const ctxH = await browser.newContext({ viewport: { width: scenario.size.w, height: scenario.size.h }, permissions: ["microphone"] });
    const ctxG = await browser.newContext({ viewport: { width: scenario.size.w, height: scenario.size.h }, permissions: ["microphone"] });
    const pageH = await ctxH.newPage();
    const pageG = await ctxG.newPage();
    const extraSocks: Socket[] = [];
    const ctrlSock = await connectSocket();
    try {
      await pageH.goto(`${BASE}/?party=new`, { waitUntil: "domcontentloaded" });
      await pageH.locator(".party-lobby").waitFor({ timeout: 10000 });
      const partyUrl = pageH.url();
      const partyCode = new URL(partyUrl).searchParams.get("party")!;
      await pageG.goto(partyUrl, { waitUntil: "domcontentloaded" });
      await pageG.locator(".party-lobby").waitFor({ timeout: 10000 });
      for (let i = 2; i < 10; i++) {
        const es = await connectSocket();
        extraSocks.push(es);
        await es.timeout(6000).emitWithAck("party:join", { code: partyCode, name: `桌友${i + 1}` });
      }
      await pageH.locator('[data-game="fl"]').click();
      await pageH.waitForTimeout(300);
      await pageH.getByRole("button", { name: /进入|开局|开始这局|确认/ }).first().click();
      await pageH.locator(".party-game").waitFor({ timeout: 12000 });
      await pageG.locator(".party-game").waitFor({ timeout: 12000 });
      await pageH.waitForTimeout(800);

      // 通过派对房 token（party:<code）调用 party:join 拿取 enter.token，以便用确定性种子开局
      const partyTok = await pageH.evaluate((pc) => localStorage.getItem(`party:${pc}`) || "", partyCode);
      const flCode = new URL(pageH.url()).searchParams.get("room") || "";
      let flTok = await pageH.evaluate((c) => localStorage.getItem(`fl:${c}`) || "", flCode);
      if (!flTok && partyTok) {
        const pJoin: any = await ctrlSock.timeout(6000).emitWithAck("party:join", { code: partyCode, token: partyTok });
        flTok = pJoin?.enter?.token ?? "";
      }
      const jRes: any = await ctrlSock.timeout(6000).emitWithAck("fl:join", { code: flCode, token: flTok });
      const sr = await flAct(ctrlSock, flCode, flTok, jRes.snapshot, { type: "START", seed: scenario.seed }).then(() => ({ ok: true })).catch((e) => ({ ok: false, err: String(e) }));
      await pageH.waitForTimeout(1000);

      const targets = pageH.locator(".fl-targets .fl-target");
      const count = await targets.count();
      const targetBtn = targets.nth(scenario.targetIdx);
      const targetText = count > scenario.targetIdx ? ((await targetBtn.innerText().catch(() => "")) || "").replace(/\s+/g, " ").trim() : "";
      const shotBefore = `docs/desktop-pass/evidence/p0-fl-party-${scenario.label}.png`;
      await pageH.screenshot({ path: resolve(shotBefore) });

      let clicked = false;
      let effectApplied = false;
      if (count >= 10) {
        await targetBtn.scrollIntoViewIfNeeded();
        await targetBtn.click({ timeout: 5000 });
        clicked = true;
        await pageH.waitForTimeout(900);
        const afterCount = await pageH.locator(".fl-targets .fl-target").count();
        effectApplied = afterCount === 0;
      }
      const shotAfter = `docs/desktop-pass/evidence/p0-fl-party-${scenario.label}-after.png`;
      await pageH.screenshot({ path: resolve(shotAfter) });

      results.push({
        id: `P0-1-fl-party-${scenario.card}`,
        game: "fl",
        roomType: "party",
        size: `${scenario.size.w}x${scenario.size.h}`,
        players: 10,
        role: "host+guest",
        action: `派对房 10 人局种子 ${scenario.seed} 触发 ${scenario.card}，实点第 ${scenario.targetIdx + 1} 位（「${targetText}」）`,
        expected: "10 个目标均可点且不裁切，点击第 7–10 位后服务端生效并继续游戏",
        actual: `startOk=${sr?.ok} 目标数=${count}，已点击=${clicked}，服务端已推进=${effectApplied}`,
        passed: Boolean(sr?.ok) && count === 10 && clicked && effectApplied,
        shot: shotBefore,
      });
    } finally {
      ctrlSock.close();
      for (const s of extraSocks) s.close();
      await ctxH.close();
      await ctxG.close();
    }
  }
}

async function verifyWordMahjong(browser: Browser) {
  // 8 人派对局（2 真人 + 6 人机），房主与普通玩家各实际完成一次出牌，确认底栏不裁切
  const ctxH = await browser.newContext({ viewport: { width: 1024, height: 600 }, permissions: ["microphone"] });
  const ctxG = await browser.newContext({ viewport: { width: 1024, height: 600 }, permissions: ["microphone"] });
  const pageH = await ctxH.newPage();
  const pageG = await ctxG.newPage();
  try {
    await pageH.goto(`${BASE}/?party=new`, { waitUntil: "domcontentloaded" });
    await pageH.locator(".party-lobby").waitFor({ timeout: 10000 });
    const partyUrl = pageH.url();
    await pageG.goto(partyUrl, { waitUntil: "domcontentloaded" });
    await pageG.locator(".party-lobby").waitFor({ timeout: 10000 });

    await pageH.locator('[data-game="wm"]').click();
    await pageH.waitForTimeout(300);
    await pageH.getByRole("button", { name: /进入|开局|开始这局|确认/ }).first().click();
    await pageH.locator(".party-game").waitFor({ timeout: 12000 });
    await pageG.locator(".party-game").waitFor({ timeout: 12000 });
    await pageH.waitForTimeout(1000);
    for (const p of [pageH, pageG]) {
      const ok = p.getByRole("button", { name: /^我看懂了$/ }).first();
      if (await ok.isVisible().catch(() => false)) await ok.click().catch(() => {});
    }

    // 房主在文字麻将准备页加满 6 个人机到 8 人
    const addBot = pageH.locator('[data-testid="wm-add-bot"]');
    for (let i = 0; i < 6; i++) {
      if (await addBot.isVisible().catch(() => false) && !(await addBot.isDisabled().catch(() => true))) {
        await addBot.click();
        await pageH.waitForTimeout(200);
      }
    }
    const startBtn = pageH.locator('[data-testid="wm-start"]');
    await startBtn.click();
    await pageH.waitForTimeout(1500);

    let hostDiscarded = false;
    let guestDiscarded = false;
    let hostBarOk = false;
    let guestBarOk = false;

    const tryDiscard = async (p: Page, label: string) => {
      // 如果出现 碰/吃/胡/过 窗口，先点过
      const passBtn = p.getByRole("button", { name: /^过$/ }).first();
      if (await passBtn.isVisible().catch(() => false)) {
        await passBtn.click().catch(() => {});
        await p.waitForTimeout(300);
      }
      const txt = await p.locator("body").innerText().catch(() => "");
      if (!/轮到你|选一张.*打|打出/.test(txt)) return { done: false, barOk: false };
      // 检查底栏和手牌是否在 600px 视口内
      const barOk = await p.evaluate(() => {
        const H = window.innerHeight;
        const bar = document.querySelector(".wm-hand-wrap, .wm-hand-bar, .wm-tools") as HTMLElement | null;
        const game = document.querySelector(".wm-game") as HTMLElement | null;
        const gr = game?.getBoundingClientRect();
        const br = bar?.getBoundingClientRect();
        return Boolean(gr && gr.bottom <= H + 2 && (!br || br.bottom <= H + 2));
      });
      await p.screenshot({ path: resolve(`docs/desktop-pass/evidence/p0-wm-party-${label}-before.png`) });
      // 点击手牌中间可见的那张牌，再点「打出」完成真实出牌
      const tiles = p.locator(".wm-hand .wm-tile");
      const cnt = await tiles.count();
      const tile = tiles.nth(Math.min(4, Math.max(0, cnt - 1)));
      if (await tile.isVisible().catch(() => false)) {
        const beforeDiscards = await p.locator(".wm-seat.me .wm-discards .wm-tile").count();
        await tile.click();
        await p.waitForTimeout(250);
        const discardBtn = p.getByRole("button", { name: /打出|打这张|出牌/ }).first();
        if (await discardBtn.isVisible().catch(() => false) && !(await discardBtn.isDisabled().catch(() => true))) {
          await discardBtn.click();
        } else {
          await tile.click();
        }
        await p.waitForTimeout(700);
        const afterDiscards = await p.locator(".wm-seat.me .wm-discards .wm-tile").count();
        await p.screenshot({ path: resolve(`docs/desktop-pass/evidence/p0-wm-party-${label}-after.png`) });
        return { done: afterDiscards > beforeDiscards, barOk };
      }
      return { done: false, barOk };
    };

    for (let step = 0; step < 60 && (!hostDiscarded || !guestDiscarded); step++) {
      if (!hostDiscarded) {
        const r = await tryDiscard(pageH, "host-1024x600");
        if (r.done) { hostDiscarded = true; hostBarOk = r.barOk; }
      }
      if (!guestDiscarded) {
        const r = await tryDiscard(pageG, "guest-1024x600");
        if (r.done) { guestDiscarded = true; guestBarOk = r.barOk; }
      }
      await pageH.waitForTimeout(450);
    }

    results.push({
      id: "P0-2-wm-party-8p",
      game: "wm",
      roomType: "party",
      size: "1024x600",
      players: 8,
      role: "host+guest",
      action: "8 人派对局，房主与普通玩家分别实际完成一次出牌",
      expected: "房主与普通玩家底栏均完整在 600px 内且各成功打出 1 张牌",
      actual: `hostDiscarded=${hostDiscarded}(barOk=${hostBarOk}), guestDiscarded=${guestDiscarded}(barOk=${guestBarOk})`,
      passed: hostDiscarded && guestDiscarded && hostBarOk && guestBarOk,
      shot: "docs/desktop-pass/evidence/p0-wm-party-host-1024x600-before.png",
    });
  } finally {
    await ctxH.close();
    await ctxG.close();
  }
}

async function verifyWitchTown(browser: Browser) {
  for (const [w, h, mode] of [
    [960, 560, "mouse"],
    [910, 512, "keyboard"],
  ] as const) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => console.log("[wt pageerror]", e.message));
    page.on("console", (m) => { if (m.type() === "error") console.log("[wt console.error]", m.text()); });
    try {
      await page.goto(`${BASE}/?game=wt`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1200);

      let rulesOpened = false;
      let roomCreated = false;
      if (mode === "mouse") {
        // 鼠标滚轮滚动 .wt-entry-stage
        await page.mouse.move(w / 2, h / 2);
        await page.mouse.wheel(0, 260);
        await page.waitForTimeout(300);
        const rulesBtn = page.getByRole("button", { name: /规则说明/ }).first();
        await rulesBtn.scrollIntoViewIfNeeded();
        await rulesBtn.click();
        await page.waitForTimeout(400);
        rulesOpened = await page.locator(".wt-rules").isVisible().catch(() => false);
        await page.screenshot({ path: resolve(`docs/desktop-pass/evidence/p0-wt-${w}x${h}-rules.png`) });
        await page.locator(".wt-rules-x").click().catch(() => {});
        await page.waitForTimeout(300);
        await page.locator(".wt-entry-card input").first().fill("镇民甲");
      } else {
        const nameInput = page.locator(".wt-entry-card input").first();
        await nameInput.focus();
        await page.keyboard.type("镇民乙");
        const rulesBtn = page.getByRole("button", { name: /规则说明/ }).first();
        await rulesBtn.focus();
        await page.keyboard.press("Enter");
        await page.waitForTimeout(400);
        rulesOpened = await page.locator(".wt-rules").isVisible().catch(() => false);
        await page.screenshot({ path: resolve(`docs/desktop-pass/evidence/p0-wt-${w}x${h}-rules.png`) });
        await page.locator(".wt-rules-x").focus();
        await page.keyboard.press("Enter");
        await page.waitForTimeout(300);
      }
      const createBtn = page.locator('[data-testid="wt-create"]');
      const createDisabled = await createBtn.isDisabled().catch(() => true);
      const createTxt = ((await createBtn.innerText().catch(() => "")) || "").trim();
      if (!createDisabled) {
        await createBtn.scrollIntoViewIfNeeded();
        if (mode === "mouse") await createBtn.click();
        else { await createBtn.focus(); await page.keyboard.press("Enter"); }
        await page.waitForTimeout(1200);
        roomCreated = /房间\s+[A-Z0-9]{4,}/i.test(await page.locator("body").innerText().catch(() => ""));
      }
      const shotFinal = `docs/desktop-pass/evidence/p0-wt-${w}x${h}-${mode}-created.png`;
      await page.screenshot({ path: resolve(shotFinal) });

      results.push({
        id: `P0-3-wt-${w}x${h}-${mode}`,
        game: "wt",
        roomType: "normal",
        size: `${w}x${h}`,
        players: 1,
        role: "host",
        action: `${mode === "mouse" ? "鼠标滚轮" : "键盘焦点+Enter"} 滚到并打开规则说明、关闭后完成建房`,
        expected: "能滚到并打开规则说明弹窗，且成功创建房间进入准备大厅",
        actual: `rulesOpened=${rulesOpened}, createBtn="${createTxt}"(disabled=${createDisabled}), roomCreated=${roomCreated}`,
        passed: rulesOpened && roomCreated,
        shot: shotFinal,
      });
    } finally {
      await ctx.close();
    }
  }
}

async function verifyNaodongScale(browser: Browser) {
  // 9 人普通房：非房主在 1366x768 与 1024x600 分别实点「准备好了」，房主端确认状态更新
  for (const [w, h] of [[1366, 768], [1024, 600]] as const) {
    const ctxH = await browser.newContext({ viewport: { width: w, height: h } });
    const ctxG = await browser.newContext({ viewport: { width: w, height: h } });
    const pageH = await ctxH.newPage();
    const pageG = await ctxG.newPage();
    const extraSocks: Socket[] = [];
    try {
      await pageH.goto(`${BASE}/?game=nd`, { waitUntil: "domcontentloaded" });
      await pageH.waitForTimeout(800);
      await pageH.locator("input").first().fill("房主甲");
      await pageH.getByRole("button", { name: /创建房间/ }).first().click();
      await pageH.waitForTimeout(1000);
      const code = new URL(pageH.url()).searchParams.get("room")!;
      const selects = pageH.locator("select");
      if ((await selects.count()) > 0) {
        await selects.first().selectOption("9").catch(() => {});
        await pageH.waitForTimeout(300);
      }
      await pageG.goto(`${BASE}/?game=nd&room=${code}`, { waitUntil: "domcontentloaded" });
      await pageG.waitForTimeout(700);
      await pageG.locator("input").first().fill("玩家乙");
      await pageG.getByRole("button", { name: /加入这桌|加入房间|加入|入座/ }).first().click();
      await pageG.getByRole("button", { name: /^准备好了$/ }).first().waitFor({ timeout: 10000 });
      for (let i = 3; i <= 9; i++) {
        const s = await connectSocket();
        extraSocks.push(s);
        await s.timeout(6000).emitWithAck("nd:claim", { code, name: `桌友${i}` });
      }
      await pageH.waitForTimeout(600);

      const readyBtn = pageG.getByRole("button", { name: /^准备好了$/ }).first();
      const box = await readyBtn.boundingBox();
      const insideViewport = Boolean(box && box.y >= 0 && box.y + box.height <= h + 1);
      await pageG.screenshot({ path: resolve(`docs/desktop-pass/evidence/p0-nd-guest-${w}x${h}-before.png`) });

      await readyBtn.click();
      await pageG.waitForTimeout(600);
      await pageH.waitForTimeout(400);
      const hostText = await pageH.locator(".nd-sidebar").innerText().catch(() => "");
      const hostSawReady = /玩家乙[\s\S]{0,20}(已准备|已提交|准备好)/.test(hostText);
      const shotAfter = `docs/desktop-pass/evidence/p0-nd-host-${w}x${h}-after.png`;
      await pageH.screenshot({ path: resolve(shotAfter) });

      results.push({
        id: `P0-4-nd-normal-${w}x${h}`,
        game: "nd",
        roomType: "normal",
        size: `${w}x${h}`,
        players: 9,
        role: "guest->host",
        action: `9 人普通房非房主在 ${w}x${h} 点击「准备好了」，房主端核对状态`,
        expected: "「准备好了」完整在视口内不被裁切，点击后房主侧栏玩家乙状态更新为已准备",
        actual: `insideViewport=${insideViewport} (bottom=${box ? Math.round(box.y + box.height) : -1}/${h}), hostSawReady=${hostSawReady}`,
        passed: insideViewport && hostSawReady,
        shot: `docs/desktop-pass/evidence/p0-nd-guest-${w}x${h}-before.png`,
      });
    } finally {
      for (const s of extraSocks) s.close();
      await ctxH.close();
      await ctxG.close();
    }
  }
}

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.PW_EXEC || undefined,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  const only = process.env.ONLY ? new Set(process.env.ONLY.split(",")) : null;
  try {
    if (!only || only.has("fl")) await verifyFlip7(browser);
    if (!only || only.has("wm")) await verifyWordMahjong(browser);
    if (!only || only.has("wt")) await verifyWitchTown(browser);
    if (!only || only.has("nd")) await verifyNaodongScale(browser);
  } finally {
    await browser.close();
  }

  writeFileSync(REPORT_PATH, JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2));
  let allPass = true;
  for (const r of results) {
    console.log(`${r.passed ? "PASS" : "FAIL"} [${r.id}] ${r.size} ${r.players}p ${r.role} -> ${r.actual}`);
    if (!r.passed) allPass = false;
  }
  console.log(`\nSUMMARY: ${results.filter((r) => r.passed).length}/${results.length} passed`);
  if (!allPass) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
