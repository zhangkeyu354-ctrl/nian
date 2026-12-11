// 画物语浏览器整局实测：N 部手机竖屏（默认 4）建房、入座、打完一整局（打字模式，20 分结束），
// 再来一局切语音模式打一轮。中途在 360×640、844×390、667×375、1440×900 各截中局图；检查横向溢出、文字溢出、控制台报错。
// 用法：先 npm run build，再开服务器（HW_ALLOW_FIXED_SEED 不需要），然后
//   HW_URL=http://127.0.0.1:3000 SHOTS=docs/hua-wu-yu/screens npx tsx scripts/verify-hw-browsers.ts
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";
const URL = process.env.HW_URL ?? "http://127.0.0.1:3000";
const OUT = process.env.SHOTS ?? "docs/hua-wu-yu/screens";
const N = Number(process.env.N ?? 4);
/** 玩法：经典 / 双票 / 派对 / 组队（中文名） */
const VARIANT = process.env.VARIANT ?? "经典";
const TWO = N === 3 && (VARIANT === "经典" || VARIANT === "双票");
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_EXEC || undefined });
const pages: Page[] = [];
const errors: string[] = [];
for (let i = 0; i < N; i++) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`页面${i} ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|404|Failed to load resource/.test(m.text())) errors.push(`页面${i} ${m.text()}`); });
  pages.push(p);
}
const problems: string[] = [];
const audit = async (p: Page, name: string) => {
  const bad = await p.evaluate(() => {
    const out: string[] = [];
    const W = document.documentElement.clientWidth, H = innerHeight;
    if (document.documentElement.scrollWidth > W + 1) out.push("页面横向溢出 " + document.documentElement.scrollWidth);
    for (const el of Array.from(document.querySelectorAll(".hw-app *")) as HTMLElement[]) {
      const r = el.getBoundingClientRect();
      if (!r.width || el.closest(".hw-paper") || el.closest(".hw-players") || el.closest(".hw-preview") || el.closest(".hw-sheet") || el.closest(".hw-story-row")) continue;
      if (r.right > W + 1 || r.left < -1) out.push("出屏 " + el.className + " " + (el.textContent ?? "").slice(0, 12));
      const cs = getComputedStyle(el);
      if (el.matches("button,b,span,td,small,p,q,em") && cs.overflow !== "hidden" && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0)
        out.push("文字溢出 " + el.tagName + "." + el.className + " 「" + (el.textContent ?? "").slice(0, 14) + "」");
    }
    // 一屏：对局中主要操作按钮必须在屏幕内
    const dock = document.querySelector(".hw-game .hw-dock button") as HTMLElement | null;
    if (dock) { const r = dock.getBoundingClientRect(); if (r.bottom > H + 1 || r.top < 0) out.push("底栏按钮不在屏幕内 " + Math.round(r.top) + "/" + H); }
    const grid = document.querySelector(".hw-game .hw-grid") as HTMLElement | null;
    if (grid) { const r = grid.getBoundingClientRect(); if (r.bottom > H + 1) out.push("卡牌区超出屏幕 " + Math.round(r.bottom) + "/" + H); }
    // 底栏不能盖住卡牌
    const bar = document.querySelector(".hw-game .hw-dock") as HTMLElement | null;
    if (grid && bar) { const g = grid.getBoundingClientRect(), d = bar.getBoundingClientRect(); const firstBtn = bar.querySelector("button, input") as HTMLElement | null; const top = firstBtn ? firstBtn.getBoundingClientRect().top : d.top; if (g.bottom > top + 2) out.push("底栏盖住卡牌 " + Math.round(g.bottom) + ">" + Math.round(top)); }
    // 揭晓的得分条也不能被底栏盖住
    const gains = document.querySelector(".hw-game .hw-gains") as HTMLElement | null;
    if (gains && bar) { const btn = bar.querySelector("button") as HTMLElement | null; if (btn && gains.getBoundingClientRect().bottom > btn.getBoundingClientRect().top + 2) out.push("底栏盖住得分 " + Math.round(gains.getBoundingClientRect().bottom) + ">" + Math.round(btn.getBoundingClientRect().top)); }
    // 顶栏状态文字不能被挤成竖排
    const st = document.querySelector(".hw-status b") as HTMLElement | null;
    if (st && st.getBoundingClientRect().height > 30) out.push("顶栏状态被挤压");
    return [...new Set(out)];
  });
  if (bad.length) problems.push(name + " " + JSON.stringify(bad));
  if (bad.length && process.env.DEBUG_FIT) { await p.waitForTimeout(1500); problems.push(name + " 1.5 秒后 " + JSON.stringify(await p.evaluate(() => { const g = document.querySelector(".hw-game .hw-grid") as HTMLElement | null; return g ? [g.className, g.style.cssText, Math.round(g.getBoundingClientRect().top), Math.round(g.getBoundingClientRect().bottom), document.querySelector(".hw-main")?.scrollTop] : null; }))); }
};
const shots = new Set<string>();
const shot = async (i: number, name: string) => {
  if (shots.has(name)) return;
  shots.add(name);
  await pages[i].waitForTimeout(350);
  await audit(pages[i], name);
  await pages[i].screenshot({ path: `${OUT}/${name}.png` });
};
const sizes = async (i: number, label: string) => {
  const p = pages[i];
  for (const [w, h] of [[360, 640], [844, 390], [667, 375], [1440, 900]] as const) {
    await p.setViewportSize({ width: w, height: h });
    await shot(i, `${label}-${w}x${h}`);
  }
  await p.setViewportSize({ width: 390, height: 844 });
};

const p0 = pages[0];
const names = ["小红", "阿明", "大黄", "青青", "老周", "米粒", "阿豆", "七七", "毛毛", "小鱼", "阿杰", "糖糖"];
await p0.goto(URL + "/?game=hw");
await shot(0, "00-entry");
await p0.fill(".hw-form input", names[0]);
await p0.click("text=创建房间");
await p0.waitForSelector(".hw-code");
const code = (await p0.textContent(".hw-code b"))!.trim();
if (VARIANT !== "经典") { await p0.click(`.hw-seg.two >> text=${VARIANT}`); await p0.waitForFunction((v) => document.querySelector(".hw-seg.two button.on b")?.textContent?.startsWith(v), VARIANT); }
// 默认 4 座：调到 N
while (Number((await p0.textContent(".hw-stepper span"))!.replace(/\D/g, "")) !== N) {
  const now = Number((await p0.textContent(".hw-stepper span"))!.replace(/\D/g, ""));
  await p0.click(now < N ? '[aria-label^="增加"]' : '[aria-label^="减少"]');
  await p0.waitForTimeout(150);
}
for (let i = 1; i < N; i++) {
  await pages[i].goto(`${URL}/?game=hw&room=${code}`);
  await pages[i].waitForSelector("text=坐进房间");
  await pages[i].fill(".hw-form input", names[i]);
  await pages[i].click("text=坐进房间");
  await pages[i].waitForSelector(".hw-seats");
}
await p0.click(".hw-seg.three >> text=20 分");

async function playGame(label: string, maxRounds: number) {
  for (const p of pages) await p.click(".hw-dock >> text=我准备好了");
  await p0.waitForSelector(".hw-dock >> text=发牌开局");
  await shot(0, label + "-01-lobby");
  await p0.click(".hw-dock >> text=发牌开局");
  let loops = 0, rounds = 0, sized = false;
  while (loops++ < 2000) {
    await p0.waitForTimeout(100);
    if (await p0.locator(".hw-final").count()) return true;
    for (let i = 0; i < N; i++) {
      const p = pages[i];
      try {
        if (await p.locator(".phase-tell .hw-input input").count()) {
          await shot(i, label + "-02-tell");
          const hand = await p.locator(".hw-grid .hw-card").count();
          if (hand) await p.locator(".hw-grid .hw-card").nth(rounds % hand).click();
          await shot(i, label + "-03-tell-picked");
          if (label === "text") await p.fill(".hw-input input", ["风停了", "回不去的夏天", "嘘", "一个人的派对", "远方的信"][rounds % 5]);
          await p.click(".hw-game .hw-dock .hw-primary");
        } else if (await p.locator(".phase-tell .hw-grid").count()) {
          await shot(i, label + "-02b-tell-waiting");
        } else if (await p.locator(".phase-submit .hw-dock .hw-primary").count()) {
          await shot(i, label + "-04-submit");
          const k = TWO ? 2 : 1;
          const hand = await p.locator(".hw-grid .hw-card").count();
          for (let c = 0; c < k; c++) await p.locator(".hw-grid .hw-card").nth((i + c + rounds) % hand).click();
          await shot(i, label + "-05-submit-picked");
          await p.click(".hw-game .hw-dock .hw-primary");
        } else if (await p.locator(".phase-submit .hw-tellerwait").count()) {
          await shot(i, label + "-06-submit-waiting");
        } else if (await p.locator(".phase-vote .hw-dock .hw-primary").count()) {
          await shot(i, label + "-07-vote");
          const cards = p.locator(".hw-grid .hw-card:not(.dim)");
          const n = await cards.count();
          // 牌多或双票时点牌先开大图，在大图里投
          const pickCard = async (k: number) => {
            await cards.nth(k % n).click();
            if (await p.locator(".hw-preview").count()) {
              await shot(i, label + "-08z-vote-zoom");
              await p.click(".hw-preview-actions .hw-primary");
            }
          };
          await pickCard(i * 3 + rounds);
          // 双票、派对说书人（陷阱）要点第二下
          for (let t = 1; t < 3 && (await p.locator(".hw-game .hw-dock .hw-primary[disabled]").count()); t++) await pickCard(i * 3 + rounds + t);
          await shot(i, label + "-08-vote-picked");
          if (label === "text" && rounds === 1 && !sized) { sized = true; await sizes(i, "text-vote"); }
          // 第一轮顺便打开大图看一次
          if (rounds === 0 && i === 1 && !shots.has("text-09-preview") && !(await p.locator(".hw-lead", { hasText: "大图" }).count())) {
            await p.locator(".hw-grid .hw-card.on").click();
            await shot(i, "text-09-preview");
            await p.click(".hw-preview-actions .hw-secondary");
          }
          await p.click(".hw-game .hw-dock .hw-primary");
        } else if (await p.locator(".phase-vote .hw-grid").count()) {
          await shot(i, label + "-07b-vote-waiting");
        } else if (await p.locator(".phase-reveal .hw-dock .hw-primary:not([disabled])").count()) {
          await shot(i, label + "-10-reveal");
          if (rounds === 1 && !shots.has(label + "-10z-reveal-zoom")) {
            await p.locator(".hw-grid .hw-card").first().click();
            await shot(i, label + "-10z-reveal-zoom");
            await p.click(".hw-preview-actions .hw-secondary");
          }
          if (label === "text" && rounds === 2) await sizes(i, "text-reveal");
          for (const x of pages) if (await x.locator(".phase-reveal .hw-dock .hw-primary:not([disabled])").count()) await x.click(".phase-reveal .hw-dock .hw-primary");
          rounds++;
          if (rounds >= maxRounds) return false;
        }
      } catch (e) {
        console.log("重试", (e as Error).message.split("\n")[0]);
      }
    }
  }
  throw Error("循环次数用完还没到终局");
}

const finished = await playGame("text", 99);
if (!finished) throw Error("打字模式没有走到终局");
await shot(0, "text-11-final");
await pages[1].waitForSelector(".hw-final");
await shot(1, "text-11b-final-guest");
await sizes(1, "text-final");
// 记录面板
await p0.click("text=再来一局");
await p0.waitForSelector(".hw-seg");
await p0.click(".hw-seg >> text=语音");
await p0.waitForFunction(() => [...document.querySelectorAll(".hw-seg button.on b")].some((b) => b.textContent === "语音"));
await playGame("voice", 2);
await pages[2].keyboard.press("Escape"); // 关掉可能还开着的大图
await pages[2].click(".hw-top >> text=菜单", { timeout: 15000 }).catch(async (e) => { await pages[2].screenshot({ path: `${OUT}/zz-menu-fail.png` }); console.log("菜单打不开：", (e as Error).message.split("\n").slice(0, 8).join(" | ")); throw e; });
await shot(2, "voice-12-log");
await pages[2].click(".hw-sheet-body .hw-secondary");
console.log(problems.length ? "布局问题：\n" + problems.join("\n") : "布局检查通过");
console.log(errors.length ? "控制台报错：\n" + errors.join("\n") : "控制台零报错");
console.log("截图（" + shots.size + " 张）：", [...shots].join(", "));
await browser.close();
if (problems.length || errors.length) process.exit(1);
