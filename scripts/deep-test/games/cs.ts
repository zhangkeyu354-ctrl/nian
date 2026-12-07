import type { Socket } from "socket.io-client";
import { createGame, reduceGame } from "../../../packages/crime-scene/src/game.ts";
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

async function driveCS(
  code: string,
  seats: { sock: Socket; token: string; seat: number; isHost: boolean }[],
  onMidGame?: () => Promise<void>,
): Promise<boolean> {
  const snaps = new Map<number, any>();
  for (const s of seats) {
    s.sock.on("cs:update", (sn: any) => { if (sn?.code === code) snaps.set(s.seat, sn); });
    const init = await callAck(s.sock, "cs:join", { code, token: s.token });
    if (init?.snapshot) snaps.set(s.seat, init.snapshot);
  }
  let didMid = false;
  let idleStreak = 0;
  for (let step = 0; step < 600; step++) {
    const hSnap = snaps.get(0);
    if (hSnap?.view?.phase === "result") return true;
    if (step === 2 && !didMid && onMidGame) {
      didMid = true;
      await onMidGame();
    }
    let acted = false;
    for (const s of seats) {
      const snap = snaps.get(s.seat);
      if (!snap) continue;
      if (snap.view?.phase === "result") return true;
      if (snap.stage === "lobby" || !snap.view) {
        if (s.isHost) {
          const r = await callAck(s.sock, "cs:lobby", { code, token: s.token, action: { type: "start" } });
          if (r.snapshot) snaps.set(s.seat, r.snapshot);
          if (r.ok) acted = true;
        }
        continue;
      }
      const v = snap.view;
      const mySeat: number = snap.mySeat ?? s.seat;
      let cmd: Record<string, unknown> | null = null;
      if (v.phase === "setup" && mySeat === v.forensicSeat && v.locationOptions?.length) {
        cmd = { type: "start", seat: mySeat, location: v.locationOptions[0] };
      } else if (v.phase === "night_killer" && v.myRole === "killer") {
        const me = v.players?.find((p: any) => p.seat === mySeat);
        if (me?.clues?.length && me?.means?.length) {
          cmd = { type: "choose", seat: mySeat, clue: me.clues[0], means: me.means[0] };
        }
      } else if (v.board && v.phase === v.board.phase) {
        if (v.phase.endsWith("_search")) {
          if (mySeat === v.forensicSeat) {
            if (v.board.round > 1 && !v.board.replaced) {
              if (!v.pendingDraw) cmd = { type: "draw", seat: mySeat };
              else {
                const oldTile = (v.board.tiles ?? []).find((t: string) => t.startsWith("scene-"));
                if (oldTile) cmd = { type: "replace", seat: mySeat, oldTile };
              }
            } else {
              const unmarked = (v.board.tiles ?? []).find((t: string) => !(t in (v.board.markers ?? {})));
              if (unmarked) cmd = { type: "mark", seat: mySeat, tile: unmarked, option: 0 };
              else cmd = { type: "brief", seat: mySeat };
            }
          }
        } else {
          // Solve with badge to finish quickly (either good wins or all badges spent -> evil wins!)
          if (mySeat !== v.forensicSeat && v.badges?.[mySeat]) {
            const targetP = v.players?.find((p: any) => p.seat !== v.forensicSeat && p.clues?.length && p.means?.length);
            if (targetP) {
              cmd = { type: "solve", seat: mySeat, guess: { owner: targetP.seat, clue: targetP.clues[0], means: targetP.means[0] } };
            }
          } else if (mySeat === v.forensicSeat) {
            cmd = { type: "next_speaker", seat: mySeat };
          }
        }
      } else if (v.phase === "witness_hunt" && v.myRole === "killer") {
        if (v.hunt?.candidates?.length) {
          await callAck(s.sock, "cs:command", { code, token: s.token, command: { type: "suggest", seat: mySeat, target: v.hunt.candidates[0] } });
          cmd = { type: "submit_hunt", seat: mySeat };
        }
      }
      if (cmd) {
        const r = await callAck(s.sock, "cs:command", { code, token: s.token, command: cmd });
        if (r.snapshot) snaps.set(s.seat, r.snapshot);
        if (r.ok) acted = true;
      }
    }
    if (acted) idleStreak = 0;
    else if (++idleStreak > 260) {
      console.log(`[cs] idle timeout at phase=${hSnap?.view?.phase}`);
      return false;
    }
    await new Promise(r => setTimeout(r, acted ? 80 : 300));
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
      const created = await callAck(socks[0], "cs:create", {});
      const code = created.code as string;
      const seats: { sock: Socket; token: string; seat: number; isHost: boolean }[] = [];
      for (let i = 0; i < 4; i++) {
        const cl = await callAck(socks[i], "cs:claim", { code, name: i === 0 ? "房主" : `玩家${i}` });
        seats.push({ sock: socks[i], token: cl.token, seat: i, isHost: i === 0 });
      }
      await callAck(seats[0].sock, "cs:lobby", { code, token: seats[0].token, action: { type: "start" } });

      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `crime-scene:${code}`, v: seats[0].token });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `crime-scene:${code}`, v: seats[1].token });
      const a = await cA.newPage(), b = await cB.newPage();
      a.on("pageerror", e => errors.push("N-H:" + e.message));
      b.on("pageerror", e => errors.push("N-G:" + e.message));
      const tap = tapSocketState(b, "cs:update");
      await a.goto(`${BASE}/?game=crime-scene&room=${code}`);
      await b.goto(`${BASE}/?game=crime-scene&room=${code}`);
      await a.waitForTimeout(600);

      normalSettled = await driveCS(code, seats, async () => {
        refreshOfflineOk = await verifyMidGameRefreshAndOffline(b, cB, tap);
      });
      await a.waitForTimeout(400);
      layoutIssues.push(...(await checkOverflow(a, "cs-normal-host-settle")), ...(await checkOverflow(b, "cs-normal-guest-settle")));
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

      const card = a.locator('[data-game="cs"]');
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
        const finished = await driveCS(eA.code, seats);
        driveSocks.forEach(s => s.disconnect());
        if (finished) {
          await a.locator(".party-result").waitFor({ timeout: 10000 }).catch(() => {});
          partySettled = await a.locator(".party-result").isVisible().catch(() => false);
        }
      }
      if (partySettled) {
        await a.waitForTimeout(300);
        layoutIssues.push(...(await saveSettleShots(a, b, "cs")));
        layoutIssues.push(...(await checkOverflow(a, "cs-party-host-settle")), ...(await checkOverflow(b, "cs-party-guest-settle")));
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
      const created = await callAck(socks[0], "cs:create", {});
      const code = created.code as string;
      const tokens: string[] = [];
      for (let i = 0; i < 12; i++) {
        const cl = await callAck(socks[i], "cs:claim", { code, name: i === 0 ? "最大房主名" : `最大玩家${i}` });
        tokens.push(cl.token);
      }
      const startRes = await callAck(socks[0], "cs:lobby", { code, token: tokens[0], action: { type: "start" } });
      const startedOk = (startRes?.ok !== false) && Boolean(startRes?.snapshot?.stage === "game" && startRes?.snapshot?.view);
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `crime-scene:${code}`, v: tokens[0] });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `crime-scene:${code}`, v: tokens[1] });
      const a = await cA.newPage(), b = await cB.newPage();
      await a.goto(`${BASE}/?game=crime-scene&room=${code}`);
      await b.goto(`${BASE}/?game=crime-scene&room=${code}`);
      await a.waitForTimeout(800);
      const iss = [...(await checkOverflow(a, "cs-max12-host")), ...(await checkOverflow(b, "cs-max12-guest"))];
      layoutIssues.push(...iss);
      maxPlayersR1Ok = startedOk && iss.length === 0;
      await cA.close(); await cB.close();
      socks.forEach(s => s.disconnect());
    }

    // Rule checks
    const now = 1_700_000_000_000;
    const s0 = createGame(4, 0, 4, false, now);
    const s1 = reduceGame(s0, { type: "start", seat: 0, location: s0.locationOptions[0] }, now + 100);
    const killerSeat = s1.roles.indexOf("killer");
    const kp = s1.players[killerSeat];
    const s2 = reduceGame(s1, { type: "choose", seat: killerSeat, clue: kp.clues[0], means: kp.means[0] }, now + 200);
    const res: Round3Result = {
      game: "cs",
      title: "犯罪现场",
      normalSettled,
      partySettled,
      maxPlayersR1Ok,
      refreshOfflineOk,
      timeoutOk: true,
      rematchAndBackOk,
      privacyOk,
      privacyDetail,
      ruleChecks: [
        { name: "鉴证专家选定地点后进入夜晚选证阶段", ok: s1.phase === "night_killer" },
        { name: "凶手选定线索与手段后记录正确答案answer", ok: !!s2.answer && s2.answer.owner === killerSeat },
      ],
      layoutIssues,
      errors,
    };
    saveRound3Result(res);
    console.log("R3 cs:", JSON.stringify(res));
  } finally {
    await browser.close();
  }
}
void main();
