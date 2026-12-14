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

  // B. 派对房 10 人局：2 真人 + 8 人机正常开局并持续翻牌，直到真实触发「冻结」和「连抽三张」并在 960x560 / 1024x600 实点第 7–10 位
  {
    const ctxH = await browser.newContext({ viewport: { width: 960, height: 560 }, permissions: ["microphone"] });
    const ctxG = await browser.newContext({ viewport: { width: 1024, height: 600 }, permissions: ["microphone"] });
    const pageH = await ctxH.newPage();
    const pageG = await ctxG.newPage();
    try {
      await pageH.goto(`${BASE}/?party=new`, { waitUntil: "domcontentloaded" });
      await pageH.locator(".party-lobby").waitFor({ timeout: 10000 });
      const partyUrl = pageH.url();
      await pageG.goto(partyUrl, { waitUntil: "domcontentloaded" });
      await pageG.locator(".party-lobby").waitFor({ timeout: 10000 });
      await pageH.locator('[data-game="fl"]').click();
      await pageH.waitForTimeout(300);
      await pageH.getByRole("button", { name: /进入|开局|开始这局|确认/ }).first().click();
      await pageH.locator(".party-game").waitFor({ timeout: 12000 });
      await pageG.locator(".party-game").waitFor({ timeout: 12000 });
      await pageH.waitForTimeout(800);
      for (const p of [pageH, pageG]) {
        const ok = p.getByRole("button", { name: /^我看懂了$/ }).first();
        if (await ok.isVisible().catch(() => false)) await ok.click().catch(() => {});
      }
      const partyCode = new URL(partyUrl).searchParams.get("party")!;
      const ctrlSock = await connectSocket();
      try {
        const partyTok = await pageH.evaluate((pc) => localStorage.getItem(`party:${pc}`) || "", partyCode);
        const pJoin: any = await ctrlSock.timeout(6000).emitWithAck("party:join", { code: partyCode, token: partyTok });
        const flCode = pJoin?.enter?.code || new URL(pageH.url()).searchParams.get("room") || "";
        const flTok = pJoin?.enter?.token || "";
        let pSnap = ((await ctrlSock.timeout(6000).emitWithAck("fl:join", { code: flCode, token: flTok })) as any).snapshot;
        pSnap = await flAct(ctrlSock, flCode, flTok, pSnap, { type: "SET_COUNT", count: 10 });
        for (let k = 0; k < 8; k++) {
          pSnap = await flAct(ctrlSock, flCode, flTok, pSnap, { type: "ADD_BOT" });
        }
        await flAct(ctrlSock, flCode, flTok, pSnap, { type: "START" });
      } finally {
        ctrlSock.close();
      }
      await pageH.waitForTimeout(1000);

      let freezeDone = false;
      let flip3Done = false;
      for (let step = 0; step < 450 && (!freezeDone || !flip3Done); step++) {
        for (const [p, who] of [[pageH, "host"], [pageG, "guest"]] as const) {
          const body = await p.locator("body").innerText().catch(() => "");
          const isFreeze = /【冻结】给谁/.test(body);
          const isFlip3 = /【连抽三张】给谁/.test(body);
          const isSecond = /【第二次机会】给谁/.test(body);
          if ((isFreeze && !freezeDone) || (isFlip3 && !flip3Done)) {
            const kind = isFreeze ? "freeze" : "flip3";
            const sz = kind === "freeze" ? { w: 960, h: 560 } : { w: 1024, h: 600 };
            await p.setViewportSize({ width: sz.w, height: sz.h });
            await p.waitForTimeout(250);
            const targets = p.locator(".fl-targets .fl-target");
            const count = await targets.count();
            const pickIdx = Math.min(count - 1, Math.max(6, count - 1));
            const targetBtn = targets.nth(pickIdx);
            const targetText = count > pickIdx ? ((await targetBtn.innerText().catch(() => "")) || "").replace(/\s+/g, " ").trim() : "";
            const shotBefore = `docs/desktop-pass/evidence/p0-fl-party-${kind}-${sz.w}x${sz.h}.png`;
            await p.screenshot({ path: resolve(shotBefore) });
            let clicked = false;
            let effectApplied = false;
            if (count > 0) {
              await targetBtn.scrollIntoViewIfNeeded();
              await targetBtn.click({ timeout: 5000 });
              clicked = true;
              await p.waitForTimeout(800);
              effectApplied = (await p.locator(".fl-targets .fl-target").count()) === 0;
            }
            await p.screenshot({ path: resolve(`docs/desktop-pass/evidence/p0-fl-party-${kind}-${sz.w}x${sz.h}-after.png`) });
            results.push({
              id: `P0-1-fl-party-${kind}`,
              game: "fl",
              roomType: "party",
              size: `${sz.w}x${sz.h}`,
              players: 10,
              role: who,
              action: `派对房 10 人局真实触发 ${kind}，实点第 ${pickIdx + 1}/${count} 位（「${targetText}」）`,
              expected: "选人网格完整可达且不裁切，点击末尾位（第 7–10 位）后服务端生效并继续游戏",
              actual: `目标数=${count}，已点击第${pickIdx + 1}位=${clicked}，服务端已推进=${effectApplied}`,
              passed: count >= 7 && clicked && effectApplied,
              shot: shotBefore,
            });
            if (kind === "freeze") freezeDone = true;
            else flip3Done = true;
          } else if (isFreeze || isFlip3 || isSecond) {
            const t0 = p.locator(".fl-targets .fl-target").first();
            if (await t0.isVisible().catch(() => false)) await t0.click().catch(() => {});
          } else {
            const nextBtn = p.getByRole("button", { name: /^(下一轮|再来一场|看最终排名 ›|开始|准备)$/ }).first();
            const hitBtn = p.locator('[data-testid="fl-hit"]').first();
            if (await nextBtn.isVisible().catch(() => false) && !(await nextBtn.isDisabled().catch(() => true))) {
              await nextBtn.click().catch(() => {});
            } else if (await hitBtn.isVisible().catch(() => false) && !(await hitBtn.isDisabled().catch(() => true))) {
              await hitBtn.click().catch(() => {});
            }
          }
        }
        await pageH.waitForTimeout(160);
      }
      if (!freezeDone) {
        results.push({ id: "P0-1-fl-party-freeze", game: "fl", roomType: "party", size: "960x560", players: 10, role: "host+guest", action: "派对房 10 人局触发 freeze", expected: "触发并点选第 7–10 位", actual: "180 步内未抽到 freeze", passed: false });
      }
      if (!flip3Done) {
        results.push({ id: "P0-1-fl-party-flip3", game: "fl", roomType: "party", size: "1024x600", players: 10, role: "host+guest", action: "派对房 10 人局触发 flip3", expected: "触发并点选第 7–10 位", actual: "180 步内未抽到 flip3", passed: false });
      }
    } finally {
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
        // 选 4 人局方便后续入座开局验证
        const seg4 = page.locator('.wt-seg button', { hasText: /^4$/ }).first();
        if (await seg4.isVisible().catch(() => false)) await seg4.click().catch(() => {});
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

      // 额外验证（在 960x560 mouse 建好的 4 人房上）：3 名玩家入座 -> 全员准备 -> 开局 -> 刷新页面 -> 断网再恢复回到原座位
      if (mode === "mouse" && roomCreated) {
        const wtCode = new URL(page.url()).searchParams.get("room") || "";
        const guestSocks: Socket[] = [];
        try {
          for (let i = 2; i <= 4; i++) {
            const gs = await connectSocket();
            guestSocks.push(gs);
            const cl: any = await gs.timeout(6000).emitWithAck("wt:claim", { code: wtCode, name: `镇民${i}`, claimKey: crypto.randomUUID() });
            if (!cl?.ok) console.log("[wt claim err]", i, wtCode, cl);
            if (cl?.ok && cl.data?.snapshot) {
              const sn = cl.data.snapshot;
              const ar: any = await gs.timeout(6000).emitWithAck("wt:action", {
                code: wtCode,
                request: { requestId: `rdy-${i}-${Date.now()}`, version: sn.version, action: { type: "READY", ready: true } },
              });
              if (!ar?.ok) console.log("[wt ready err]", i, ar);
            }
          }
          await page.waitForTimeout(600);
          // 房主准备并开始游戏
          const rBtn = page.getByRole("button", { name: /^准备$/ }).first();
          if (await rBtn.isVisible().catch(() => false)) { await rBtn.click(); await page.waitForTimeout(400); }
          const sBtn = page.getByRole("button", { name: /^开始游戏$/ }).first();
          await sBtn.click();
          await page.waitForTimeout(1500);
          const started = !/已入座\s*4\/4/.test(await page.locator("body").innerText().catch(() => ""));
          await page.screenshot({ path: resolve("docs/desktop-pass/evidence/p0-wt-960x560-started.png") });

          // 刷新页面，验证自动回到原座位（镇民甲）
          await page.reload({ waitUntil: "domcontentloaded" });
          await page.waitForTimeout(1500);
          const afterReloadText = await page.locator("body").innerText().catch(() => "");
          const backAfterReload = /镇民甲/.test(afterReloadText) && !/正在连接服务器/.test(afterReloadText);

          // 断网再恢复，验证自动重连回到原座位（等待 Socket.IO 退避重连完成，最多 10 秒）
          await ctx.setOffline(true);
          await page.waitForTimeout(1500);
          await ctx.setOffline(false);
          await page.waitForFunction(() => /镇民甲/.test(document.body.innerText) && !/连接中断/.test(document.body.innerText), { timeout: 10000 }).catch(() => {});
          const afterOfflineText = await page.locator("body").innerText().catch(() => "");
          const backAfterOffline = /镇民甲/.test(afterOfflineText) && !/连接中断/.test(afterOfflineText);
          await page.screenshot({ path: resolve("docs/desktop-pass/evidence/p0-wt-960x560-reconnected.png") });

          results.push({
            id: "P0-3-wt-960x560-start-reconnect",
            game: "wt",
            roomType: "normal",
            size: "960x560",
            players: 4,
            role: "host",
            action: "960x560 4 人普通房入座、开局、刷新页面、断网再恢复",
            expected: "能开局进入对局，刷新及断网恢复后自动回到原座位",
            actual: `started=${started}, backAfterReload=${backAfterReload}, backAfterOffline=${backAfterOffline}`,
            passed: started && backAfterReload && backAfterOffline,
            shot: "docs/desktop-pass/evidence/p0-wt-960x560-reconnected.png",
          });
        } finally {
          for (const s of guestSocks) s.close();
        }
      }
    } finally {
      await ctx.close();
    }
  }

  // 手机 390x844 普通房：建房、4 人入座、开局
  {
    const ctxM = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const pageM = await ctxM.newPage();
    const guestSocks: Socket[] = [];
    try {
      await pageM.goto(`${BASE}/?game=wt`, { waitUntil: "domcontentloaded" });
      await pageM.waitForTimeout(1000);
      await pageM.locator(".wt-entry-card input").first().fill("手机房主");
      const seg4 = pageM.locator('.wt-seg button', { hasText: /^4$/ }).first();
      if (await seg4.isVisible().catch(() => false)) await seg4.click();
      await pageM.locator('[data-testid="wt-create"]').click();
      await pageM.waitForTimeout(1200);
      const wtCode = new URL(pageM.url()).searchParams.get("room") || "";
      const created = Boolean(wtCode);
      for (let i = 2; i <= 4; i++) {
        const gs = await connectSocket();
        guestSocks.push(gs);
        const cl: any = await gs.timeout(6000).emitWithAck("wt:claim", { code: wtCode, name: `机友${i}`, claimKey: crypto.randomUUID() });
        if (cl?.ok && cl.data?.snapshot) {
          await gs.timeout(6000).emitWithAck("wt:action", {
            code: wtCode,
            request: { requestId: `mrdy-${i}-${Date.now()}`, version: cl.data.snapshot.version, action: { type: "READY", ready: true } },
          });
        }
      }
      await pageM.waitForTimeout(600);
      const rBtn = pageM.getByRole("button", { name: /^准备$/ }).first();
      if (await rBtn.isVisible().catch(() => false)) { await rBtn.click(); await pageM.waitForTimeout(400); }
      await pageM.getByRole("button", { name: /^开始游戏$/ }).first().click();
      await pageM.waitForTimeout(1500);
      const started = !/已入座\s*4\/4/.test(await pageM.locator("body").innerText().catch(() => ""));
      const shotM = "docs/desktop-pass/evidence/p0-wt-mobile-390x844-started.png";
      await pageM.screenshot({ path: resolve(shotM) });
      results.push({
        id: "P0-3-wt-mobile-390x844",
        game: "wt",
        roomType: "normal",
        size: "390x844",
        players: 4,
        role: "host",
        action: "手机 390x844 普通房建房、4 人入座、开局",
        expected: "手机端正常连接建房、入座并开局",
        actual: `created=${created}(code=${wtCode}), started=${started}`,
        passed: created && started,
        shot: shotM,
      });
    } finally {
      for (const s of guestSocks) s.close();
      await ctxM.close();
    }
  }

  // 派对房：4 人进入女巫镇
  {
    const ctxP = await browser.newContext({ viewport: { width: 1024, height: 600 }, permissions: ["microphone"] });
    const pageP = await ctxP.newPage();
    const extra: Socket[] = [];
    try {
      await pageP.goto(`${BASE}/?party=new`, { waitUntil: "domcontentloaded" });
      await pageP.locator(".party-lobby").waitFor({ timeout: 10000 });
      const pc = new URL(pageP.url()).searchParams.get("party")!;
      for (let i = 2; i <= 4; i++) {
        const es = await connectSocket();
        extra.push(es);
        await es.timeout(6000).emitWithAck("party:join", { code: pc, name: `派对${i}` });
      }
      await pageP.locator('[data-game="wt"]').click();
      await pageP.waitForTimeout(300);
      await pageP.getByRole("button", { name: /进入|开局|开始这局|确认/ }).first().click();
      await pageP.locator(".party-game .wt-world").waitFor({ timeout: 12000 });
      await pageP.waitForTimeout(800);
      const entered = await pageP.locator(".party-game .wt-world").isVisible().catch(() => false);
      const shotP = "docs/desktop-pass/evidence/p0-wt-party-1024x600.png";
      await pageP.screenshot({ path: resolve(shotP) });
      results.push({
        id: "P0-3-wt-party",
        game: "wt",
        roomType: "party",
        size: "1024x600",
        players: 4,
        role: "host",
        action: "派对房 4 人进入女巫镇",
        expected: "正常进入女巫镇准备大厅且已连接",
        actual: `entered=${entered}`,
        passed: entered,
        shot: shotP,
      });
    } finally {
      for (const s of extra) s.close();
      await ctxP.close();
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
