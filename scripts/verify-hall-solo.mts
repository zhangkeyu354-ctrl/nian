// 实际浏览器：大厅单人筛选按真实单人/人机补位分组，其他人数与搜索不回退。
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// 款数从大厅的名单里数，加了新游戏不用再来改数字（大厅文件带样式，不能直接引用）
const hall = readFileSync(new URL("../apps/web/src/GameHall.tsx", import.meta.url), "utf8"), listed = (name: string) => JSON.parse(hall.match(new RegExp(`export const ${name} = (\\[.*?\\]);`))![1]) as string[];
const NATIVE_SOLO_GAMES = listed("NATIVE_SOLO_GAMES"), BOT_SOLO_GAMES = listed("BOT_SOLO_GAMES");
const base = process.env.HALL_URL ?? "http://127.0.0.1:3400";
const out = process.env.SOLO_OUT ?? "docs/lobby-check";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] } : {});
try {
  for (const [width,height] of [[360,640],[390,844],[844,390],[1366,768]]) {
    const c = await browser.newContext({viewport:{width,height}, isMobile:width<1000, hasTouch:width<1000});
    const p = await c.newPage(), errors: string[] = [];
    p.on("pageerror", e => errors.push(e.message));
    await p.goto(base);
    await p.getByTestId("hall-players-1").click();
    const native = p.getByTestId("hall-solo-native"), bots = p.getByTestId("hall-solo-bots");
    assert.equal(await native.locator(".cart").count(),9);
    assert.equal(await bots.locator(".cart").count(),BOT_SOLO_GAMES.length);
    assert.match(await p.getByTestId("hall-count").innerText(),new RegExp(`${NATIVE_SOLO_GAMES.length + BOT_SOLO_GAMES.length} / \\d+`));
    assert.ok(await native.getByTestId("cart-hm").isVisible());
    assert.ok(await bots.getByTestId("cart-rose").isVisible());
    assert.ok((await native.locator(".cart small").allTextContents()).every(t=>t.includes("单人玩法")));
    assert.ok((await bots.locator(".cart small").allTextContents()).every(t=>t.includes("可加人机")));
    assert.equal(await p.locator(".hall2-solo-results [data-testid='cart-tp']").count(),0);
    assert.equal(await p.locator(".hall2-solo-results [data-testid='cart-avalon']").count(),0);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    const truncated = await p.locator(".hall2-solo-results .cart small").evaluateAll(els=>els.filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.textContent));
    assert.deepEqual(truncated,[]);
    await native.locator("h4").evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top-80));
    await p.waitForTimeout(900);
    await p.screenshot({path:`${out}/solo-${width}-${height}-native.png`});
    await bots.locator("h4").evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top-80));
    await p.waitForTimeout(900);
    await p.screenshot({path:`${out}/solo-${width}-${height}-bots.png`});
    await p.getByTestId("hall-search").fill("卡波");
    assert.equal(await native.count(),0); assert.equal(await bots.locator(".cart").count(),1);
    await bots.getByTestId("cart-cb").click(); await p.locator(".hall-sheet").waitFor();
    await p.goBack(); await p.locator(".hall-sheet").waitFor({state:"hidden"});
    assert.equal(await bots.locator(".cart").count(),1);
    await p.getByTestId("hall-search").fill("自然和弦");
    assert.equal(await bots.count(),0); assert.equal(await native.locator(".cart").count(),1);
    await p.getByTestId("hall-search").fill("");
    await p.getByTestId("hall-players-2").click();
    assert.equal(await p.getByTestId("hall-solo-results").count(),0);
    assert.equal(await p.locator(".hall2-grid [data-testid='cart-rose']").count(),0);
    assert.equal(await p.locator(".hall2-grid [data-testid='cart-cb']").count(),1);
    assert.deepEqual(errors,[]);
    console.log(`✓ ${width}×${height}：${NATIVE_SOLO_GAMES.length}+${BOT_SOLO_GAMES.length}、标签、无横溢/标签截断、搜索、详情返回与二人筛选`);
    await c.close();
  }
} finally { await browser.close(); }
