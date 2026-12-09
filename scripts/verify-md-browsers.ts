// 喵电感应 手机竖屏 3 人联机试玩：打字模式完整一局（每人出题两次），再用语音模式玩两题。截图存到 SHOTS。
import { chromium, type Page } from "playwright";
const URL = process.env.MD_URL ?? "http://127.0.0.1:3912";
const OUT = process.env.SHOTS ?? "/tmp/md-shots";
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
    for (const el of Array.from(document.querySelectorAll(".md-app *")) as HTMLElement[]) {
      const r = el.getBoundingClientRect();
      if (!r.width || el.closest(".md-sky") || el.closest(".md-confetti") || el.closest("svg")) continue;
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
await p0.goto(URL + "/?game=md");
await shot(0, "00-entry");
await p0.fill("input", "小红");
await p0.click("text=创建房间");
await p0.waitForSelector(".md-code");
const code = (await p0.textContent(".md-code b"))!.trim();
const names = ["小红", "阿明", "大黄"];
for (let i = 1; i < N; i++) {
  await pages[i].goto(`${URL}/?game=md&room=${code}`);
  await pages[i].fill("input", names[i]);
  await pages[i].click("text=入座");
  await pages[i].waitForSelector(".md-seats");
}
await p0.click(".md-stepper >> text=−");
await p0.waitForFunction(() => document.querySelector(".md-stepper span")?.textContent?.includes("3"));

async function playGame(label: string, maxTurns: number) {
  for (const p of pages) await p.click(".md-dock >> text=准备");
  await p0.waitForSelector(".md-dock >> text=开始");
  await shot(0, label + "-01-lobby");
  await p0.click(".md-dock >> text=开始");
  let clueNo = 0, turns = 0, loops = 0;
  let redrawn = false;
  while (loops++ < 400) {
    await Promise.all(pages.map((p) => p.waitForTimeout(120)));
    if (await p0.locator(".md-final").count()) break;
    let acted = false;
    for (let i = 0; i < N && !acted; i++) {
      const p = pages[i];
      try {
      if (await p.locator(".md-word-card").count()) {
        await shot(i, label + "-02-pick");
        if (turns === 0 && label === "text" && !redrawn) {
          redrawn = true;
          const before = await p.locator(".md-word-card b").allTextContents();
          await p.click(".md-swap");
          await p.waitForFunction((b) => [...document.querySelectorAll(".md-word-card b")].map((e) => e.textContent).join() !== b.join(), before);
          await shot(i, label + "-02c-after-redraw");
        }
        const other = pages[(i + 1) % N];
        await shot((i + 1) % N, label + "-02b-waiting-pick");
        await p.locator(".md-word-card").nth(turns % 2).click();
        acted = true;
      } else if (await p.locator('input[placeholder="一个词，和谜底有关"]').count()) {
        await p.fill('input[placeholder="一个词，和谜底有关"]', "z" + ++clueNo);
        await p.click(".md-input .md-primary");
        acted = true;
      } else if (await p.locator(".md-act >> text=/我说完第/").count()) {
        await shot(i, label + "-03-voice-clue");
        await p.click(".md-act >> text=/我说完第/");
        acted = true;
      } else if (await p.locator(".md-judge").count() && !(await p.locator(".md-lead >> text=霉运").count())) {
        await shot(i, label + "-05-judge");
        // 语音：第 2 条提示时点第一个人猜中
        const k = await p.locator(".md-trail li.given").count();
        if (k >= 2) await p.locator(".md-judge button").first().click();
        await p.locator(".md-act .md-primary.wide").click();
        acted = true;
      } else if (await p.locator(".md-lead >> text=霉运").count()) {
        await shot(i, label + "-06-badluck");
        await p.locator(".md-judge button").first().click();
        acted = true;
      } else if (await p.locator('input[placeholder="你的答案"]').count()) {
        // 找出题人页面读谜底：第 2 条提示时第一个猜的人直接猜对，测正好/提前
        const d = pages.find((x) => x !== p);
        let word = "";
        for (const x of pages) { const s = x.locator(".md-secret b"); if (await s.count()) word = (await s.textContent()) ?? ""; }
        const k = await p.locator(".md-trail li.given").count();
        await shot(i, label + "-04-guess");
        await p.fill('input[placeholder="你的答案"]', k >= 2 || turns % 3 === 2 ? word : "猜" + i);
        await p.click(".md-input .md-primary");
        void d;
        acted = true;
      } else if (await p.locator(".md-reveal .md-primary:not([disabled])").count()) {
        await shot(i, label + "-07-reveal");
        for (const x of pages) if (await x.locator(".md-reveal .md-primary:not([disabled])").count()) await x.locator(".md-reveal .md-primary").click();
        turns++;
        acted = true;
      }
      } catch (e) { console.log("重试", (e as Error).message.split("\n")[0]); }
    }
    if (turns >= maxTurns && !(await p0.locator(".md-final").count())) return false;
  }
  return true;
}

// 第一题时顺便测诅咒投票
const finished = await playGame("text", 99);
if (!finished) throw Error("打字模式没有走到终局");
await p0.waitForSelector(".md-final");
await shot(0, "text-08-final");
await pages[1].waitForSelector(".md-final");
await p0.click("text=再来一局");
await p0.waitForSelector(".md-modes");
await p0.click(".md-modes >> text=语音");
await p0.waitForFunction(() => document.querySelector(".md-modes button.on b")?.textContent === "语音");
await playGame("voice", 2);
// 语音局中途发起一次诅咒投票
for (const p of pages) {
  const b = p.locator("text=提示跑题，诅咒他");
  if ((await b.count()) && (await b.isEnabled())) { await b.click(); break; }
}
await Promise.all(pages.map((p) => p.waitForTimeout(400)));
for (let i = 0; i < N; i++) if (await pages[i].locator(".md-vote-btns").count()) { await shot(i, "voice-09-vote"); await pages[i].click(".md-vote-btns >> text=同意"); break; }
await Promise.all(pages.map((p) => p.waitForTimeout(400)));
await shot(0, "voice-10-after-vote");
console.log(problems.length ? "布局问题：\n" + problems.join("\n") : "布局检查通过");
console.log("截图：", [...shots].join(", "));
await browser.close();
