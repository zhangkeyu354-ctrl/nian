import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { solve, type Obj } from "../packages/reflex-race/src/engine.ts";

const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const browser = await chromium.launch({ headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const first = await browser.newContext({ permissions: ["microphone"] });
const second = await browser.newContext({ permissions: ["microphone"] });
const a = await first.newPage(), b = await second.newPage();
const errors: string[] = [];
for (const page of [a, b]) page.on("pageerror", error => errors.push(error.message));
try {
  await a.goto(base + "/?party=new");
  await a.locator(".party-lobby").waitFor({ timeout: 15_000 });
  const code = new URL(a.url()).searchParams.get("party");
  assert.match(code ?? "", /^[A-HJ-NP-Z2-9]{4}$/);
  await b.goto(base + "/?party=" + code);
  await b.locator(".party-lobby").waitFor({ timeout: 15_000 });
  await a.waitForFunction(() => {
    const peers = (window as any).__partyVoicePeers as Map<string, any> | undefined;
    return peers?.size === 1 && [...peers.values()][0].pc.connectionState === "connected";
  }, undefined, { timeout: 20_000 });
  await b.waitForFunction(() => {
    const peers = (window as any).__partyVoicePeers as Map<string, any> | undefined;
    return peers?.size === 1 && [...peers.values()][0].pc.connectionState === "connected";
  }, undefined, { timeout: 20_000 });
  for (const page of [a, b]) {
    const candidateType = await page.evaluate(async () => {
      const pc = [...(window as any).__partyVoicePeers.values()][0].pc as RTCPeerConnection;
      const stats = await pc.getStats();
      const pair = [...stats.values()].find((s: any) => s.type === "candidate-pair" && s.state === "succeeded" && s.nominated);
      return pair ? stats.get(pair.localCandidateId)?.candidateType : null;
    });
    assert.notEqual(candidateType, "relay", "local peers should choose direct ICE instead of TURN");
  }
  for (const page of [a, b]) await page.evaluate(() => { (window as any).__partyPcBefore = [...(window as any).__partyVoicePeers.values()][0].pc; });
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
      assert.equal(await page.evaluate(() => [...(window as any).__partyVoicePeers.values()][0].pc === (window as any).__partyPcBefore), true);
    }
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
    assert.equal(await page.evaluate(() => [...(window as any).__partyVoicePeers.values()][0].pc === (window as any).__partyPcBefore), true);
  }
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
} finally { await browser.close(); }
