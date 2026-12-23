// 画物语整局实测：一个真浏览器（房主）加几位用联机协议出牌的假玩家，从建房打到结算再来一局。
// 真的去点、去拖：点图上台、拖图直接交、点大图投票、拖选票、收回重放、刷新后接着玩、跳过演出。
// 每个阶段第一次出现时，在几种屏幕上查：横向出屏、文字溢出、牌盖住底栏或线索、按钮不在屏内；全程查控制台报错。
// 用法：npm run build，开服务器，然后（四种玩法可以同时跑，各约一分半钟）
//   HW_URL=http://127.0.0.1:3000 N=4 VARIANT=classic SHOTS=/tmp/shots npm run verify:hw-browsers
// VARIANT：classic 经典 / double 双票 / party 派对 / teams 组队；VPS：要查的屏幕；SEED：假玩家的随机数；MS：最多打多久
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";
import { Bot, random } from "./hw-bots.ts";

const URL = process.env.HW_URL ?? "http://127.0.0.1:3000", N = Number(process.env.N ?? 4), VARIANT = process.env.VARIANT ?? "classic";
const OUT = process.env.SHOTS ?? "/tmp/hw-shots", MS = Number(process.env.MS ?? 150000);
const VPS = (process.env.VPS ?? "390x844,360x640,844x390,667x375,820x1180,1440x900").split(",").map((x) => x.split("x").map(Number) as [number, number]);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? process.env.PW_EXEC ?? undefined });
const p: Page = await (await browser.newContext({ viewport: { width: VPS[0][0], height: VPS[0][1] }, hasTouch: true })).newPage();
p.setDefaultTimeout(6000);
await p.addInitScript("window.__name = (f) => f");
const problems = new Set<string>(), seen = new Set<string>(), did = new Set<string>(), t0 = Date.now();
p.on("pageerror", (e) => problems.add("页面报错 " + e.message));
p.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|404|Failed to load/.test(m.text())) problems.add("控制台 " + m.text().slice(0, 200)); });

const audit = async (name: string) => {
  const bad = await p.evaluate(() => {
    const out: string[] = [], W = document.documentElement.clientWidth, H = innerHeight, q = (s: string) => document.querySelector(s) as HTMLElement | null;
    const deco = ".hw-scene,.hw-fx,.hw-rays,.hw-toss,.hw-story-row,.hw-stamp,[aria-hidden=true]";
    if (document.documentElement.scrollWidth > W + 1) out.push("页面横向溢出 " + document.documentElement.scrollWidth);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(".hw-app *"))) {
      if (el.closest(deco)) continue;
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      if (!r.width || cs.visibility === "hidden") continue;
      if (r.right > W + 2 || r.left < -2) out.push("出屏 " + el.className + " " + (el.textContent ?? "").slice(0, 12));
      if (el.matches("button,b,span,td,small,p,em,q") && cs.display !== "inline" && cs.overflow === "visible" && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && !el.matches(".hw-face, .hw-owner")) out.push("文字溢出 " + el.tagName + "." + el.className + "「" + (el.textContent ?? "").slice(0, 14) + "」");
    }
    if (q(".hw-game") && !q(".hw-preview")) {
      const rect = (s: string) => q(s)?.getBoundingClientRect(), dock = rect(".hw-dock"), clue = rect(".hw-clue"), last = rect(".hw-players");
      const cards = Array.from(document.querySelectorAll<HTMLElement>(".hw-grid .hw-card, .hw-slot")).map((x) => x.getBoundingClientRect());
      const low = Math.max(0, ...cards.map((r) => r.bottom)), high = Math.min(9999, ...cards.map((r) => r.top)), slim = Math.min(9999, ...cards.map((r) => r.width));
      if (low > H + 1) out.push(`牌超出屏幕 ${Math.round(low)}/${H}`);
      if (dock && (dock.bottom > H + 1 || dock.height < 40)) out.push(`底栏不在屏内 ${Math.round(dock.bottom)}/${H}`);
      if (dock && low > dock.top + 3) out.push(`底栏盖住牌 ${Math.round(low)}>${Math.round(dock.top)}`);
      if (clue && high < clue.bottom - 2) out.push(`线索盖住牌 ${Math.round(clue.bottom)}>${Math.round(high)}`);
      if (clue && last && last.bottom > clue.top + 14 && last.right > clue.left && last.left < clue.right) out.push("名牌压住线索");
      if (slim < 44) out.push("牌太小 " + Math.round(slim));
    }
    return [...new Set(out)];
  });
  bad.forEach((x) => problems.add(`${name}：${x}`));
};
const bots: Bot[] = [];
const hold = (x: boolean) => bots.forEach((b) => { b.hold = x; if (!x) void b.think(); });
/** 这个画面第一次出现：停住别人，每种屏幕查一遍、截一张 */
const once = async (name: string) => {
  if (seen.has(name)) return;
  seen.add(name); hold(true);
  for (const [w, h] of VPS) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(350); await audit(`${name} ${w}×${h}`); await p.screenshot({ path: `${OUT}/${name}-${w}x${h}.jpg`, type: "jpeg", quality: 82 }); }
  await p.setViewportSize({ width: VPS[0][0], height: VPS[0][1] }); await p.waitForTimeout(400);
};
const has = (s: string) => p.locator(s).count();
const press = (s: string) => p.locator(s).first().click({ timeout: 2500 }).then(() => true, () => false);
const drag = async (from: string, i: number, to: string, j = 0) => {
  const a = await p.locator(from).nth(i).boundingBox(), b = await p.locator(to).nth(j).boundingBox();
  if (!a || !b) return;
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await p.mouse.up();
};
const MAIN = ".hw-dock .hw-primary:not([disabled])";

await p.goto(URL + "/?game=hw"); await p.waitForSelector(".hw-form"); await p.waitForTimeout(600); await once("00入口");
await p.fill(".hw-form input", "小红"); await p.click("text=创建房间"); await p.waitForSelector(".hw-code");
const code = (await p.textContent(".hw-code b"))!.trim(), r = random(Number(process.env.SEED ?? 5));
if (VARIANT !== "classic") { await p.click(`.hw-seg.two >> text=${{ double: "双票", party: "派对", teams: "组队" }[VARIANT]}`); await p.waitForTimeout(300); }
for (let i = 0; i < 12; i++) { const c = parseInt((await p.textContent(".hw-stepper span"))!); if (c === N) break; await p.click(c < N ? '[aria-label^="增加"]' : '[aria-label^="减少"]'); await p.waitForTimeout(200); }
const names = ["阿明", "大黄先生", "青青", "老周", "米粒", "阿豆", "七七", "毛毛", "小鱼", "阿杰", "糖糖"];
for (let i = 1; i < N; i++) bots.push(await Bot.join(URL, code, names[i - 1], r));
await once("01候场"); hold(false);
await p.click("text=20 分"); for (const b of bots) await b.act({ type: "READY" });
await p.click("text=我准备好了"); await p.click("text=发牌开局"); await p.waitForSelector(".hw-game");

let rounds = 0, over = false;
while (Date.now() - t0 < MS) {
  await p.waitForTimeout(80);
  if (await has(".hw-final")) { over = true; break; }
  if (await has(".phase-tell .hw-input")) {
    if (!seen.has("10说书")) await p.waitForTimeout(1500);
    await once("10说书");
    if (await has(".hw-hand .hw-card")) {
      if (!did.has("拖图上台")) { await drag(".hw-hand .hw-card", 1, ".hw-slot"); await p.waitForTimeout(400); if (await has(".hw-slot.full")) did.add("拖图上台"); if (await press(".hw-undo")) { await p.waitForTimeout(300); if (!(await has(".hw-slot.full"))) did.add("放回手里"); } }
      await press(".hw-hand .hw-card"); await p.waitForTimeout(300);
    }
    await p.fill(".hw-input input", "回不去的夏天"); await once("11说书选好"); await press(MAIN); hold(false); await p.waitForTimeout(250);
  } else if (await has(".phase-tell .hw-think")) {
    if (!seen.has("12等说书")) { hold(true); await p.waitForTimeout(1500); if (await has(".phase-tell .hw-think")) await once("12等说书"); hold(false); }
  } else if (await has(".phase-submit .hw-dock .hw-primary")) {
    if (!seen.has("20交图")) { hold(true); await p.waitForTimeout(600); await once("20交图"); }
    const k = await has(".hw-slot");
    if (k === 1 && !did.has("拖图直接交")) { await drag(".hw-hand .hw-card", 2, ".hw-slot"); await p.waitForTimeout(700); if (!(await has(".phase-submit .hw-dock .hw-primary"))) did.add("拖图直接交"); }
    else { for (let i = 0; i < k; i++) { await press(`.hw-hand .hw-card >> nth=${i}`); await p.waitForTimeout(250); } await once("21交图选好"); await press(MAIN); }
    hold(false); await p.waitForTimeout(250);
  } else if (await has(".phase-vote .hw-tray [data-token]")) {
    if (!seen.has("30投票")) { hold(true); await p.waitForTimeout(3600); await once("30投票"); }
    const free = ".hw-cell:not(.mine) .hw-card", n = await has(free);
    if (!did.has("拖选票") && rounds < 3) { await drag(".hw-tray [data-token]", 0, free, 1); await p.waitForTimeout(400); if (await has(".hw-ballots")) did.add("拖选票"); if (await press(".hw-ballots .hw-ballot")) { await p.waitForTimeout(300); if (!(await has(".hw-ballots"))) did.add("收回选票"); } }
    for (let g = 0; g < 3 && await has(".hw-tray [data-token]"); g++) {
      await press(`${free} >> nth=${(rounds + g) % n}`); await p.waitForTimeout(250);
      if (await has(".hw-preview")) { await once("31看大图"); if (await press(".hw-preview-actions .hw-primary")) did.add("大图投票"); } else did.add("点图投票");
      await p.waitForTimeout(250);
    }
    await once("32放好票"); if (await press(MAIN)) await p.waitForTimeout(300);
    if (!did.has("刷新接着玩")) { await p.reload(); await p.waitForSelector(".hw-game"); did.add("刷新接着玩"); }
    hold(false);
  } else if (await has(".phase-reveal")) {
    if (rounds > 0) { if (await press("text=跳过演出")) did.add("跳过演出"); }
    else await p.locator("text=跳过演出").waitFor({ state: "detached", timeout: 25000 });
    if (!(await has(".phase-reveal"))) continue;
    if (!seen.has("40揭晓")) { hold(true); await p.waitForTimeout(700); await once("40揭晓"); if (await press(".hw-mygain")) { await p.waitForTimeout(400); await once("41得分明细"); await press("text=关闭明细"); await p.waitForTimeout(250); } }
    if (await press(MAIN)) rounds++;
    hold(false); await p.waitForTimeout(250);
  }
}
if (!over) problems.add(`${MS / 1000} 秒内没有打完（打了 ${rounds} 轮）`);
else {
  await p.waitForTimeout(3300); await once("50结算"); await p.screenshot({ path: `${OUT}/50结算-整页.jpg`, type: "jpeg", fullPage: true });
  await press("text=再来一局"); await p.waitForSelector(".hw-lobby, .hw-game").then(() => did.add("再来一局"), () => problems.add("再来一局没有反应"));
}
const must = ["刷新接着玩", "跳过演出", "再来一局", "收回选票", "拖选票"];
must.filter((x) => over && !did.has(x)).forEach((x) => problems.add("没做成：" + x));
bots.forEach((b) => b.socket.close()); await browser.close();
console.log(`${VARIANT} ${N} 人，${rounds} 轮，${Math.round((Date.now() - t0) / 1000)} 秒；操作：${[...did].join("、")}`);
console.log(problems.size ? "问题：\n" + [...problems].join("\n") : "PASS");
process.exit(problems.size ? 1 : 0);
