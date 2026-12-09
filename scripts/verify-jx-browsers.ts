// JinxO 手机竖屏 4 人联机试玩：真浏览器点完一个话题和若干次喊答案，截图存到 SHOTS。
import { chromium } from "playwright";
const URL = process.env.JX_URL ?? "http://127.0.0.1:3911";
const OUT = process.env.SHOTS ?? "/tmp/jx-shots";
const browser = await chromium.launch({ executablePath: process.env.PW_EXEC || undefined });
const N = 4;
const pages: import("playwright").Page[] = [];
for (let i = 0; i < N; i++) {
  const ctx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 390), height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  pages.push(await ctx.newPage());
}
const audit = async (i: number, name: string) => {
  const bad = await pages[i].evaluate(() => {
    const out: string[] = [];
    const W = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > W + 1) out.push("页面横向溢出 " + document.documentElement.scrollWidth);
    for (const el of Array.from(document.querySelectorAll(".jx-app *")) as HTMLElement[]) {
      const r = el.getBoundingClientRect();
      if (!r.width || getComputedStyle(el).visibility === "hidden") continue;
      if (r.right > W + 1 || r.left < -1) out.push("出屏 " + el.className + " " + (el.textContent ?? "").slice(0, 12));
      const cs = getComputedStyle(el);
      if ((el.tagName === "BUTTON" || el.tagName === "LABEL" || el.matches("h2,b,span,td,small,p")) && cs.overflow !== "hidden" && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && !el.closest(".jx-board.compact"))
        out.push("文字溢出 " + el.tagName + "." + el.className + " 「" + (el.textContent ?? "").slice(0, 14) + "」");
    }
    return [...new Set(out)];
  });
  if (bad.length) console.log("AUDIT", name, JSON.stringify(bad));
};
const shot = async (i: number, name: string) => { await audit(i, name); await pages[i].screenshot({ path: `${OUT}/${name}.png`, fullPage: true }); };
const p0 = pages[0];
await p0.goto(URL + "/?game=jx");
await p0.fill("input", "小红");
await p0.click("text=创建房间");
await p0.waitForSelector(".jx-code");
const code = (await p0.textContent(".jx-code b"))!.trim();
const names = ["小红", "阿明", "大黄", "椰子"];
for (let i = 1; i < N; i++) {
  await pages[i].goto(`${URL}/?game=jx&room=${code}`);
  await pages[i].fill("input", names[i]);
  await pages[i].click("text=入座");
  await pages[i].waitForSelector(".jx-seats");
}
for (const p of pages) await p.click(".jx-dock >> text=准备");
await p0.waitForSelector(".jx-dock >> text=开始");
await shot(0, "01-lobby");
await p0.click(".jx-dock >> text=开始");
const answers = [["番茄", "黄瓜", "茄子"], ["西红柿", "黄瓜", "土豆"], ["白菜", "茄子", "辣椒"], ["菠菜", "冬瓜", "南瓜"]];
for (let t = 0; t < 3; t++) {
  await p0.waitForSelector(".jx-topic-card");
  if (t === 0) await shot(0, "02-choose");
  // 谁能点话题就点第一个
  for (const p of pages) { const b = p.locator(".jx-topic-card button:not([disabled])").first(); if (await b.count()) { await b.click(); break; } }
  for (let i = 0; i < N; i++) {
    const p = pages[i];
    await p.waitForSelector(".jx-inputs");
    const empty = p.locator(".jx-cell.empty");
    for (let k = 0; k < 3; k++) {
      await empty.first().click();
      await p.locator(".jx-inputs input").nth(k).fill(t === 0 ? answers[i][k] : `${names[i]}${t}${k}`);
    }
    if (i === 1 && t === 0) await shot(1, "03-write");
    await p.click("text=交卷");
  }
}
await p0.waitForSelector(".jx-call");
await shot(0, "04-reveal-start");
// 先手喊第一个能喊的格子；其他人表态
for (let step = 0; step < 6; step++) {
  for (const p of pages) {
    const hot = p.locator(".jx-cell.hot");
    if (await hot.count()) { await hot.first().click(); try { await p.locator(".jx-actions .jx-primary").click({ timeout: 5000 }); } catch (e) { await p.screenshot({ path: OUT + "/fail.png" }); console.log("FAIL", await p.textContent(".jx-stage")); throw e; } break; }
  }
  await p0.waitForTimeout(250);
  if (step === 0) await shot(0, "05-match-wait");
  for (let i = 0; i < N; i++) {
    const p = pages[i];
    const own = p.locator("text=我有叫法不同的");
    if (await own.count()) {
      const callText = await p.textContent(".jx-call h2");
      if (callText === "番茄" && i === 1) { await own.click(); await p.waitForTimeout(200); const tomato = p.locator(".jx-cell.hot", { hasText: "西红柿" }); if (await tomato.count()) { await tomato.click(); await shot(1, "06-claim"); await p.locator(".jx-actions .jx-primary").click(); } else { await p.click("text=返回"); await p.click("text=我没有"); } }
      else await p.click("text=我没有");
    }
  }
  await p0.waitForTimeout(250);
  for (let i = 0; i < N; i++) { const c = pages[i].locator("text=都算，结算"); if (await c.count()) { await shot(i, "06b-confirm"); await c.click(); await pages[i].waitForTimeout(300); await shot(i, "06c-burst"); } }
}
await shot(0, "07-midgame");
await shot(2, "08-other-view");
console.log("ok", code);
await browser.close();
