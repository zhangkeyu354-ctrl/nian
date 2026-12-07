import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { io as clientIo } from "socket.io-client";
import { auditPageUI } from "./ui-audit.ts";

const BASE = process.env.BASE ?? "http://127.0.0.1:3351";
const OUT_DIR = process.env.OUT_DIR ?? "docs/bug-hunt-4/proof";
const TAG = process.env.TAG ?? "54f0e5c";

async function connectSocket() {
  const s = clientIo(BASE, { transports: ["websocket"] });
  await new Promise<void>((res, rej) => {
    const t = setTimeout(() => rej(new Error("connect timeout")), 5000);
    s.once("connect", () => { clearTimeout(t); res(); });
  });
  return s;
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const s0 = await connectSocket();
  const s1 = await connectSocket();
  const created = await s0.timeout(8000).emitWithAck("rk:create", {});
  const code = created.code as string;
  await s0.timeout(8000).emitWithAck("rk:join", { code });
  const c0 = await s0.timeout(8000).emitWithAck("rk:claim", { code, name: "房主测试" });
  await s1.timeout(8000).emitWithAck("rk:join", { code });
  const c1 = await s1.timeout(8000).emitWithAck("rk:claim", { code, name: "玩家测试" });

  let j0 = (await s0.timeout(8000).emitWithAck("rk:join", { code, token: c0.token })).snapshot;
  await s0.timeout(8000).emitWithAck("rk:action", { code, token: c0.token, version: j0.version, seq: j0.nextSeq ?? 1, action: { type: "SET_SETTINGS", count: 2, games: 1 } });
  j0 = (await s0.timeout(8000).emitWithAck("rk:join", { code, token: c0.token })).snapshot;
  await s0.timeout(8000).emitWithAck("rk:action", { code, token: c0.token, version: j0.version, seq: j0.nextSeq ?? 2, action: { type: "READY" } });
  const j1 = (await s1.timeout(8000).emitWithAck("rk:join", { code, token: c1.token })).snapshot;
  await s1.timeout(8000).emitWithAck("rk:action", { code, token: c1.token, version: j1.version, seq: j1.nextSeq ?? 1, action: { type: "READY" } });
  j0 = (await s0.timeout(8000).emitWithAck("rk:join", { code, token: c0.token })).snapshot;
  await s0.timeout(8000).emitWithAck("rk:action", { code, token: c0.token, version: j0.version, seq: j0.nextSeq ?? 3, action: { type: "START" } });

  const browser = await chromium.launch();
  try {
    const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctxA.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `rk:${code}`, v: c0.token });
    await ctxB.addInitScript(({ k, v }) => localStorage.setItem(k, v), { k: `rk:${code}`, v: c1.token });
    const a = await ctxA.newPage();
    const b = await ctxB.newPage();
    await a.goto(`${BASE}/?game=rk&room=${code}`);
    await b.goto(`${BASE}/?game=rk&room=${code}`);
    await a.waitForTimeout(1200);

    const hostIssues = await auditPageUI(a, `${TAG}-rk-host`);
    const guestIssues = await auditPageUI(b, `${TAG}-rk-guest`);
    await a.screenshot({ path: `${OUT_DIR}/${TAG}-rk-host.png` });
    await b.screenshot({ path: `${OUT_DIR}/${TAG}-rk-guest.png` });

    console.log(`=== PROOF RK (${TAG}) ===`);
    console.log("Host issues:", JSON.stringify(hostIssues, null, 2));
    console.log("Guest issues:", JSON.stringify(guestIssues, null, 2));
    await ctxA.close();
    await ctxB.close();
  } finally {
    s0.disconnect();
    s1.disconnect();
    await browser.close();
  }
}

void main();
