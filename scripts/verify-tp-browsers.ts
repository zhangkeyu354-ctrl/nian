// 传情画意整局实测：两个真浏览器加几位用联机协议出手的假玩家，从建房打到结算再来一局。
// 真的去点、去画：选主题、换词卡、刷新后草稿还在、交了拿回来改、画笔橡皮撤销重做清空、画到一半刷新、翻页回看、扔贴纸、盖章、拖奖杯、自动翻页、存长图。
// 每个画面第一次出现时，在几种屏幕上查：整页能不能滚、有没有出屏、文字放不放得下、画纸够不够大；全程查网页报错和有没有提前收到别人的本子。
// 自己开服务器。用法：npm run build，然后（几份可以同时跑，PORT 要不同）
//   N=5 SHOTS=/tmp/shots PORT=3451 npm run verify:tp-browsers
// PARTY=1 改成三个真浏览器从派对房进，看结算演完再弹总成绩；N 人数 3–10；VPS 要查的屏幕；PW_CHROME 浏览器位置
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium, type Page } from "playwright";
import { TpBot } from "./tp-bots.ts";

const PARTY = process.env.PARTY === "1", N = PARTY ? 3 : Number(process.env.N ?? 5), PORT = process.env.PORT ?? "3451", OUT = process.env.SHOTS ?? "/tmp/tp-shots", URL = `http://127.0.0.1:${PORT}`;
const VPS = (process.env.VPS ?? "390x844,360x640,844x390,820x1180,1440x900").split(",").map((x) => x.split("x").map(Number) as [number, number]);
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT, DP_DATA_DIR: `${OUT}/rooms-${PORT}-${Date.now()}`, PARTY_DATA_DIR: `${OUT}/party-${PORT}-${Date.now()}` }, stdio: "ignore" });
process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 80 && !(await fetch(URL + "/api/health").then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 250));
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME }), problems = new (class extends Set<string> { add(x: string) { if (!this.has(x)) console.error(x); return super.add(x); } })(), did = new Set<string>(), seen = new Set<string>(), t0 = Date.now();
const open = async () => {
  const c = await browser.newContext({ viewport: { width: VPS[0][0], height: VPS[0][1] }, hasTouch: true }); await c.addInitScript("window.__name = (f) => f");
  const p = await c.newPage(); p.setDefaultTimeout(7000);
  p.on("pageerror", (e) => problems.add("页面报错 " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|404|Failed to load|vibrate/.test(m.text())) problems.add("控制台 " + m.text().slice(0, 200)); });
  return p;
};
const audit = (p: Page) => p.evaluate(() => {
  const out: string[] = [], W = innerWidth, H = innerHeight, game = !!document.querySelector(".tp-game");
  if (document.documentElement.scrollWidth > W + 1) out.push("页面横向溢出");
  if (game && document.documentElement.scrollHeight > H + 1) out.push(`整页能上下滚 ${document.documentElement.scrollHeight}/${H}`);
  const box = (s: string) => document.querySelector(s)?.getBoundingClientRect(), main = box(".tp-main"), dock = box(".tp-game > .tp-dock"), leaf = box(".tp-main .tp-paper");
  if (game && dock?.height && dock.bottom > H + 1) out.push("底栏出屏 " + Math.round(dock.bottom));
  if (leaf && leaf.width < Math.min(W * 0.8, (document.querySelector(".tp-game")?.clientHeight ?? H) * 0.95)) out.push(`画纸太小 ${Math.round(leaf.width)}×${Math.round(leaf.height)}`);
  if (leaf && dock && leaf.right > dock.left && leaf.left < dock.right && leaf.bottom > dock.top + 1) out.push("画纸和底栏叠在一起");
  for (const e of document.querySelectorAll<HTMLElement>(".tp-world *")) {
    if (e.closest(".tp-scene,.tp-confetti,.tp-flying,.tp-strip,.tp-rings,.tp-pen,.tp-pass,[aria-hidden=true],svg")) continue;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e), who = `${e.tagName}.${e.className} ${(e.textContent ?? "").slice(0, 14)}`;
    if (!r.width || s.visibility === "hidden") continue;
    if (r.right > W + 6 || r.left < -6) out.push("出屏 " + who);
    if (e.childElementCount === 0 && (e.textContent ?? "").trim() && parseFloat(s.fontSize) > 0 && parseFloat(s.fontSize) < 12 && !e.closest(".tp-mini")) out.push("字太小 " + who);
    if (e.matches("button,.tp-word,.tp-sent,.tp-end,.tp-panel") && !e.matches(".tp-eraser,.tp-pencils button,.tp-cups button,.tp-strip button") && (e.scrollHeight > e.clientHeight + 4 || e.scrollWidth > e.clientWidth + 4)) out.push(`装不下 ${who} ${e.scrollWidth}×${e.scrollHeight}/${e.clientWidth}×${e.clientHeight}`);
    if (e.matches("button:not(:disabled)") && !e.closest(".tp-ending,.tp-works,.tp-drawer-wrap,.tp-lobby,.tp-entry") && r.bottom > H + 1) out.push("按钮出屏 " + who);
    if (main && e.matches(".tp-ending > *") && r.width < main.width * 0.85) out.push("结算没铺开 " + who);
    if (main && e.matches(".tp-stack > *,.tp-covers > *") && (r.bottom > main.bottom + 6 || r.top < main.top - 6)) out.push(`中间放不下 ${who} ${Math.round(r.top)}–${Math.round(r.bottom)}/${Math.round(main.top)}–${Math.round(main.bottom)}`);
  }
  return [...new Set(out)];
});
const bots: TpBot[] = [], hold = (x: boolean) => bots.forEach((b) => { b.hold = x; if (!x) void b.think(); });
const once = async (p: Page, name: string, wait = 330) => {
  if (seen.has(name)) return; seen.add(name); hold(true);
  for (const [w, h] of VPS) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(wait); (await audit(p)).forEach((x) => problems.add(`${name} ${w}×${h}：${x}`)); await p.screenshot({ path: `${OUT}/${name}-${w}x${h}.jpg`, type: "jpeg", quality: 84 }); }
  await p.setViewportSize({ width: VPS[0][0], height: VPS[0][1] }); await p.waitForTimeout(250); hold(false);
};
const has = (p: Page, s: string) => p.locator(s).count(), hit = (p: Page, s: string) => p.locator(s).first().click({ timeout: 2500 }).then(() => true, () => false);
const check = (ok: unknown, name: string) => { if (ok) did.add(name); else problems.add("没做到：" + name); };
const ink = (p: Page) => p.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>(".tp-pad"); if (!c) return -1; const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 600) n++; return n; });
const stroke = async (p: Page, pts: [number, number][]) => { const b = (await p.locator(".tp-pad").boundingBox())!, at = ([x, y]: [number, number]) => [b.x + x * b.width, b.y + y * b.height] as const; await p.mouse.move(...at(pts[0])); await p.mouse.down(); for (const q of pts.slice(1)) await p.mouse.move(...at(q), { steps: 5 }); await p.mouse.up(); };
const goBtn = ".tp-dock .tp-go:not(:disabled)";

const A = await open(), B = await open(), pages = [A, B];
if (PARTY) {
  pages.push(await open()); await A.goto(URL + "/?party=new"); await A.locator(".party-lobby").waitFor(); const party = new globalThis.URL(A.url()).searchParams.get("party");
  for (const p of pages.slice(1)) { await p.goto(`${URL}/?party=${party}`); await p.locator(".party-lobby").waitFor(); }
  await A.locator('[data-game="tp"]').click(); await A.getByRole("button", { name: "带大家进入游戏" }).click();
  for (const p of pages) await p.getByRole("button", { name: "我看懂了" }).click(); await A.waitForTimeout(500); await once(A, "01派对候场"); await A.locator(".tp-dock .tp-go").click();
} else {
await A.goto(URL + "/?game=tp"); await A.locator(".tp-form").waitFor(); await A.waitForTimeout(500); await once(A, "00入口");
await A.fill('[aria-label="你的昵称"]', "小红"); await A.click("text=创建房间"); await A.locator(".tp-lobby").waitFor();
const code = new globalThis.URL(A.url()).searchParams.get("room")!;
await B.goto(`${URL}/?game=tp&room=${code}`); await B.fill('[aria-label="你的昵称"]', "大黄先生"); await B.locator("text=加入这桌").or(B.locator("text=加入房间")).first().click(); await B.locator(".tp-lobby").waitFor();
for (let i = 4; i < N; i++) { await A.click('[aria-label="增加座位"]'); await A.waitForTimeout(150); }
if (N === 3) await A.click('[aria-label="减少座位"]');
const names = ["阿明", "青青子衿", "老周", "米粒", "阿豆", "七七", "毛毛", "超长名字的玩家十二个字"]; hold(true);
for (let i = 2; i < N; i++) { const b = await TpBot.join(URL, code, names[i - 2], i); bots.push(b); await b.act({ type: "READY" }); }
await B.click(".tp-dock .tp-go"); await A.click(".tp-dock .tp-go:not(:disabled)"); await A.waitForTimeout(300); await once(A, "01候场");
await A.locator(".tp-dock >> text=开始").click();
}
await A.locator(".tp-theme").waitFor(); await A.waitForTimeout(700); await once(A, "02选主题"); await B.waitForTimeout(100);

let over = false, drew = 0, guessed = 0; const busy = new Set<Page>();
const play = async (p: Page) => {
  const first = p === A;
  if (await has(p, ".tp-pass")) { if (first && !did.has("传本子")) { await p.waitForTimeout(260); await p.screenshot({ path: `${OUT}/05传本子.jpg`, type: "jpeg", quality: 84 }); did.add("传本子"); } return; }
  if (await has(p, ".tp-theme .tp-covers button:not(:disabled)")) { await hit(p, ".tp-covers button:has-text('自定义')"); return; }
  // 乙等甲试完「拿回来改」再交，不然大家一齐就往下走了
  if (await has(p, ".tp-prompt:not(.sent)")) {
    if (!first && !did.has("题目拿回来改")) return;
    if (first && !did.has("词卡")) {
      await p.waitForTimeout(500); await once(p, "03写题");
      const before = await p.locator(".tp-cards > div").innerText(); await hit(p, ".tp-cards .tp-chip"); await p.waitForTimeout(500); check((await p.locator(".tp-cards > div").innerText()) !== before, "换一组词卡");
      await hit(p, ".tp-cards > div button"); check((await p.locator("textarea").inputValue()).length > 0, "词卡");
      await p.fill("textarea", "戴着墨镜的章鱼在海底开演唱会"); await p.reload(); await p.locator(".tp-prompt textarea").waitFor(); check((await p.locator("textarea").inputValue()).startsWith("戴着墨镜"), "写题刷新草稿还在");
      hold(true); await hit(p, goBtn); await p.locator("text=拿回来改").waitFor(); await once(p, "04交了题"); hold(true); await hit(p, "text=拿回来改"); await p.locator(".tp-prompt:not(.sent)").waitFor(); check((await p.locator("textarea").inputValue()).startsWith("戴着墨镜"), "题目拿回来改"); hold(false);
    } else if (!(await p.locator("textarea").inputValue())) await p.fill("textarea", first ? "戴着墨镜的章鱼在海底开演唱会" : "会飞的猪");
    await hit(p, goBtn); return;
  }
  if (await has(p, ".do-drawing:not(.sent) .tp-pad")) {
    if (!first && !did.has("画画")) return;
    if (first && !did.has("画画")) {
      hold(true); await stroke(p, [[0.2, 0.2], [0.5, 0.7], [0.8, 0.2]]); const one = await ink(p); check(one > 50, "落笔");
      await hit(p, '[aria-label="红"]'); await hit(p, '[aria-label="粗"]'); await stroke(p, [[0.2, 0.8], [0.8, 0.8]]); const two = await ink(p); check(two > one, "换色换粗细");
      await hit(p, "text=撤销"); await p.waitForTimeout(80); check(Math.abs((await ink(p)) - one) < 30, "撤销"); await hit(p, "text=重做"); await p.waitForTimeout(80); check(Math.abs((await ink(p)) - two) < 30, "重做");
      await hit(p, '[aria-label="橡皮"]'); await stroke(p, [[0.15, 0.8], [0.85, 0.8]]); check((await ink(p)) < two, "橡皮");
      await hit(p, "text=清空"); check(await has(p, "text=确定？"), "清空要再点一次"); await hit(p, "text=确定？"); await p.waitForTimeout(80); check((await ink(p)) === 0, "清空");
      await p.keyboard.press("2"); check(await has(p, '[aria-label="红"][aria-checked="true"]'), "数字键换色"); await p.keyboard.press("1");
      await stroke(p, [[0.3, 0.75], [0.26, 0.3], [0.42, 0.42], [0.58, 0.42], [0.74, 0.3], [0.7, 0.75], [0.5, 0.88], [0.3, 0.75]]); await hit(p, '[aria-label="绿"]'); await stroke(p, [[0.42, 0.55], [0.42, 0.62]]); await stroke(p, [[0.58, 0.55], [0.58, 0.62]]); await hit(p, '[aria-label="红"]'); await stroke(p, [[0.46, 0.72], [0.5, 0.75], [0.54, 0.72]]);
      const full = await ink(p); await p.waitForTimeout(300); await p.reload(); await p.locator(".tp-pad").waitFor(); await p.waitForTimeout(900); check(Math.abs((await ink(p)) - full) < full * 0.06, "画到一半刷新还在");
      await once(p, "06画画"); hold(true); await hit(p, goBtn); await p.locator("text=拿回来改").waitFor(); await p.waitForTimeout(300); await once(p, "07交了画"); hold(true); await hit(p, "text=拿回来改"); await p.locator(".do-drawing:not(.sent)").waitFor(); await stroke(p, [[0.1, 0.1], [0.2, 0.1]]); check((await ink(p)) > full, "画拿回来接着画"); did.add("画画"); hold(false);
    } else if (!(await ink(p))) { await stroke(p, [[0.2, 0.3], [0.8, 0.3], [0.8, 0.8], [0.2, 0.8], [0.2, 0.3]]); await stroke(p, [[0.1, 0.35], [0.5, 0.08], [0.9, 0.35]]); }
    drew++; await p.waitForTimeout(150); await hit(p, goBtn); return;
  }
  if (await has(p, ".do-text:not(.sent) textarea")) {
    if (first && !did.has("猜词")) { hold(true); await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/08看TA画.jpg`, type: "jpeg", quality: 84 }); await p.waitForTimeout(2600); did.add("猜词"); await p.fill("textarea", "一只小猫在打哈欠"); await once(p, "09猜词"); }
    else await p.fill("textarea", "一座房子").catch(() => {});
    guessed++; await hit(p, goBtn); return;
  }
  if (await has(p, ".tp-verdict .tp-stamps button:not(:disabled)")) { if (first) { await p.waitForTimeout(400); await once(p, "13盖章"); } await hit(p, first ? ".tp-stamps .offtrack" : ".tp-stamps .success"); return; }
  if (await has(p, ".tp-award .tp-cups")) {
    if (first && !did.has("拖奖杯")) {
      await p.waitForTimeout(500); const cup = (await p.locator(".tp-cups button.dud").boundingBox())!, w = (await p.locator("article:not(.self)").first().boundingBox())!;
      await p.mouse.move(cup.x + 30, cup.y + 30); await p.mouse.down(); await p.mouse.move(w.x + 30, w.y + 50, { steps: 8 }); await p.screenshot({ path: `${OUT}/15拖奖杯.jpg`, type: "jpeg", quality: 84 }); await p.mouse.up(); check(await has(p, "article .tp-on .dud"), "拖奖杯");
      await hit(p, ".tp-cups button.mvp"); await hit(p, "article:not(.self):nth-of-type(2) .tp-work, article:not(.self) .tp-work"); check(await has(p, "article .tp-on .mvp"), "点奖杯"); await once(p, "16颁奖");
      await hit(p, "article .tp-zoom"); await p.locator(".tp-drawer").waitFor(); await once(p, "17放大看"); await p.keyboard.press("Escape");
    } else await hit(p, "article:not(.self) .tp-work");
    await hit(p, goBtn); return;
  }
  if (!first) return;
  if (await has(p, ".tp-verdict_result")) { await p.waitForTimeout(1000); await once(p, "14盖章结果"); await hit(p, goBtn); return; }
  if (await has(p, ".tp-award_result")) { await p.waitForTimeout(1700); await once(p, "18颁奖结果"); await hit(p, goBtn); return; }
  if (await has(p, ".tp-page")) {
    if (!did.has("封面")) { await p.waitForTimeout(550); await p.screenshot({ path: `${OUT}/10封面.jpg`, type: "jpeg", quality: 84 }); did.add("封面"); await p.waitForTimeout(3000); await once(p, "11揭晓文字"); }
    if (await has(p, ".tp-page canvas") && !did.has("贴纸")) {
      for (const i of [0, 1, 2, 4]) { await p.locator(".tp-throw button").nth(i).click(); await p.waitForTimeout(200); }
      await p.waitForTimeout(500); check((await has(B, ".tp-flying .tp-sticker")) > 0, "贴纸"); await p.screenshot({ path: `${OUT}/12贴纸.jpg`, type: "jpeg", quality: 84 }); await p.waitForTimeout(2800); await once(p, "12揭晓画"); await hit(p, ".tp-strip li button"); check(await has(p, ".tp-back"), "回看前一页"); await hit(p, ".tp-back");
      await hit(p, ".tp-auto"); check(await has(p, '.tp-auto[aria-pressed="true"]'), "自动翻页"); return;
    }
    if (!did.has("贴纸") || (await p.locator(".tp-books .now").evaluate((e) => [...e.parentElement!.children].indexOf(e))) > 0) await hit(p, goBtn);
  }
};
while (Date.now() - t0 < Number(process.env.MS ?? 240000)) {
  await A.waitForTimeout(80);
  if (await has(A, ".tp-final")) { over = true; break; }
  if (await has(A, ".tp-theme_result") && !did.has("主题揭晓")) { await A.screenshot({ path: `${OUT}/02主题揭晓.jpg`, type: "jpeg", quality: 84 }); did.add("主题揭晓"); }
  await Promise.all(pages.filter((p) => !busy.has(p)).map(async (p) => { busy.add(p); try { await play(p); } catch (e) { problems.add(`${"甲乙丙"[pages.indexOf(p)]}：${(e as Error).message.split("\n").slice(0, 3).join(" ")}`); } busy.delete(p); }));
}
if (over && PARTY) {
  const t = Date.now(); await A.waitForTimeout(1500); await once(A, "19派对结算"); check(await has(A, ".tp-final"), "总成绩没有抢在结算前面");
  await A.locator("[class*=party-result], [class*=party-settle], [class*=party-after]").first().waitFor({ timeout: 15000 }).catch(() => problems.add("派对房没弹总成绩")); await A.waitForTimeout(900); await A.screenshot({ path: `${OUT}/20派对总成绩.jpg`, type: "jpeg" }); did.add(`${Math.round((Date.now() - t) / 1000)} 秒后回派对房`);
} else if (!over) { problems.add("没打到结算"); await A.screenshot({ path: `${OUT}/卡住.jpg` }); } else {
  await A.waitForTimeout(1500); await once(A, "19结算"); await hit(A, ".tp-shelf button"); await A.locator(".tp-drawer").waitFor(); await A.waitForTimeout(300); await once(A, "20翻看一本"); await hit(A, ".tp-drawer .tp-go"); await A.locator(".tp-saved img").waitFor(); check(await A.locator(".tp-saved img").evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth === 1000)), "存长图");
  await (await A.locator(".tp-saved img").elementHandle())!.evaluate((i) => (i as HTMLImageElement).src).then((src) => A.evaluate(async (s) => { const b = await (await fetch(s)).arrayBuffer(); let x = ""; for (const c of new Uint8Array(b)) x += String.fromCharCode(c); return btoa(x); }, src)).then(async (b) => (await import("node:fs")).writeFileSync(`${OUT}/21长图.jpg`, Buffer.from(b, "base64")));
  await A.keyboard.press("Escape"); await hit(A, ".tp-top >> text=菜单"); await A.locator(".tp-drawer").waitFor(); await once(A, "22菜单"); await hit(A, "text=怎么玩"); await once(A, "23规则"); await A.keyboard.press("Escape");
  await hit(A, "text=再来一局"); await A.locator(".tp-lobby").waitFor(); check(await has(B, ".tp-lobby"), "再来一局");
}
for (const b of bots) b.peeked.forEach((x) => problems.add(b.name + x));
if (!drew || !guessed) problems.add("没画到或没猜到");
await A.context().close(); await browser.close(); bots.forEach((b) => b.socket.disconnect());
console.log(`${N} 人，${Math.round((Date.now() - t0) / 1000)} 秒，做到：${[...did].join("、")}`);
console.log(problems.size ? "问题：\n" + [...problems].join("\n") : "没发现问题");
process.exit(problems.size ? 1 : 0);
