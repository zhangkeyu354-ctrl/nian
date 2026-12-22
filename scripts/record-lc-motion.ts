// 只看结尾（破产、获胜）：LC_RUSH=1 LC_TEST_PACE=0.1，出牌不等演出
// 买单：正常速度打几桌，把每段演出按时间截成一排小图，方便逐帧看。先 npm run build，再 npx tsx scripts/record-lc-motion.ts [秒数]
import { chromium, type Page } from "playwright";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const rush = !!process.env.LC_RUSH, secs = Number(process.argv[2] ?? 55), port = Number(process.env.LC_PORT ?? 3477), base = `http://127.0.0.1:${port}`, out = process.env.LC_SHOTS ?? "output/lc-motion";
mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(port), WT_DISABLE: "1", LC_TEST_PACE: process.env.LC_TEST_PACE ?? "1", DBD_DATA_DIR: join(mkdtempSync(join(tmpdir(), "lc-")), "rooms") }, stdio: "ignore" });
process.on("exit", () => server.kill());
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 80; i++) { if (await fetch(base).then((r) => r.ok, () => false)) break; await wait(250); }
const exe = process.env.PW_CHROME ?? "/opt/pw-browsers/chromium";
const browser = await chromium.launch(existsSync(exe) ? { executablePath: exe } : {});
async function table(k: number) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), p: Page = await ctx.newPage();
  await ctx.addInitScript("globalThis.__name = (f) => f; localStorage.setItem('lc-guide','1')");
  const tid = (t: string) => p.locator(`[data-testid="${t}"]`);
  await p.goto(base + "/?game=lc");
  await tid("lc-name").fill("阿杰"); await tid("lc-claim").click(); await tid("lc-lobby").waitFor();
  for (let i = 0; i < 2 + k % 2; i++) { await tid("lc-add-bot").click(); await wait(80); }
  await tid("lc-rule-short").click();
  const cdp = await ctx.newCDPSession(p), frames: { t: number; f: string }[] = [], marks: { t: number; s: string }[] = [];
  const dir = join(out, "t" + k); mkdirSync(dir, { recursive: true });
  cdp.on("Page.screencastFrame", (e) => { const t = Math.round((e.metadata.timestamp ?? 0) * 1000), f = `${frames.length}.jpg`; frames.push({ t, f }); writeFileSync(join(dir, f), Buffer.from(e.data, "base64")); void cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 70, maxWidth: 390, maxHeight: 844, everyNthFrame: 3 });
  await tid("lc-start").click();
  const end = Date.now() + secs * 1000; let last = "", acted = 0;
  while (Date.now() < end && !(await tid("lc-results").count())) {
    const s = await p.evaluate(() => {
      const q = (x: string) => document.querySelector<HTMLElement>(x), on = (t: string) => { const e = q(`[data-testid="${t}"]`) as HTMLButtonElement | null; return !!e && !e.disabled; };
      const state = q(".lc-bust") ? "bust" : q(".lc-stamp") ? "stamp" : q(".lc-receipt.torn") ? "tear" : q(".lc-scene") ? "scene" + document.querySelectorAll(".lc-paper-roll .tip").length : q(".lc-moment")?.className.replace("lc-moment ", "") ?? (q(".lc-round-card") ? "round" : q(".lc-fly") ? "fly" : "");
      const cards = [...document.querySelectorAll<HTMLElement>(".lc-hand .lc-card:not(.no)")];
      const act = (["lc-see-result", "lc-tip", "lc-pay-split", "lc-pay-half", "lc-next", "lc-pay-all", "lc-sort", "lc-cleanup"].find(on) ?? (q(".pal") ? ".pal" : q(".my-turn") && !q(".lc-scene") ? (cards.length ? `[data-card="${cards.at(-1)!.dataset.card}"]` : "lc-call") : ""));
      return { state, act, now: Date.now() };
    }).catch(() => null);
    if (!s) continue;
    if (s.state !== last) { marks.push({ t: s.now, s: s.state }); last = s.state; }
    if (s.act && s.now - acted > (rush ? 150 : 1700) && (rush || !/^m-|round/.test(s.state))) {
      acted = s.now;
      const click = (x: string) => p.locator(x).first().click({ timeout: 800 }).catch(() => {});
      if (s.act.startsWith("[data-card")) { await click(s.act); if (await p.locator(".lc-lane.pick").count()) await click(".lc-lane.pick"); if (await p.locator(".lc-up").count()) await click(".lc-up"); await click('[data-testid="lc-play"]'); }
      else if (s.act === "lc-call") { await click('[data-testid="lc-call"]'); await click('[data-testid="lc-call"]'); }
      else await click(s.act.startsWith(".") ? s.act : `[data-testid="${s.act}"]`);
    }
    await wait(25);
  }
  if (await tid("lc-results").count()) marks.push({ t: Date.now(), s: "results" });
  await wait(2800);
  await cdp.send("Page.stopScreencast").catch(() => {});
  writeFileSync(join(dir, "index.json"), JSON.stringify({ frames, marks }));
  console.log("桌", k, frames.length, "帧", [...new Set(marks.map((m) => m.s))].join(" "));
  await ctx.close();
}
await Promise.all([0, 1, 2].map(table));
await browser.close(); server.kill(); process.exit(0);
