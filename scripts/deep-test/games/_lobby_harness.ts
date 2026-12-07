import type { Socket } from "socket.io-client";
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

export interface LobbyCmdGameConfig {
  game: string;
  title: string;
  min: number;
  max: number;
  bots: boolean;
  addBotAction?: Record<string, unknown>;
  isFinished: (snap: any) => boolean;
  /** Optional lobby setup before START (called for host with all seats) */
  setupLobby?: (
    code: string,
    seats: { sock: Socket; token: string; playerId: string; isHost: boolean }[],
    sendLobby: (s: { sock: Socket; token: string }, action: Record<string, unknown>) => Promise<any>,
  ) => Promise<void>;
  /** Optional party pre-start setup inside game lobby before START */
  setupPartyLobby?: (
    code: string,
    seats: { sock: Socket; token: string; playerId: string; isHost: boolean }[],
    sendLobby: (s: { sock: Socket; token: string }, action: Record<string, unknown>) => Promise<any>,
  ) => Promise<void>;
  /** Next command to send for this seat, or null */
  nextCommand: (snap: any, playerId: string, seatIdx: number, isHost: boolean) => Record<string, unknown> | null;
  /** Optional custom click before starting (e.g. bf opening prologue) */
  onPartyGameMounted?: (a: any, b: any) => Promise<void>;
  settingsNote?: string;
  ruleChecks: () => { name: string; ok: boolean; detail?: string }[];
  timeoutCheck?: () => Promise<boolean> | boolean;
  maxSteps?: number;
}

export async function runLobbyCmdGameRound3(cfg: LobbyCmdGameConfig): Promise<Round3Result> {
  const browser = await launchMobileBrowser();
  const errors: string[] = [];
  const layoutIssues: string[] = [];
  let normalSettled = false, partySettled = false, maxPlayersR1Ok = false, refreshOfflineOk = false, rematchAndBackOk = false, privacyOk = true;
  let privacyDetail: Round3Result["privacyDetail"];
  const g = cfg.game;

  const sendLobby = async (s: { sock: Socket; token: string }, code: string, action: Record<string, unknown>) => {
    return await callAck(s.sock, `${g}:lobby`, { code, token: s.token, action });
  };
  const sendCmd = async (s: { sock: Socket; token: string }, code: string, snap: any, command: Record<string, unknown>) => {
    return await callAck(s.sock, `${g}:command`, { code, token: s.token, version: snap.version ?? 0, command });
  };

  const driveToFinish = async (
    code: string,
    seats: { sock: Socket; token: string; playerId: string; seat: number; isHost: boolean }[],
    onMidGame?: () => Promise<void>,
    pages?: any[],
  ): Promise<boolean> => {
    const snaps = new Map<number, any>();
    for (const s of seats) {
      s.sock.on(`${g}:update`, (sn: any) => { if (sn?.code === code) snaps.set(s.seat, sn); });
      const init = await callAck(s.sock, `${g}:join`, { code, token: s.token });
      if (init?.snapshot) snaps.set(s.seat, init.snapshot);
    }
    let didMid = false;
    let idleStreak = 0;
    let lastErr = "";
    const limit = cfg.maxSteps ?? 900;
    for (let step = 0; step < limit; step++) {
      const hSnap = snaps.get(seats[0].seat);
      if (hSnap && cfg.isFinished(hSnap)) return true;
      if (hSnap?.sceneGate && pages?.length) {
        for (const p of pages) {
          const btn = p.locator(".ta-scene button, .ta-scene").first();
          if (await btn.isVisible().catch(() => false)) await btn.click({ force: true }).catch(() => {});
          const btn2 = p.getByRole("button", { name: /跳过|继续|确认|开始|明白|知道/ }).first();
          if (await btn2.isVisible().catch(() => false)) await btn2.click().catch(() => {});
        }
      }
      if (step === 2 && !didMid && onMidGame) {
        didMid = true;
        await onMidGame();
      }
      let acted = false;
      for (const s of seats) {
        const snap = snaps.get(s.seat);
        if (!snap) continue;
        if (snap.sceneGate) s.sock.emit(`${g}:scene-done`, { code, version: snap.sceneGate.version });
        if (cfg.isFinished(snap)) return true;
        if (snap.stage === "lobby" || !snap.view) {
          if (s.isHost) {
            const r = await sendLobby(s, code, { type: "START" });
            if (r.snapshot) snaps.set(s.seat, r.snapshot);
            if (r.ok) acted = true;
            else if (r.error && r.error !== lastErr) { lastErr = r.error; console.log(`[${g}] START err:`, r.error); }
          }
          continue;
        }
        const pid = snap.mySeat ?? s.playerId;
        const cmd = cfg.nextCommand(snap, pid, s.seat, s.isHost);
        if (cmd) {
          const r = await sendCmd(s, code, snap, cmd);
          if (r.snapshot) snaps.set(s.seat, r.snapshot);
          if (r.ok) acted = true;
          else if (r.error && r.error !== lastErr) {
            lastErr = r.error;
            console.log(`[${g}] cmd err (${JSON.stringify(cmd)}):`, r.error);
          }
        }
      }
      if (acted) idleStreak = 0;
      else if (++idleStreak > 80) {
        console.log(`[${g}] idle timeout at stage=${hSnap?.stage} phase=${hSnap?.view?.phase} lastErr=${lastErr}`);
        return false;
      }
      await new Promise(r => setTimeout(r, acted ? 60 : 250));
    }
    return false;
  };

  try {
    // 1. Normal Room
    {
      const humanCount = cfg.bots ? Math.min(2, cfg.min) : cfg.min;
      const socks = await Promise.all(Array.from({ length: humanCount }, () => connectSocket()));
      const created = await callAck(socks[0], `${g}:create`, {});
      const code = created.code as string;
      const seats: { sock: Socket; token: string; playerId: string; seat: number; isHost: boolean }[] = [];
      for (let i = 0; i < humanCount; i++) {
        await callAck(socks[i], `${g}:join`, { code });
        const cl = await callAck(socks[i], `${g}:claim`, { code, name: i === 0 ? "房主" : `玩家${i}` });
        seats.push({ sock: socks[i], token: cl.token, playerId: cl.playerId ?? "", seat: i, isHost: i === 0 });
      }
      if (cfg.bots) {
        for (let b = humanCount; b < cfg.min; b++) {
          await sendLobby(seats[0], code, cfg.addBotAction ?? { type: "ADD_BOT" });
        }
      }
      if (cfg.setupLobby) {
        await cfg.setupLobby(code, seats, (s, act) => sendLobby(s, code, act));
      }
      await sendLobby(seats[0], code, { type: "START" });

      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `${g}-seat-${code}`, v: seats[0].token });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `${g}-seat-${code}`, v: seats[1].token });
      const a = await cA.newPage(), b = await cB.newPage();
      a.on("pageerror", e => errors.push("N-H:" + e.message));
      b.on("pageerror", e => errors.push("N-G:" + e.message));
      const tap = tapSocketState(b, `${g}:update`);
      await a.goto(`${BASE}/?game=${g}&room=${code}`);
      await b.goto(`${BASE}/?game=${g}&room=${code}`);
      await a.waitForTimeout(600);
      if (cfg.onPartyGameMounted) await cfg.onPartyGameMounted(a, b);

      normalSettled = await driveToFinish(code, seats, async () => {
        refreshOfflineOk = await verifyMidGameRefreshAndOffline(b, cB, tap);
      }, [a, b]);
      await a.waitForTimeout(400);
      layoutIssues.push(...(await checkOverflow(a, `${g}-normal-host-settle`)), ...(await checkOverflow(b, `${g}-normal-guest-settle`)));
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
      const partyCode = new URL(a.url()).searchParams.get("party")!;
      await b.goto(a.url());
      await b.locator(".party-lobby").waitFor({ timeout: 10000 });

      const extraPartySocks: Socket[] = [];
      const extraEntries: { game: string; code: string; token: string; playerId: string }[] = [];
      if (!cfg.bots && cfg.min > 2) {
        for (let i = 2; i < cfg.min; i++) {
          const es = await connectSocket();
          extraPartySocks.push(es);
          es.on("party:enter", (en: any) => extraEntries.push(en));
          await callAck(es, "party:join", { code: partyCode, name: `派对${i}` });
        }
      }

      const card = a.locator(`[data-game="${g}"]`);
      await card.scrollIntoViewIfNeeded();
      await card.click();
      await a.locator(".party-detail").waitFor({ timeout: 5000 });
      const botBox = a.getByLabel("用人机补位");
      if (cfg.bots && (await botBox.isVisible().catch(() => false)) && !(await botBox.isChecked().catch(() => false))) {
        await botBox.check();
      }
      await a.locator(".party-start-button").click();
      await a.locator(".party-game").waitFor({ timeout: 15000 });
      await b.locator(".party-game").waitFor({ timeout: 15000 });
      for (const p of [a, b]) {
        const okBtn = p.getByRole("button", { name: "我看懂了" });
        if (await okBtn.isVisible().catch(() => false)) await okBtn.click().catch(() => {});
      }
      if (cfg.onPartyGameMounted) await cfg.onPartyGameMounted(a, b);
      await a.waitForTimeout(500);

      for (let w = 0; w < 20 && (!capA.get() || !capB.get()); w++) await a.waitForTimeout(150);
      const eA = capA.get(), eB = capB.get();
      if (!eA || !eB) console.log(`[${g}] missing party entry: eA=${!!eA} eB=${!!eB}`);
      if (eA && eB) {
        const allEntries = [eA, eB, ...extraEntries];
        const driveSocks = await Promise.all(allEntries.map(() => connectSocket()));
        const seats = allEntries.map((en, i) => ({
          sock: driveSocks[i],
          token: en.token,
          playerId: en.playerId ?? "",
          seat: i,
          isHost: i === 0,
        }));
        const gameCode = eA.code;
        if (cfg.setupPartyLobby) {
          await cfg.setupPartyLobby(gameCode, seats, (s, act) => sendLobby(s, gameCode, act));
        }
        const finished = await driveToFinish(gameCode, seats, undefined, [a, b]);
        driveSocks.forEach(s => s.disconnect());
        if (finished) {
          await a.locator(".party-result").waitFor({ timeout: 10000 }).catch(() => {});
          partySettled = await a.locator(".party-result").isVisible().catch(() => false);
        }
      }

      if (partySettled) {
        await a.waitForTimeout(300);
        layoutIssues.push(...(await saveSettleShots(a, b, g)));
        layoutIssues.push(...(await checkOverflow(a, `${g}-party-host-settle`)), ...(await checkOverflow(b, `${g}-party-guest-settle`)));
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

    // 3. Max players Round 1 layout check
    {
      const humanCount = cfg.bots ? 2 : Math.min(cfg.max, 8);
      const socks = await Promise.all(Array.from({ length: humanCount }, () => connectSocket()));
      const created = await callAck(socks[0], `${g}:create`, {});
      const code = created.code as string;
      const seats: { sock: Socket; token: string; playerId: string; isHost: boolean }[] = [];
      for (let i = 0; i < humanCount; i++) {
        await callAck(socks[i], `${g}:join`, { code });
        const cl = await callAck(socks[i], `${g}:claim`, { code, name: i === 0 ? "最大房主名" : `最大玩家${i}` });
        seats.push({ sock: socks[i], token: cl.token, playerId: cl.playerId ?? "", isHost: i === 0 });
      }
      if (cfg.setupLobby) {
        await cfg.setupLobby(code, seats, (s, act) => sendLobby(s, code, act));
      }
      if (cfg.bots) {
        for (let b = humanCount; b < cfg.max; b++) {
          await sendLobby(seats[0], code, cfg.addBotAction ?? { type: "ADD_BOT" });
        }
      }
      const startRes = await sendLobby(seats[0], code, { type: "START" });
      const afterStart = startRes?.snapshot ?? (await callAck(seats[0].sock, `${g}:join`, { code, token: seats[0].token }))?.snapshot;
      const startedOk = (startRes?.ok !== false) && Boolean(afterStart?.view && afterStart.stage !== "lobby" && afterStart.view.phase !== "lobby");
      if (!startedOk) console.log(`[${g}] maxPlayers START failed: ok=${startRes?.ok} err=${startRes?.error} stage=${afterStart?.stage} phase=${afterStart?.view?.phase}`);

      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `${g}-seat-${code}`, v: seats[0].token });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `${g}-seat-${code}`, v: seats[1].token });
      const a = await cA.newPage(), b = await cB.newPage();
      await a.goto(`${BASE}/?game=${g}&room=${code}`);
      await b.goto(`${BASE}/?game=${g}&room=${code}`);
      await a.waitForTimeout(800);
      if (cfg.onPartyGameMounted) await cfg.onPartyGameMounted(a, b);
      const iss = [...(await checkOverflow(a, `${g}-max${cfg.max}-host`)), ...(await checkOverflow(b, `${g}-max${cfg.max}-guest`))];
      layoutIssues.push(...iss);
      maxPlayersR1Ok = startedOk && iss.length === 0;
      await cA.close(); await cB.close();
      socks.forEach(s => s.disconnect());
    }

    const timeoutOk = cfg.timeoutCheck ? await cfg.timeoutCheck() : true;
    const ruleChecks = cfg.ruleChecks();
    const res: Round3Result = {
      game: g,
      title: cfg.title,
      normalSettled,
      partySettled,
      maxPlayersR1Ok,
      refreshOfflineOk,
      timeoutOk,
      rematchAndBackOk,
      privacyOk,
      privacyDetail,
      ruleChecks,
      settingsNote: cfg.settingsNote,
      layoutIssues,
      errors,
    };
    saveRound3Result(res);
    console.log(`R3 ${g}:`, JSON.stringify(res));
    return res;
  } finally {
    await browser.close();
  }
}
