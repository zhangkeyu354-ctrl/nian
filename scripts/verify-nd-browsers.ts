// 脑洞量表整局实测：两个真浏览器加几位用联机协议出手的假玩家，从建房打到结算再来一局。
// 真的去点、去拖、去按住：选题、换题、写卡、拿回来改、刷新后草稿还在、拖着排、点两张对调、按住锁定、逐张翻、连着翻、快放、专家玩法猜数字。
// 每个画面第一次出现时，在几种屏幕上查：整页能不能滚、有没有出屏、文字放不放得下、底栏挡没挡住卡；全程查网页报错和有没有提前收到别人的回答。
// 自己开服务器。用法：npm run build，然后（几份可以同时跑，PORT 要不同）
//   N=6 SHOTS=/tmp/shots PORT=3441 npm run verify:nd-browsers
// N 人数 4–9；EXPERT=1 专家玩法；NAMING=1 点名翻牌；VPS 要查的屏幕；PW_CHROME 浏览器位置
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium, type Page } from "playwright";
import { NdBot } from "./nd-bots.ts";

const N = Number(process.env.N ?? 6), EXPERT = process.env.EXPERT === "1", NAMING = process.env.NAMING === "1", PORT = process.env.PORT ?? "3441", OUT = process.env.SHOTS ?? "/tmp/nd-shots", URL = `http://127.0.0.1:${PORT}`;
const VPS = (process.env.VPS ?? "390x844,360x640,844x390,820x1180,1440x900").split(",").map((x) => x.split("x").map(Number) as [number, number]);
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT, ND_DATA_DIR: `${OUT}/rooms-${PORT}` }, stdio: "ignore" });
process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 80 && !(await fetch(URL + "/api/health").then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 250));
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? process.env.PW_EXEC ?? undefined }), problems = new Set<string>(), did = new Set<string>(), seen = new Set<string>(), t0 = Date.now();
const open = async () => {
  const c = await browser.newContext({ viewport: { width: VPS[0][0], height: VPS[0][1] }, hasTouch: true }); await c.addInitScript("window.__name = (f) => f");
  const p = await c.newPage(); p.setDefaultTimeout(7000);
  p.on("pageerror", (e) => problems.add("页面报错 " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|404|Failed to load|vibrate/.test(m.text())) problems.add("控制台 " + m.text().slice(0, 200)); });
  return p;
};
const audit = (p: Page) => p.evaluate(() => {
  const out: string[] = [], W = innerWidth, H = innerHeight, game = !!document.querySelector(".nd-game");
  if (document.documentElement.scrollWidth > W + 1) out.push("页面横向溢出");
  if (game && document.documentElement.scrollHeight > H + 1) out.push(`牌桌能上下滚 ${document.documentElement.scrollHeight}/${H}`);
  const box = (s: string) => document.querySelector(s)?.getBoundingClientRect(), dock = box(".nd-game .nd-dock"), main = box(".nd-main");
  if (game && dock?.height && dock.bottom > H + 1) out.push("底栏出屏");
  if (main && main.height < 90) out.push("中间太矮 " + Math.round(main.height));
  for (const e of document.querySelectorAll<HTMLElement>(".nd-world *")) {
    if (e.closest(".nd-scene,.nd-fizz,.nd-bulb,.nd-shuffle,[aria-hidden=true]") || (e.closest(".nd-rack") && document.querySelector(".nd-spot"))) continue;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e), who = `${e.tagName}.${e.className} ${(e.textContent ?? "").slice(0, 14)}`;
    if (!r.width || s.visibility === "hidden") continue;
    if (r.right > W + 2 || r.left < -2) out.push("出屏 " + who);
    if (e.childElementCount === 0 && (e.textContent ?? "").trim() && parseFloat(s.fontSize) < 12 && !e.matches(".nd-face")) out.push("字太小 " + who);
    if (e.matches(".nd-card,.nd-facedown,.nd-primary,.nd-secondary,.nd-choices button,.nd-topic,.nd-spot-card,.nd-paper,.nd-mine,.nd-idle") && (e.scrollHeight > e.clientHeight + 3 || e.scrollWidth > e.clientWidth + 3)) out.push(`装不下 ${who} ${e.scrollWidth}×${e.scrollHeight}/${e.clientWidth}×${e.clientHeight}`);
    if (main && e.matches(".nd-main > *:not(.nd-spot)") && (r.height > main.height + 3 || r.bottom > main.bottom + 3)) out.push(`中间放不下 ${who} ${Math.round(r.height)}/${Math.round(main.height)}`);
  }
  return [...new Set(out)];
});
const bots: NdBot[] = [], hold = (x: boolean) => bots.forEach((b) => { b.hold = x; if (!x) void b.think(); });
const once = async (p: Page, name: string, wait = 350) => {
  if (seen.has(name)) return; seen.add(name); hold(true);
  for (const [w, h] of VPS) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(wait); (await audit(p)).forEach((x) => problems.add(`${name} ${w}×${h}：${x}`)); await p.screenshot({ path: `${OUT}/${name}-${w}x${h}.jpg`, type: "jpeg", quality: 84 }); }
  await p.setViewportSize({ width: VPS[0][0], height: VPS[0][1] }); await p.waitForTimeout(300); hold(false);
};
const has = (p: Page, s: string) => p.locator(s).count(), hit = (p: Page, s: string) => p.locator(s).first().click({ timeout: 2500 }).then(() => true, () => false);
const text = (p: Page) => p.locator(".nd-rack .nd-card").evaluateAll((a) => a.map((e) => [/第 (\d+) 张/.exec(e.getAttribute("aria-label") ?? "")?.[1], e.getAttribute("data-seat")]).sort((x, y) => Number(x[0]) - Number(y[0])).map((x) => x[1]).join());
const press = async (p: Page, s: string, ms: number) => { const b = (await p.locator(s).boundingBox())!; await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); };

const A = await open(), B = await open(), pages = [A, B];
await A.goto(URL + "/?game=nd"); await A.locator(".nd-form").waitFor(); await A.waitForTimeout(500); await once(A, "00入口");
await A.fill('input[required]', "小红"); await A.click("text=创建房间"); await A.locator(".nd-lobby").waitFor();
const code = new globalThis.URL(A.url()).searchParams.get("room")!;
await B.goto(`${URL}/?game=nd&room=${code}`); await B.fill("input[required]", "大黄先生"); await B.locator("text=加入这桌").or(B.locator("text=加入房间")).first().click(); await B.locator(".nd-lobby").waitFor();
for (let i = 4; i < N; i++) { await A.click('[aria-label="增加座位"]'); await A.waitForTimeout(150); }
if (EXPERT) await A.click("text=队长猜准确数字"); if (NAMING) await A.click("text=点一个，翻一个");
const names = ["阿明", "青青子衿", "老周", "米粒", "阿豆", "七七", "毛毛"]; hold(true);
for (let i = 2; i < N; i++) { const b = await NdBot.join(URL, code, names[i - 2]); bots.push(b); await b.act({ type: "READY" }); }
await B.click("text=准备好了"); await A.click("text=准备好了"); await A.waitForTimeout(300); await once(A, "01候场");
await A.locator(".nd-dock >> text=开始").click(); await A.locator(".nd-game").waitFor();

let over = false; const mode = EXPERT ? "专家" : NAMING ? "点名" : "";
while (Date.now() - t0 < Number(process.env.MS ?? 170000)) {
  await A.waitForTimeout(90);
  if (await has(A, ".nd-over")) { over = true; break; }
  for (const p of pages) {
    const me = p === A ? "甲" : "乙";
    if (await has(p, ".nd-called")) {
      await once(p, await has(p, "button.nd-meter") ? "46点到我了" : "47等别人翻");
      if (!(await has(p, "button.nd-meter"))) continue;
      // 试管一直在轻轻动，等不到它停，照中心点下去；翻没翻看灯下那张卡换没换
      const by = did.has("点试管翻开") ? "点按钮翻开" : "点试管翻开";
      await p.waitForTimeout(500); await p.locator(by === "点试管翻开" ? "button.nd-meter" : ".nd-dock .nd-primary").click({ force: true, timeout: 2500 }).catch(() => {});
      if (await p.locator(".nd-called").waitFor({ state: "detached", timeout: 2500 }).then(() => true, () => false)) did.add(by);
      continue;
    }
    if (await has(p, ".nd-spot")) { if (!seen.has("50揭晓")) { await p.waitForTimeout(400); } if (did.has("连着翻") && await hit(p, ".nd-dock >> text=快放")) did.add("快放"); continue; }
    if (await has(p, ".phase-CHOOSE_TOPIC .nd-shuffle")) await once(p, "11等选题");
    else if (await has(p, ".nd-choices")) {
      if (!did.has("换题")) { const was = await p.textContent(".nd-choices"); await p.locator(".nd-dock .nd-secondary").click(); await p.waitForTimeout(400); if (was !== await p.textContent(".nd-choices")) did.add("换题"); }
      await hit(p, ".nd-choices button >> nth=1"); await once(p, "10选题"); await hit(p, ".nd-dock .nd-primary");
    } else if (await has(p, ".nd-writer")) {
      if (!seen.has("20写卡")) { hold(true); await p.waitForTimeout(1300); await once(p, "20写卡"); }
      await p.fill("textarea", me === "甲" ? "请全村人吃三天三夜的流水席还放烟花" : "偷偷笑一下");
      if (!did.has("草稿还在")) { await p.reload(); await p.locator(".nd-writer").waitFor(); if (await p.inputValue("textarea")) did.add("草稿还在"); }
      await once(p, "21写好了"); hold(true); await hit(p, ".nd-writer .nd-primary"); await p.waitForTimeout(400);
      if (!did.has("拿回来改") && await hit(p, "button >> text=拿回来改")) { await p.waitForTimeout(300); if (await has(p, ".nd-writer")) did.add("拿回来改"); await hit(p, ".nd-writer .nd-primary"); await p.waitForTimeout(400); }
      if (await has(p, ".nd-tray")) await once(p, "22交了等人"); hold(false);
    } else if (await has(p, ".nd-tray") && !seen.has("23队长等卡")) { if (await has(p, ".nd-dock .nd-idle:only-child")) { await p.waitForTimeout(700); if (await has(p, ".nd-tray")) await once(p, "23队长等卡"); } }
    else if (await has(p, ".phase-ORDER .nd-rack.can")) {
      await once(p, "30排序");
      const was = await text(p), c = p.locator(".nd-rack .nd-card");
      if (!did.has("拖着排")) {
        const boxes = (await Promise.all((await c.all()).map((x) => x.boundingBox()))).sort((a, b) => a!.y - b!.y), a = boxes[0]!, z = boxes.at(-1)!;
        await p.mouse.move(a.x + 80, a.y + 20); await p.mouse.down(); await p.mouse.move(a.x + 90, (a.y + z.y) / 2 + 20, { steps: 6 }); await p.screenshot({ path: `${OUT}/31正在拖.jpg`, type: "jpeg", quality: 84 }); await p.mouse.move(a.x + 90, z.y + 25, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(500);
        const now = await text(p); if (now === [...was.split(",").slice(1), was.split(",")[0]].join()) did.add("拖着排"); else problems.add(`拖着排结果不对 ${was} → ${now}`);
      }
      if (!did.has("点两张对调")) { const w = (await text(p)).split(","); await hit(p, `[data-seat="${w[0]}"]`); await hit(p, `[data-seat="${w[1]}"]`); await p.waitForTimeout(500); if (await text(p) === [w[1], w[0], ...w.slice(2)].join()) did.add("点两张对调"); }
      if (!did.has("按一下不算")) { await press(p, ".nd-hold", 150); await p.waitForTimeout(200); if (await has(p, ".phase-ORDER")) did.add("按一下不算"); }
      await press(p, ".nd-hold", 800); await p.waitForTimeout(300); if (await has(p, ".phase-REVEAL")) did.add("按住锁定");
    } else if (await has(p, ".phase-ORDER") && !seen.has("32看队长排")) await once(p, "32看队长排");
    else if (await has(p, ".phase-REVEAL .nd-dock .nd-primary")) {
      await once(p, "40等翻卡");
      if (!did.has("一张张翻")) { await hit(p, ".nd-dock .nd-primary"); await p.waitForTimeout(1950); if (await has(p, ".nd-spot")) { did.add("一张张翻"); await p.screenshot({ path: `${OUT}/50揭晓-判定.jpg`, type: "jpeg", quality: 84 }); } await p.locator(".nd-spot").waitFor({ state: "detached" }); }
      if (await hit(p, "text=连着翻完")) did.add("连着翻");
    } else if (await has(p, ".phase-NAME .nd-dock .nd-primary")) {
      const left = p.locator(".nd-rack button.nd-card"); await left.nth(Math.floor(Math.random() * await left.count())).click({ timeout: 2500 }).catch(() => {});
      await once(p, await has(p, ".nd-card.right") ? "45再点一个" : "44点第一个"); if (await hit(p, ".nd-dock .nd-primary")) did.add("点名"); did.add("一张张翻");
    } else if (await has(p, ".nd-picker")) {
      const cards = p.locator(".nd-rack button.nd-card"); if (await cards.count()) await cards.first().click();
      await p.locator(".nd-picker button:not([disabled])").nth(Math.floor(Math.random() * 3)).click(); await once(p, await cards.count() ? "35专家猜人" : "36猜队长"); if (await hit(p, ".nd-dock .nd-primary")) did.add("猜数字"); await p.waitForTimeout(200);
    } else if (await has(p, ".phase-LOOK")) { await once(p, "61最后一轮结果"); await hit(p, "text=看结算"); }
    else if (await has(p, ".phase-ROUND_END")) { if (await has(p, ".nd-dock .nd-primary")) { await once(p, "60一轮结束" + mode); await hit(p, ".nd-dock .nd-primary"); } }
  }
  // 揭晓那一下单独拍各种屏幕（演出只有两秒多，每次换一种屏幕）
  const k = [...seen].filter((x) => x.startsWith("50")).length; if (k < VPS.length && did.has("一张张翻") && await has(A, ".nd-spot") && !(await has(A, ".phase-LOOK"))) { const [w, h] = VPS[k]; seen.add("50揭晓" + k); await A.setViewportSize({ width: w, height: h }); await A.waitForTimeout(250); if (await has(A, ".nd-spot")) { (await audit(A)).forEach((x) => problems.add(`揭晓 ${w}×${h}：${x}`)); await A.screenshot({ path: `${OUT}/50揭晓-${w}x${h}.jpg`, type: "jpeg", quality: 84 }); } await A.setViewportSize({ width: VPS[0][0], height: VPS[0][1] }); }
}
if (!over) problems.add("没打完");
else {
  await A.waitForTimeout(2600); await once(A, "70结算"); await A.click("text=看每一轮的卡"); await A.waitForTimeout(300); await once(A, "71每一轮的卡"); await A.click(".nd-sheet >> text=关闭");
  await A.click("text=再来一局"); await A.locator(".nd-lobby").waitFor().then(() => did.add("再来一局"), () => problems.add("再来一局没反应"));
}
(NAMING ? ["换题", "草稿还在", "拿回来改", "点名", "点试管翻开", "点按钮翻开", "再来一局"] : EXPERT ? ["换题", "草稿还在", "拿回来改", "猜数字", "再来一局"] : ["换题", "草稿还在", "拿回来改", "拖着排", "点两张对调", "按一下不算", "按住锁定", "一张张翻", "连着翻", "快放", "再来一局"]).filter((x) => !did.has(x)).forEach((x) => problems.add("没做成：" + x));
bots.forEach((b) => { b.peeked.forEach((x) => problems.add(x)); b.socket.close(); }); await browser.close();
console.log(`${N} 人${mode}，${Math.round((Date.now() - t0) / 1000)} 秒；${[...did].join("、")}`); console.log(problems.size ? "问题：\n" + [...problems].join("\n") : "PASS"); process.exit(problems.size ? 1 : 0);
