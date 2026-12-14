// 骷髅王挂机处理浏览器验证（2026-12-14）：4 部手机——房主让人机接替、被移出页、投票「我还在」取消、投票过半接替房主、房主交接。
// 运行：npm run build 后 PW_CHROME=… OUT=输出目录 npx tsx scripts/verify-sk-afk.ts
import { chromium, type Page } from "playwright";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const OUT = process.env.OUT!;
const port = 3512, base = `http://127.0.0.1:${port}`, root = mkdtempSync(join(tmpdir(), "ska-"));
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const child = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", SK_DATA_DIR: join(root, "sk") } as any, stdio: "ignore" });
for (let i = 0; i < 100; i++) { try { if ((await fetch(base)).ok) break; } catch {} await delay(200); }
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
const mk = async () => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const p = await c.newPage(); await p.addInitScript("window.__name = (f) => f"); return p; };
const errs: string[] = [];
const [h, a, b, c] = [await mk(), await mk(), await mk(), await mk()];
for (const p of [h, a, b, c]) p.on("pageerror", (e) => errs.push(e.message));
await h.goto(base + "/?game=sk"); await h.fill('[data-testid="sk-name"]', "房主"); await h.click('[data-testid="sk-create"]');
await delay(500);
const code = (await h.locator('[data-testid="sk-room-code"]').textContent())!.trim();
console.log("room", code);
for (const [p, n] of [[a, "阿甲"], [b, "阿乙"], [c, "阿丙"]] as [Page, string][]) {
  await p.goto(base + "/?game=sk");
  await p.fill('[data-testid="sk-name"]', n); await p.fill('[data-testid="sk-code"]', code); await p.click('[data-testid="sk-join"]');
  await delay(600);
  const claim = p.locator('[data-testid="sk-claim"]'); if (await claim.count()) { await claim.click(); await delay(500); }
}
await a.screenshot({ path: `${OUT}/afk-0-join.png` });
await h.screenshot({ path: `${OUT}/afk-0-host.png` });
for (const p of [a, b, c]) await p.click('[data-testid="sk-ready"]').catch(() => {});
await h.click('[data-testid="sk-ready"]').catch(() => {});
await delay(300);
await h.click('[data-testid="sk-start"]');
await delay(1500);
for (const p of [h, a, b, c]) { for (let i = 0; i < 6; i++) { const t = p.locator('[data-testid="sk-tut-next"]'); if (await t.count()) await t.click(); else break; } }
// 1) 房主点阿丙(座位3) → 让人机接替
await h.click('[data-testid="sk-seat-3"]'); await delay(300);
await h.screenshot({ path: `${OUT}/afk-1-host-sheet.png` });
await h.click('[data-testid="sk-takeover"]'); await delay(1200);
const kicked = await c.locator('[data-testid="sk-kicked"]').count();
await c.screenshot({ path: `${OUT}/afk-2-kicked.png` });
await h.screenshot({ path: `${OUT}/afk-3-host-after.png` });
console.log("房主接替→阿丙看到被移出", kicked === 1);
// 1b) 被移出的人：刷新页面、断网重连、用房间号重新加入
await c.reload(); await delay(1500);
console.log("刷新后仍是被移出", (await c.locator('[data-testid="sk-kicked"]').count()) === 1);
await c.context().setOffline(true); await delay(1500); await c.context().setOffline(false); await delay(3000);
console.log("断网重连后仍是被移出", (await c.locator('[data-testid="sk-kicked"]').count()) === 1, "没有手牌", (await c.locator('[data-testid="sk-hand"]').count()) === 0);
const c2 = await mk(); c2.on("pageerror", (e) => errs.push(e.message));
await c2.goto(base + "/?game=sk"); await c2.fill('[data-testid="sk-name"]', "阿丙"); await c2.fill('[data-testid="sk-code"]', code); await c2.click('[data-testid="sk-join"]'); await delay(1200);
const claim2 = c2.locator('[data-testid="sk-claim"]'); if (await claim2.count()) { await claim2.click(); await delay(1000); }
await c2.screenshot({ path: `${OUT}/afk-2b-rejoin.png` });
console.log("换设备同名重进：进不了对局", (await c2.locator('[data-testid="sk-hand"]').count()) === 0);
// 2) 阿甲点房主(座位0) → 发起投票
await a.click('[data-testid="sk-seat-0"]'); await delay(300);
await a.screenshot({ path: `${OUT}/afk-4-vote-sheet.png` });
await a.click('[data-testid="sk-vote-start"]'); await delay(800);
await h.screenshot({ path: `${OUT}/afk-5-target-banner.png` });
await b.screenshot({ path: `${OUT}/afk-6-voter-banner.png` });
// 房主点「我还在」→ 取消
await h.click('[data-testid="sk-vote-here"]'); await delay(800);
console.log("我还在→投票取消", (await b.locator('[data-testid="sk-vote"]').count()) === 0);
// 再投一次，阿乙同意 → 房主被接替，房主交给阿甲
await a.click('[data-testid="sk-seat-0"]'); await delay(300); await a.click('[data-testid="sk-vote-start"]'); await delay(800);
await b.click('[data-testid="sk-vote-yes"]'); await delay(1200);
console.log("投票通过→房主被移出", (await h.locator('[data-testid="sk-kicked"]').count()) === 1);
// 阿甲现在是房主：点阿乙应看到「让人机接替他」
await a.click('[data-testid="sk-seat-2"]'); await delay(300);
console.log("房主交接给阿甲", (await a.locator('[data-testid="sk-takeover"]').count()) === 1);
await a.keyboard.press("Escape").catch(() => {});
const close = a.locator('.sk-sheet .sk-x'); if (await close.count()) await close.click();
await delay(300);
console.log("新房主能看到解散房间", (await a.getByText("解散房间").count()) > 0, "阿乙看不到", (await b.getByText("解散房间").count()) === 0);
await a.screenshot({ path: `${OUT}/afk-7-newhost.png` });
// 游戏继续推进：等人机行动
await delay(4000);
console.log("页面报错", errs.length ? errs.join(" | ") : "无");
await browser.close(); child.kill(); process.exit(0);
