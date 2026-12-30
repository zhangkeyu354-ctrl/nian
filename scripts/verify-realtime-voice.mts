import { chromium, type WebSocketRoute } from "playwright";
import { strict as assert } from "node:assert";
import { mkdirSync } from "node:fs";
import { io } from "socket.io-client";
import { solve, type Obj } from "../packages/reflex-race/src/engine.ts";

const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const browser = await chromium.launch({ ...(process.env.PW_CHROME ? { executablePath:process.env.PW_CHROME } : {}), headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--allow-loopback-in-peer-connection", "--disable-features=WebRtcHideLocalIpsWithMdns"] });
const first = await browser.newContext({ permissions: ["microphone"], viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
const second = await browser.newContext({ permissions: ["microphone"], viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
await second.addInitScript(() => { Object.defineProperty(AbortSignal,"timeout",{value:undefined,configurable:true}); });
const a = await first.newPage(), b = await second.newPage();
let guestIceRequests=0;
b.on("request",r=>{if(r.url().endsWith("/api/voice/ice"))guestIceRequests++;});
const errors: string[] = [];
const fillers: { socket: ReturnType<typeof io>; token?: string }[] = [];
for (const page of [a, b]) page.on("pageerror", error => errors.push(error.message));
try {
  let guestTransport: { server: WebSocketRoute; client: WebSocketRoute } | undefined;
  await b.routeWebSocket(/\/socket\.io\/.*transport=websocket/, route => {
    const server = route.connectToServer();
    guestTransport ??= { server, client: route };
  });
  await a.goto(base + "/?party=new&choose=1");
  await a.getByRole("radio",{name:/语音房/}).check(); await a.getByRole("button",{name:"开麦加入",exact:true}).click();
  await a.locator(".party-lobby").waitFor({ timeout: 15_000 });
  const code = new URL(a.url()).searchParams.get("party");
  assert.match(code ?? "", /^[A-HJ-NP-Z2-9]{4}$/);
  await b.goto(base + "/?party=" + code);
  await b.getByRole("button",{name:"闭麦加入（只听）",exact:true}).click();
  await b.locator(".party-lobby").waitFor({ timeout: 15_000 });
  await a.waitForFunction(() => {
    const peers = (window as any).__partyVoicePeers as Map<string, any> | undefined;
    return peers?.size === 1 && [...peers.values()][0].pc.connectionState === "connected";
  }, undefined, { timeout: 20_000 });
  await b.waitForFunction(() => {
    const peers = (window as any).__partyVoicePeers as Map<string, any> | undefined;
    return peers?.size === 1 && [...peers.values()][0].pc.connectionState === "connected";
  }, undefined, { timeout: 20_000 });
  assert(guestIceRequests>0,"legacy browser must obtain ICE server list");
  console.log("legacy browser ICE requests",guestIceRequests);
  for (const page of [a, b]) {
    const candidateType = await page.evaluate(async () => {
      const pc = [...(window as any).__partyVoicePeers.values()][0].pc as RTCPeerConnection;
      const stats = await pc.getStats();
      const pair = [...stats.values()].find((s: any) => s.type === "candidate-pair" && s.state === "succeeded" && s.nominated);
      return pair ? stats.get(pair.localCandidateId)?.candidateType : null;
    });
    assert.notEqual(candidateType, "relay", "local peers should choose direct ICE instead of TURN");
  }
  const voiceTrace = await Promise.all([a, b].map(page => page.evaluateHandle(() => {
    const voice = (window as Window & { __partyVoicePeers?: Map<string, { pc: RTCPeerConnection }> }).__partyVoicePeers!;
    const peer = Array.from(voice.values())[0].pc;
    const states: string[] = [];
    peer.addEventListener("connectionstatechange", () => states.push(peer.connectionState));
    return { voice, peer, states };
  })));
  const assertVoice = async (stage: string) => {
    for (const [index, trace] of voiceTrace.entries()) {
      const state = await trace.evaluate(({ voice, peer, states }) => ({
        same: Array.from(voice.values()).some(entry => entry.pc === peer),
        current: peer.connectionState,
        states,
      }));
      assert(state.same && state.current === "connected", `${stage} browser ${index + 1}: ${JSON.stringify(state)}`);
    }
  };
  await a.locator(".party-games button").filter({ hasText: "眼疾手快" }).click();
  await a.getByRole("button", { name: "带大家进入游戏" }).click();
  const playReflexRace = async () => {
    for (const page of [a, b]) await page.getByRole("button", { name: "我看懂了" }).click({ timeout: 20_000 });
    const gameCode = (await a.getByTestId("rr-code").textContent())?.trim();
    assert(gameCode);
    await a.locator(".rr-quick button", { hasText: /^3$/ }).click();
    await a.getByTestId("rr-start").click({ timeout: 20_000 });
    for (const page of [a, b]) {
      await page.locator(".party-game").waitFor({ timeout: 20_000 });
      await page.getByTestId("rr-game").waitFor({ timeout: 20_000 });
    }
    await assertVoice("眼疾手快开局");
    let lastCard = 0;
    for (let correct = 0; correct < 3; correct++) {
      await a.waitForFunction(previous => {
        const game = document.querySelector('[data-testid="rr-game"]');
        return Number(game?.getAttribute("data-card")) > previous && !!document.querySelector('[data-testid="rr-items"]');
      }, lastCard);
      lastCard = Number(await a.getByTestId("rr-game").getAttribute("data-card"));
      const items = await a.locator(".rr-item").evaluateAll(nodes => nodes.map(node => ({ obj: Number(node.getAttribute("data-obj")), color: Number(node.getAttribute("data-color")) })));
      const answer = solve(items as { obj: Obj; color: Obj }[]);
      assert.notEqual(answer, null);
      await a.getByTestId("rr-btn-" + answer).click();
    }
    for (const page of [a, b]) await page.getByTestId("rr-over").waitFor();
    return gameCode;
  };
  const firstGame = await playReflexRace();
  const result = a.locator(".party-result");
  await result.locator("summary").waitFor();
  assert.equal(await result.getAttribute("open"), null);
  assert(await result.evaluate(node => {
    const game = document.querySelector(".party-game");
    return !!game && node.getBoundingClientRect().bottom <= game.getBoundingClientRect().top + 1;
  }), "collapsed party results must not overlap the game");
  await result.locator("summary").click();
  await a.getByRole("button", { name: "同一批人再来" }).click();
  const replay = await playReflexRace();
  assert.notEqual(replay, firstGame);
  await result.locator("summary").click();
  for (let number = 3; number <= 12; number++) {
    const socket = io(base);
    const filler: (typeof fillers)[number] = { socket };
    fillers.push(filler);
    const joined = await socket.timeout(5000).emitWithAck("party:join", { code, name: `测试成员${number}` });
    assert(joined.ok, joined.error);
    filler.token = joined.token;
  }
  const out = process.env.OUT ?? "output/party-short-results";
  mkdirSync(out, { recursive: true });
  for (const [index, page] of [a, b].entries()) {
    const panel = page.locator(".party-result");
    if (page === b) await panel.locator("summary").click();
    const last = panel.getByRole("listitem").filter({ hasText: "测试成员12" });
    await last.scrollIntoViewIfNeeded();
    assert(await last.evaluate(row => {
      const bounds = row.getBoundingClientRect();
      const content = row.closest(".party-result-content")!.getBoundingClientRect();
      const game = document.querySelector(".party-game")!.getBoundingClientRect();
      const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
      return bounds.top >= content.top && bounds.bottom <= Math.min(content.bottom, innerHeight)
        && content.bottom <= game.top + 1 && !!hit && row.contains(hit);
    }), `browser ${index + 1}: 最后一行必须完整可见，结算不能盖住游戏`);
    await page.screenshot({ path: `${out}/result-browser-${index + 1}.png` });
    await panel.locator("summary").click();
    assert.equal(await panel.getAttribute("open"), null);
    const lastRank = page.getByTestId("rr-over").locator("ol li").last();
    await lastRank.scrollIntoViewIfNeeded();
    assert(await lastRank.evaluate(row => {
      const bounds = row.getBoundingClientRect();
      const bar = document.querySelector(".party-result")!.getBoundingClientRect();
      const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
      return bounds.top >= bar.bottom && bounds.bottom <= innerHeight && !!hit && row.contains(hit);
    }), `browser ${index + 1}: 收起后仍可看到游戏最后一名`);
  }
  for (const { socket, token } of fillers) {
    const left = await socket.timeout(5000).emitWithAck("party:leave", { code, token });
    assert(left.ok, left.error);
    socket.disconnect();
  }
  await assertVoice("多人结算收起");
  console.log("PASS: 12-row party results scroll to the last row on 320×568 and 360×640");
  await result.locator("summary").click();
  await a.getByRole("button", { name: "换一款" }).click();
  for (const page of [a, b]) await page.locator(".party-lobby").waitFor({ timeout: 15_000 });
  await a.locator(".party-games button").filter({ hasText: "双胞胎" }).click();
  await a.getByLabel("用人机补位").check();
  await a.getByRole("button", { name: "带大家进入游戏" }).click();
  for (const page of [a, b]) await page.getByRole("button", { name: "我看懂了" }).click({ timeout: 20_000 });
  await a.locator(".party-game").getByRole("button", { name: "开始", exact: true }).click({ timeout: 20_000 });
  for (const page of [a, b]) {
    await page.locator(".party-game").waitFor({ timeout: 20_000 });
    await page.locator(".tw-stage").waitFor({ timeout: 20_000 });
    assert.equal(await page.evaluate(() => localStorage.getItem("tw:" + new URL(location.href).searchParams.get("room"))), null);
  }
  await assertVoice("换到双胞胎开局");
  const connectedVoice = (page: typeof a) => page.waitForFunction(() => {
    const peers = (window as Window & { __partyVoicePeers?: Map<string, { pc: RTCPeerConnection }> }).__partyVoicePeers;
    return peers?.size === 1 && Array.from(peers.values())[0].pc.connectionState === "connected";
  });
  const receiveOnly = () => voiceTrace[1].evaluate(({ voice, peer }) =>
    Array.from(voice.values())[0]?.pc === peer && peer.connectionState === "connected" &&
    peer.getSenders().every(sender => sender.track === null));
  assert(await receiveOnly(), "只听玩家换桌后不应有发送音轨");
  await b.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow")));
  assert(await receiveOnly(), "普通 pageshow 不申请麦克风，也不会重建语音连接");
  const aVoice = a.locator(".party-voice-sheet");
  const bVoice = b.locator(".party-voice-sheet");
  await b.locator(".party-voice-trigger").click();
  await bVoice.getByRole("button", { name: "挂断" }).click();
  await a.locator(".party-voice-trigger").click();
  await aVoice.getByRole("button", { name: "挂断" }).click();
  await aVoice.getByRole("button", { name: "开麦加入", exact: true }).click();
  const iceUrl = "**/api/voice/ice";
  let releaseIce!: () => void;
  const blockedIce = new Promise<void>(resolve => { releaseIce = resolve; });
  await b.route(iceUrl, async route => { await blockedIce; await route.continue(); }, { times: 1 });
  await Promise.all([
    b.waitForRequest(iceUrl, { timeout: 5000 }),
    bVoice.getByRole("button", { name: "开麦加入", exact: true }).click(),
  ]);
  await bVoice.getByRole("button", { name: "挂断" }).click();
  const iceResponse = b.waitForResponse(response => response.url().endsWith("/api/voice/ice"));
  releaseIce();
  await iceResponse;
  // Give the delayed join response time to reach the other peer, if it was sent.
  await a.waitForTimeout(600);
  assert.equal(await a.evaluate(() => (window as any).__partyVoicePeers.size), 0, "挂断后，未完成的语音加入不得让对端收到新成员");
  await bVoice.getByRole("button", { name: "开麦加入", exact: true }).click();
  await Promise.all([connectedVoice(a), connectedVoice(b)]);
  for (const page of [a, b]) await page.locator(".party-voice-backdrop").click({ position: { x: 5, y: 5 } });
  await b.locator(".party-voice-trigger").click();
  await bVoice.getByRole("button", { name: "闭麦", exact: true }).click();
  await b.locator(".party-voice-backdrop").click({ position: { x: 5, y: 5 } });
  const activeGame = b.url();
  const voiceBeforeDisconnect = await b.evaluateHandle(() => {
    const peers = (window as Window & { __partyVoicePeers?: Map<string, { pc: RTCPeerConnection }> }).__partyVoicePeers!;
    return Array.from(peers.values())[0].pc;
  });
  assert(guestTransport, "玩家应有可断开的派对 WebSocket");
  await Promise.all([guestTransport.server, guestTransport.client].map(side => side.close({ code: 1012, reason: "test signaling reconnect" })));
  await b.waitForFunction(previous => {
    const peers = (window as Window & { __partyVoicePeers?: Map<string, { pc: RTCPeerConnection }> }).__partyVoicePeers;
    const current = peers && Array.from(peers.values())[0]?.pc;
    return current && current !== previous && current.connectionState === "connected"
      && current.getSenders().every(sender => sender.track === null);
  }, voiceBeforeDisconnect, { timeout: 20000 }).catch(async error => {
    const state = await b.evaluate(() => ({
      reconnecting: !!document.querySelector(".party-reconnecting"),
      header: document.querySelector(".party-voice-trigger")?.textContent,
      micRecoveryHint: !!sessionStorage.getItem("party:mic-recovery"),
      peers: Array.from((window as any).__partyVoicePeers.values(), (value: any) => value.pc.connectionState),
    }));
    throw Error(`信令恢复失败 ${JSON.stringify(state)}`, { cause: error });
  });
  await connectedVoice(a);
  await b.locator(".tw-stage").waitFor();
  assert.equal(b.url(), activeGame, "信令恢复后仍在原来的派对对局");


  assert.deepEqual(errors, []);
  await a.locator(".party-back-mini").click();
  for (const page of [a, b]) {
    await page.locator(".party-lobby").waitFor();
    await page.getByRole("button", { name: /^成员 / }).click();
  }
  assert.equal(await b.getByRole("button", { name: "解散房间" }).count(), 0);
  a.once("dialog", dialog => dialog.accept());
  await a.getByRole("button", { name: "解散房间" }).click();
  for (const page of [a, b]) {
    await page.getByRole("status").filter({ hasText: "房间已解散" }).waitFor();
    assert.equal(await page.evaluate(code => localStorage.getItem("party:" + code), code), null);
  }
  assert.deepEqual(errors, []);
  console.log(`PASS: 2 browsers joined ${code}, completed two matches of 眼疾手快, replayed with the same players, returned to party, began 双胞胎 with the same voice peer, and host dissolved party`);
} finally {
  fillers.forEach(({ socket }) => socket.disconnect());
  await browser.close();
}
