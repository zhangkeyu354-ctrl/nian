// 双胞胎整局实测：一个真浏览器（房主）加电脑玩家，从建房打到颁奖再来一局。
// 真的去点、去拉毛线：点两张系一对、拉一根线系一对、点开拆掉、换搭档、拖苹果、长按看大图、刷新接着玩。
// 每个阶段第一次出现时，在几种屏幕上查：横向出屏、文字溢出、照片被底栏或名牌盖住、按钮不在屏内；全程查控制台报错。
// 用法：npm run build，开服务器，然后（几种人数可以同时跑，各约一分钟；跑的时候别重新 build）
//   TW_URL=http://127.0.0.1:3000 N=4 SHOTS=/tmp/shots npm run verify:tw-browsers
// 云端要加 PW_CHROME=/opt/pw-browsers/chromium。PARTY=1 从派对房进。VPS：要查的屏幕。
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";

const URL = process.env.TW_URL ?? "http://127.0.0.1:3000", N = Number(process.env.N ?? 4), OUT = process.env.SHOTS ?? "/tmp/tw-shots";
const VPS = (process.env.VPS ?? "390x844,360x640,844x390,820x1180,1440x900").split(",").map((x) => x.split("x").map(Number) as [number, number]);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? process.env.PW_EXEC ?? undefined });
const p: Page = await (await browser.newContext({ viewport: { width: VPS[0][0], height: VPS[0][1] }, hasTouch: true })).newPage();
p.setDefaultTimeout(8000);
await p.addInitScript("window.__name = (f) => f");
const problems = new Set<string>(), seen = new Set<string>(), did = new Set<string>(), t0 = Date.now();
p.on("pageerror", (e) => problems.add("页面报错 " + e.message));
p.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|404|Failed to load/.test(m.text())) problems.add("控制台 " + m.text().slice(0, 200)); });

process.on("uncaughtException", async (e) => { console.log("卡住：" + e.message.split("\n").slice(0, 3).join(" ") + "\n" + [...problems].join("\n")); await p.screenshot({ path: `${OUT}/99卡住.jpg`, type: "jpeg" }).catch(() => {}); process.exit(1); });

const audit = async (name: string) => (await p.evaluate(() => {
  const out: string[] = [], W = document.documentElement.clientWidth, app = document.querySelector(".tw-app")!, floor = Math.min(innerHeight, app.classList.contains("tw-game") ? app.getBoundingClientRect().bottom : 1e9);
  if (document.documentElement.scrollWidth > W + 1) out.push("页面横向溢出 " + document.documentElement.scrollWidth);
  const box = (e: Element) => e.getBoundingClientRect(), all = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s)).filter((e) => box(e).width);
  for (const e of all(".tw-app *")) {
    if (e.closest("svg,[aria-hidden=true],.tw-wool")) continue;
    const r = box(e), cs = getComputedStyle(e);
    if (!e.getAnimations().some((a) => a.playState === "running") && (r.right > W + 2 || r.left < -2)) out.push("出屏 " + e.className + " " + (e.textContent ?? "").slice(0, 12));
    if (e.matches("button,b,span,td,small,p,em,h2") && cs.display !== "inline" && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && !e.matches(".tw-tile,.tw-basket,.tw-pface,.tw-ans")) out.push(`文字溢出 ${e.tagName}.${e.className}「${(e.textContent ?? "").slice(0, 14)}」`);
    if (e.matches(".tw-pname,.tw-solo-who") && e.scrollHeight > e.clientHeight + 3) out.push(`字被切掉 ${e.className}「${e.textContent}」`);
  }
  if (app.classList.contains("tw-game")) {
    const dock = all(".tw-dock")[0], tops = all(".tw-people")[0], d = dock && box(dock);
    if (!d || d.bottom > floor + 1 || d.height < 40) out.push("底栏不在屏内 " + (d && Math.round(d.bottom)) + "/" + floor);
    for (const e of all(".tw-tile,.tw-basket,.tw-photo,.tw-stamp,.tw-solos li,.tw-hit-who li")) {
      const r = box(e);
      if (d && r.bottom > d.top + 5 && r.right > d.left + 5 && r.left < d.right - 5) out.push(`底栏盖住 ${e.className} ${Math.round(r.bottom)}>${Math.round(d.top)}`);
      if (tops && r.top < box(tops).bottom - 4) out.push("压到名牌 " + e.className);
      if (r.bottom > floor + 1) out.push("超出屏幕 " + e.className);
      if (e.matches(".tw-tile") && r.width < 62) out.push("照片太小 " + Math.round(r.width));
    }
  }
  return [...new Set(out)];
})).forEach((x) => problems.add(`${name}：${x}`));
/** 这个画面第一次出现：每种屏幕查一遍、截一张 */
const once = async (name: string, views = VPS) => {
  if (seen.has(name)) return;
  seen.add(name);
  for (const [w, h] of views) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(260); if (name === "16等人" && !(await has(".phase-pairing"))) break; await audit(`${name} ${w}×${h}`); await p.screenshot({ path: `${OUT}/${name}-${w}x${h}.jpg`, type: "jpeg", quality: 82 }); }
  await p.setViewportSize({ width: VPS[0][0], height: VPS[0][1] }); await p.waitForTimeout(250);
};
const has = (s: string) => p.locator(s).count(), tile = (i: number) => p.locator(`[data-slot="${i}"]`);
const mid = async (s: ReturnType<typeof tile>) => { const b = (await s.boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const; };
const drag = async (a: ReturnType<typeof tile>, b: ReturnType<typeof tile>, shot?: string) => {
  const [x, y] = await mid(a), [u, w] = await mid(b);
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move((x + u) / 2, (y + w) / 2, { steps: 5 });
  if (shot) await p.screenshot({ path: `${OUT}/${shot}.jpg`, type: "jpeg", quality: 82 });
  await p.mouse.move(u, w, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(150);
};
const tied = () => has(".tw-tile.tied"), check = (ok: boolean, what: string) => (ok ? did.add(what) : problems.add("没做成：" + what));

await p.goto(URL + "/?game=tw"); await p.waitForSelector(".tw-form"); await p.waitForTimeout(700); await once("00入口");
await p.fill(".tw-form input", "爱吃草莓的小红同学"); await p.click("text=创建房间"); await p.waitForSelector(".tw-code");
for (let i = 4; i < N; i++) { await p.click('[aria-label="增加人数"]'); await p.waitForTimeout(150); }
if (N < 4) await p.click('[aria-label="减少人数"]');
for (let i = 1; i < N; i++) { await p.locator("text=加人机").first().click(); await p.waitForTimeout(180); }
await once("01候场");
await p.click("button:text-is('准备')"); await p.click("button:text-is('开始')"); await p.waitForSelector(".tw-grid");
await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/09开场.jpg`, type: "jpeg" }); await p.waitForTimeout(1900);

for (let round = 1; round <= 4; round++) {
  await p.waitForSelector(".phase-pairing .tw-grid", { timeout: 15000 }); if (round > 1) await p.waitForTimeout(1900);
  if (round === 1) {
    await once("10配对");
    await tile(0).click(); check(await has(".tw-tile.picked") === 1, "点一张选中"); await tile(1).click(); await p.waitForTimeout(120); check(await tied() === 2, "点两张系一对");
    await drag(tile(2), tile(6), "11拉毛线"); check(await tied() === 4, "拉一根线系一对");
    await tile(2).click(); await p.waitForTimeout(120); check(await tied() === 2, "点系好的图拆开");
    await drag(tile(2), tile(3)); await drag(tile(4), tile(0)); check(await tied() === 4 && !(await tile(1).getAttribute("class"))!.includes("tied"), "拉到别的图上换搭档");
    await drag(p.locator(".tw-basket"), tile(10)); check(!!(await has('[data-slot="10"].rotten')), "拖苹果做记号");
    const [x, y] = await mid(tile(5)); await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(600); await p.mouse.up(); check(!!(await has(".tw-zoom")), "长按看大图");
    await once("12大图", VPS.slice(0, 3)); await p.click("text=关闭大图"); check(await tied() === 4, "看完大图不误触");
    await p.click("text=菜单"); await once("13菜单", VPS.slice(0, 3)); await p.click("text=关闭菜单");
    await p.waitForTimeout(700); await p.reload(); await p.waitForSelector(".tw-tile.tied"); check(await tied() === 4, "刷新后还在");
    await tile(1).click(); await tile(5).click(); await tile(6).click(); await tile(7).click(); await once("14配了四对");
    await tile(8).click(); await tile(9).click(); await p.waitForTimeout(700); check(!!(await has('[data-slot="10"].rotten')) && await tied() === 10, "剩下的成为烂苹果");
    await tile(10).click(); await tile(9).click(); await p.waitForTimeout(400); check(!!(await has('[data-slot="8"].rotten')) && await tied() === 10, "满五对后还能换搭档"); await once("15配满");
  } else for (let k = 0; k < 5; k++) { await tile(k * 2).click(); await tile(k * 2 + 1).click(); }
  await p.click("text=就这么配，提交"); await p.waitForTimeout(500);
  if (round === 1 && await has(".phase-pairing")) await once("16等人", VPS.slice(0, 2));
  await p.waitForSelector(".phase-reveal", { timeout: 60000 });
  if (round === 1) {
    // 第一轮让它自己往下亮，数一数每一步都看得到
    await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/20收图.jpg`, type: "jpeg" });
    const kinds: string[] = [];
    for (let i = 0; i < 1200 && await has(".phase-reveal"); i++) {
      const now = await p.evaluate(() => { const s = document.querySelector(".tw-spot")?.firstElementChild, on = document.querySelectorAll(".tw-steps .on").length, all = document.querySelectorAll(".tw-steps i").length; return s ? { c: s.className.trim(), on, all } : null; });
      if (now && kinds[kinds.length - 1] !== now.on + now.c) { kinds.push(now.on + now.c); if (now.on === now.all) did.add("最后一组停得住"); }
      const what = now?.c.startsWith("tw-solos") ? "21独一份" : now?.c.includes("tw-hit apple") ? "23撞上烂苹果" : now?.c.startsWith("tw-hit") ? "22撞上一对" : "";
      if (what && !seen.has(what)) { await p.waitForTimeout(what[1] === "1" ? 1700 : 2100); if (await has(what[1] === "1" ? ".tw-solos" : ".tw-stamp")) await once(what); }
      await p.waitForTimeout(100);
    }
    check(did.has("最后一组停得住"), "最后一组停得住");
  } else { await p.waitForTimeout(500); await p.click("text=跳到本轮结算"); did.add("跳过揭晓"); }
  await p.waitForSelector(".phase-round_end"); await p.waitForTimeout(700); await once("30本轮结算");
  if (round === 1) { await p.locator(".tw-ans.hit, .tw-ans").first().click(); await p.waitForTimeout(250); check(!!(await has(".tw-ans.focus")), "点一对看谁也这么系"); }
  await p.click(round < 4 ? "text=看完了，下一轮" : "text=看完了，去颁奖");
}
await p.waitForSelector(".tw-final", { timeout: 15000 }); await p.waitForTimeout(3600); await once("50颁奖");
await p.evaluate(() => { const e = document.querySelector(".tw-final .tw-scroll")!; e.scrollTop = e.scrollHeight; }); await p.waitForTimeout(250); await once("51回看");
await p.click("text=再来一局"); await p.waitForSelector(".tw-lobby, .tw-grid").then(() => did.add("再来一局"), () => problems.add("再来一局没有反应"));
await browser.close();
console.log(`${N} 人，${Math.round((Date.now() - t0) / 1000)} 秒；做成了：${[...did].join("、")}`);
console.log(problems.size ? "问题：\n" + [...problems].join("\n") : "PASS");
process.exit(problems.size ? 1 : 0);
