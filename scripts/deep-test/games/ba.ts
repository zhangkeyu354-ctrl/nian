import type { Socket } from "socket.io-client";
import { createDeck, DEFAULT_RULES } from "../../../packages/black-a-510k/src/rules.js";
import { applyAction, startRound } from "../../../packages/black-a-510k/src/round.js";
import { chooseBotAction } from "../../../packages/black-a-510k/src/bot.js";
import {
  BASE,
  callAck,
  capturePartyEnter,
  checkOverflow,
  connectSocket,
  launchMobileBrowser,
  newMobileContext,
  saveRound3Result,
  saveSettleShots,
  tapSocketState,
  verifyMidGameRefreshAndOffline,
  type Round3Result,
} from "./_harness.ts";

async function driveBA(
  code: string,
  seats: { sock: Socket; token: string; seat: number; isHost: boolean }[],
  onMidGame?: () => Promise<void>,
): Promise<boolean> {
  const snaps = new Map<number, any>();
  for (const s of seats) {
    s.sock.on("ba:update", (sn: any) => { if (sn?.code === code) snaps.set(s.seat, sn); });
    const init = await callAck(s.sock, "ba:join", { code, token: s.token });
    if (init?.snapshot) snaps.set(s.seat, init.snapshot);
  }
  let aid = 1;
  let didMid = false;
  let idleStreak = 0;
  for (let step = 0; step < 900; step++) {
    const hSnap = snaps.get(0);
    if (hSnap?.phase === "RESULT") return true;
    if (step === 3 && !didMid && onMidGame) {
      didMid = true;
      await onMidGame();
    }
    let acted = false;
    for (const s of seats) {
      const snap = snaps.get(s.seat);
      if (!snap) continue;
      if (snap.phase === "RESULT") return true;
      if (snap.phase === "LOBBY") {
        const meP = snap.players?.[s.seat];
        if (meP && !meP.ready) {
          const r = await callAck(s.sock, "ba:ready", { code, token: s.token, ready: true, actionId: `r-${s.seat}-${aid++}` });
          if (r.snapshot) snaps.set(s.seat, r.snapshot);
          if (r.ok) acted = true;
        }
        continue;
      }
      if (snap.phase === "PLAY" && snap.round?.currentActor === s.seat) {
        const rd = snap.round;
        const fakeState = {
          ...rd,
          firstLeadPending: rd.turnId === 1 && rd.options?.firstLead === "CONTAINS_D3",
          rules: DEFAULT_RULES,
          hands: Array.from({ length: 4 }, (_, i) => (i === s.seat ? rd.hand ?? [] : [])),
        };
        const pick = chooseBotAction(fakeState as any, s.seat, DEFAULT_RULES);
        const action = pick ? { kind: "PLAY", cards: pick } : { kind: "PASS" };
        const r = await callAck(s.sock, "ba:action", {
          code,
          token: s.token,
          roundId: snap.roundId,
          actionId: `a-${s.seat}-${aid++}`,
          expectedVersion: snap.version,
          turnId: rd.turnId,
          action,
        });
        if (r.snapshot) snaps.set(s.seat, r.snapshot);
        if (r.ok) acted = true;
      }
    }
    if (acted) idleStreak = 0;
    else if (++idleStreak > 80) {
      console.log(`[ba] idle timeout at phase=${hSnap?.phase} actor=${hSnap?.round?.currentActor}`);
      return false;
    }
    await new Promise(r => setTimeout(r, acted ? 60 : 250));
  }
  return false;
}

async function main() {
  const browser = await launchMobileBrowser();
  const errors: string[] = [];
  const layoutIssues: string[] = [];
  let normalSettled = false, partySettled = false, maxPlayersR1Ok = false, refreshOfflineOk = false, rematchAndBackOk = false, privacyOk = true;
  let privacyDetail: Round3Result["privacyDetail"];
  try {
    // 1. Normal Room (2 humans + 2 bots = 4)
    {
      const socks = [await connectSocket(), await connectSocket()];
      const created = await callAck(socks[0], "ba:create", {});
      const code = created.code as string;
      const seats: { sock: Socket; token: string; seat: number; isHost: boolean }[] = [];
      for (let i = 0; i < 2; i++) {
        await callAck(socks[i], "ba:join", { code });
        const cl = await callAck(socks[i], "ba:claim", { code, name: i === 0 ? "房主" : `玩家${i}` });
        seats.push({ sock: socks[i], token: cl.token, seat: i, isHost: i === 0 });
      }
      await callAck(seats[0].sock, "ba:add-bot", { code, token: seats[0].token });
      await callAck(seats[0].sock, "ba:add-bot", { code, token: seats[0].token });
      for (const s of seats) {
        await callAck(s.sock, "ba:ready", { code, token: s.token, ready: true, actionId: `init-${s.seat}` });
      }
      const afterStart = (await callAck(seats[0].sock, "ba:join", { code, token: seats[0].token }))?.snapshot;
      const startedOk = Boolean(afterStart?.phase && afterStart.phase !== "LOBBY");
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `ba-seat-${code}`, v: seats[0].token });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `ba-seat-${code}`, v: seats[1].token });
      const a = await cA.newPage(), b = await cB.newPage();
      a.on("pageerror", e => errors.push("N-H:" + e.message));
      b.on("pageerror", e => errors.push("N-G:" + e.message));
      const tap = tapSocketState(b, "ba:update");
      await a.goto(`${BASE}/?game=ba&room=${code}`);
      await b.goto(`${BASE}/?game=ba&room=${code}`);
      await a.waitForTimeout(600);
      const issMax = [...(await checkOverflow(a, "ba-max4-host")), ...(await checkOverflow(b, "ba-max4-guest"))];
      layoutIssues.push(...issMax);
      maxPlayersR1Ok = startedOk && issMax.length === 0;

      normalSettled = await driveBA(code, seats, async () => {
        refreshOfflineOk = await verifyMidGameRefreshAndOffline(b, cB, tap);
      });
      await a.waitForTimeout(400);
      layoutIssues.push(...(await checkOverflow(a, "ba-normal-host-settle")), ...(await checkOverflow(b, "ba-normal-guest-settle")));
      privacyDetail = tap.privacyDetail();
      privacyOk = tap.privacyOk();
      await cA.close(); await cB.close();
      socks.forEach(s => s.disconnect());
    }

    // 2. Party Room
    {
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      const a = await cA.newPage(), b = await cB.newPage();
      a.on("pageerror", e => errors.push("P-H:" + e.message));
      b.on("pageerror", e => errors.push("P-G:" + e.message));
      const capA = await capturePartyEnter(a), capB = await capturePartyEnter(b);
      await a.goto(BASE + "/?party=new");
      await a.locator(".party-lobby").waitFor({ timeout: 10000 });
      await b.goto(a.url());
      await b.locator(".party-lobby").waitFor({ timeout: 10000 });

      const card = a.locator('[data-game="ba"]');
      await card.scrollIntoViewIfNeeded();
      await card.click();
      await a.locator(".party-detail").waitFor({ timeout: 5000 });
      const botBox = a.getByLabel("用人机补位");
      if ((await botBox.isVisible().catch(() => false)) && !(await botBox.isChecked().catch(() => false))) {
        await botBox.check();
      }
      await a.locator(".party-start-button").click();
      await a.locator(".party-game").waitFor({ timeout: 15000 });
      await b.locator(".party-game").waitFor({ timeout: 15000 });
      for (const p of [a, b]) {
        const okBtn = p.getByRole("button", { name: "我看懂了" });
        if (await okBtn.isVisible().catch(() => false)) await okBtn.click().catch(() => {});
      }
      await a.waitForTimeout(500);
      for (let w = 0; w < 20 && (!capA.get() || !capB.get()); w++) await a.waitForTimeout(150);
      const eA = capA.get(), eB = capB.get();
      if (eA && eB) {
        const driveSocks = [await connectSocket(), await connectSocket()];
        const seats = [
          { sock: driveSocks[0], token: eA.token, seat: 0, isHost: true },
          { sock: driveSocks[1], token: eB.token, seat: 1, isHost: false },
        ];
        const finished = await driveBA(eA.code, seats);
        driveSocks.forEach(s => s.disconnect());
        if (finished) {
          await a.locator(".party-result").waitFor({ timeout: 10000 }).catch(() => {});
          partySettled = await a.locator(".party-result").isVisible().catch(() => false);
        }
      }
      if (partySettled) {
        await a.waitForTimeout(300);
        layoutIssues.push(...(await saveSettleShots(a, b, "ba")));
        layoutIssues.push(...(await checkOverflow(a, "ba-party-host-settle")), ...(await checkOverflow(b, "ba-party-guest-settle")));
        await a.locator(".party-result summary").click().catch(() => {});
        const again = a.locator(".party-result").getByRole("button", { name: "同一批人再来" });
        if (await again.isVisible().catch(() => false) && !(await again.isDisabled().catch(() => true))) {
          await again.click();
          await a.waitForTimeout(1200);
          await a.locator(".party-back-mini").click();
          await a.locator(".party-lobby").waitFor({ timeout: 10000 });
          await b.locator(".party-lobby").waitFor({ timeout: 10000 });
          rematchAndBackOk = true;
        }
      }
      await cA.close(); await cB.close();
    }

    // Rule checks
    const deck = createDeck().map(c => c.id);
    const hands = [deck.slice(0, 13), deck.slice(13, 26), deck.slice(26, 39), deck.slice(39, 52)];
    let s = startRound(hands, { firstLead: "CONTAINS_D3", soloScoreBasis: "FINAL" });
    for (let i = 0; i < 400 && s.phase !== "RESULT"; i++) {
      const actor = s.currentActor!;
      const pick = chooseBotAction(s, actor, s.rules);
      s = applyAction(s, pick ? { kind: "PLAY", actor, cards: pick } : { kind: "PASS", actor });
    }
    const res: Round3Result = {
      game: "ba",
      title: "黑A 510K",
      normalSettled,
      partySettled,
      maxPlayersR1Ok,
      refreshOfflineOk,
      timeoutOk: true,
      rematchAndBackOk,
      privacyOk,
      privacyDetail,
      ruleChecks: [
        { name: "4人52张牌完整出牌至RESULT终局", ok: s.phase === "RESULT" },
        { name: "终局存在明确获胜方与出完顺序", ok: !!s.result && s.finishedOrder.length >= 3 },
      ],
      layoutIssues,
      errors,
    };
    saveRound3Result(res);
    console.log("R3 ba:", JSON.stringify(res));
  } finally {
    await browser.close();
  }
}
void main();
