// 先 build 和启动本地联机服务。node --import tsx scripts/verify-rule-sources.mts [cr,ll,cz]
// ENTRY_TEST_URL 默认 127.0.0.1:3400；可用 PW_CHROME 和 RULE_SHOTS 指定浏览器与截图目录。
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Locator, type Page } from "playwright";
import { catalog } from "../apps/web/src/rule-sources/catalog.ts";

const base = process.env.ENTRY_TEST_URL ?? "http://127.0.0.1:3400";
if (!["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname)) throw Error("只对本地服务器验收");
const dir = process.env.RULE_SHOTS;
if (dir) mkdirSync(dir, { recursive: true });
const only = process.argv[2]?.split(",");
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
const errors: string[] = [];
const shots = async (p: Page, name: string) => {
  if (dir) await p.screenshot({ path: join(dir, name + ".png"), animations: "disabled" });
};
const checkLayout = async (dialog: Locator, id: string) => {
  const bad = await dialog.evaluate(node => {
    const issue = Array.from(node.querySelectorAll<HTMLElement>("button, a, p, h2, h3, h4, li, input, .rules-scroll, .rules-paper"))
      .find(n => n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 1);
    if (issue) return "横向溢出 " + (issue.className || issue.innerText);
    const close = node.querySelector<HTMLElement>("header button:last-child")!;
    const box = close.getBoundingClientRect();
    if (box.top < 0 || box.right > innerWidth || box.bottom > innerHeight || box.height < 43) return "关闭被遮挡或太小";
    if (document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) !== close) return "关闭被遮挡";
    return "";
  });
  assert.equal(bad, "", id + ": " + bad);
};
try {
  const context = await browser.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true });
  await context.addInitScript(() => { localStorage.setItem("party-name", "查规则"); });
  const p = await context.newPage();
  p.setDefaultTimeout(9000);
  p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  p.on("pageerror", e => errors.push(e.message));
  const reader = p.locator(".rules-reader[open]");
  const close = reader.getByRole("button", {name:"关闭规则与出处"});
  const sources = reader.getByRole("button", { name:"版本与出处", exact:true });
  const checkGame = async (id: string) => {
    const guide = reader.locator(".rules-guide");
    await guide.waitFor();
    assert.equal(await guide.locator("h3").count(),4,id);
    await checkLayout(reader, id);
    await sources.click();
    const actual = await reader.locator("article a").evaluateAll(links =>
      links.map(a => a.getAttribute("target")==="_blank" && a.getAttribute("rel")==="noopener noreferrer" ? a.getAttribute("href") : null));
    assert.equal(await reader.locator("article").count(),catalog[id].length,id);
    assert.deepEqual(actual.sort(),catalog[id].flatMap(row => row.sources.map(s=>s.url)).sort(),id);
    await reader.locator("article").last().scrollIntoViewIfNeeded();
    await checkLayout(reader,id);
  };
  await p.goto(base);
  const index = p.getByTestId("rules-index");
  await index.waitFor();
  const ids = await p.locator(".hall2-grid .cart").evaluateAll(xs => xs.map(x=>x.getAttribute("data-testid")!.slice(5)));
  const check = only ?? ids;
  if (!only) assert.deepEqual([...ids].sort(),Object.keys(catalog).sort());
  await p.waitForTimeout(650);
  await shots(p,"hall-390");
  await index.click();
  const rows = reader.locator(".rules-directory button");
  await rows.first().waitFor();
  assert.equal(await rows.count(),ids.length);
  await shots(p,"index-390");
  const search = reader.getByRole("searchbox");
  await search.fill("不存在的游戏XYZ");
  await reader.locator(".rules-empty").waitFor();
  await search.fill("自选升级");
  await rows.filter({hasText:"胡闹咖啡厅"}).click();
  const hit = reader.locator("article[data-match]");
  assert.match(await hit.innerText(), /自选升级/);
  await checkLayout(reader,"自选升级");
  await shots(p,"variant-390");
  // 不向外站发送请求，只验证新标签页、安全属性和返回后原弹层状态。
  const url = await hit.locator("a").first().getAttribute("href");
  assert.ok(url);
  await context.route(url.split("#")[0], route => route.fulfill({ status:200, contentType:"text/plain", body:"source" }));
  const [external] = await Promise.all([context.waitForEvent("page"), hit.locator("a").first().click()]);
  await external.waitForLoadState();
  assert.equal(external.url(),url);
  assert.equal(await external.evaluate(()=>window.opener),null);
  await external.close();
  assert.ok(await hit.isVisible());
  await reader.getByText("‹ 目录").click();
  assert.equal(await search.inputValue(),"自选升级");
  assert.ok(await rows.first().evaluate(n=>n===document.activeElement));
  await search.fill("");
  for (const id of check) {
    const row = rows.nth(ids.indexOf(id));
    await row.click(); await checkGame(id);
    await reader.getByText("‹ 目录").click();
    assert.ok(await row.evaluate(n=>n===document.activeElement),id);
  }
  await close.click();
  assert.ok(await index.evaluate(n=>n===document.activeElement));
  console.log("目录和来源",check.length,"款；变体搜索、外链打开及返回、焦点复位正常");
  for (const id of check) {
    await p.getByTestId("cart-"+id).first().click();
    const detail = p.getByTestId("hall-detail");
    const open = detail.getByTestId("rules-"+id);
    await open.click();
    await reader.locator(".rules-guide").waitFor();
    assert.equal(await reader.locator("h2").innerText().then(t=>t.replace("规则与出处","").trim()),await detail.getAttribute("aria-label"),id);
    if (id==="cr") await shots(p,"guide-390");
    await p.keyboard.press("Escape");
    await reader.waitFor({state:"hidden"});
    assert.ok(await detail.isVisible(),id);
    assert.ok(await open.evaluate(n=>n===document.activeElement),id);
    if (id==="cr") await shots(p,"detail-390");
    await p.keyboard.press("Escape");
    await detail.waitFor({state:"detached"});
  }
  console.log("普通详情",check.length,"款；关闭规则不关闭详情");
  for (const [width,height] of [[320,568],[360,640],[390,844],[844,390],[1366,768]]) {
    await p.setViewportSize({width,height});
    await index.click();
    await rows.first().waitFor();
    await checkLayout(reader,"目录"+width);
    await rows.filter({hasText:"胡闹咖啡厅"}).click();
    await checkGame("cr");
    await reader.locator("article").first().scrollIntoViewIfNeeded();
    await shots(p,"sources-"+width);
    await close.click();
  }
  await p.setViewportSize({width:390,height:844});
  await p.goto(base+"/?view=old-hall");
  await p.getByTestId("rules-cn").click();
  await reader.waitFor(); await close.click();
  await p.goto(base+"/?party=new");
  await p.locator(".party-lobby").waitFor();
  const urlBefore = p.url();
  for (const id of check) {
    const game = id==="crime-scene" ? "cs" : id;
    await p.locator('.party-games button[data-game="'+game+'"]').click();
    const detail = p.locator(".party-detail");
    const bots = detail.locator("input[type=checkbox]");
    if (await bots.count()) await bots.uncheck();
    await detail.getByTestId("rules-"+id).click();
    await reader.locator(".rules-guide").waitFor();
    await close.click();
    if (await bots.count()) assert.equal(await bots.isChecked(),false);
    assert.equal(p.url(),urlBefore);
    await detail.getByRole("button",{name:"关闭游戏详情"}).click();
  }
  console.log("派对详情",check.length,"款；开局选择未改变");
  await p.locator('.party-games button[data-game="cr"]').click();
  await p.locator(".party-detail input[type=checkbox]").check();
  await shots(p,"party-390");
  await p.locator(".party-start-button").click();
  await p.locator(".party-brief-bar summary").click();
  await p.locator(".party-brief-body").getByTestId("rules-cr").click();
  await reader.locator(".rules-guide").waitFor();
  await close.click();
  assert.ok(await p.getByRole("button",{name:"我看懂了"}).isVisible());
  assert.deepEqual(errors,[]);
  console.log("旧大厅、派对速览、5 种视口通过；控制台错误 0");
} finally { await browser.close(); }
