// 一智千金 手机竖屏 3 人联机试玩：完整一局 7 题。截图存到 SHOTS。
import { chromium, type Page } from "playwright";
const URL = process.env.WW_URL ?? "http://127.0.0.1:3912";
const OUT = process.env.SHOTS ?? "/tmp/ww-shots";
const browser = await chromium.launch({ executablePath: process.env.PW_EXEC || undefined });
const N = 3;
const pages: Page[] = [];
for (let i = 0; i < N; i++) {
  const ctx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 390), height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  pages.push(await ctx.newPage());
}
const problems: string[] = [];
const audit = async (i: number, name: string) => {
  const bad = await pages[i].evaluate(() => {
    const out: string[] = [];
    const W = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > W + 1) out.push("页面横向溢出 " + document.documentElement.scrollWidth);
    for (const el of Array.from(document.querySelectorAll(".ww-app *")) as HTMLElement[]) {
      const r = el.getBoundingClientRect();
      if (!r.width || el.closest(".ww-rays") || (el.closest("details:not([open])") && !el.closest("summary")) || el.closest("svg")) continue;
      if (r.right > W + 1 || r.left < -1) out.push("出屏 " + el.className + " " + (el.textContent ?? "").slice(0, 12));
      const cs = getComputedStyle(el);
      if (el.matches("button,b,span,td,small,p,q,em") && cs.overflow !== "hidden" && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0)
        out.push("文字溢出 " + el.tagName + "." + el.className + " 「" + (el.textContent ?? "").slice(0, 14) + "」");
    }
    return [...new Set(out)];
  });
  if (bad.length) problems.push(name + " " + JSON.stringify(bad));
};
const shots = new Set<string>();
const shot = async (i: number, name: string) => {
  if (shots.has(name)) return;
  shots.add(name);
  await audit(i, name);
  await pages[i].screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
};
const p0 = pages[0];
await p0.goto(URL + "/?game=ww");
await p0.waitForSelector(".ww-form");
await shot(0, "00-entry");
await p0.fill("input", "小红");
await p0.click("text=创建房间");
await p0.waitForSelector(".ww-code");
const code = (await p0.textContent(".ww-code b"))!.trim();
const names = ["小红", "阿明", "大黄"];
for (let i = 1; i < N; i++) {
  await pages[i].goto(`${URL}/?game=ww&room=${code}`);
  await pages[i].fill("input", names[i]);
  await pages[i].click("text=入座");
  await pages[i].waitForSelector(".ww-seats");
}
await p0.click(".ww-stepper >> text=−");
await p0.waitForFunction(() => document.querySelector(".ww-stepper span")?.textContent?.includes("3"));
for (const p of pages) await p.click(".ww-dock >> text=准备");
await p0.waitForSelector(".ww-dock >> text=开始");
await shot(0, "01-lobby");
await p0.click(".ww-dock >> text=开始");
let q = 0, loops = 0, swapped = false;
while (loops++ < 300) {
  await Promise.all(pages.map((p) => p.waitForTimeout(120)));
  if (await p0.locator(".ww-final").count()) break;
  for (let i = 0; i < N; i++) {
    const p = pages[i];
    try {
      if (await p.locator(".ww-keypad").count()) {
        if (q === 2 && i === 0 && !swapped) {
          swapped = true;
          const before = await p.textContent(".ww-question p");
          await p.click(".ww-swap");
          await p.waitForFunction((b) => document.querySelector(".ww-question p")?.textContent !== b, before);
          await pages[1].waitForSelector(".ww-swapped");
          await shot(1, "07-swapped-banner");
          await shot(0, "07-swap-button");
          continue;
        }
        const num = i === 2 && q === 1 ? "123456789012" : String([1500, 1900, 2100, 300, 80.5][(i + q) % 5]);
        for (const ch of num) await p.click(`.ww-keypad button[aria-label="${ch === "." ? "小数点" : ch}"]`);
        await shot(i, "02-answer" + (num.length > 8 ? "-long" : ""));
        await p.click(".ww-act .ww-primary");
        if (i === 0) await shot(1, "03-wait-answers");
      } else if (await p.locator(".ww-slot.pickable").count() && await p.locator(".ww-mybets .ww-primary").count()) {
        const slots = p.locator(".ww-slot.pickable button");
        await slots.nth(i % (await slots.count())).click();
        await p.waitForTimeout(150);
        await slots.nth((i + 1) % (await slots.count())).click();
        await p.waitForTimeout(150);
        const plus = p.locator('.ww-extra button[aria-label="增加筹码"]:not([disabled])');
        if (await plus.count()) { await plus.first().click(); await p.waitForTimeout(150); }
        await shot(i, "04-bet" + (q === 1 ? "-long" : q > 0 ? "-extra" : ""));
        await p.click(".ww-mybets .ww-primary");
      } else if (await p.locator(".ww-reveal .ww-primary:not([disabled])").count()) {
        await p.waitForTimeout(500);
        await shot(i, "05-reveal" + (q === 1 ? "-long" : ""));
        for (const x of pages) if (await x.locator(".ww-reveal .ww-primary:not([disabled])").count()) await x.locator(".ww-reveal .ww-primary").click();
        q++;
      }
    } catch (e) { console.log("重试", (e as Error).message.split("\n")[0]); }
  }
}
await p0.waitForSelector(".ww-final");
await p0.waitForTimeout(900);
await shot(0, "06-final");
await pages[2].waitForTimeout(100);
await shot(2, "06b-final-other");
console.log("题数", q);
console.log(problems.length ? "布局问题：\n" + problems.join("\n") : "布局检查通过");
await browser.close();
