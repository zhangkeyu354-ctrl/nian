// 用本地已启动的站点验证普通房；PW_CHROME 可指定不支持容器查询的 Chromium 97。
// GH_URL=http://127.0.0.1:3400 node scripts/verify-gh-guest-portraits.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { PNG } from "pngjs";
const base = new URL(process.env.GH_URL || "http://127.0.0.1:3400");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname), "只在本地测试房运行");
const pw = process.env.GH_PW_MODULE ? createRequire(import.meta.url)(process.env.GH_PW_MODULE).chromium : chromium;
const browser = await pw.launch({ executablePath: process.env.PW_CHROME || undefined, args: ["--no-sandbox"] });
try {
  const phone = async name => {
    const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })).newPage();
    p.setDefaultTimeout(12000); p.on("pageerror", e => console.error(name, e.message)); return p;
  };
  const a = await phone("房主"), b = await phone("朋友");
  await a.goto(base + "?game=gh"); await a.locator(".gh-entry input").first().fill("饭店测试甲");
  await a.locator(".gh-entry .gh-btn.main").click(); await a.locator(".gh-people b:has-text('饭店测试甲')").waitFor();
  const code = await a.locator('[data-testid="gh-code"]').textContent();
  await b.goto(base + "?game=gh&room=" + code); await b.locator(".gh-sit input").fill("饭店测试乙"); await b.locator(".gh-sit .gh-btn").click();
  await a.locator(".gh-people b:has-text('饭店测试乙')").waitFor(); await a.locator('[data-testid="gh-start"]').click();
  for (const [index, p] of [a, b].entries()) {
    const q = p.locator(".gh-queue button[data-guest]"); await q.first().waitFor();
    const count = await q.count(); assert.equal(count, 5, "开局五名排队客人");
    for (const size of index === 0 ? [[390,844], [844,390], [1280,800]] : [[390,844]]) {
      await p.setViewportSize({width:size[0],height:size[1]});
      // 用真正的解码结果验证画到了屏幕上，不用图片请求成功代替渲染成功。
      await p.evaluate(async () => { const im = new Image(); im.src = "/assets/gh/guests.webp"; await im.decode(); });
      const bounds = await q.evaluateAll(cards => cards.map(c => {
        const art = c.querySelector(".gh-face > :first-child"), r = art.getBoundingClientRect();
        return [Math.round(c.getBoundingClientRect().height), Math.round(r.width), Math.round(r.height)];
      }));
      console.log(browser.version(), size.join("×"), "卡高/画像宽/画像高", JSON.stringify(bounds));
      assert.ok(bounds.every(([h,w,y]) => h >= 50 && w >= 12 && y >= 12), "卡片或画像折叠");
      const face = q.first().locator(".gh-face");
      const drawn = PNG.sync.read(await face.screenshot());
      await face.evaluate(s => s.firstElementChild.style.visibility = "hidden");
      const empty = PNG.sync.read(await face.screenshot());
      await face.evaluate(s => s.firstElementChild.style.removeProperty("visibility"));
      let diff = 0; for (let n = 0; n < drawn.data.length; n += 4) {
        if (Math.max(...[0,1,2].map(k => Math.abs(drawn.data[n+k] - empty.data[n+k]))) > 8) diff++;
      }
      assert.ok(diff > drawn.width * drawn.height * .10, "画像与空白底色基本相同");
    }
    await p.setViewportSize({width:390,height:844}); await q.first().click();
    await p.locator('.gh-play[data-sel="guest"]').waitFor();
  }
  console.log("两名玩家均能看到并点选客人。");
} finally { await browser.close(); }
