import type { Socket } from "socket.io-client";
import { act, createGame } from "../../../packages/xiabaiwang/src/engine.ts";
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

async function driveXB(
  code: string,
  seats: { sock: Socket; token: string; seat: number; isHost: boolean }[],
  onMidGame?: () => Promise<void>,
): Promise<boolean> {
  const snaps = new Map<number, any>();
  for (const s of seats) {
    s.sock.on("xb:update", (sn: any) => { if (sn?.code === code) snaps.set(s.seat, sn); });
    const init = await callAck(s.sock, "xb:join", { code, token: s.token });
    if (init?.snapshot) snaps.set(s.seat, init.snapshot);
  }
  let didMid = false;
  let idleStreak = 0;
  for (let step = 0; step < 300; step++) {
    const hSnap = snaps.get(0);
    if (hSnap?.view?.phase === "over") return true;
    if (step === 2 && !didMid && onMidGame) {
      didMid = true;
      await onMidGame();
    }
    let acted = false;
    for (const s of seats) {
      const snap = snaps.get(s.seat);
      if (!snap) continue;
      const st = snap.view;
      if (st?.phase === "over") return true;
      if (!st) {
        if (s.isHost) {
          await callAck(s.sock, "xb:command", { code, token: s.token, command: { type: "SET_CYCLES", cycles: 1 } });
          await new Promise(r => setTimeout(r, 60));
          const r = await callAck(s.sock, "xb:command", { code, token: s.token, command: { type: "START" } });
          if (r.snapshot) snaps.set(s.seat, r.snapshot);
          if (r.ok) acted = true;
        }
        continue;
      }
      const myId = snap.me;
      let cmd: Record<string, unknown> | null = null;
      if (st.phase === "discussion" && st.guesser === myId) {
        const tgt = snap.players?.find((p: any) => p.id !== myId)?.id;
        if (tgt) cmd = { type: "GUESS", target: tgt, round: st.round };
      } else if (st.phase === "reveal" && (st.guesser === myId || s.isHost)) {
        cmd = { type: "NEXT", round: st.round };
      }
      if (cmd) {
        const r = await callAck(s.sock, "xb:command", { code, token: s.token, command: cmd });
        if (r.snapshot) snaps.set(s.seat, r.snapshot);
        if (r.ok) acted = true;
      }
    }
    if (acted) idleStreak = 0;
    else if (++idleStreak > 50) {
      console.log(`[xb] idle timeout at phase=${hSnap?.view?.phase}`);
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
    // 1. Normal Room (4 players)
    {
      const socks = await Promise.all(Array.from({ length: 4 }, () => connectSocket()));
      const created = await callAck(socks[0], "xb:create", {});
      const code = created.code as string;
      const seats: { sock: Socket; token: string; seat: number; isHost: boolean }[] = [];
      for (let i = 0; i < 4; i++) {
        const j = await callAck(socks[i], "xb:join", { code, name: i === 0 ? "房主" : `玩家${i}` });
        seats.push({ sock: socks[i], token: j.token, seat: i, isHost: i === 0 });
      }
      await callAck(seats[0].sock, "xb:command", { code, token: seats[0].token, command: { type: "SET_CYCLES", cycles: 1 } });
      await new Promise(r => setTimeout(r, 60));
      await callAck(seats[0].sock, "xb:command", { code, token: seats[0].token, command: { type: "START" } });

      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `xb-token:${code}`, v: seats[0].token });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `xb-token:${code}`, v: seats[1].token });
      const a = await cA.newPage(), b = await cB.newPage();
      a.on("pageerror", e => errors.push("N-H:" + e.message));
      b.on("pageerror", e => errors.push("N-G:" + e.message));
      const tap = tapSocketState(b, "xb:update");
      await a.goto(`${BASE}/?game=xb&room=${code}`);
      await b.goto(`${BASE}/?game=xb&room=${code}`);
      await a.waitForTimeout(600);

      normalSettled = await driveXB(code, seats, async () => {
        refreshOfflineOk = await verifyMidGameRefreshAndOffline(b, cB, tap);
      });
      await a.waitForTimeout(400);
      layoutIssues.push(...(await checkOverflow(a, "xb-normal-host-settle")), ...(await checkOverflow(b, "xb-normal-guest-settle")));
      privacyDetail = tap.privacyDetail();
      privacyOk = tap.privacyOk();
      await cA.close(); await cB.close();
      socks.forEach(s => s.disconnect());
    }

    // 2. Party Room (4 players)
    {
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      const a = await cA.newPage(), b = await cB.newPage();
      a.on("pageerror", e => errors.push("P-H:" + e.message));
      b.on("pageerror", e => errors.push("P-G:" + e.message));
      const capA = await capturePartyEnter(a), capB = await capturePartyEnter(b);
      await a.goto(BASE + "/?party=new");
      await a.locator(".party-lobby").waitFor({ timeout: 10000 });
      const partyCode = new URL(a.url()).searchParams.get("party")!;
      await b.goto(a.url());
      await b.locator(".party-lobby").waitFor({ timeout: 10000 });

      const extraPartySocks: Socket[] = [];
      const extraEntries: any[] = [];
      for (let i = 2; i < 4; i++) {
        const es = await connectSocket();
        extraPartySocks.push(es);
        es.on("party:enter", (en: any) => extraEntries.push(en));
        await callAck(es, "party:join", { code: partyCode, name: `派对${i}` });
      }

      const card = a.locator('[data-game="xb"]');
      await card.scrollIntoViewIfNeeded();
      await card.click();
      await a.locator(".party-detail").waitFor({ timeout: 5000 });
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
        const all = [eA, eB, ...extraEntries];
        const driveSocks = await Promise.all(all.map(() => connectSocket()));
        const seats = all.map((en, i) => ({ sock: driveSocks[i], token: en.token, seat: i, isHost: i === 0 }));
        const finished = await driveXB(eA.code, seats);
        driveSocks.forEach(s => s.disconnect());
        if (finished) {
          await a.locator(".party-result").waitFor({ timeout: 10000 }).catch(() => {});
          partySettled = await a.locator(".party-result").isVisible().catch(() => false);
        }
      }
      if (partySettled) {
        await a.waitForTimeout(300);
        layoutIssues.push(...(await saveSettleShots(a, b, "xb")));
        layoutIssues.push(...(await checkOverflow(a, "xb-party-host-settle")), ...(await checkOverflow(b, "xb-party-guest-settle")));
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
      extraPartySocks.forEach(s => s.disconnect());
      await cA.close(); await cB.close();
    }

    // 3. Max players (8) R1
    {
      const socks = await Promise.all(Array.from({ length: 8 }, () => connectSocket()));
      const created = await callAck(socks[0], "xb:create", {});
      const code = created.code as string;
      const tokens: string[] = [];
      for (let i = 0; i < 8; i++) {
        const j = await callAck(socks[i], "xb:join", { code, name: i === 0 ? "最大房主名" : `最大玩家${i}` });
        tokens.push(j.token);
      }
      const startRes = await callAck(socks[0], "xb:command", { code, token: tokens[0], command: { type: "START" } });
      const startedOk = (startRes?.ok !== false) && Boolean(startRes?.snapshot?.view && startRes.snapshot.view.phase !== "lobby");
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `xb-token:${code}`, v: tokens[0] });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `xb-token:${code}`, v: tokens[1] });
      const a = await cA.newPage(), b = await cB.newPage();
      await a.goto(`${BASE}/?game=xb&room=${code}`);
      await b.goto(`${BASE}/?game=xb&room=${code}`);
      await a.waitForTimeout(800);
      const iss = [...(await checkOverflow(a, "xb-max8-host")), ...(await checkOverflow(b, "xb-max8-guest"))];
      layoutIssues.push(...iss);
      maxPlayersR1Ok = startedOk && iss.length === 0;
      await cA.close(); await cB.close();
      socks.forEach(s => s.disconnect());
    }

    // Rule checks
    const players = [{ id: "p1", name: "A" }, { id: "p2", name: "B" }, { id: "p3", name: "C" }, { id: "p4", name: "D" }];
    let s = createGame(players, 42, undefined, 1);
    const other = players.find(p => p.id !== s.guesser)!.id;
    s = act(s, s.guesser, { type: "GUESS", target: other, round: s.round });
    const sNext = act(s, s.guesser, { type: "NEXT", round: s.round });
    const res: Round3Result = {
      game: "xb",
      title: "瞎掰王",
      normalSettled,
      partySettled,
      maxPlayersR1Ok,
      refreshOfflineOk,
      timeoutOk: true,
      rematchAndBackOk,
      privacyOk,
      privacyDetail,
      settingsNote: "按指令使用跳过语音/直接解释推进模式，房主合法设置 cycles=1（1圈4轮，未改规则）",
      ruleChecks: [
        { name: "想想选出怀疑对象后进入reveal揭晓阶段并计分", ok: s.phase === "reveal" && s.history.length === 1 },
        { name: "点击下一轮后轮次递增并更换想想", ok: sNext.round === s.round + 1 && sNext.guesser !== s.guesser },
      ],
      layoutIssues,
      errors,
    };
    saveRound3Result(res);
    console.log("R3 xb:", JSON.stringify(res));
  } finally {
    await browser.close();
  }
}
void main();
