/** Integration: actual local server + Socket.IO + mobile Chromium status page. Run after vite build. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { io, type Socket } from "socket.io-client";
import { chromium } from "playwright";
import { UN_EVENTS } from "../packages/shared/src/un-protocol.ts";
import { CB_EVENTS } from "../packages/shared/src/cb-protocol.ts";
import { tokyoDay } from "../apps/server/src/stats.ts";
const port = Number(process.env.PORT ?? 3497), base = `http://127.0.0.1:${port}`, data = mkdtempSync(join(tmpdir(), "table-device-count-"));
const root = resolve(import.meta.dirname, ".."), shots = process.argv[2];
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { cwd: root, stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DBD_DATA_DIR: join(data, "rooms"), STATUS_KEY: "local-test-only", ASSET_CDN_BASE: "off", FEEDBACK_GITHUB_TOKEN: "", FEEDBACK_GITHUB_REPO: "", SELF_PING: "0" } });
const clients: Socket[] = [];
const ask = async (s: Socket, ev: string, body: object = {}) => { const reply = await s.timeout(5000).emitWithAck(ev, body); assert.equal(reply.ok, true, JSON.stringify(reply)); return reply; };
const connect = (device: string | undefined, ua = "TableDeviceQA", namespace = "") => { const s = io(base + namespace, { transports: ["websocket"], forceNew: true, extraHeaders: { "user-agent": ua, ...(device ? { cookie: `zl_d=${device.padStart(24, "0")}.${tokyoDay()}` } : {}) } }); clients.push(s); return s; };
const health = (auth = true) => fetch(base + "/api/health" + (auth ? "?key=local-test-only" : "")).then(r => r.json());
async function until(label: string, pred: () => Promise<boolean>) {
  for (let i = 0; i < 240; i++) { if (await pred().catch(() => false)) { console.log("✓", label); return; } await wait(250); }
  throw new Error(`${label}: ${JSON.stringify(await health())}`);
}
async function makeRoom(host: Socket, guest: Socket, events: { create: string; claim: string } = UN_EVENTS) {
  const { code } = await ask(host, events.create), h = await ask(host, events.claim, { code, name: "host" }), g = await ask(guest, events.claim, { code, name: "guest" });
  return { code, host: h.token, guest: g.token };
}
const count = (n: number) => until(`活跃桌级设备次 = ${n}`, async () => (await health()).live.activeTableDevices === n);
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  await until("隔离服务器启动", async () => (await health()).ok === true);
  const publicHealth = await health(false);
  assert.equal(publicHealth.locked, true); assert.ok(typeof publicHealth.active === "number" && typeof publicHealth.online === "number"); assert.equal("live" in publicHealth, false); assert.equal("activeTableDevices" in publicHealth, false);
  console.log("✓ 公开健康接口与部署守卫字段不变，新指标只在管理页");
  const a = connect("A"), b = connect("B"), observer = connect("C");
  const t1 = await makeRoom(a, b);
  await ask(observer, UN_EVENTS.join, { code: t1.code });
  await count(0);
  await ask(a, UN_EVENTS.lobby, { code: t1.code, token: t1.host, action: { type: "START" } });
  await count(2);
  const dup = connect("A"); await ask(dup, UN_EVENTS.join, { code: t1.code, token: t1.host }); await wait(2400); await count(2);
  const partySocket = connect("A"); const party = await ask(partySocket, "party:create", { name: "party", mode: "voice" }); await ask(partySocket, "voice:join", { code: party.code, token: party.token, modeVersion: party.snapshot.modeVersion }); const invite = connect("A"); await ask(invite, "party:entry-mode", { code: party.code }); connect("A", "TableDeviceQA", "/site"); await wait(2400); await count(2);
  const a2 = connect("A"), fallback = connect(undefined, "NoCookieTest");
  const t2 = await makeRoom(a2, fallback, CB_EVENTS); await count(2);
  await ask(a2, CB_EVENTS.lobby, { code: t2.code, token: t2.host, action: { type: "START" } }); await count(4);
  const fallbackDup = connect(undefined, "NoCookieTest"); await ask(fallbackDup, CB_EVENTS.join, { code: t2.code, token: t2.guest }); await wait(2400); await count(4);
  b.close(); await count(3); const resumed = connect("B"); await ask(resumed, UN_EVENTS.join, { code: t1.code, token: t1.guest }); await count(4);
  observer.close(); await until("旧设备去重数 3，新牌桌设备次 4（同设备玩两局）", async () => { const h = await health(); return h.live.playing === 3 && h.live.activeTableDevices === 4; });
  console.log("✓ 房主/客人、观战、重复标签、派对语音/邀请/全站频道、另一局、无Cookie、断线重连均实测");
  browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined), args: ["--no-sandbox"] });
  for (const [width, height] of [[360, 640], [390, 844], [844, 390], [1366, 768]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width < 900, hasTouch: width < 900 });
    await ctx.addInitScript(() => localStorage.setItem("site-admin-key", "local-test-only"));
    const page = await ctx.newPage(); await page.goto(base + "/?view=status");
    const card = page.getByTestId("live-active-table-devices"); await card.waitFor({ timeout: 20_000 });
    assert.equal((await card.innerText()).trim(), "4");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width} 横向溢出`);
    const cards = await page.locator(".status-live > div").evaluateAll(nodes => nodes.map(el => { const r = el.getBoundingClientRect(); return { x: r.x, right:r.right, top:r.top, bottom:r.bottom }; }));
    assert.equal(cards.length, 3); assert.ok(cards[2].top >= Math.max(cards[0].bottom, cards[1].bottom), "新指标与旧卡重叠");
    if (shots) { mkdirSync(shots,{recursive:true}); await page.locator(".status-live").screenshot({ path: join(shots, `live-${width}x${height}.png`) }); }
    console.log(`✓ ${width}×${height} 状态页真实 Chromium 无横向溢出，显示指标 4`);
    await page.reload(); await card.waitFor({ timeout: 20_000 }); assert.equal((await card.innerText()).trim(), "4");
    await ctx.close();
  }
} finally {
  await browser?.close(); clients.forEach(s => s.close());
  await new Promise<void>(r => { if (server.exitCode !== null) return r(); server.once("exit", () => r()); server.kill("SIGTERM"); setTimeout(() => server.kill("SIGKILL"), 5000).unref(); }); rmSync(data, { recursive: true, force: true });
}
