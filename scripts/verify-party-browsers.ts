import { chromium } from "playwright";
import { strict as assert } from "node:assert";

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
  await a.locator(".party-games button").filter({ hasText: "秒懂" }).click();
  await a.getByLabel("用人机补位").check();
  await a.getByRole("button", { name: "带大家进入游戏" }).click();
  for (const page of [a, b]) await page.getByRole("button", { name: "我看懂了" }).click({ timeout: 20_000 });
  await a.getByTestId("dd-start").click({ timeout: 20_000 });
  for (const page of [a, b]) {
    await page.locator(".party-game").waitFor({ timeout: 20_000 });
    await page.locator(".dd-main").waitFor({ timeout: 20_000 });
    assert.equal(await page.evaluate(() => localStorage.getItem("dd:" + new URL(location.href).searchParams.get("room"))), null);
    assert.equal(await page.evaluate(() => [...(window as any).__partyVoicePeers.values()][0].pc === (window as any).__partyPcBefore), true);
  }
  await a.locator(".party-back-mini").click();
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
  console.log(`PASS: 2 browsers joined ${code}, voice stayed connected through 秒懂 → 派对房 → 双胞胎, host dissolved party`);
} finally { await browser.close(); }
