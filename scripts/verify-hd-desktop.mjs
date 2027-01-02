// Run against a local game server, e.g. HD_TEST_URL=http://127.0.0.1:5173 node scripts/verify-hd-desktop.mjs
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const base = new URL(process.env.HD_TEST_URL || "http://127.0.0.1:3000");
assert(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname), "仅在本地创建验收房间");
const browser = await chromium.launch(process.env.PW_CHROME ? {executablePath: process.env.PW_CHROME} : {});
try {
  const p = await browser.newPage({viewport: {width: 1440, height: 900}, reducedMotion: "reduce"});
  const errors = [];
  p.on("pageerror", error => errors.push(error.message));
  // 首屏先于 Socket.IO 就绪；等该房的 namespace 握手，而不是用固定延时。
  const connected = new Promise(resolve => p.on("websocket", socket => {
    if (socket.url().includes("/socket.io/")) socket.on("framereceived", ({payload}) => { if (String(payload).startsWith("40")) resolve(); });
  }));
  await p.goto(new URL("/?game=hd", base).href);
  await p.getByTestId("hd-name").fill("宽屏验收");
  await Promise.race([connected, new Promise((_, reject) => { const t = setTimeout(() => reject(Error("房间联机未就绪")), 12000); t.unref(); })]);
  await p.getByTestId("hd-create").click();
  await p.getByTestId("hd-room-code").waitFor();
  // 满桌 8 人：检验最宽的一排头像不会挤掉操作区。
  const addSeat = p.getByRole("button", {name:"增加人数"});
  while (await addSeat.isEnabled()) {
    const count = await p.locator(".hd-seats li").count();
    await addSeat.click();
    await p.waitForFunction(n => document.querySelectorAll(".hd-seats li").length > n, count);
  }
  for (let n = 0; n < 8 && await p.getByTestId("hd-add-bot").count(); n++) {
    const occupied = await p.locator(".hd-seats li:not(.empty)").count();
    await p.getByTestId("hd-add-bot").click();
    await p.waitForFunction(n => document.querySelectorAll(".hd-seats li:not(.empty)").length > n, occupied);
  }
  await p.getByTestId("hd-ready").click();
  await p.getByTestId("hd-start").click();
  await p.getByTestId("hd-hand").waitFor();
  // 玩家反馈来自出牌后的局面。若房主是第一发现者，真实打出开场牌。
  await p.waitForFunction(() => document.querySelector(".hd-last, .hd-hand .hd-card.ok"));
  if (!await p.locator(".hd-last").count()) {
    await p.locator(".hd-hand .hd-card.ok").first().click();
    await p.getByTestId("hd-play").click();
  }
  await p.locator(".hd-last").waitFor();
  await p.locator(".hd-fx").waitFor({state:"hidden"});
  await p.evaluate(() => document.fonts.ready);
  for (const [width, height, desk] of [[1920,1080,true],[1440,900,true],[1024,600,true],[390,844,false],[844,390,false]]) {
    await p.setViewportSize({width,height});
    await p.waitForFunction(w => innerWidth === w, width);
    const box = await p.evaluate(() => {
      const rect = cls => document.querySelector(cls).getBoundingClientRect().toJSON();
      return {width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth,
        app: rect(".hd-game"), floor: rect(".hd-floor"), hand: rect(".hd-bottom"),
        card: rect(".hd-hand .hd-card"), bar: rect(".hd-actbar"), status: rect(".hd-status")};
    });
    assert(box.scrollWidth <= box.width + 1, width + ": 页面横溢");
    if (desk) {
      assert(box.app.width >= box.width - 1 && box.floor.width > Math.min(box.width, 1330) * .49, width + ": 舞池仍被挤在手机窄栏");
      assert(box.floor.right <= box.hand.left && box.status.bottom <= box.hand.top + 1, width + ": 舞池与手牌/提示区重叠");
      assert(box.bar.bottom <= height + 1 && box.card.bottom < box.bar.top + 10, width + ": 操作按钮或手牌被遮住");
    } else if (width < height) {
      assert(box.floor.bottom <= box.hand.top + 1 && box.floor.width > width * .85, "手机竖屏未保留原有布局");
    } else {
      assert(box.floor.right <= box.hand.left + 1, "手机横屏左右布局退化");
    }
    assert.equal(await p.locator("vite-error-overlay").count(), 0, "开发服务器遮罩挡住页面，须用正式构建复核");
    if (process.env.HD_OUT) {
      mkdirSync(process.env.HD_OUT, {recursive:true});
      await p.screenshot({path:join(process.env.HD_OUT, "hd-" + width + "x" + height + ".png")});
    }
    console.log(width + "×" + height + " 画布=" + box.app.width + " 舞池=" + box.floor.width.toFixed(0) + " 手牌区=" + box.hand.width.toFixed(0));
  }
  await p.setViewportSize({width:1440,height:900});
  await p.getByRole("button", {name:"我的笔记"}).click();
  await p.locator(".hd-sheet").waitFor();
  await p.locator(".hd-close").click();
  await p.locator(".hd-hand .hd-card").first().click();
  await p.locator(".hd-hand .hd-card.on").waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
