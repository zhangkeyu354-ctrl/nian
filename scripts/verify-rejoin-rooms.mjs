// 普通房间：每款游戏开房、两人入座，真浏览器刷新 3 次 + 模拟微信回到最初链接，检查名字有没有多出来
// 用法：先 npm run build 并启动服务器，再 REJOIN_URL=http://127.0.0.1:端口 node scripts/verify-rejoin-rooms.mjs [游戏代号...]
// 不带参数就从大厅（GameHall.tsx）读出全部在线游戏逐款检查。
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
const base = process.env.REJOIN_URL ?? "http://127.0.0.1:3271";
const hall = readFileSync(new URL("../apps/web/src/GameHall.tsx", import.meta.url), "utf8");
const games = process.argv.slice(2).length ? process.argv.slice(2) : [...new Set([...hall.matchAll(/online: "\/\?game=([a-z-]+)"/g)].map(m => m[1]))];
const browser = await chromium.launch();
const results = [];
const NAME_BTN = /^(加入|加入房间|入座|坐下|就座|进入房间|确定|加入游戏|加入对局|开房|创建房间|创建|开一个房间|新建房间|开始|进入)$/;
async function seat(page, name) {
  const input = page.locator('input:visible:not([type=checkbox]):not([type=radio]):not([type=range])').first();
  await input.waitFor({ timeout: 12000 });
  await input.fill(name);
  const btns = page.locator("button:visible");
  const n = await btns.count();
  const texts = []; for (let i = 0; i < n; i++) texts.push((await btns.nth(i).innerText()).trim());
  // 已经在某个房间链接里就优先「加入」，不要误点「创建房间」开出新房
  const order = page.url().includes("room=") ? [/加入|入座|坐下|坐进|登舰|进入|进去|就位/, NAME_BTN, /创建|开房|开个/] : [/创建|开房|开个/, NAME_BTN, /加入|入座|坐下|坐进|登舰|进入|进去|就位/];
  for (const re of order) { const i = texts.findIndex(t => re.test(t) && t.length < 12); if (i >= 0) { await btns.nth(i).click(); return texts[i]; } }
  await input.press("Enter"); return "Enter";
}
const count = async (page, name) => (await page.locator("body").innerText()).split(name).length - 1;
for (const game of games) {
  const ctxA = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const ctxB = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const a = await ctxA.newPage(), b = await ctxB.newPage();
  try {
    await a.goto(`${base}/?game=${game}`); await a.waitForTimeout(2500);
    const how = await seat(a, "房主乙");
    await a.waitForURL(/room=/, { timeout: 12000 }); await a.waitForTimeout(2000);
    if (await a.locator('input:visible').count() && !(await count(a, "房主乙"))) await seat(a, "房主乙");
    const url = a.url();
    await b.goto(url); await b.waitForTimeout(2500); await seat(b, "刷新甲"); await b.waitForTimeout(2500);
    const before = await count(a, "刷新甲");
    for (let i = 0; i < 3; i++) { await b.reload(); await b.waitForTimeout(3000); }
    await b.goto(`${base}/?game=${game}`); await b.waitForTimeout(3500);
    await a.waitForTimeout(1500);
    const after = await count(a, "刷新甲");
    const inputs = b.locator('input:visible:not([type=checkbox]):not([type=radio]):not([type=range])');
    const bNeedsName = await inputs.count() ? await inputs.first().evaluate(el => /昵称|名字|名称/.test((el.placeholder || "") + (el.closest("label")?.textContent || "") + (el.getAttribute("aria-label") || ""))) : false;
    if (process.env.SHOT) { await b.screenshot({ path: `${process.env.SHOT}/${game}-b.png` }); await a.screenshot({ path: `${process.env.SHOT}/${game}-a.png` }); }
    const line = `${game}: 房主页「刷新甲」出现 ${before}→${after} 次 · 刷新者回到 ${b.url().replace(base, "")}${bNeedsName ? " · 刷新者页面又要求填名字" : ""} (${how})`;
    results.push((before > 0 && after === before && !bNeedsName ? "OK  " : "BAD ") + line);
  } catch (e) { results.push(`ERR ${game}: ${e.message.split("\n")[0]}`); }
  finally { await ctxA.close(); await ctxB.close(); }
  console.log(results.at(-1));
}
await browser.close();
const failed = results.filter(line => !line.startsWith("OK"));
console.log(failed.length ? `\n${failed.length} 款有问题` : `\n全部 ${results.length} 款通过`);
process.exit(failed.length ? 1 : 0);
