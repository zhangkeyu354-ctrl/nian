// 犯人在跳舞：两部手机竖屏 + 人机，真实点击打完整局（目标 5 分），并截图关键画面
import { chromium, type Page } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const root = mkdtempSync(join(tmpdir(), "hd-browsers-"));
const out = process.env.HD_OUT ?? "/tmp/hd-screens";
mkdirSync(out, { recursive: true });
const finder = createServer();
await new Promise<void>((r) => finder.listen(0, "127.0.0.1", r));
const port = (finder.address() as any).port;
await new Promise<void>((r) => finder.close(() => r()));
const base = `http://127.0.0.1:${port}`;
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const env: Record<string, string> = { ...(process.env as any), PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", DBD_DATA_DIR: join(root, "data", "rooms") };
const child = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", "pipe", "pipe"] });
let logs = "";
child.stdout!.on("data", (d) => (logs += d));
child.stderr!.on("data", (d) => (logs += d));
for (let i = 0; i < 200; i++) {
  try { if ((await fetch(base)).ok) break; } catch {}
  await delay(200);
}
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [];
const phone = async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  ctx.setDefaultTimeout(4000);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && !m.text().includes("404") && errors.push(m.text()));
  return p;
};
const shot = new Set<string>();
const snap = async (p: Page, name: string, full = false) => {
  if (shot.has(name)) return;
  shot.add(name);
  await p.screenshot({ path: `${out}/${name}.png`, fullPage: full });
};
let done = false;
try {
  const a = await phone(), b = await phone();
  await a.goto(base + "/?game=hd");
  await a.waitForSelector('[data-testid="hd-name"]', { timeout: 20000 });
  await delay(800);
  await snap(a, "1-entry", true);
  await a.locator(".hd-rules summary").click();
  await snap(a, "1-rules-11-cards", true);
  await a.locator(".hd-rules summary").click();
  await a.fill('[data-testid="hd-name"]', "阿福");
  await a.click('[data-testid="hd-create"]');
  const code = (await a.textContent('[data-testid="hd-room-code"]'))!.trim();
  await b.goto(base + "/?game=hd&room=" + code);
  await b.fill('[data-testid="hd-name"]', "小月");
  await b.click('[data-testid="hd-claim"]');
  await delay(500);
  for (let i = 0; i < 3; i++) { await a.click('[data-testid="hd-add-bot"]', { timeout: 10000 }); await delay(600); }
  await snap(a, "2-room", true);
  await a.click('[data-testid="hd-ready"]');
  await b.click('[data-testid="hd-ready"]');
  await delay(600);
  await a.click('[data-testid="hd-start"]');
  await delay(1200);
  const states: Record<string, number> = {};
  const t0 = Date.now();
  while (Date.now() - t0 < 240_000) {
    for (const [p, who] of [[a, "a"], [b, "b"]] as const) {
      const s = JSON.parse((await p.evaluate(() => (window as any).render_game_to_text?.())) ?? "null");
      const v = s?.view;
      if (!v) continue;
      if (await p.locator('.hd-secret .hd-primary').count()) { await snap(p, '6-secret'); await p.click('.hd-secret .hd-primary').catch(() => {}); }
      if (v.phase === "FINISHED") { await delay(800); await snap(p, "9-finished", true); done = true; break; }
      if (v.phase === "ROUND_END") {
        await delay(500);
        await snap(p, "8-round-end");
        if (!v.ack[v.me]) await p.click('[data-testid="hd-ack"]').catch(() => {});
        continue;
      }
      const pd = v.pending;
      if (!v.waiting.includes(v.me)) continue;
      const key = (pd?.type ?? "TURN") + (v.plays === 0 ? "-first" : "");
      states[key] = (states[key] ?? 0) + 1;
      if (!pd) {
        const ok = v.hand.filter((h: any) => h.ok);
        if (!ok.length) continue;
        const pickOne = ok.find((h: any) => ["detective", "dog", "trade", "info", "witness"].includes(h.kind)) ?? ok[0];
        await p.click(`[data-testid="hd-hand"] .hd-card >> nth=${v.hand.findIndex((h: any) => h.id === pickOne.id)}`);
        await delay(150);
        await snap(p, `3-turn-${who}`);
        await p.click('[data-testid="hd-play"]').catch(() => {});
      } else if (pd.type === "TARGET") {
        await delay(300);
        await snap(p, "4-target");
        await p.click(`[data-testid="hd-target-${pd.targets[0]}"]`).catch(() => {});
      } else {
        await p.click(`[data-testid="hd-hand"] .hd-card >> nth=0`).catch(() => {});
        await delay(150);
        await snap(p, "5-pick-" + pd.type);
        await p.click('[data-testid="hd-pick"]').catch(() => {});
      }
      await delay(350);
    }
    if (done) break;
    await delay(250);
  }
  const b2 = b;
  await snap(b2, "9-finished-b", true);
  console.log(JSON.stringify({ done, states, errors }, null, 1));
} catch (e) {
  console.log("ERROR", e, "\n", logs.slice(-2000));
} finally {
  await browser.close();
  child.kill();
}
process.exit(done && !errors.length ? 0 : 1);
