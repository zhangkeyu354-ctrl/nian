/**
 * Flip 7 浏览器实测：2 部手机竖屏（390×844）+ 2 个人机打完整局。
 * 检查：控制台零报错；同一个特效（爆牌 / FLIP 7 / 冻结 / 第二次机会）同一事件只弹一次；能看到每轮结果和最终排名。
 * 用法：先 npm run build && npm run server，然后 npx tsx scripts/verify-fl-browsers.mts
 */
import { chromium, type Page } from "playwright";
const base = process.env.FL_TEST_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || process.env.PW_CHROME || undefined, args: ["--no-sandbox"] });
const errors: string[] = [];
const fxSeen: Record<string, number>[] = [{}, {}];
async function phone(k: number) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`手机${k}: ${e}`));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(`手机${k}: ${m.text()}`));
  p.on("response", (r) => r.status() >= 400 && !/\/assets\/|favicon|fingerprint/.test(r.url()) && errors.push(`手机${k}: HTTP ${r.status()} ${r.url()}`));
  // 记下每次出现的特效（按内容去重统计）
  await p.exposeFunction("flFx", (t: string) => { fxSeen[k][t] = (fxSeen[k][t] ?? 0) + 1; });
  await p.addInitScript(() => {
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n instanceof HTMLElement && n.classList.contains("fl-fx")) (window as any).flFx(n.innerText.replace(/\s+/g, " ") + "#" + n.dataset.n); }).observe(document, { childList: true, subtree: true });
  });
  return p;
}
const [a, b] = [await phone(0), await phone(1)];
await a.goto(base + "/?game=fl");
await a.fill("[data-testid=fl-name]", "甲");
await a.click("[data-testid=fl-create]");
const code = (await (await a.waitForSelector("[data-testid=fl-room-code]")).textContent())!.trim();
await b.goto(base + "/?game=fl&room=" + code);
await b.fill("[data-testid=fl-name]", "乙");
await b.click("[data-testid=fl-claim]");
await b.waitForSelector("[data-testid=fl-ready]");
for (let i = 0; i < 2; i++) { await a.click("[data-testid=fl-add-bot]"); await a.waitForTimeout(250); }
await a.click(".fl-seg button:first-child"); // 打到 100 分，牌都按真实速度演，整局三四分钟
await a.waitForTimeout(250);
await a.click("[data-testid=fl-ready]");
await b.click("[data-testid=fl-ready]");
await a.waitForTimeout(400);
await a.click("[data-testid=fl-start]");
let finals = 0, rounds = 0;
async function step(p: Page, me: number) {
  if (await p.$("[data-testid=fl-final]")) { await p.click("[data-testid=fl-final]"); finals++; return; }
  if (await p.$("text=/再来一场|等房主开新一场/")) return "done"; // 房主和客人看到的字不一样
  const ack = await p.$("[data-testid=fl-ack]:not([disabled])");
  if (ack) { await ack.click(); if (me === 0) rounds++; return; }
  const t = await p.$("[data-testid^=fl-target-]");
  if (t) return void (await t.click());
  const hit = await p.$("[data-testid=fl-hit]:not([disabled])");
  if (hit) {
    const n = (await p.$$("[data-testid=fl-me] .fl-slot.on")).length;
    if (n >= 3 + me) await p.click("[data-testid=fl-stay]"); else await hit.click();
  }
}
const start = Date.now();
let done = 0;
while (Date.now() - start < 8 * 60_000 && done < 2) {
  done = 0;
  for (const [k, p] of [a, b].entries()) if ((await step(p, k).catch(() => undefined)) === "done") done++;
  await a.waitForTimeout(250);
}
// 中途刷新一次不应重放特效：重新加载后计数不变
const before = JSON.stringify(fxSeen[1]);
await b.reload(); await b.waitForTimeout(2500);
const repeats = fxSeen.flatMap((m, k) => Object.entries(m).filter(([, c]) => c > 1).map(([t, c]) => `手机${k}「${t}」弹了 ${c} 次`));
console.log(JSON.stringify({ finished: done === 2, rounds, finals, fx: fxSeen.map((m) => Object.keys(m).length), reloadReplays: before !== JSON.stringify(fxSeen[1]), repeats, errors }, null, 1));
await browser.close();
if (done < 2 || errors.length || repeats.length || before !== JSON.stringify(fxSeen[1])) process.exit(1);
