// 大厅操作检查（2026-12-23，Claude）：npm run verify:hall
// 先 build 并启动服务器，HALL_URL 指向它（默认 http://127.0.0.1:3400）。
// 手机竖屏逐项走：详情卡下拉关闭、返回键只关卡片、筛选和位置保留、公告分条、「我的」页开关和记录、反光不循环。
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";

const base = process.env.HALL_URL ?? "http://127.0.0.1:3400", out = "docs/lobby-check";
mkdirSync(out, { recursive: true });
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const fails: string[] = [];
const ok = (name: string, pass: boolean, got?: unknown) => { console.log(`${pass ? "✓" : "✗"} ${name}${pass ? "" : "：" + JSON.stringify(got)}`); if (!pass) fails.push(name); };
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const phone = async () => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await c.newPage();
  page.on("pageerror", e => ok("页面没有报错", false, e.message));
  await page.goto(base + "/"); await page.waitForSelector(".cart"); await wait(700);
  return page;
};
const y = (p: Page) => p.evaluate(() => Math.round(window.scrollY));
const swipe = async (p: Page, from: number, to: number) => {
  const s = await p.context().newCDPSession(p), step = Math.sign(to - from) * 30;
  await s.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 195, y: from }] });
  for (let at = from + step; step > 0 ? at < to : at > to; at += step) { await s.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 195, y: at }] }); await wait(16); }
  await s.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};
const sheet = (p: Page) => p.locator(".hall-sheet").count();

try {
  // 量首次出画的时间，单独先跑，别和下面的页面抢资源
  await (async () => {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 } }), p = await c.newPage();
    await p.route(/\/assets\/main-.*\.(js|css)/, async r => { await wait(2500); await r.continue(); });
    await p.goto(base + "/", { waitUntil: "commit" }); await wait(1200);
    const fcp = await p.evaluate(() => performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0);
    ok("网慢时开屏不等样式表就画出来", fcp > 0 && fcp < 1200, String(Math.round(fcp)));
    await p.waitForSelector(".cart");
    ok("样式表到齐后大厅才露出来", await p.evaluate(() => [...document.styleSheets].some(x => x.href?.includes("/assets/main-"))));
    await c.close();
  })();
  await Promise.all([
    (async () => {
      const p = await phone();
      await p.goto(base + "/"); await p.waitForSelector(".cart");
      ok("没收藏时首页有说明", await p.locator(".hall-favs-empty").isVisible());
      await p.locator('[data-testid="cart-nm"]').first().click(); await p.click('[data-testid="fav-nm"]');
      await p.goBack(); await wait(500);
      ok("收藏后马上出现在首页第一排", await p.locator('.hall-favs [data-testid="cart-nm"]').isVisible());
      await p.evaluate(() => localStorage.setItem("hall:favs", '["un","avalon","nm","ma","rk","fl"]'));
      await p.reload(); await p.waitForSelector(".hall-favs .cart"); await wait(600);
      await p.evaluate(() => scrollTo(0, 0)); await wait(100); // 刷新后会回到上次翻到的位置，先回顶部
      const row = p.locator(".hall-favs .hall2-recent"), y = await p.evaluate(() => scrollY);
      const above = await p.evaluate(() => document.querySelector(".hall2-party-entry")!.getBoundingClientRect().bottom <= document.querySelector(".hall-favs")!.getBoundingClientRect().top);
      ok("收藏排在开房间下面", above);
      const b = (await row.boundingBox())!;
      const s = await p.context().newCDPSession(p);
      const at = (x: number) => [{ x, y: b.y + 40 }];
      await s.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(330) });
      for (let x = 320; x >= 90; x -= 10) { await s.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(x) }); await wait(12); }
      await s.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await wait(400);
      ok("收藏多了能往右滑，页面不跟着动", await row.evaluate(e => e.scrollLeft) > 100 && await p.evaluate(() => scrollY) === y);
      ok("滑动不会误开游戏", await sheet(p) === 0);
      await row.locator(".cart").last().click(); await wait(300);
      ok("点收藏里的游戏能打开", await sheet(p) === 1);
      await p.context().close();
    })(),
    (async () => {
      const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p = await c.newPage();
      let slow = 1500;
      await p.route(/\/assets\/main-.*\.js/, async r => { await wait(slow); await r.continue(); });
      await p.goto(base + "/", { waitUntil: "commit" });
      await p.waitForSelector(".bt-name", { state: "visible" });
      await p.waitForSelector(".cart"); await wait(1000);
      ok("开屏收走了，左上角站标在", await p.locator("#boot").count() === 0 && await p.locator(".hall2-logo").isVisible());
      slow = 0;
      await p.reload(); await p.waitForSelector(".cart"); await wait(900);
      ok("再次打开也收得走", await p.locator("#boot").count() === 0);
      slow = 1500;
      await p.locator('[data-testid="cart-nm"]').first().click(); await wait(400);
      await p.click(".hall-primary");
      await p.waitForSelector("#boot.game .bt-game img");
      ok("进游戏时开屏显示游戏名", await p.locator(".bt-name").innerText() === "牛头王");
      await p.waitForURL(/room=/, { waitUntil: "commit" });
      await p.waitForSelector("#boot.game .bt-game img");
      ok("开好房间再载入时还是这款游戏的封面", await p.locator(".bt-name").innerText() === "牛头王");
      await p.locator("#boot").waitFor({ state: "detached", timeout: 15_000 });
      ok("进了游戏后开屏收走", true);
      const css = await p.evaluate(() => [...document.styleSheets].map(x => x.href?.split("/").pop() ?? "").filter(Boolean)), main = css.findIndex(x => x.startsWith("main-"));
      ok("游戏自己的样式排在主样式后面", main >= 0 && css.length > main + 1 && css.every((x, i) => i === main || i > main), css);
      await c.close();
    })(),
    (async () => {
      const p = await phone();
      await p.locator(".cart").nth(1).click(); await wait(400);
      const top = (await p.locator(".hall-sheet").boundingBox())!.y;
      await swipe(p, top + 80, top + 130); await wait(500);
      ok("拉一点点会弹回去", await sheet(p) === 1);
      await swipe(p, top + 80, top + 400); await wait(600);
      ok("往下拉能关掉详情卡", await sheet(p) === 0);
      ok("拉完底下的页面没跟着滚", await y(p) === 0, await y(p));
      await p.locator(".cart").nth(2).click(); await wait(400);
      await p.goBack(); await wait(500);
      ok("返回键只关卡片", await sheet(p) === 0 && new URL(p.url()).pathname + new URL(p.url()).search === "/", p.url());
      await p.locator(".cart").nth(2).click(); await wait(400);
      await p.mouse.click(195, 20); await wait(600);
      ok("点空白处也能关，不留多余的返回", await sheet(p) === 0 && await p.evaluate(() => !history.state?.hallSheet));
    })(),
    (async () => {
      const p = await phone();
      await p.click('[data-testid="hall-players-5"]');
      await p.evaluate(() => window.scrollTo(0, 1500)); await wait(300);
      await p.click("[data-testid=\"tab-me\"]"); await wait(500);
      ok("切到「我的」从顶上看起", await y(p) === 0, await y(p));
      await p.click("[data-testid=\"tab-games\"]"); await wait(500);
      const kept = async (n: string) => ok(n, Math.abs(await y(p) - 1500) < 5 && await p.locator(".hall2-people .on").count() === 1, await y(p));
      await kept("切页签回来，筛选和位置还在");
      await p.locator('.hall2-grid [data-testid="cart-nm"]').count();
      const inView = await p.locator(".hall2-grid .cart").evaluateAll(xs => xs.findIndex(x => { const r = x.getBoundingClientRect(); return r.top > 100 && r.bottom < 700; }));
      await p.locator(".hall2-grid .cart").nth(inView).click(); await wait(400);
      await p.click(".hall-primary"); await wait(2500);
      ok("进了游戏", /game=|party=|online/.test(p.url()), p.url());
      await p.goBack(); await wait(1500);
      if (!await sheet(p)) await p.goBack().then(() => wait(800), () => {});
      await kept("从游戏返回，筛选和位置还在");
      if (await sheet(p)) { await p.goBack(); await wait(500); }
      ok("返回后再按一次关掉卡片", await sheet(p) === 0 && await p.locator('[data-testid="hall2"]').count() === 1, p.url());
      await kept("关掉卡片后位置不变");
    })(),
    (async () => {
      const p = await phone();
      await wait(3500);
      const loops = await p.evaluate(() => document.getAnimations().filter(a => a.playState === "running" && a.effect?.getComputedTiming().iterations === Infinity).length);
      ok("首页没有一直循环的动画", loops === 0, loops);
      await p.click('[data-testid="hall-notices"]'); await wait(300);
      ok("公告分条换行", await p.evaluate(() => getComputedStyle(document.querySelector(".hall-updates-list article p:last-child")!).whiteSpace.includes("pre-line")));
      await wait(300); await p.screenshot({ path: `${out}/hall-notices.png` });
      const box = (await p.locator("dialog[open]").boundingBox())!;
      ok("公告贴着屏幕底边", Math.abs(box.y + box.height - 844) < 2, box);
      await swipe(p, box.y + 30, box.y + 330); await wait(500);
      ok("公告往下拉能关掉", await p.locator("dialog[open]").count() === 0);
      await p.click('[data-testid="hall-notices"]'); await wait(500);
      ok("关掉后还能再打开", Math.abs((await p.locator("dialog[open]").boundingBox())!.y - box.y) < 2);
      await p.locator("dialog[open] header button").click();
      await p.evaluate(() => window.scrollTo(0, 1200)); await wait(300);
      ok("往下滚时顶栏还在", Math.abs((await p.locator(".hall2-top").boundingBox())!.y) < 2);
      await p.screenshot({ path: `${out}/hall-scrolled.png` });
      await p.click("[data-testid=\"tab-games\"]"); await wait(1200);
      ok("再点当前页签回到最上面", await y(p) === 0, await y(p));
      await p.evaluate(() => { localStorage.setItem("hall:plays", JSON.stringify({ total: 23, games: { un: 12, fl: 6, avalon: 5 }, seen: [] })); localStorage.setItem("hall:favs", '["un","avalon"]'); localStorage.setItem("hall:recent", '["un","fl","avalon"]'); localStorage.setItem("party-name", "小年"); });
      await p.goto(base + "/?view=me"); await wait(900);
      await p.screenshot({ path: `${out}/me.png`, fullPage: true });
      ok("我的页显示玩过的记录", /23/.test(await p.locator('[data-testid="me-stats"]').innerText()));
      await p.click('[data-testid="me-sound"]');
      ok("声音开关能关", await p.evaluate(() => localStorage.getItem("feel:sound")) === "off");
      await p.reload(); await wait(700);
      const level = () => p.evaluate(async () => {
        const c = new AudioContext(), o = c.createOscillator(), g = c.createGain();
        o.connect(g); const back = g.connect(c.destination); o.start(); o.stop(c.currentTime + .1);
        return { off: document.querySelector('[data-testid="me-sound"]')!.getAttribute("aria-checked"), returned: back === c.destination, patched: !/native code/.test(AudioNode.prototype.connect.toString()) };
      });
      const off = await level();
      ok("关着时游戏音效被接走，不报错", off.off === "false" && off.returned && off.patched, off);
      await p.click('[data-testid="me-sound"]'); await p.reload(); await wait(700);
      ok("重新打开后完全不介入", !(await level()).patched);
      ok("没有横向溢出", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    })(),
  ]);
} finally { await browser.close(); }
if (fails.length) { console.log(`\n${fails.length} 项没过`); process.exit(1); }
console.log("\n大厅操作检查全部通过");
