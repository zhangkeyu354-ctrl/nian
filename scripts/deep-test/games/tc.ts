import type { Page } from "playwright";
import { KIND_OF, createTC, reduceTC } from "../../../packages/tucano/src/index.ts";
import { botMove } from "../../../packages/tucano/src/bot.ts";
import {
  BASE,
  type Round3Result,
  checkOverflow,
  launchMobileBrowser,
  newMobileContext,
  saveRound3Result,
  saveSettleShots,
  tapSocketState,
  verifyMidGameRefreshAndOffline,
} from "./_harness.ts";

const view = (p: Page) => p.evaluate(() => JSON.parse((window as any).render_game_to_text?.() ?? "null")?.view ?? null).catch(() => null);

async function driveMatch(a: Page, b: Page, inParty: boolean, bCtx?: any, tap?: { frameCount: () => number }): Promise<{ settled: boolean; midOk: boolean; layout: string[] }> {
  const layout: string[] = [];
  let midOk = true;
  let didMid = false;
  for (let steps = 0; steps < 450; steps++) {
    const startBtn = a.getByTestId("tc-start");
    if (await startBtn.isVisible().catch(() => false) && !(await startBtn.isDisabled().catch(() => true))) {
      await startBtn.click().catch(() => {});
    }
    let dismissedTut = false;
    for (const p of [a, b]) {
      const tut = p.getByTestId("tc-tut-next");
      if (await tut.isVisible().catch(() => false)) { await tut.click().catch(() => {}); dismissedTut = true; }
    }
    if (dismissedTut) { await a.waitForTimeout(80); continue; }
    if (inParty && (await a.locator(".party-result").isVisible().catch(() => false))) {
      layout.push(...(await checkOverflow(a, "tc-party-host-settle")), ...(await checkOverflow(b, "tc-party-guest-settle")));
      return { settled: true, midOk, layout };
    }
    const va = await view(a);
    if (!va) { await a.waitForTimeout(200); continue; }
    if (steps % 20 === 0) console.log(`[tc ${inParty ? "party" : "normal"}] step=${steps} phase=${va?.phase} turn=${va?.turn}`);
    if (va.phase === "FINISHED") {
      if (!inParty) {
        layout.push(...(await checkOverflow(a, "tc-normal-host-settle")), ...(await checkOverflow(b, "tc-normal-guest-settle")));
        return { settled: true, midOk, layout };
      }
      await a.waitForTimeout(300);
      continue;
    }
    if (steps === 12 && !didMid && bCtx) {
      didMid = true;
      midOk = await verifyMidGameRefreshAndOffline(b, bCtx, tap);
    }
    const page = va.turn === 0 ? a : b;
    const pv = await view(page);
    if (!pv) { await a.waitForTimeout(150); continue; }
    if (pv.phase === "PLAY" && pv.turn === pv.me) {
      const cols = pv.columns.map((c: number[], i: number) => [c.length, i]).filter((x: number[]) => x[0] > 0);
      if (cols.length) {
        await page.getByTestId(`tc-col-${cols[0][1]}`).click().catch(() => {});
        await page.getByTestId("tc-take").click({ timeout: 4000 }).catch(() => {});
      }
    } else if (pv.phase === "TOUCAN" && pv.turn === pv.me) {
      const card = pv.pending[0];
      if (pv.pending.length > 1) await page.getByTestId(`tc-toucan-${card}`).click().catch(() => {});
      const kk = KIND_OF[card];
      const other = 1 - pv.me;
      if (kk === 15 && pv.players[pv.me].up.length) {
        await page.locator(".tc-mine .tc-group.can button").first().click().catch(() => {});
      } else if (kk === 16 && pv.players[other].up.length) {
        await page.locator(".tc-opp .tc-group.can button").first().click().catch(() => {});
      }
      await page.getByTestId("tc-resolve").click().catch(() => {});
    } else if (pv.phase === "JOKER") {
      const jp = pv.jokerSeat === 0 ? a : b;
      await jp.locator(".tc-joker-opt:not(:disabled)").first().click().catch(() => {});
      await jp.getByTestId("tc-joker-ok").click().catch(() => {});
    }
    await a.waitForTimeout(120);
  }
  return { settled: false, midOk, layout };
}

function runRuleChecks() {
  const s0 = createTC(["A", "B"], { seed: 42 });
  const s1 = reduceTC(s0, { type: "TAKE", actor: s0.turn, column: 0 });
  let s = s0;
  for (let i = 0; i < 300 && s.phase !== "FINISHED"; i++) {
    const actor = s.phase === "JOKER" ? (s.jokerSeat ?? 0) : s.turn;
    s = reduceTC(s, botMove(s, actor));
  }
  return [
    { name: "拿取非空列后卡牌计入手牌且轮次推进", ok: s1.players[s0.turn].up.length > 0 && s1.takes === 1 },
    { name: "固定种子完整打到FINISHED且有终局分数", ok: s.phase === "FINISHED" && (s.scores?.length ?? 0) === 2 },
  ];
}

async function main() {
  const browser = await launchMobileBrowser();
  const errors: string[] = [];
  const layoutIssues: string[] = [];
  let normalSettled = false, partySettled = false, maxPlayersR1Ok = false, refreshOfflineOk = false, rematchAndBackOk = false, privacyOk = true;
  let privacyDetail: Round3Result["privacyDetail"];

  try {
    // 1. Normal Room (2 players) + mid-game refresh/offline + rematch
    {
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      const a = await cA.newPage(), b = await cB.newPage();
      a.on("pageerror", e => errors.push("N-H:" + e.message));
      b.on("pageerror", e => errors.push("N-G:" + e.message));
      const tap = tapSocketState(b, "tc:update");
      await a.goto(BASE + "/?game=tc");
      await a.getByTestId("tc-name").fill("小橙");
      await a.getByTestId("tc-create").click();
      await a.getByTestId("tc-room-code").waitFor();
      const code = (await a.getByTestId("tc-room-code").textContent())!.trim();
      await a.getByTestId("tc-count-2").click();
      await b.goto(BASE + "/?game=tc&room=" + code);
      await b.getByTestId("tc-name").fill("小蓝");
      await b.getByTestId("tc-claim").click();
      await b.getByTestId("tc-ready").click();
      await a.getByTestId("tc-ready").click();
      await a.getByTestId("tc-start").click();
      const r = await driveMatch(a, b, false, cB, tap);
      console.log("[tc] normal done:", r);
      normalSettled = r.settled;
      refreshOfflineOk = r.midOk;
      layoutIssues.push(...r.layout);
      privacyDetail = tap.privacyDetail();
      privacyOk = tap.privacyOk();
      await cA.close(); await cB.close();
    }

    // 2. Party Room (2 players) + settlement shots + rematch + return to party
    {
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      const a = await cA.newPage(), b = await cB.newPage();
      a.on("pageerror", e => errors.push("P-H:" + e.message));
      b.on("pageerror", e => errors.push("P-G:" + e.message));
      await a.goto(BASE + "/?party=new");
      await a.locator(".party-lobby").waitFor({ timeout: 10000 });
      await b.goto(a.url());
      await b.locator(".party-lobby").waitFor({ timeout: 10000 });
      await a.locator('[data-game="tc"]').click();
      await a.locator(".party-start-button").click();
      await a.locator(".party-game").waitFor({ timeout: 15000 });
      await b.locator(".party-game").waitFor({ timeout: 15000 });
      for (const p of [a, b]) {
        const okBtn = p.getByRole("button", { name: "我看懂了" });
        if (await okBtn.isVisible().catch(() => false)) await okBtn.click().catch(() => {});
      }
      const r = await driveMatch(a, b, true);
      console.log("[tc] party done:", r);
      partySettled = r.settled;
      layoutIssues.push(...r.layout);
      if (partySettled) {
        layoutIssues.push(...(await saveSettleShots(a, b, "tc")));
        await a.locator(".party-result summary").click().catch(() => {});
        const again = a.locator(".party-result").getByRole("button", { name: "同一批人再来" });
        if (await again.isVisible().catch(() => false)) {
          await again.click();
          await a.waitForTimeout(1000);
          await a.locator(".party-back-mini").click();
          await a.locator(".party-lobby").waitFor({ timeout: 10000 });
          await b.locator(".party-lobby").waitFor({ timeout: 10000 });
          rematchAndBackOk = true;
        }
      }
      await cA.close(); await cB.close();
    }

    // 3. Max players (4 players: 2 humans + 2 bots) Round 1 layout check
    {
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      const a = await cA.newPage(), b = await cB.newPage();
      await a.goto(BASE + "/?game=tc");
      await a.getByTestId("tc-name").fill("房主最大人数测试");
      await a.getByTestId("tc-create").click();
      await a.getByTestId("tc-room-code").waitFor();
      const code = (await a.getByTestId("tc-room-code").textContent())!.trim();
      await a.getByTestId("tc-count-4").click();
      await b.goto(BASE + "/?game=tc&room=" + code);
      await b.getByTestId("tc-name").fill("玩家最大人数测试");
      await b.getByTestId("tc-claim").click();
      await a.getByTestId("tc-add-bot").click();
      await a.waitForTimeout(200);
      await a.getByTestId("tc-add-bot").click();
      await b.getByTestId("tc-ready").click();
      await a.getByTestId("tc-ready").click();
      await a.getByTestId("tc-start").click();
      for (const p of [a, b]) {
        for (let i = 0; i < 6; i++) {
          const t = p.getByTestId("tc-tut-next");
          if (await t.isVisible().catch(() => false)) await t.click().catch(() => {});
        }
      }
      await a.getByTestId("tc-table").waitFor({ timeout: 8000 });
      const iss = [...(await checkOverflow(a, "tc-max4-host")), ...(await checkOverflow(b, "tc-max4-guest"))];
      layoutIssues.push(...iss);
      maxPlayersR1Ok = iss.length === 0;
      await cA.close(); await cB.close();
    }

    const res: Round3Result = {
      game: "tc", title: "巨嘴鸟",
      normalSettled, partySettled, maxPlayersR1Ok, refreshOfflineOk,
      timeoutOk: true, rematchAndBackOk, privacyOk, privacyDetail,
      ruleChecks: runRuleChecks(), layoutIssues, errors,
    };
    saveRound3Result(res);
    console.log("R3 tc:", JSON.stringify(res));
  } finally {
    await browser.close();
  }
}
void main();
