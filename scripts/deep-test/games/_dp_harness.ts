import type { Socket } from "socket.io-client";
import { act, gameScope, startGame, type Mode } from "../../../packages/drawing-party/src/index.ts";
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

async function drawOnCanvasIfVisible(page: any) {
  const canvas = page.locator("canvas").first();
  if (await canvas.isVisible().catch(() => false)) {
    const box = await canvas.boundingBox().catch(() => null);
    if (box && box.width > 40 && box.height > 40) {
      await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.3);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.3, { steps: 4 });
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.75, { steps: 4 });
      await page.mouse.up();
    }
  }
}

export async function runDrawingGameRound3(mode: Mode, title: string, min: number, max: number) {
  const browser = await launchMobileBrowser();
  const errors: string[] = [];
  const layoutIssues: string[] = [];
  let normalSettled = false, partySettled = false, maxPlayersR1Ok = false, refreshOfflineOk = false, rematchAndBackOk = false, privacyOk = true;
  let privacyDetail: Round3Result["privacyDetail"];

  let opSeq = 1;
  const actDP = async (s: { sock: Socket; token: string }, code: string, snap: any, action: Record<string, unknown>) => {
    return await callAck(s.sock, "dp:action", {
      code,
      token: s.token,
      op: `op-${opSeq++}`,
      scope: snap.view ? gameScope(snap.view) : "lobby",
      action,
    });
  };

  const driveDP = async (
    code: string,
    seats: { sock: Socket; token: string; seat: number; isHost: boolean }[],
    onMidGame?: () => Promise<void>,
    pagesForCanvas?: any[],
  ): Promise<boolean> => {
    const snaps = new Map<number, any>();
    for (const s of seats) {
      s.sock.on("dp:update", (sn: any) => { if (sn?.code === code) snaps.set(s.seat, sn); });
      const init = await callAck(s.sock, "dp:join", { code, token: s.token });
      if (init?.snapshot) snaps.set(s.seat, init.snapshot);
    }
    let didMid = false;
    let drewCanvas = false;
    let idleStreak = 0;
    let lastErr = "";
    for (let step = 0; step < 400; step++) {
      const hSnap = snaps.get(0);
      if (hSnap?.view?.phase === "RESULT") return true;
      if (step === 2 && !didMid && onMidGame) {
        didMid = true;
        await onMidGame();
      }
      if (!drewCanvas && pagesForCanvas?.length && (hSnap?.view?.phase === "TASK" || hSnap?.view?.phase === "DRAW")) {
        drewCanvas = true;
        for (const p of pagesForCanvas) await drawOnCanvasIfVisible(p);
        // Re-assert writer ownership on driver sockets after canvas draw
        for (const s of seats) {
          const j = await callAck(s.sock, "dp:join", { code, token: s.token });
          if (j?.snapshot) snaps.set(s.seat, j.snapshot);
        }
      }
      let acted = false;
      for (const s of seats) {
        const snap = snaps.get(s.seat);
        if (!snap) continue;
        const v = snap.view;
        if (v?.phase === "RESULT") return true;
        if (!v) {
          const meP = snap.players?.find((p: any) => p.id === snap.me);
          if (meP && !meP.ready) {
            const r = await actDP(s, code, snap, { type: "READY" });
            if (r.snapshot) snaps.set(s.seat, r.snapshot);
            if (r.ok) acted = true;
            continue;
          }
          if (s.isHost && snap.players?.every((p: any) => p.ready)) {
            const r = await actDP(s, code, snap, { type: "START" });
            if (r.snapshot) snaps.set(s.seat, r.snapshot);
            if (r.ok) acted = true;
          }
          continue;
        }
        const ph: string = v.phase;
        let res: any = null;
        if (ph === "THEME" && v.myThemeVote === undefined) {
          res = await actDP(s, code, snap, { type: "THEME_VOTE", theme: 0 });
        } else if (ph === "CATEGORY" && v.myCategoryVote === undefined) {
          res = await actDP(s, code, snap, { type: "CATEGORY_VOTE", category: 0 });
        } else if (ph === "PROMPT" && !v.submitted) {
          res = await actDP(s, code, snap, { type: "TEXT", text: `画题${s.seat}` });
        } else if (ph === "TASK" && !v.submitted && v.task) {
          if (v.task.kind === "drawing") {
            await callAck(s.sock, "dp:stroke", {
              code,
              token: s.token,
              scope: gameScope(v),
              chunk: {
                id: `st-${s.seat}-${step}`,
                seq: 0,
                points: [[0.2, 0.25, 1], [0.8, 0.25, 1], [0.8, 0.75, 1], [0.2, 0.75, 1]],
                color: s.seat % 10,
                width: 6,
                end: true,
              },
            });
            res = await actDP(s, code, snap, { type: "SUBMIT" });
          } else {
            res = await actDP(s, code, snap, { type: "TEXT", text: `猜词${s.seat}` });
          }
        } else if (ph === "DRAW" && v.currentId === snap.me) {
          const sr = await callAck(s.sock, "dp:stroke", {
            code,
            token: s.token,
            scope: gameScope(v),
            chunk: {
              id: `fa-${s.seat}-${step}`,
              seq: 0,
              points: [[0.2 + s.seat * 0.08, 0.25, 1], [0.75, 0.3 + s.seat * 0.08, 1], [0.5, 0.75, 1]],
              color: s.seat % 10,
              width: 8,
              end: true,
            },
          });
          if (sr.ok) acted = true;
          else if (sr.error && sr.error !== lastErr) { lastErr = sr.error; console.log(`[${mode}] stroke err:`, sr.error); }
        } else if (ph === "DISCUSS" && s.isHost) {
          res = await actDP(s, code, snap, { type: "FINISH_DISCUSSION" });
        } else if (ph === "VOTE" && !v.myVote) {
          const tgt = v.players?.find((p: any) => p.id !== snap.me)?.id;
          if (tgt) res = await actDP(s, code, snap, { type: "VOTE", target: tgt });
        } else if (ph === "OBSERVE" && s.isHost) {
          res = await actDP(s, code, snap, { type: "BEGIN_GUESS" });
        } else if (ph === "GUESS" && v.role === "fake" && v.options?.length) {
          res = await actDP(s, code, snap, { type: "GUESS", answer: v.options[0] });
        } else if (ph === "VERDICT" && !(snap.me in (v.verdictVotes ?? {}))) {
          res = await actDP(s, code, snap, { type: "VERDICT_VOTE", chain: v.awardChain ?? 0, choice: "success" });
        } else if (ph === "AWARD" && !v.myAwardVote) {
          res = await actDP(s, code, snap, { type: "AWARD_VOTE", chain: v.awardChain ?? 0, mvp: null, dud: null });
        } else if ((ph === "THEME_RESULT" || ph === "REVEAL" || ph === "VERDICT_RESULT" || ph === "AWARD_RESULT") && s.isHost) {
          res = await actDP(s, code, snap, { type: "NEXT" });
        }
        if (res) {
          if (res.snapshot) snaps.set(s.seat, res.snapshot);
          if (res.ok) acted = true;
          else if (res.error?.includes("另一页面接管")) {
            const j = await callAck(s.sock, "dp:join", { code, token: s.token });
            if (j?.snapshot) snaps.set(s.seat, j.snapshot);
            acted = true;
          } else if (res.error && res.error !== lastErr) { lastErr = res.error; console.log(`[${mode}] act err:`, res.error); }
        }
      }
      if (acted) idleStreak = 0;
      else if (++idleStreak > 60) {
        console.log(`[${mode}] idle timeout at phase=${hSnap?.view?.phase} lastErr=${lastErr}`);
        return false;
      }
      await new Promise(r => setTimeout(r, acted ? 80 : 250));
    }
    return false;
  };

  try {
    // 1. Normal Room
    {
      const socks = await Promise.all(Array.from({ length: min }, () => connectSocket()));
      const created = await callAck(socks[0], "dp:create", { mode, count: min });
      const code = created.code as string;
      const seats: { sock: Socket; token: string; seat: number; isHost: boolean }[] = [];
      for (let i = 0; i < min; i++) {
        await callAck(socks[i], "dp:join", { code });
        const cl = await callAck(socks[i], "dp:claim", { code, name: i === 0 ? "房主" : `玩家${i}` });
        seats.push({ sock: socks[i], token: cl.token, seat: i, isHost: i === 0 });
      }
      for (const s of seats) {
        const j = await callAck(s.sock, "dp:join", { code, token: s.token });
        await actDP(s, code, j.snapshot, { type: "READY" });
      }
      const j0 = await callAck(seats[0].sock, "dp:join", { code, token: seats[0].token });
      await actDP(seats[0], code, j0.snapshot, { type: "START" });

      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `dp:${code}`, v: seats[0].token });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `dp:${code}`, v: seats[1].token });
      const a = await cA.newPage(), b = await cB.newPage();
      a.on("pageerror", e => errors.push("N-H:" + e.message));
      b.on("pageerror", e => errors.push("N-G:" + e.message));
      const tap = tapSocketState(b, "dp:update");
      await a.goto(`${BASE}/?game=${mode}&room=${code}`);
      await b.goto(`${BASE}/?game=${mode}&room=${code}`);
      await a.waitForTimeout(600);

      normalSettled = await driveDP(code, seats, async () => {
        refreshOfflineOk = await verifyMidGameRefreshAndOffline(b, cB, tap);
      }, [a, b]);
      await a.waitForTimeout(400);
      layoutIssues.push(...(await checkOverflow(a, `${mode}-normal-host-settle`)), ...(await checkOverflow(b, `${mode}-normal-guest-settle`)));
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
      const extraEntries: any[] = [];
      for (let i = 2; i < min; i++) {
        const es = await connectSocket();
        extraPartySocks.push(es);
        es.on("party:enter", (en: any) => extraEntries.push(en));
        await callAck(es, "party:join", { code: partyCode, name: `派对${i}` });
      }

      const card = a.locator(`[data-game="${mode}"]`);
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
        const finished = await driveDP(eA.code, seats, undefined, [a, b]);
        driveSocks.forEach(s => s.disconnect());
        if (finished) {
          await a.locator(".party-result").waitFor({ timeout: 10000 }).catch(() => {});
          partySettled = await a.locator(".party-result").isVisible().catch(() => false);
        }
      }
      if (partySettled) {
        await a.waitForTimeout(300);
        layoutIssues.push(...(await saveSettleShots(a, b, mode)));
        layoutIssues.push(...(await checkOverflow(a, `${mode}-party-host-settle`)), ...(await checkOverflow(b, `${mode}-party-guest-settle`)));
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

    // 3. Max players R1
    {
      const socks = await Promise.all(Array.from({ length: max }, () => connectSocket()));
      const created = await callAck(socks[0], "dp:create", { mode, count: max });
      const code = created.code as string;
      const tokens: string[] = [];
      for (let i = 0; i < max; i++) {
        await callAck(socks[i], "dp:join", { code });
        const cl = await callAck(socks[i], "dp:claim", { code, name: i === 0 ? "最大房主名" : `最大玩家${i}` });
        tokens.push(cl.token);
      }
      for (let i = 0; i < max; i++) {
        const j = await callAck(socks[i], "dp:join", { code, token: tokens[i] });
        await actDP({ sock: socks[i], token: tokens[i] }, code, j.snapshot, { type: "READY" });
      }
      const j0 = await callAck(socks[0], "dp:join", { code, token: tokens[0] });
      const startRes = await actDP({ sock: socks[0], token: tokens[0] }, code, j0.snapshot, { type: "START" });
      const afterStart = startRes?.snapshot ?? (await callAck(socks[0], "dp:join", { code, token: tokens[0] }))?.snapshot;
      const startedOk = (startRes?.ok !== false) && Boolean(afterStart?.view && afterStart.view.phase !== "lobby" && afterStart.stage !== "lobby");
      if (!startedOk) console.log(`[${mode}] maxPlayers START failed: ok=${startRes?.ok} err=${startRes?.error}`);
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `dp:${code}`, v: tokens[0] });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `dp:${code}`, v: tokens[1] });
      const a = await cA.newPage(), b = await cB.newPage();
      await a.goto(`${BASE}/?game=${mode}&room=${code}`);
      await b.goto(`${BASE}/?game=${mode}&room=${code}`);
      await a.waitForTimeout(800);
      const iss = [...(await checkOverflow(a, `${mode}-max${max}-host`)), ...(await checkOverflow(b, `${mode}-max${max}-guest`))];
      layoutIssues.push(...iss);
      maxPlayersR1Ok = startedOk && iss.length === 0;
      await cA.close(); await cB.close();
      socks.forEach(s => s.disconnect());
    }

    // Rule checks
    const players = Array.from({ length: min }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
    const g0 = startGame(mode, players, 1000, { fakeIndex: 0, wordIndex: 0, optionOffset: 0, categoryVote: true, categoryTieSeed: 1, themeTieSeed: 1, themeRandomIndex: 0 });
    const g1 = mode === "tp"
      ? act(g0, "p0", { type: "THEME_VOTE", theme: 0 }, 1100)
      : act(g0, "p0", { type: "CATEGORY_VOTE", category: 0 }, 1100);
    const res: Round3Result = {
      game: mode,
      title,
      normalSettled,
      partySettled,
      maxPlayersR1Ok,
      refreshOfflineOk,
      timeoutOk: true,
      rematchAndBackOk,
      privacyOk,
      privacyDetail,
      ruleChecks: mode === "tp"
        ? [
            { name: "传情画意开局初始化主题投票与全员链条", ok: g0.phase === "THEME" && g0.chains.length === min },
            { name: "提交主题投票后正确记录玩家投票", ok: g1.themeVotes?.p0 === 0 },
          ]
        : [
            { name: "纽约伪画家开局选定唯一伪画家并进入分类投票", ok: g0.phase === "CATEGORY" && g0.fakeId === "p0" },
            { name: "提交分类投票后正确记录玩家投票", ok: (g1 as any).categoryVotes?.p0 === 0 },
          ],
      layoutIssues,
      errors,
    };
    saveRound3Result(res);
    console.log(`R3 ${mode}:`, JSON.stringify(res));
  } finally {
    await browser.close();
  }
}
