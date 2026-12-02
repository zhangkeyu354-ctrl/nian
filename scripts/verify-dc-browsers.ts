// 截码战 4 人浏览器整局：建房 → 分队 → 写线索 → 解码/截获 → 揭晓 → 终局，各阶段截图（390×844）。
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";
const BASE = process.env.BASE ?? "http://127.0.0.1:3184";
const OUT = process.env.OUT ?? "test-results/dc";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
const pages: Page[] = [];
for (let i = 0; i < 4; i++) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => { console.error("页面错误", i, e.message); process.exitCode = 1; });
  pages.push(p);
}
const shot = (p: Page, n: string) => p.screenshot({ path: `${OUT}/${n}.png`, fullPage: false });
const [h] = pages;
await h.goto(BASE + "/?game=dc");
await shot(h, "00-start");
await h.fill("input", "队长");
await h.click("text=创建房间");
await h.waitForURL(/room=/);
const url = h.url();
await h.click('[aria-label="减少人数"]');
await h.click('[aria-label="减少人数"]');
for (let i = 1; i < 4; i++) {
  await pages[i].goto(url);
  await pages[i].fill("input", "玩家" + i);
  await pages[i].click("button:has-text('入座')");
  await pages[i].waitForSelector(".dc-teams");
}
for (const p of pages) await p.click(".dc-dock-lobby >> text=准备");
await h.waitForTimeout(400);
await shot(h, "01-lobby");
await h.click(".dc-dock-lobby >> text=开始");
await h.waitForSelector(".dc-keys");
let round = 0;
try {
for (; round < 10; round++) {
  // 加密
  for (const p of pages) await p.waitForSelector(".dc-stage");
  await h.waitForTimeout(300);
  for (const [i, p] of pages.entries()) {
    if (await p.locator(".dc-clue-form").count()) {
      if (round < 2) await shot(p, `02-encryptor-r${round}-p${i}`);
      const inputs = p.locator(".dc-clue-form input");
      for (let k = 0; k < 3; k++) await inputs.nth(k).fill(`线索${round}${k}`);
      await p.click("text=发送情报");
    }
  }
  await h.waitForSelector(".dc-picker, .dc-guess", { timeout: 5000 });
  await h.waitForTimeout(300);
  // 解码 & 截获：故意都选 1-2-3
  for (const [i, p] of pages.entries()) {
    if (round === 1 && i === 0) await shot(p, "03-guess");
    for (const tab of ["解码我队", "截获对手"]) {
      const t = p.locator(".dc-tabs button", { hasText: tab });
      if (await t.count()) await t.click();
      const picker = p.locator(".dc-picker");
      if (!(await picker.count())) continue;
      const lock = p.locator(".dc-dock .dc-primary");
      if (await lock.isDisabled() && !(await lock.textContent())?.includes("给每条")) continue;
      for (let r = 0; r < 3; r++) await picker.locator("li").nth(r).locator(".ds button").nth(r).click();
      await p.waitForTimeout(150);
      if (await lock.isEnabled()) await lock.click();
      await p.waitForTimeout(200);
    }
  }
  await h.waitForSelector(".dc-result", { timeout: 8000 });
  await h.waitForTimeout(900);
  if (round < 2) await shot(h, `04-result-${round}`);
  if (round === 1) { await h.click(".dc-notes-btn"); await h.waitForTimeout(400); await shot(h, "05-notes"); await h.click(".dc-close"); }
  for (const p of pages) { const b = p.locator(".dc-dock button", { hasText: "继续" }); if (await b.count()) await b.click(); }
  await h.waitForTimeout(500);
  if (await h.locator(".dc-final, .dc-tie").count()) break;
}
} catch (e) { for (const [i, p] of pages.entries()) await shot(p, `fail-${i}`); throw e; }
await h.waitForTimeout(800);
await shot(h, "06-final");
await shot(pages[1], "06-final-b");
console.log("轮数", round + 1, "终局画面", await h.locator(".dc-banner b, .dc-tie h3").first().textContent());
await browser.close();
