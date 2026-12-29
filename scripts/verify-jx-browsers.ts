// JinxO 整局实测：两个真浏览器（房主、普通玩家）加几位用联机协议出手的假玩家，从建房打到领奖台再来一局。
// 真的去点、去写、去拖：点格子写、直接写、拖着换位置、点两下喊、往上拖着喊、认领、质疑、投票、刷新后接着玩。
// 每个画面第一次出现时，在几种屏幕上查：横向出屏、文字溢出、格子和底栏不在屏内、互相盖住；全程查控制台报错。
// 用法：npm run build，开服务器，然后
//   JX_URL=http://127.0.0.1:3000 N=4 SHOTS=/tmp/shots npx tsx scripts/verify-jx-browsers.ts
// N：几个人；PARTY=1：从派对房进；VPS：要查的屏幕；SEED：假玩家的随机数；MS：最多打多久
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";
import { Bot, pick3, random } from "./jx-bots.ts";

const URL = process.env.JX_URL ?? "http://127.0.0.1:3000", N = Number(process.env.N ?? 4), OUT = process.env.SHOTS ?? "/tmp/jx-shots", PARTY = process.env.PARTY === "1", MS = Number(process.env.MS ?? 170000);
const VPS = (process.env.VPS ?? "390x844,360x640,844x390,820x1180,1440x900").split(",").map((x) => x.split("x").map(Number) as [number, number]);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? process.env.PW_EXEC ?? undefined });
const problems = new Set<string>(), seen = new Set<string>(), did = new Set<string>(), t0 = Date.now(), r = random(Number(process.env.SEED ?? 7)), bots: Bot[] = [];
const open = async (who: string) => {
  const p = await (await browser.newContext({ viewport: { width: VPS[0][0], height: VPS[0][1] }, hasTouch: true })).newPage();
  p.setDefaultTimeout(6000);
  await p.addInitScript("window.__name = (f) => f");
  p.on("pageerror", (e) => problems.add(who + "页面报错 " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|404|Failed to load/.test(m.text())) problems.add(who + "控制台 " + m.text().slice(0, 200)); });
  return p;
};
const audit = async (p: Page, name: string) => {
  const bad = await p.evaluate(() => {
    const out: string[] = [], W = document.documentElement.clientWidth, H = innerHeight, q = (s: string) => document.querySelector(s) as HTMLElement | null;
    if (document.documentElement.scrollWidth > W + 1) out.push("页面横向溢出 " + document.documentElement.scrollWidth);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(".jx-app *"))) {
      if (el.closest(".jx-scene,.jx-fx,.jx-toss,.jx-show,.jx-roundcard,svg,[aria-hidden=true]")) continue;
      const b = el.getBoundingClientRect(), cs = getComputedStyle(el);
      if (!b.width || cs.visibility === "hidden") continue;
      if (b.right > W + 2 || b.left < -2) out.push("出屏 " + el.className + " " + (el.textContent ?? "").slice(0, 12));
      if (el.matches("button,b,span,td,small,p,em,h2,li") && cs.display !== "inline" && cs.overflow === "visible" && el.clientWidth > 0 && (el.scrollWidth > el.clientWidth + 3) && !el.matches(".jx-cell,.jx-face,.jx-cell *,.auto,.jx-tabs *")) out.push("文字溢出 " + el.tagName + "." + el.className + " 「" + (el.textContent ?? "").slice(0, 14) + "」");
      if (el.matches(".jx-word") && el.scrollHeight > (el.parentElement!.clientHeight + 2)) out.push("格子里的字装不下 " + el.textContent);
      if (el.matches(".jx-name") && el.scrollHeight > el.clientHeight + 2) out.push("名字被截断 " + el.textContent);
    }
    if (q(".jx-game") && !q(".jx-sheet")) {
      const rect = (s: string) => q(s)?.getBoundingClientRect(), dock = rect(".jx-main > .jx-dock"), board = rect(q(".tight") ? ".jx-boardbox .jx-grid" : ".jx-boardbox .jx-board"), stage = rect(".jx-stage"), wide = !!q(".jx-game.wide");
      if (dock && dock.bottom > H + 1) out.push(`底栏超出屏幕 ${Math.round(dock.bottom)}/${H}`);
      if (board && board.bottom > H + 1) out.push(`答题板超出屏幕 ${Math.round(board.bottom)}/${H}`);
      if (board && dock && !wide && board.bottom > dock.top + 3) out.push("底栏盖住答题板");
      const inner = Array.from(q(".jx-stage")?.children ?? []).filter((x) => !x.matches(".jx-show")).map((x) => x.getBoundingClientRect()).filter((x) => x.height > 0);
      const low = Math.max(0, ...inner.map((x) => x.bottom)), high = Math.min(9999, ...inner.map((x) => x.top));
      if (stage && low > stage.bottom + 5) out.push(`台子上的东西压到下面 ${Math.round(low - stage.bottom)}`);
      if (stage && high < stage.top - 5) out.push(`台子上的东西顶到上面 ${Math.round(stage.top - high)}`);
      const cell = rect(".jx-boardbox .jx-cell"); if (cell && (cell.width < 50 || cell.height < 28)) out.push(`格子太小 ${Math.round(cell.width)}×${Math.round(cell.height)}`);
      const small = Array.from(document.querySelectorAll<HTMLElement>(".jx-dock button, .jx-stage button")).find((x) => x.getBoundingClientRect().height < 32); if (small) out.push("按钮太矮 " + small.textContent);
    }
    return [...new Set(out)];
  });
  bad.forEach((x) => problems.add(`${name}：${x}`));
};
const hold = (x: boolean) => bots.forEach((b) => { b.hold = x; if (!x) void b.think(); });
/** 这个画面第一次出现：停住别人，每种屏幕查一遍、截一张 */
const once = async (p: Page, name: string, wait = 500) => {
  if (seen.has(name)) return;
  seen.add(name); hold(true); await p.waitForTimeout(wait);
  for (const [w, h] of VPS) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(280); await audit(p, `${name} ${w}×${h}`); await p.screenshot({ path: `${OUT}/${name}-${w}x${h}.jpg`, type: "jpeg", quality: 82 }); }
  await p.setViewportSize({ width: VPS[0][0], height: VPS[0][1] }); await p.waitForTimeout(250);
};
const has = (p: Page, s: string) => p.locator(s).count();
const press = (p: Page, s: string) => p.locator(s).first().click({ timeout: 2000 }).then(() => true, () => false);
const drag = async (p: Page, from: string, to: string) => {
  const a = await p.locator(from).first().boundingBox(), b = await p.locator(to).first().boundingBox();
  if (!a || !b) return;
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 7 }); await p.mouse.up();
};
const MAIN = ".jx-main > .jx-dock .jx-main-btn:not([disabled])", FREE = "button.jx-cell.empty";

const A = await open("房主"), B = await open("玩家"), who = new Map([[A, "房主"], [B, "玩家"]]);
const names = ["阿明", "大黄先生", "青青", "Christopher", "米粒", "阿豆"];
if (PARTY) {
  // 派对房：站内点进文字房，房主选 JinxO 开局，大家被带进同一桌
  const enter = async (p: Page, url: string, name: string) => {
    await p.addInitScript((n) => localStorage.setItem("zl:nickname", n), name); await p.goto(url);
    await p.waitForSelector(".party-lobby, [role=radio], input[type=radio]");
    if (!(await has(p, ".party-lobby"))) { await p.getByRole("radio", { name: /文字房/ }).check(); await p.getByRole("button", { name: /文字房/ }).last().click(); await p.waitForSelector(".party-lobby"); }
  };
  await enter(A, URL + "/?party=new&choose=1", "小红");
  const party = new globalThis.URL(A.url()).searchParams.get("party")!;
  await enter(B, `${URL}/?party=${party}`, "起名字好难啊啊");
  for (let i = 2; i < N; i++) bots.push(await Bot.party(URL, party, names[i - 2], r));
  await A.click('.party-games button[data-game="jx"]'); await A.click(".party-detail .party-start-button");
  for (const p of [A, B]) await p.waitForSelector(".jx-lobby, .jx-game");
  await once(A, "01候场-房主"); await once(B, "01候场-玩家"); hold(false);
} else {
  await A.goto(URL + "/?game=jx"); await A.waitForSelector(".jx-form"); await once(A, "00入口");
  await A.fill(".jx-form input", "小红"); await A.click("text=创建房间"); await A.waitForSelector(".jx-code");
  const code = (await A.textContent(".jx-code b"))!.trim();
  for (let i = 4; i < N; i++) { await A.click('[aria-label="增加座位"]'); await A.waitForTimeout(200); }
  await B.goto(`${URL}/?game=jx&room=${code}`); await B.fill(".jx-form input", "起名字好难啊啊"); await B.click("text=坐进房间"); await B.waitForSelector(".jx-lobby");
  for (let i = 2; i < N; i++) bots.push(await Bot.join(URL, code, names[i - 2], r));
}
for (const b of bots) if (b.s && !b.s.view && !b.s.players[b.s.mySeat!]?.ready) await b.act({ type: "READY" });
for (const p of [B, A]) if (await has(p, "text=我准备好了")) await p.click("text=我准备好了");
await A.click(".jx-dock >> text=开始"); await A.waitForSelector(".jx-game"); await B.waitForSelector(".jx-game");
if (PARTY) { await B.reload(); await B.waitForSelector(".jx-game", { timeout: 9000 }).then(() => did.add("派对房刷新回座"), () => problems.add("派对房刷新后没回到牌桌")); }

/** 走一步；没事可做返回 false */
const step = async (p: Page): Promise<boolean> => {
  const w = who.get(p)!;
  if (await has(p, ".jx-show")) return false;
  if (await has(p, ".phase-choose .jx-options button:not([disabled])")) {
    await once(p, "10选话题-轮到我", 900);
    if (!did.has("换卡")) { if (await press(p, "text=都不想写")) did.add("换卡"); await p.waitForTimeout(600); }
    await press(p, ".jx-options button:not([disabled])"); hold(false); return true;
  }
  if (await has(p, ".phase-write .jx-field input")) {
    const t = Number((await p.textContent(".jx-topic small"))!.match(/\d/)![0]) - 1, words = pick3(t, r);
    if (!did.has("直接写") && w === "房主") {
      await p.fill(".jx-field input", words[0]); if (await has(p, ".jx-cell.draft")) did.add("直接写");
      await p.press(".jx-field input", "Enter"); await p.keyboard.type(words[1]); await p.keyboard.press("Enter"); await p.keyboard.type(words[2]); await p.waitForTimeout(150);
      if (await has(p, ".jx-cell.draft") === 3) did.add("回车接着写");
      const was = await p.locator(".jx-cell.draft").first().textContent();
      await drag(p, ".jx-cell.draft", ".jx-cell.empty >> nth=3"); await p.waitForTimeout(250);
      if ((await p.locator(".jx-cell.draft").first().textContent()) !== was) did.add("拖着换位置");
      await p.reload(); await p.waitForSelector(".jx-cell.draft"); if (await has(p, ".jx-cell.draft") === 3) did.add("刷新后草稿还在");
    } else for (const x of words) { await press(p, FREE + ":not(.draft)"); await p.fill(".jx-field input", x); }
    if (!seen.has("键盘")) { // 手机键盘弹出来：可用高度只剩一半
      seen.add("键盘"); hold(true);
      for (const [w, h] of [[390, 440], [360, 340]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300); await audit(p, `键盘弹出 ${w}×${h}`); await p.screenshot({ path: `${OUT}/键盘弹出-${w}x${h}.jpg`, type: "jpeg", quality: 82 }); }
      await p.setViewportSize({ width: VPS[0][0], height: VPS[0][1] }); await p.waitForTimeout(200);
    }
    await once(p, "11写答案-写好"); await p.waitForTimeout(80); await press(p, MAIN); hold(false); await p.waitForTimeout(200); return true;
  }
  if (await has(p, ".phase-call .jx-cell.hot")) {
    await once(p, "20轮到我喊");
    if (!did.has("拖着喊")) { await drag(p, ".jx-cell.hot", ".jx-stage"); did.add("拖着喊"); }
    else if (!did.has("点两下喊")) { await press(p, ".jx-cell.hot"); await p.waitForTimeout(120); await press(p, ".jx-cell.picked"); did.add("点两下喊"); }
    else { await press(p, ".jx-cell.hot"); await once(p, "21选好要喊的", 200); await press(p, MAIN); }
    hold(false); await p.waitForTimeout(150); return true;
  }
  if (await has(p, ".phase-call .jx-dock >> text=没有能喊的了")) { await press(p, MAIN); return true; }
  if (await has(p, ".jx-claim-votes")) {
    const fresh = p.locator(".jx-claim-actions").filter({hasNot:p.locator('[aria-pressed="true"]')}).first();
    if (await fresh.count()) {
      await once(p, "24投票"); await fresh.getByRole("button",{name:r()<0.5 ? "算一样" : "不算",exact:true}).click();
      did.add("投票"); hold(false); return true;
    }
    return false;
  }
  if (await has(p, ".phase-vote .jx-ballot")) { await once(p, "24投票"); if (await press(p, r() < 0.5 ? "text=算一样" : "text=不算")) did.add("投票"); hold(false); return true; }
  if (await has(p, ".phase-match")) {
    if (await has(p, "text=不一样吧") && (!did.has("质疑") || !did.has("投票"))) { await once(p, "23有人认领"); if (await press(p, "text=不一样吧")) did.add("质疑"); hold(false); return true; }
    if (await has(p, "text=看完了，继续")) { await once(p, "25等我确认"); await press(p, MAIN); hold(false); return true; }
    if (await has(p, "text=我没写这个")) {
      await once(p, "22别人喊");
      if (!did.has("认领") || r() < 0.08) {
        if (!did.has("误滑不认领")) {
          hold(true);
          // 往上滑超过110像素，但故意在舞台外松手；不能因此认领。
          const start = await p.locator(".jx-cell.hot").first().boundingBox();
          if (!start) throw Error("没有可认领格");
          await p.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
          await p.mouse.down();
          await p.mouse.move(1, 1, { steps: 7 });
          await p.mouse.up(); await p.waitForTimeout(250);
          if (await has(p, "text=我没写这个") && !(await has(p, ".jx-cell.picked"))) did.add("误滑不认领");
          else problems.add("误滑产生了认领/选中");
          // 有效目标拖选：依然等待明确按钮，不自动提交。
          await drag(p, ".jx-cell.hot", ".jx-stage"); await p.waitForTimeout(250);
          if ((await has(p, ".jx-cell.picked")) && (await has(p, MAIN))) did.add("拖选待确认");
          else problems.add("有效拖选未等待确认");
          await once(p, "22拖选待确认", 150);
        } else await press(p, ".jx-cell.hot");
        await p.waitForTimeout(100); await once(p, "22认领选好", 150); if (await press(p, MAIN)) did.add("认领");
      }
      else await press(p, MAIN);
      hold(false); return true;
    }
  }
  if (await has(p, ".phase-round_end .jx-rank")) {
    if (await has(p, "text=看总成绩")) { await once(p, `31第三轮成绩-${w}`, 1800); if (await press(p, MAIN)) did.add("第三轮先看成绩"); hold(false); return true; }
    if (await has(p, MAIN)) { await once(p, `30本轮成绩-${w}`, 1800); await press(p, MAIN); hold(false); return true; }
  }
  return false;
};
let early = false, over = false, shows: Record<string, number> = {}, lastShow = "", tick = 0;
while (Date.now() - t0 < MS) {
  if (PARTY && !(await has(A, ".jx-final")) && await has(A, ".party-result")) early = true;
  if (await has(A, ".jx-final") && await has(B, ".jx-final")) { over = true; break; }
  const kind = await A.evaluate(() => ["none", "many", "jinx"].find((k) => document.querySelector(".jx-show." + k)) ?? "");
  if (kind && kind !== lastShow) {
    shows[kind] = (shows[kind] ?? 0) + 1;
    if (shows[kind] === 1) { hold(true); for (let i = 0; i < 9; i++) { await A.screenshot({ path: `${OUT}/演出-${kind}-${i}.jpg`, type: "jpeg", quality: 75 }); await A.waitForTimeout(110); } hold(false); }
  }
  lastShow = kind;
  if (!did.has("看别人的板") && await has(B, ".jx-call.idle")) { await press(B, ".jx-seats li:not(.me) button"); await B.waitForTimeout(300); if (await has(B, ".jx-sheet .jx-board")) { did.add("看别人的板"); await once(B, "27看别人的板", 200); } await press(B, "text=关闭"); }
  const a = await step(A), b = await step(B);
  if (!a && !b) {
    if (await has(B, ".phase-choose .jx-options")) await once(B, "12等别人选话题", 900);
    if (await has(B, ".phase-call .jx-call.idle:not(.mine)")) await once(B, "26等别人喊");
    hold(false); await A.waitForTimeout(60);
    if (++tick % 40 === 0) bots.forEach((x) => void x.think());
  }
}
if (!over) { problems.add(`${MS / 1000} 秒内没有打完`); await A.screenshot({ path: OUT + "/卡住-房主.png" }); await B.screenshot({ path: OUT + "/卡住-玩家.png" }); }
else {
  await A.waitForTimeout(2600); await once(A, "50总成绩-房主"); await once(B, "50总成绩-玩家");
  if (PARTY) {
    if (early) problems.add("派对总结算抢在领奖台前面弹出来了");
    await A.waitForSelector(".party-result", { timeout: 20000 }).then(() => did.add("派对总结算"), () => problems.add("派对总结算没出来"));
    for (const [p, w] of [[A, "房主"], [B, "玩家"]] as const) await once(p, "60派对结算-" + w);
  } else {
    await press(A, ".jx-tabs button"); await A.waitForTimeout(300); await A.screenshot({ path: `${OUT}/50总成绩-整页.jpg`, type: "jpeg", fullPage: true });
    await press(A, "text=再来一局"); await A.waitForSelector(".jx-lobby").then(() => did.add("再来一局"), () => problems.add("再来一局没有反应"));
  }
}
["直接写", "回车接着写", "拖着换位置", "刷新后草稿还在", "拖着喊", "点两下喊", "认领", "误滑不认领", "拖选待确认", "看别人的板", "第三轮先看成绩", PARTY ? "派对总结算" : "再来一局", ...(N >= 6 ? ["投票"] : [])].filter((x) => over && !did.has(x)).forEach((x) => problems.add("没做成：" + x));
bots.forEach((b) => b.socket.close()); await browser.close();
console.log(`${N} 人，${Math.round((Date.now() - t0) / 1000)} 秒；演出 ${JSON.stringify(shows)}；操作：${[...did].join("、")}`);
console.log(problems.size ? "问题：\n" + [...problems].join("\n") : "PASS");
process.exit(problems.size ? 1 : 0);
