/** 三人语音房：甲乙之间网络不通、丙和两人都通。检查只提示甲乙，且网络恢复后任一方点「重新连接」都能接上。 */
import { chromium, type Page } from "playwright";
import { strict as assert } from "node:assert";

const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const browser = await chromium.launch({ ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--allow-loopback-in-peer-connection", "--disable-features=WebRtcHideLocalIpsWithMdns"] });
// 把指定成员的网络候选全部丢掉，等同于两边网络打不通
const blockScript = `(() => {
  window.__blocked = id => (window.__blockIds ?? []).includes(id);
  const memberOf = pc => [...(window.__partyVoicePeers ?? new Map()).values()].find(p => p.pc === pc)?.memberId;
  const add = RTCPeerConnection.prototype.addIceCandidate, set = RTCPeerConnection.prototype.setRemoteDescription;
  RTCPeerConnection.prototype.addIceCandidate = function (c) { return window.__blocked(memberOf(this)) ? Promise.resolve() : add.call(this, c); };
  RTCPeerConnection.prototype.setRemoteDescription = function (d) { return set.call(this, window.__blocked(memberOf(this)) ? { type: d.type, sdp: d.sdp.replace(/a=candidate:.*\\r\\n/g, "") } : d); };
})()`;
const errors: string[] = [];
const open = async (name: string) => {
  const context = await browser.newContext({ permissions: ["microphone"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await context.addInitScript(blockScript);
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(name + ": " + error.message));
  return page;
};
const states = (page: Page) => page.evaluate(() => Object.fromEntries([...(window as any).__partyVoicePeers.values()].map((p: any) => [p.memberId, p.pc.connectionState])));
const connected = (page: Page, count: number) => page.waitForFunction(n => [...((window as any).__partyVoicePeers?.values() ?? [])].filter((p: any) => p.pc.connectionState === "connected").length === n, count, { timeout: 30_000 });
const enter = async (page: Page, code: string) => {
  await page.goto(base + "/?party=" + code);
  await page.getByRole("button", { name: "闭麦加入（只听）", exact: true }).click();
  await page.locator(".party-lobby").waitFor({ timeout: 15_000 });
};
try {
  const a = await open("甲"), b = await open("乙"), c = await open("丙");
  await a.goto(base + "/?party=new&choose=1");
  await a.getByRole("radio", { name: /语音房/ }).check();
  await a.getByRole("button", { name: "开麦加入", exact: true }).click();
  await a.locator(".party-lobby").waitFor({ timeout: 15_000 });
  const code = new URL(a.url()).searchParams.get("party")!;
  await enter(c, code);
  await connected(a, 1); await connected(c, 1);
  const hostId = Object.keys(await states(c))[0], cId = Object.keys(await states(a))[0];
  // 甲：除丙以外都不通；乙：和甲不通
  await a.evaluate(ok => { (window as any).__blocked = (id: string) => id !== ok; }, cId);
  await b.addInitScript(id => { (window as any).__blockIds = [id]; }, hostId);
  await enter(b, code);
  await connected(c, 2);
  const notice = ".party-voice-unreachable";
  for (const page of [a, b]) await page.locator(notice).waitFor({ timeout: 45_000 });
  assert.equal(await c.locator(notice).count(), 0, "丙和两人都通，不应提示");
  assert.equal((await states(a))[cId], "connected"); assert.equal((await states(b))[cId], "connected");
  if (process.env.SHOT) await b.screenshot({ path: process.env.SHOT });
  for (const page of [a, b]) await page.evaluate(() => { (window as any).__blocked = () => false; });
  // 专挑不能主动发起的一方来点，验证它也能请对方重连
  const aSocketSmaller = await a.evaluate(() => [...(window as any).__partyVoicePeers.values()].find((p: any) => p.pc.connectionState !== "connected").pc.localDescription?.type === "offer");
  await (aSocketSmaller ? b : a).getByRole("button", { name: "重新连接" }).click();
  await connected(a, 2); await connected(b, 2);
  for (const page of [a, b]) await page.locator(notice).waitFor({ state: "detached", timeout: 5000 });
  assert.deepEqual(errors, []);
  console.log("三人语音：单对不通只提示当事人，重新连接后三人互通 ✓");
} finally { await browser.close(); }
