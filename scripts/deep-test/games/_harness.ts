import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { io as clientIo, type Socket } from "socket.io-client";

export const BASE = process.env.BASE ?? "http://127.0.0.1:3345";

export interface Round3Result {
  game: string;
  title: string;
  normalSettled: boolean;
  partySettled: boolean;
  maxPlayersR1Ok: boolean;
  refreshOfflineOk: boolean;
  timeoutOk: boolean;
  rematchAndBackOk: boolean;
  privacyOk: boolean;
  privacyDetail?: {
    captured: boolean;
    framesCaptured: number;
    leaked: boolean;
    leakedHits: { event: string; field: string }[];
    checkedRules: string[];
  };
  ruleChecks: { name: string; ok: boolean; detail?: string }[];
  settingsNote?: string;
  layoutIssues: string[];
  errors: string[];
}

export async function launchMobileBrowser(): Promise<Browser> {
  return chromium.launch({
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
}

export async function newMobileContext(browser: Browser): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    permissions: ["microphone"],
  });
  ctx.setDefaultTimeout(5000);
  await ctx.addInitScript("window.__name = (f) => f");
  return ctx;
}

const TERMINAL_PHASES = new Set(["FINISHED", "over", "result", "RESULT", "ended", "OVER", "won", "lost", "GAME_OVER", "FINAL"]);
const CHECKED_PRIVACY_RULES = ["multi-hands", "other-seat-hand-array", "secret-roles", "investigator-answer", "hidden-deck"];

function inspectViewPrivacy(obj: any, eventName: string, hits: { event: string; field: string }[]) {
  if (!obj || typeof obj !== "object") return;
  const view = obj.view ?? obj.state ?? obj.data?.view ?? obj.data?.state ?? obj;
  if (!view || typeof view !== "object") return;
  const phase = typeof view.phase === "string" ? view.phase : typeof obj.phase === "string" ? obj.phase : "";
  if (phase && TERMINAL_PHASES.has(phase)) return;

  // 1. Multi-seat raw hands array
  if (Array.isArray(view.hands)) {
    const nonEmptyArrays = view.hands.filter((h: any) => Array.isArray(h) && h.length > 0);
    if (nonEmptyArrays.length > 1) {
      hits.push({ event: eventName, field: "hands(multi-array)" });
    }
  }
  // 2. Other players' hand/rack arrays exposed instead of numeric counts
  // Note: Magical Athlete (ma) racers in players[].hand are public open information by official rules.
  if (Array.isArray(view.players) && !eventName.startsWith("ma:")) {
    const playersWithHandArray = view.players.filter(
      (p: any) => p && ((Array.isArray(p.hand) && p.hand.length > 0) || (Array.isArray(p.rack) && p.rack.length > 0)),
    );
    if (playersWithHandArray.length > 1) {
      hits.push({ event: eventName, field: "players[].hand(multi-array)" });
    }
  }
  // 3. Secret roles array exposed during non-terminal phase
  if (Array.isArray(view.roles) && (typeof view.myRole === "string" || typeof view.role === "string")) {
    const revealedRoles = view.roles.filter((r: any) => typeof r === "string" && r.length > 0);
    if (revealedRoles.length > 1) {
      hits.push({ event: eventName, field: "roles(all-exposed)" });
    }
  }
  // 4. Crime-scene answer leaked to investigator / witness
  if (view.answer && (view.myRole === "investigator" || view.myRole === "witness")) {
    hits.push({ event: eventName, field: `answer(leaked-to-${view.myRole})` });
  }
  // 5. Raw hidden draw deck array exposed to client (except games where public deck metadata is expected)
  if (Array.isArray(view.deck) && view.deck.length > 0 && typeof view.deck[0] === "object") {
    hits.push({ event: eventName, field: "deck(raw-cards)" });
  }
}

export function tapSocketState(page: Page, updateEventPrefix: string) {
  let latest: any = null;
  const leakedHits: { event: string; field: string }[] = [];
  let frameCount = 0;
  const inspect = (raw: string) => {
    // Handle both single WS frames and Engine.IO polling payloads separated by \x1e
    for (const part of raw.split("\x1e")) {
      const m = part.match(/^4(2|3)\d*(\[[\s\S]*\])$/);
      if (!m) continue;
      const kind = m[1];
      const body = m[2];
      let eventName = kind === "3" ? "ack" : "unknown";
      let payload: any = null;
      try {
        const parsed = JSON.parse(body);
        if (kind === "2" && Array.isArray(parsed) && typeof parsed[0] === "string") {
          eventName = parsed[0];
          payload = parsed[1];
          frameCount++;
          if (eventName === updateEventPrefix) latest = payload;
        } else if (kind === "3" && Array.isArray(parsed) && parsed[0] && typeof parsed[0] === "object") {
          const ack = parsed[0];
          if (ack.snapshot || ack.view || ack.state || ack.data?.state || ack.data?.view) {
            eventName = `${updateEventPrefix}:ack`;
            payload = ack.snapshot ?? ack.data ?? ack;
            frameCount++;
          }
        }
      } catch {}
      if (payload) {
        inspectViewPrivacy(payload, eventName, leakedHits);
      } else if (/"hands"\s*:\s*\[\[[^\]]+\],\s*\[[^\]]+\]/.test(body) && !leakedHits.some(h => h.field === "hands(multi-array)")) {
        leakedHits.push({ event: eventName, field: "hands(multi-array)" });
      }
    }
  };
  void page.routeWebSocket(/socket\.io/, route => {
    const server = route.connectToServer();
    server.onMessage(msg => {
      if (typeof msg === "string") inspect(msg);
      route.send(msg);
    });
  });
  page.on("response", res => {
    if (res.url().includes("socket.io")) void res.text().then(inspect).catch(() => {});
  });
  return {
    getLatest: () => latest,
    frameCount: () => frameCount,
    privacyDetail: () => ({
      captured: frameCount > 0,
      framesCaptured: frameCount,
      leaked: leakedHits.length > 0,
      leakedHits,
      checkedRules: [...CHECKED_PRIVACY_RULES],
    }),
    privacyOk: () => frameCount > 0 && leakedHits.length === 0,
  };
}

export async function checkOverflow(page: Page, label: string): Promise<string[]> {
  return page.evaluate((lbl) => {
    const issues: string[] = [];
    if (document.documentElement.scrollWidth > window.innerWidth + 3) {
      issues.push(`${lbl}: scrollWidth=${document.documentElement.scrollWidth}>${window.innerWidth}`);
    }
    return issues;
  }, label).catch(() => []);
}

export async function dismissTutorialOverlays(page: Page): Promise<void> {
  for (let round = 0; round < 3; round++) {
    let clicked = false;
    const selectors = [
      'button[aria-label="跳过教学"]',
      '[data-testid="xb-tutorial-skip"]',
      '[data-testid*="tutorial-skip"]',
      '.cs-tutorial .cs-close',
      '.xb-tutorial .xb-tutorial-skip',
    ];
    for (const sel of selectors) {
      const loc = page.locator(sel).first();
      if (await loc.isVisible().catch(() => false)) {
        await loc.click().catch(() => {});
        clicked = true;
      }
    }
    const textBtn = page.getByRole("button", { name: /^(跳过教学|跳过引导|我看懂了|我知道了|关闭教学)$/ }).first();
    if (await textBtn.isVisible().catch(() => false)) {
      await textBtn.click().catch(() => {});
      clicked = true;
    }
    if (!clicked) break;
    await page.waitForTimeout(200);
  }
}

export async function saveSettleShots(host: Page, guest: Page, game: string): Promise<string[]> {
  const issues: string[] = [];
  await dismissTutorialOverlays(host);
  await dismissTutorialOverlays(guest);
  await host.waitForTimeout(250);
  for (const [label, page] of [["host", host], ["guest", guest]] as const) {
    const occluded = await page.evaluate(() => {
      const blockers = [...document.querySelectorAll<HTMLElement>('.cs-tutorial, .xb-tutorial, .cs-dialog-backdrop, [role="dialog"][aria-label*="教学"]')]
        .filter(el => el.offsetParent !== null && getComputedStyle(el).visibility !== "hidden" && getComputedStyle(el).display !== "none");
      if (blockers.length > 0) return `tutorial-overlay-visible(${blockers.length})`;
      const res = document.querySelector<HTMLElement>(".party-result");
      if (res) {
        const r = res.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return "party-result-zero-size";
        const hit = document.elementFromPoint(Math.min(window.innerWidth - 4, r.left + r.width / 2), Math.min(window.innerHeight - 4, r.top + Math.min(20, r.height / 2)));
        if (hit && !res.contains(hit)) return `party-result-occluded-by(${hit.className || hit.tagName})`;
      }
      return null;
    }).catch(() => null);
    if (occluded) issues.push(`${game}-${label}-settle: ${occluded}`);
  }
  const dir = `docs/deep-test/${game}`;
  mkdirSync(dir, { recursive: true });
  await host.screenshot({ path: `${dir}/host-settle.png` });
  await guest.screenshot({ path: `${dir}/guest-settle.png` });
  return issues;
}

export async function verifyMidGameRefreshAndOffline(
  guest: Page,
  guestCtx: BrowserContext,
  tap?: { frameCount: () => number },
): Promise<boolean> {
  const beforeUrl = guest.url();
  const hasRoom = beforeUrl.includes("room=") || beforeUrl.includes("party=");
  await guest.reload({ waitUntil: "domcontentloaded", timeout: 12000 });
  await guest.waitForTimeout(1000);
  const afterReloadOk = await guest.evaluate((expectRoom) => {
    const txt = (document.body.innerText || "").trim();
    const inHall = !!document.querySelector(".game-hall");
    const fatal = /房间不存在|房间已解散|入座凭证无效|此座位已在另一页面接管/.test(txt);
    const urlOk = !expectRoom || location.search.includes("room=") || location.search.includes("party=");
    return urlOk && !inHall && !fatal && txt.length > 10;
  }, hasRoom);
  if (!afterReloadOk) return false;

  const framesBeforeOffline = tap ? tap.frameCount() : 0;
  await guestCtx.setOffline(true);
  await guest.waitForTimeout(10_000);
  await guestCtx.setOffline(false);
  // Strictly wait for at least 1 NEW state/ack frame after reconnecting (no >= false positive)
  let framesAdvanced = !tap;
  for (let i = 0; i < 24; i++) {
    await guest.waitForTimeout(250);
    if (tap && tap.frameCount() > framesBeforeOffline) {
      framesAdvanced = true;
      break;
    }
  }
  const afterReconnectOk = await guest.evaluate((expectRoom) => {
    const txt = (document.body.innerText || "").trim();
    const inHall = !!document.querySelector(".game-hall");
    const fatal = /房间不存在|房间已解散|入座凭证无效|此座位已在另一页面接管/.test(txt);
    const urlOk = !expectRoom || location.search.includes("room=") || location.search.includes("party=");
    const hasInteractive = document.querySelectorAll("button, canvas, input, [role='button']").length > 0;
    return urlOk && !inHall && !fatal && hasInteractive && txt.length > 10;
  }, hasRoom);
  return afterReconnectOk && framesAdvanced;
}

export async function connectSocket(): Promise<Socket> {
  const s = clientIo(BASE, { transports: ["websocket"] });
  await new Promise<void>((res, rej) => {
    const t = setTimeout(() => rej(Error("socket connect timeout")), 5000);
    s.once("connect", () => { clearTimeout(t); res(); });
  });
  return s;
}

export function callAck(socket: Socket, event: string, payload: Record<string, unknown> = {}): Promise<any> {
  return socket.timeout(12000).emitWithAck(event, payload);
}

export function saveRound3Result(result: Round3Result) {
  const file = "docs/deep-test/round3-results.json";
  mkdirSync("docs/deep-test", { recursive: true });
  let list: Round3Result[] = [];
  if (existsSync(file)) {
    try { list = JSON.parse(readFileSync(file, "utf8")); } catch {}
  }
  const idx = list.findIndex(r => r.game === result.game);
  if (idx >= 0) list[idx] = result;
  else list.push(result);
  writeFileSync(file, JSON.stringify(list, null, 2));
}

export interface TokenGameConfig {
  game: string;
  title: string;
  min: number;
  max: number;
  bots: boolean;
  needsVersion?: boolean;
  needsRound?: boolean;
  lobbyReadyType?: string;
  addBotAction?: Record<string, unknown>;
  lobbySettings?: (minOrMax: number) => Record<string, unknown>;
  settingsNote?: string;
  nextAction: (snap: any, seat: number, isHost: boolean) => Record<string, unknown> | null;
  ruleChecks: () => { name: string; ok: boolean; detail?: string }[];
  timeoutCheck?: () => Promise<boolean> | boolean;
}

export async function capturePartyEnter(page: Page) {
  let entry: { game: string; code: string; token: string; playerId: string } | null = null;
  const parse = (text: string) => {
    const idx = text.indexOf('["party:enter",');
    if (idx >= 0) {
      let depth = 0, end = -1;
      for (let i = idx; i < text.length; i++) {
        if (text[i] === "[") depth++;
        else if (text[i] === "]") { if (--depth === 0) { end = i + 1; break; } }
      }
      if (end > idx) {
        try { entry = JSON.parse(text.slice(idx, end))[1]; } catch {}
      }
      return;
    }
    // Fallback: capture outbound <game>:join with { code, token } when game component mounts in PartyShell
    const m = text.match(/42\d*\["([a-z]+):join",(\{[^}]+\})\]/);
    if (m && !entry) {
      try {
        const p = JSON.parse(m[2]);
        if (p.code && p.token) entry = { game: m[1], code: p.code, token: p.token, playerId: "" };
      } catch {}
    }
  };
  await page.routeWebSocket(/socket\.io/, route => {
    const server = route.connectToServer();
    route.onMessage(msg => {
      if (typeof msg === "string") parse(msg);
      server.send(msg);
    });
    server.onMessage(msg => {
      if (typeof msg === "string") parse(msg);
      route.send(msg);
    });
  });
  page.on("response", res => {
    if (res.url().includes("socket.io")) void res.text().then(parse).catch(() => {});
  });
  page.on("request", req => {
    if (req.url().includes("socket.io")) {
      const b = req.postData();
      if (b) parse(b);
    }
  });
  return {
    get: () => entry,
    reset: () => { entry = null; },
  };
}

export async function runTokenGameRound3(cfg: TokenGameConfig): Promise<Round3Result> {
  const browser = await launchMobileBrowser();
  const errors: string[] = [];
  const layoutIssues: string[] = [];
  let normalSettled = false, partySettled = false, maxPlayersR1Ok = false, refreshOfflineOk = false, rematchAndBackOk = false, privacyOk = true;
  let privacyDetail: Round3Result["privacyDetail"];
  const g = cfg.game;
  const needsVer = cfg.needsVersion ?? true;

  const sendAct = async (sock: Socket, code: string, token: string, snap: any, action: Record<string, unknown>) => {
    const payload: Record<string, unknown> = { code, token, seq: snap.nextSeq ?? 1, action };
    if (needsVer) payload.version = snap.version;
    if (cfg.needsRound && snap.view?.round !== undefined) payload.round = snap.view.round;
    return await callAck(sock, `${g}:action`, payload);
  };

  const driveSocketsToFinish = async (
    code: string,
    seats: { sock: Socket; token: string; seat: number; isHost: boolean }[],
    onMidGame?: () => Promise<void>,
    maxSteps = 900,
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
    for (let step = 0; step < maxSteps; step++) {
      const hSnap = snaps.get(seats[0].seat);
      if (hSnap?.view?.phase === "FINISHED" || hSnap?.view?.phase === "GAME_OVER") return true;
      if (step === 2 && !didMid && onMidGame) {
        didMid = true;
        await onMidGame();
      }
      let acted = false;
      for (const s of seats) {
        const snap = snaps.get(s.seat);
        if (!snap) continue;
        if (snap.view?.phase === "FINISHED" || snap.view?.phase === "GAME_OVER") return true;
        if (!snap.view) {
          const seatIdx0 = typeof snap.mySeat === "number" ? snap.mySeat : snap.players.findIndex((p: any) => p.id === snap.mySeat);
          if (seatIdx0 >= 0 && snap.players[seatIdx0] && !snap.players[seatIdx0].ready) {
            const rr = await sendAct(s.sock, code, s.token, snap, { type: cfg.lobbyReadyType ?? "READY" });
            if (rr.snapshot) snaps.set(s.seat, rr.snapshot);
            if (rr.ok) acted = true;
            continue;
          }
          if (s.isHost && snap.players.every((p: any) => p.ready)) {
            const r = await sendAct(s.sock, code, s.token, snap, { type: "START" });
            if (r.snapshot) snaps.set(s.seat, r.snapshot);
            if (r.ok) acted = true;
            else if (r.error && r.error !== lastErr) { lastErr = r.error; console.log(`[${g}] START err:`, r.error); }
          }
          continue;
        }
        const seatIdx = typeof snap.mySeat === "number"
          ? snap.mySeat
          : snap.players.findIndex((p: any) => p.id === snap.mySeat);
        const act = cfg.nextAction(snap, seatIdx >= 0 ? seatIdx : s.seat, s.isHost);
        if (act) {
          const r = await sendAct(s.sock, code, s.token, snap, act);
          if (r.snapshot) snaps.set(s.seat, r.snapshot);
          if (r.ok) acted = true;
          else if (r.error && r.error !== lastErr) {
            lastErr = r.error;
            console.log(`[${g}] act err (${JSON.stringify(act)}):`, r.error);
          }
        }
      }
      if (acted) idleStreak = 0;
      else if (++idleStreak > 50) {
        console.log(`[${g}] idle timeout at phase=${hSnap?.view?.phase} turn=${hSnap?.view?.turn} lastErr=${lastErr}`);
        return false;
      }
      await new Promise(r => setTimeout(r, acted ? 60 : 250));
    }
    return false;
  };

  try {
    // 1. Normal Room (min players, 2 real 390x844 browsers + bots or extra sockets)
    {
      const humanCount = cfg.bots ? Math.min(2, cfg.min) : cfg.min;
      const socks = await Promise.all(Array.from({ length: humanCount }, () => connectSocket()));
      const created = await callAck(socks[0], `${g}:create`, {});
      const code = created.code as string;
      const seats: { sock: Socket; token: string; seat: number; isHost: boolean }[] = [];
      for (let i = 0; i < humanCount; i++) {
        await callAck(socks[i], `${g}:join`, { code });
        const cl = await callAck(socks[i], `${g}:claim`, { code, name: i === 0 ? "房主" : `玩家${i}` });
        seats.push({ sock: socks[i], token: cl.token, seat: i, isHost: i === 0 });
      }
      // Configure min count & add bots if needed
      let hSnap = (await callAck(seats[0].sock, `${g}:join`, { code, token: seats[0].token })).snapshot;
      const setPayload = cfg.lobbySettings ? cfg.lobbySettings(cfg.min) : { type: "SET_SETTINGS", count: cfg.min };
      await sendAct(seats[0].sock, code, seats[0].token, hSnap, setPayload);
      if (cfg.bots) {
        for (let b = humanCount; b < cfg.min; b++) {
          hSnap = (await callAck(seats[0].sock, `${g}:join`, { code, token: seats[0].token })).snapshot;
          await sendAct(seats[0].sock, code, seats[0].token, hSnap, cfg.addBotAction ?? { type: "ADD_BOT" });
        }
      }
      for (const s of seats) {
        const sn = (await callAck(s.sock, `${g}:join`, { code, token: s.token })).snapshot;
        await sendAct(s.sock, code, s.token, sn, { type: cfg.lobbyReadyType ?? "READY" });
      }
      hSnap = (await callAck(seats[0].sock, `${g}:join`, { code, token: seats[0].token })).snapshot;
      await sendAct(seats[0].sock, code, seats[0].token, hSnap, { type: "START" });

      // Attach 2 real 390x844 mobile browsers observing live
      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `${g}:${code}`, v: seats[0].token });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `${g}:${code}`, v: seats[1].token });
      const a = await cA.newPage(), b = await cB.newPage();
      a.on("pageerror", e => errors.push("N-H:" + e.message));
      b.on("pageerror", e => errors.push("N-G:" + e.message));
      const tap = tapSocketState(b, `${g}:update`);
      await a.goto(`${BASE}/?game=${g}&room=${code}`);
      await b.goto(`${BASE}/?game=${g}&room=${code}`);
      await a.waitForTimeout(600);

      normalSettled = await driveSocketsToFinish(code, seats, async () => {
        refreshOfflineOk = await verifyMidGameRefreshAndOffline(b, cB, tap);
      });
      await a.waitForTimeout(400);
      layoutIssues.push(...(await checkOverflow(a, `${g}-normal-host-settle`)), ...(await checkOverflow(b, `${g}-normal-guest-settle`)));
      privacyDetail = tap.privacyDetail();
      privacyOk = tap.privacyOk();
      await cA.close(); await cB.close();
      socks.forEach(s => s.disconnect());
    }

    // 2. Party Room (Host + Guest 390x844 browsers + bots or extra party sockets)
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
      await a.waitForTimeout(500);

      for (let w = 0; w < 20 && (!capA.get() || !capB.get()); w++) await a.waitForTimeout(150);
      const eA = capA.get(), eB = capB.get();
      if (!eA || !eB) console.log(`[${g}] missing party entry: eA=${!!eA} eB=${!!eB}`);
      if (eA && eB) {
        const allEntries = [eA, eB, ...extraEntries];
        const driveSocks = await Promise.all(allEntries.map(() => connectSocket()));
        const seats = allEntries.map((en, i) => ({ sock: driveSocks[i], token: en.token, seat: i, isHost: i === 0 }));
        const gameCode = eA.code;
        // Apply shortened lobby settings if applicable before START
        const hSnap0 = (await callAck(seats[0].sock, `${g}:join`, { code: gameCode, token: seats[0].token })).snapshot;
        if (hSnap0 && !hSnap0.view && cfg.lobbySettings) {
          await sendAct(seats[0].sock, gameCode, seats[0].token, hSnap0, cfg.lobbySettings(Math.max(cfg.min, allEntries.length)));
        }
        const finished = await driveSocketsToFinish(gameCode, seats);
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
      const humanCount = cfg.bots ? 2 : cfg.max;
      const socks = await Promise.all(Array.from({ length: humanCount }, () => connectSocket()));
      const created = await callAck(socks[0], `${g}:create`, {});
      const code = created.code as string;
      const seats: { sock: Socket; token: string }[] = [];
      // Claim host first and raise room count to cfg.max BEFORE claiming remaining seats
      await callAck(socks[0], `${g}:join`, { code });
      const cl0 = await callAck(socks[0], `${g}:claim`, { code, name: "最大房主名" });
      seats.push({ sock: socks[0], token: cl0.token });
      let hSnap = (await callAck(seats[0].sock, `${g}:join`, { code, token: seats[0].token })).snapshot;
      const maxSet = cfg.lobbySettings ? cfg.lobbySettings(cfg.max) : { type: "SET_SETTINGS", count: cfg.max };
      await sendAct(seats[0].sock, code, seats[0].token, hSnap, maxSet);
      for (let i = 1; i < humanCount; i++) {
        await callAck(socks[i], `${g}:join`, { code });
        const cl = await callAck(socks[i], `${g}:claim`, { code, name: `最大玩家${i}` });
        seats.push({ sock: socks[i], token: cl.token });
      }
      if (cfg.bots) {
        for (let b = humanCount; b < cfg.max; b++) {
          hSnap = (await callAck(seats[0].sock, `${g}:join`, { code, token: seats[0].token })).snapshot;
          await sendAct(seats[0].sock, code, seats[0].token, hSnap, cfg.addBotAction ?? { type: "ADD_BOT" });
        }
      }
      for (const s of seats) {
        const sn = (await callAck(s.sock, `${g}:join`, { code, token: s.token })).snapshot;
        await sendAct(s.sock, code, s.token, sn, { type: cfg.lobbyReadyType ?? "READY" });
      }
      hSnap = (await callAck(seats[0].sock, `${g}:join`, { code, token: seats[0].token })).snapshot;
      const startRes = await sendAct(seats[0].sock, code, seats[0].token, hSnap, { type: "START" });
      const afterStart = startRes?.snapshot ?? (await callAck(seats[0].sock, `${g}:join`, { code, token: seats[0].token }))?.snapshot;
      const startedOk = (startRes?.ok !== false) && Boolean(afterStart?.view && afterStart.view.phase !== "lobby" && afterStart.stage !== "lobby");
      if (!startedOk) console.log(`[${g}] maxPlayers START failed: ok=${startRes?.ok} err=${startRes?.error} stage=${afterStart?.stage} phase=${afterStart?.view?.phase}`);

      const cA = await newMobileContext(browser), cB = await newMobileContext(browser);
      await cA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `${g}:${code}`, v: seats[0].token });
      await cB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `${g}:${code}`, v: seats[1].token });
      const a = await cA.newPage(), b = await cB.newPage();
      await a.goto(`${BASE}/?game=${g}&room=${code}`);
      await b.goto(`${BASE}/?game=${g}&room=${code}`);
      await a.waitForTimeout(800);
      const iss = [...(await checkOverflow(a, `${g}-max${cfg.max}-host`)), ...(await checkOverflow(b, `${g}-max${cfg.max}-guest`))];
      layoutIssues.push(...iss);
      maxPlayersR1Ok = startedOk && iss.length === 0;
      await cA.close(); await cB.close();
      socks.forEach(s => s.disconnect());
    }

    const timeoutOk = cfg.timeoutCheck ? await cfg.timeoutCheck() : true;
    const res: Round3Result = {
      game: g, title: cfg.title,
      normalSettled, partySettled, maxPlayersR1Ok, refreshOfflineOk,
      timeoutOk, rematchAndBackOk, privacyOk, privacyDetail,
      ruleChecks: cfg.ruleChecks(),
      ...(cfg.settingsNote ? { settingsNote: cfg.settingsNote } : {}),
      layoutIssues, errors,
    };
    saveRound3Result(res);
    console.log(`R3 ${g}:`, JSON.stringify(res));
    return res;
  } finally {
    await browser.close();
  }
}
