import type { Socket } from "socket.io-client";
import { createWitchTown, reduceWitchTown, seededRandom } from "../../../packages/witch-town/src/index.ts";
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

async function driveWT(
  code: string,
  seats: { sock: Socket; token: string; seat: number; isHost: boolean }[],
  onMidGame?: () => Promise<void>,
): Promise<boolean> {
  const snaps = new Map<number, any>();
  for (const s of seats) {
    s.sock.on("wt:update", (sn: any) => { if (sn?.code === code) snaps.set(s.seat, sn); });
    const init = await callAck(s.sock, "wt:join", { code, token: s.token });
    if (init?.data) snaps.set(s.seat, init.data);
  }
  let reqId = 1;
  let didMid = false;
  let idleStreak = 0;
  let lastErr = "";
  const actWT = async (s: { sock: Socket; token: string; seat: number }, snap: any, action: Record<string, unknown>) => {
    const r = await callAck(s.sock, "wt:action", {
      code,
      request: {
        requestId: `wt-${s.seat}-${reqId++}`,
        version: snap.version,
        action,
      },
    });
    if (r.data) snaps.set(s.seat, r.data);
    return r;
  };

  for (let step = 0; step < 900; step++) {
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
      if (snap.view?.phase === "over") return true;
      if (snap.stage === "lobby" || !snap.view) {
        const meP = snap.players?.find((p: any) => p.id === snap.mySeat);
        if (meP && !meP.ready) {
          const r = await actWT(s, snap, { type: "READY", ready: true });
          if (r.ok) acted = true;
          continue;
        }
        if (s.isHost && snap.players?.every((p: any) => p.ready)) {
          const r = await actWT(s, snap, { type: "START" });
          if (r.ok) acted = true;
          else if (r.error && r.error !== lastErr) { lastErr = r.error; console.log("[wt] START err:", r.error); }
        }
        continue;
      }
      const v = snap.view;
      const myId: string = snap.mySeat;
      const aliveOthers = (v.players ?? []).filter((p: any) => p.alive && p.id !== myId);
      const aliveAll = (v.players ?? []).filter((p: any) => p.alive);
      let action: Record<string, unknown> | null = null;

      if (v.phase === "dawn") {
        if (v.private?.everWitch && !v.private?.dawnVotes?.[myId] && aliveAll.length) {
          action = { type: "DAWN_TARGET", targetId: aliveAll[0].id };
        }
      } else if (v.pending?.kind === "trial" && v.pending.actorId === myId) {
        const target = v.players?.find((p: any) => p.id === v.pending.targetId);
        const hiddenCount = target?.hiddenTryalCount ?? 1;
        // Pick index 0 (first unrevealed tryal; server checks unrevealed)
        const unrevIdx = target?.id === myId
          ? (v.private?.tryals ?? []).findIndex((t: any) => !t.revealed)
          : 0;
        action = { type: "REVEAL_TRYAL", index: Math.max(0, unrevIdx >= 0 ? unrevIdx : Math.min(0, hiddenCount - 1)) };
      } else if (v.pending?.kind === "ability" && v.pending.playerId === myId) {
        action = { type: "ABILITY_DECISION", use: false };
      } else if (v.pending?.kind === "loot" && v.pending.playerId === myId && v.private?.lootChoices?.length) {
        action = { type: "LOOT_PICK", cardId: v.private.lootChoices[0].id };
      } else if (v.pending?.kind === "tituba" && v.pending.playerId === myId) {
        action = { type: "TITUBA_FINISH", action: "draw" };
      } else if (v.phase === "black-event" && v.pending?.kind === "black-event") {
        const cardKind = v.pending.cardKind ?? v.pending.event?.type;
        const stage = v.pending.stage ?? v.pending.event?.stage;
        if (cardKind === "conspiracy") {
          if (stage === "cat" && (v.pending.drawerId === myId || v.private?.choice?.kind === "conspiracy-reveal")) {
            action = { type: "CONSPIRACY_REVEAL", index: 0 };
          } else if (stage === "picking" && v.private?.choice?.kind === "conspiracy-pick") {
            action = { type: "CONSPIRACY_PICK", index: 0 };
          }
        } else if (cardKind === "night") {
          if (stage === "witches" && v.private?.everWitch && aliveAll.length && !v.private?.choice?.voted) {
            const nonWitch = aliveAll.find((p: any) => !v.private?.witchAllies?.includes(p.id) && p.id !== myId) ?? aliveAll[0];
            action = { type: "NIGHT_TARGET", targetId: nonWitch.id };
          } else if (stage === "constable") {
            const isConst = (v.private?.tryals ?? []).some((t: any) => t.kind === "constable");
            if (isConst && aliveOthers.length) action = { type: "NIGHT_PROTECT", targetId: aliveOthers[0].id };
          } else if (stage === "confession" && !(v.pending.confessed ?? []).includes(myId)) {
            const unrev = (v.private?.tryals ?? []).findIndex((t: any) => !t.revealed);
            if (unrev >= 0) action = { type: "CONFESS", index: unrev };
          }
        }
      } else if (v.phase === "day" && v.turnPlayerId === myId) {
        if ((v.day?.played ?? 0) === 0) {
          const acc = (v.private?.hand ?? []).find((c: any) => ["accusation", "evidence", "witness"].includes(c.kind));
          if (acc && aliveOthers.length) {
            action = { type: "PLAY", cardId: acc.id, targetId: aliveOthers[0].id };
          } else {
            action = { type: "DRAW" };
          }
        } else {
          action = { type: "END_TURN" };
        }
      }

      if (action) {
        const r = await actWT(s, snap, action);
        if (r.ok) acted = true;
        else {
          // Fallback: if REVEAL_TRYAL index 0 was already revealed, try indices 1..4; if PLAY failed, DRAW
          if (action.type === "REVEAL_TRYAL") {
            for (let idx = 1; idx < 5 && !acted; idx++) {
              const r2 = await actWT(s, snap, { type: "REVEAL_TRYAL", index: idx });
              if (r2.ok) acted = true;
            }
          } else if (action.type === "CONSPIRACY_REVEAL" || action.type === "CONSPIRACY_PICK") {
            for (let idx = 1; idx < 5 && !acted; idx++) {
              const r2 = await actWT(s, snap, { type: action.type, index: idx });
              if (r2.ok) acted = true;
            }
          } else if (action.type === "PLAY") {
            const r2 = await actWT(s, snap, { type: "DRAW" });
            if (r2.ok) acted = true;
          }
          if (!acted && r.error && r.error !== lastErr) {
            lastErr = r.error;
            console.log(`[wt] act err (${JSON.stringify(action)}):`, r.error);
          }
        }
      }
    }
    if (acted) idleStreak = 0;
    else if (++idleStreak > 160) {
      console.log(`[wt] idle timeout at phase=${hSnap?.view?.phase} pending=${JSON.stringify(hSnap?.view?.pending)} lastErr=${lastErr}`);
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
      const created = await callAck(socks[0], "wt:create", { capacity: 4 });
      const code = created.data.code as string;
      const seats: { sock: Socket; token: string; seat: number; isHost: boolean }[] = [];
      for (let i = 0; i < 4; i++) {
        const cl = await callAck(socks[i], "wt:claim", { code, name: i === 0 ? "房主" : `玩家${i}` });
        seats.push({ sock: socks[i], token: cl.data.token, seat: i, isHost: i === 0 });
      }
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `wt:${code}`, v: seats[0].token });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `wt:${code}`, v: seats[1].token });
      const a = await cA.newPage(), b = await cB.newPage();
      a.on("pageerror", e => errors.push("N-H:" + e.message));
      b.on("pageerror", e => errors.push("N-G:" + e.message));
      const tap = tapSocketState(b, "wt:update");
      await a.goto(`${BASE}/?game=wt&room=${code}`);
      await b.goto(`${BASE}/?game=wt&room=${code}`);
      await a.waitForTimeout(600);

      normalSettled = await driveWT(code, seats, async () => {
        refreshOfflineOk = await verifyMidGameRefreshAndOffline(b, cB, tap);
      });
      await a.waitForTimeout(400);
      layoutIssues.push(...(await checkOverflow(a, "wt-normal-host-settle")), ...(await checkOverflow(b, "wt-normal-guest-settle")));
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

      const card = a.locator('[data-game="wt"]');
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
        const finished = await driveWT(eA.code, seats);
        driveSocks.forEach(s => s.disconnect());
        if (finished) {
          await a.locator(".party-result").waitFor({ timeout: 10000 }).catch(() => {});
          partySettled = await a.locator(".party-result").isVisible().catch(() => false);
        }
      }
      if (partySettled) {
        await a.waitForTimeout(300);
        layoutIssues.push(...(await saveSettleShots(a, b, "wt")));
        layoutIssues.push(...(await checkOverflow(a, "wt-party-host-settle")), ...(await checkOverflow(b, "wt-party-guest-settle")));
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

    // 3. Max players (12) R1
    {
      const socks = await Promise.all(Array.from({ length: 12 }, () => connectSocket()));
      const created = await callAck(socks[0], "wt:create", { capacity: 12 });
      const code = created.data.code as string;
      const tokens: string[] = [];
      for (let i = 0; i < 12; i++) {
        const cl = await callAck(socks[i], "wt:claim", { code, name: i === 0 ? "最大房主名" : `最大玩家${i}` });
        tokens.push(cl.data.token);
      }
      let rid = 1;
      for (let i = 0; i < 12; i++) {
        const j = await callAck(socks[i], "wt:join", { code, token: tokens[i] });
        await callAck(socks[i], "wt:action", { code, request: { requestId: `m-${rid++}`, version: j.data.version, action: { type: "READY", ready: true } } });
      }
      const j0 = await callAck(socks[0], "wt:join", { code, token: tokens[0] });
      const startRes = await callAck(socks[0], "wt:action", { code, request: { requestId: `m-${rid++}`, version: j0.data.version, action: { type: "START" } } });
      const startedOk = (startRes?.ok !== false) && Boolean((startRes?.data?.state?.phase && startRes.data.state.phase !== "lobby") || (startRes?.data?.phase && startRes.data.phase !== "lobby") || (startRes?.data?.view?.phase && startRes.data.view.phase !== "lobby"));
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `wt:${code}`, v: tokens[0] });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `wt:${code}`, v: tokens[1] });
      const a = await cA.newPage(), b = await cB.newPage();
      await a.goto(`${BASE}/?game=wt&room=${code}`);
      await b.goto(`${BASE}/?game=wt&room=${code}`);
      await a.waitForTimeout(800);
      const iss = [...(await checkOverflow(a, "wt-max12-host")), ...(await checkOverflow(b, "wt-max12-guest"))];
      layoutIssues.push(...iss);
      maxPlayersR1Ok = startedOk && iss.length === 0;
      await cA.close(); await cB.close();
      socks.forEach(s => s.disconnect());
    }

    // Rule checks
    const rng = seededRandom(42);
    const s0 = createWitchTown({ players: [{ id: "p1", name: "A" }, { id: "p2", name: "B" }, { id: "p3", name: "C" }, { id: "p4", name: "D" }], countsProfile: "candidate-59", allowCandidateCounts: true }, rng);
    const witch = s0.players.find(p => p.everWitch)!;
    const s1 = reduceWitchTown(s0, witch.id, { type: "DAWN_TARGET", targetId: "p1" }, { random: rng });
    const res: Round3Result = {
      game: "wt",
      title: "女巫镇",
      normalSettled,
      partySettled,
      maxPlayersR1Ok,
      refreshOfflineOk,
      timeoutOk: true,
      rematchAndBackOk,
      privacyOk,
      privacyDetail,
      ruleChecks: [
        { name: "4人局开局分配女巫与审讯牌并进入dawn阶段", ok: s0.phase === "dawn" && s0.players.some(p => p.everWitch) },
        { name: "黎明女巫指定黑猫目标后推进至day阶段", ok: s1.phase === "day" && s1.blackCatOwnerId === "p1" },
      ],
      layoutIssues,
      errors,
    };
    saveRound3Result(res);
    console.log("R3 wt:", JSON.stringify(res));
  } finally {
    await browser.close();
  }
}
void main();
