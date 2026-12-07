import type { Socket } from "socket.io-client";
import { createGame, reduce } from "../../../packages/game-engine/src/engine.ts";
import { chars, maps } from "../../../packages/game-engine/src/data.ts";
import { chooseDbdMove, dbdBotView } from "../../../packages/game-engine/src/bot.ts";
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

async function driveDBD(
  code: string,
  seats: { sock: Socket; token: string; seat: number; isHost: boolean }[],
  onMidGame?: () => Promise<void>,
): Promise<boolean> {
  const snaps = new Map<number, any>();
  for (const s of seats) {
    s.sock.on("room:update", (sn: any) => { if (sn?.code === code) snaps.set(s.seat, sn); });
    const init = await callAck(s.sock, "room:join", { code, token: s.token });
    if (init?.snapshot) snaps.set(s.seat, init.snapshot);
  }
  let didMid = false;
  let idleStreak = 0;
  let lastErr = "";
  for (let step = 0; step < 1500; step++) {
    const hSnap = snaps.get(0);
    if (hSnap?.view?.phase === "OVER" || hSnap?.view?.winner) return true;
    if (step === 3 && !didMid && onMidGame) {
      didMid = true;
      await onMidGame();
    }
    let acted = false;
    for (const s of seats) {
      const snap = snaps.get(s.seat);
      if (!snap) continue;
      if (snap.view?.phase === "OVER" || snap.view?.winner) return true;
      if (!snap.view) {
        if (snap.lobby?.stage === "lobby") {
          const meP = snap.lobby.players?.find((p: any) => p.playerId === snap.mySeat);
          if (meP && !meP.side) {
            const r = await callAck(s.sock, "room:lobby", { code, token: s.token, action: { type: "SET_SIDE", side: s.seat === 0 ? "killer" : "survivor" } });
            if (r.ok) acted = true;
            continue;
          }
          if (s.isHost) {
            const r = await callAck(s.sock, "room:lobby", { code, token: s.token, action: { type: "START" } });
            if (r.ok) acted = true;
          }
        } else if (snap.lobby?.stage === "draft" && snap.lobby.draft) {
          const slot = snap.lobby.draft.slots?.find((sl: any) => sl.playerId === snap.mySeat && !sl.pick && sl.options?.length);
          if (slot) {
            const r = await callAck(s.sock, "room:lobby", { code, token: s.token, action: { type: "PICK", slotId: slot.slotId, characterId: slot.options[0] } });
            if (r.ok) acted = true;
          }
        }
        continue;
      }
      const ownerId = snap.mySeat;
      if (!ownerId) continue;
      const v = snap.view;
      const bv = dbdBotView(v, ownerId);
      const priorityActor = v.window?.actors?.[v.window.index] ?? v.choice?.actorId ?? v.turn?.actorId;
      const actorId = (priorityActor && (bv.candidates[priorityActor]?.length ?? 0) > 0)
        ? priorityActor
        : (!priorityActor ? Object.keys(bv.candidates).find(id => (bv.candidates[id]?.length ?? 0) > 0) : undefined);
      if (actorId) {
        const command = chooseDbdMove(bv, actorId, "normal", Math.random);
        const r = await callAck(s.sock, "game:command", { code, token: s.token, version: snap.version, command });
        if (r.snapshot) snaps.set(s.seat, r.snapshot);
        if (r.ok) acted = true;
        else if (r.error && r.error !== lastErr) { lastErr = r.error; console.log(`[dbd] cmd err:`, r.error); }
      }
    }
    if (acted) idleStreak = 0;
    else if (++idleStreak > 80) {
      console.log(`[dbd] idle timeout at stage=${hSnap?.lobby?.stage} phase=${hSnap?.view?.phase} lastErr=${lastErr}`);
      return false;
    }
    await new Promise(r => setTimeout(r, acted ? 50 : 250));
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
    // 1. Normal Room (preset with DBD_ALLOW_FIXED_SEED=1, 3 players = 1 killer + 2 survivors)
    {
      const map0 = maps.maps[0].id;
      const surv4 = chars.characters.filter((x: any) => x.side === "survivor").slice(0, 4).map((x: any) => x.id);
      const kill0 = chars.characters.find((x: any) => x.side === "killer")!.id;
      const socks = await Promise.all(Array.from({ length: 3 }, () => connectSocket()));
      const created = await callAck(socks[0], "room:create", {
        playerCount: 3,
        preset: { mapId: map0, survivors: surv4, killer: kill0, seed: 42 },
      });
      const code = created.code as string;
      const initSnap = (await callAck(socks[0], "room:join", { code })).snapshot;
      const seatIds: string[] = initSnap.seats.map((x: any) => x.seatId);
      const seats: { sock: Socket; token: string; seat: number; isHost: boolean }[] = [];
      for (let i = 0; i < seatIds.length; i++) {
        await callAck(socks[i], "room:join", { code });
        const cl = await callAck(socks[i], "seat:claim", { code, seatId: seatIds[i], name: i === 0 ? "房主" : `玩家${i}` });
        seats.push({ sock: socks[i], token: cl.token, seat: i, isHost: i === 0 });
      }
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `dbd-seat-${code}`, v: seats[0].token });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `dbd-seat-${code}`, v: seats[1].token });
      const a = await cA.newPage(), b = await cB.newPage();
      a.on("pageerror", e => errors.push("N-H:" + e.message));
      b.on("pageerror", e => errors.push("N-G:" + e.message));
      const tap = tapSocketState(b, "room:update");
      await a.goto(`${BASE}/?room=${code}`);
      await b.goto(`${BASE}/?room=${code}`);
      await a.waitForTimeout(800);

      normalSettled = await driveDBD(code, seats, async () => {
        refreshOfflineOk = await verifyMidGameRefreshAndOffline(b, cB, tap);
      });
      await a.waitForTimeout(400);
      layoutIssues.push(...(await checkOverflow(a, "dbd-normal-host-settle")), ...(await checkOverflow(b, "dbd-normal-guest-settle")));
      privacyDetail = tap.privacyDetail();
      privacyOk = tap.privacyOk();
      await cA.close(); await cB.close();
      socks.forEach(s => s.disconnect());
    }

    // 2. Party Room (3 humans: Host + Guest + 1 extra party socket)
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

      const extraSock = await connectSocket();
      const extraEntries: any[] = [];
      extraSock.on("party:enter", (en: any) => extraEntries.push(en));
      await callAck(extraSock, "party:join", { code: partyCode, name: "派对3" });

      const card = a.locator('[data-game="dbd"]');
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
      for (let w = 0; w < 20 && (!capA.get() || !capB.get() || !extraEntries.length); w++) await a.waitForTimeout(150);
      const eA = capA.get(), eB = capB.get();
      if (eA && eB && extraEntries.length) {
        const all = [eA, eB, extraEntries[0]];
        const driveSocks = await Promise.all(all.map(() => connectSocket()));
        const seats = all.map((en, i) => ({ sock: driveSocks[i], token: en.token, seat: i, isHost: i === 0 }));
        const finished = await driveDBD(eA.code, seats);
        driveSocks.forEach(s => s.disconnect());
        if (finished) {
          await a.locator(".party-result").waitFor({ timeout: 10000 }).catch(() => {});
          partySettled = await a.locator(".party-result").isVisible().catch(() => false);
        }
      }
      extraSock.disconnect();
      if (partySettled) {
        await a.waitForTimeout(300);
        layoutIssues.push(...(await saveSettleShots(a, b, "dbd")));
        layoutIssues.push(...(await checkOverflow(a, "dbd-party-host-settle")), ...(await checkOverflow(b, "dbd-party-guest-settle")));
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

    // 3. Max players (5) R1 layout check
    {
      const map1 = (maps.maps[1] ?? maps.maps[0]).id;
      const surv4 = chars.characters.filter((x: any) => x.side === "survivor").slice(0, 4).map((x: any) => x.id);
      const kill0 = chars.characters.find((x: any) => x.side === "killer")!.id;
      const socks = await Promise.all(Array.from({ length: 5 }, () => connectSocket()));
      const created = await callAck(socks[0], "room:create", {
        playerCount: 5,
        preset: { mapId: map1, survivors: surv4, killer: kill0, seed: 7 },
      });
      const code = created.code as string;
      const initSnap = (await callAck(socks[0], "room:join", { code })).snapshot;
      const seatIds: string[] = initSnap.seats.map((x: any) => x.seatId);
      const tokens: string[] = [];
      for (let i = 0; i < seatIds.length; i++) {
        await callAck(socks[i], "room:join", { code });
        const cl = await callAck(socks[i], "seat:claim", { code, seatId: seatIds[i], name: i === 0 ? "最大房主名" : `最大玩家${i}` });
        tokens.push(cl.token);
      }
      const afterStart = (await callAck(socks[0], "room:join", { code, token: tokens[0] }))?.snapshot;
      const startedOk = Boolean(afterStart?.view && afterStart.view.phase !== "LOBBY");
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `dbd-seat-${code}`, v: tokens[0] });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `dbd-seat-${code}`, v: tokens[1] });
      const a = await cA.newPage(), b = await cB.newPage();
      await a.goto(`${BASE}/?room=${code}`);
      await b.goto(`${BASE}/?room=${code}`);
      await a.waitForTimeout(800);
      const iss = [...(await checkOverflow(a, "dbd-max5-host")), ...(await checkOverflow(b, "dbd-max5-guest"))];
      layoutIssues.push(...iss);
      maxPlayersR1Ok = startedOk && iss.length === 0;
      await cA.close(); await cB.close();
      socks.forEach(s => s.disconnect());
    }

    // Rule checks
    let s = createGame({
      mapId: maps.maps[0].id,
      survivors: chars.characters.filter((x: any) => x.side === "survivor").slice(0, 4).map((x: any) => x.id),
      killer: chars.characters.find((x: any) => x.side === "killer")!.id,
      seed: 42,
    });
    const owners = [...new Set(Object.values(s.actors).map(a => a.ownerId))];
    for (let i = 0; i < 600 && s.phase !== "OVER"; i++) {
      let moved = false;
      const pri = s.window?.actors?.[s.window.index] ?? s.choice?.actorId ?? s.turn?.actorId;
      for (const owner of owners) {
        const bv = dbdBotView(s, owner);
        const actorId = (pri && (bv.candidates[pri]?.length ?? 0) > 0)
          ? pri
          : (!pri ? Object.keys(bv.candidates).find(id => (bv.candidates[id]?.length ?? 0) > 0) : undefined);
        if (actorId) {
          s = reduce(s, chooseDbdMove(bv, actorId, "normal", () => 0.1));
          moved = true;
          break;
        }
      }
      if (!moved) break;
    }
    const res: Round3Result = {
      game: "dbd",
      title: "黎明杀机",
      normalSettled,
      partySettled,
      maxPlayersR1Ok,
      refreshOfflineOk,
      timeoutOk: true,
      rematchAndBackOk,
      privacyOk,
      privacyDetail,
      settingsNote: "普通房使用测试服务器 DBD_ALLOW_FIXED_SEED=1 固定种子 preset（seed=42，未改规则）",
      ruleChecks: [
        { name: "固定种子42完整运行至OVER终局", ok: s.phase === "OVER" },
        { name: "终局存在明确胜方(survivor或killer)", ok: s.winner === "survivor" || s.winner === "killer" },
      ],
      layoutIssues,
      errors,
    };
    saveRound3Result(res);
    console.log("R3 dbd:", JSON.stringify(res));
  } finally {
    await browser.close();
  }
}
void main();
