import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium, type BrowserContext, type Locator, type Page } from "playwright";

const base = process.env.ENTRY_TEST_URL ?? "http://127.0.0.1:3400";
assert(["127.0.0.1", "localhost", "[::1]"].includes(new URL(base).hostname), "只允许本机测试");
const out = resolve(process.env.PKM_WAIT_SCREEN_DIR ?? "docs/audit/screens/pkm-waiting-exit");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), args: ["--no-sandbox"] });
const testSizes = [[390, 753], [360, 640], [844, 390]] as const;
const names = ["主持晓", "桌友晴"] as const;
const errors: string[] = [];
const evidence: unknown[] = [];
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const partyUrl = (code: string) => base + "/?party=" + code;
const seats = (page: Page) => page.locator(".pkm-seat[data-open='false']");
const partyMembers = (page: Page) => page.getByRole("region", { name: "派对成员", exact: true });
const audioOff = async (ctx: BrowserContext, name: string) => {
  await ctx.addInitScript(value => {
    localStorage.setItem("zl:nickname", value);
    localStorage.setItem("party-name", value);
    localStorage.setItem("pkm:sound", "off");
    localStorage.setItem("pkm:motion", "off");
  }, name);
};
async function newPage(ctx: BrowserContext, name: string) {
  const page = await ctx.newPage();
  page.setDefaultTimeout(11_000);
  page.on("pageerror", e => errors.push(name + "：" + e.message));
  page.on("console", e => { if (e.type() === "error") errors.push(name + "：" + e.text()); });
  return page;
}
const shot = (page: Page, name: string) => page.screenshot({ path: join(out, name + ".png"), animations: "disabled" });
const parentCode = (page: Page) => new URL(page.url()).searchParams.get("party");
const childCode = (page: Page) => new URL(page.url()).searchParams.get("room");
async function skipBrief(page: Page) {
  const dismiss = button(page, "我看懂了");
  await dismiss.waitFor({ state: "visible" });
  await dismiss.click();
}
async function locateAndStartPkm(h: Page, g: Page) {
  await h.locator('.party-games button[data-game="pkm"]').click();
  await h.locator(".party-detail .party-start-button").click();
  await Promise.all([h, g].map(p => p.getByTestId("pkm-waiting").waitFor()));
  await Promise.all([h, g].map(skipBrief));
  assert.equal(childCode(h), childCode(g));
  assert.equal(await seats(h).count(), 2);
}
async function checkTap(target: Locator) {
  const box = await target.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, right: rect.right, bottom: rect.bottom,
      inViewport: rect.x >= 0 && rect.y >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight,
      hit: hit && el.contains(hit), pageOverflow: document.documentElement.scrollWidth - innerWidth };
  });
  assert(box.inViewport && box.hit && box.height >= 44 && box.width >= 44 && box.pageOverflow <= 1, JSON.stringify(box));
  return box;
}
async function playFirstAction(h: Page) {
  const board = h.getByTestId("pkm-table");
  await board.locator("[data-pkm-main=take]").click();
  for (const color of ["red", "blue", "black"]) await h.locator('.pkm-ball-option[data-color="' + color + '"]').click();
  await h.locator("[data-pkm-dialog-main=take]").click();
}

async function runWaitingScenario(width: number, height: number, replacement: "人机" | "真人") {
  const label = width + "x" + height;
  const [hc, gc] = await Promise.all(names.map(() => browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true })));
  await Promise.all([audioOff(hc, names[0]), audioOff(gc, names[1])]);
  const h = await newPage(hc, "房主/" + label);
  let g = await newPage(gc, "客人/" + label);
  try {
    await h.goto(partyUrl("new"));
    await h.locator(".party-lobby").waitFor();
    const originalParty = parentCode(h);
    assert(originalParty);
    await g.goto(partyUrl(originalParty));
    await g.locator(".party-lobby").waitFor();
    await locateAndStartPkm(h, g);
    let originalChild = childCode(h);

    // 房主退回的是原派对，两个真人仍在里面，不是把某一位散回大厅。
    if (width === 390) {
      await button(h, "派对房").click();
      await Promise.all([h, g].map(p => p.locator(".party-lobby").waitFor()));
      assert.equal(parentCode(h), originalParty);
      assert.equal(parentCode(g), originalParty);
      assert.equal(childCode(h), null);
      assert.equal(childCode(g), null);
      await shot(h, label + "-两人回原派对");
      await locateAndStartPkm(h, g);
      assert.notEqual(childCode(h), originalChild);
      originalChild = childCode(h);

      // 非主动退出仍保座；同一浏览器上下文重开子页仍在原座。
      await g.close();
      await h.locator(".pkm-seat").filter({ hasText: names[1] }).getByText(/暂离/).waitFor();
      await h.getByText(/有玩家还没连回座位/).waitFor();
      assert.equal(await button(h, "开始游戏").isDisabled(), true);
      g = await newPage(gc, "客人重连/" + label);
      await g.goto(partyUrl(originalParty));
      await g.getByTestId("pkm-waiting").waitFor();
      await skipBrief(g);
      assert.equal(childCode(g), originalChild);
      assert.equal(await seats(h).count(), 2);
    }

    await g.locator(".party-pkm-waiting").waitFor();
    const guestBack = button(g, "派对房");
    assert(await guestBack.isDisabled(), "客人不能结束包含其他人的派对子桌");
    const cannotBack = await g.locator("#pkm-guest-back-reason").textContent();
    assert.match(cannotBack ?? "", /只有房主能带全桌回派对房/);
    const memberButton = button(g, /^成员 /);
    const memberBounds = await checkTap(memberButton);
    await shot(g, label + "-客人候场");

    if (width === 360) {
      await button(g, "更多").click();
      await button(g, "派对成员与退席").click();
    } else {
      await memberButton.click();
    }
    const people = partyMembers(g);
    await people.waitFor();
    await people.getByText(/只有房主能带全桌回派对房/).waitFor();
    const exit = button(g, "离开派对房并让出座位");
    const exitBounds = await checkTap(exit);
    await shot(g, label + "-客人退席入口");
    await exit.click();
    await g.waitForURL(url => url.pathname === "/" && url.search === "");
    await h.getByText(/还差一位玩家/).waitFor();
    assert(await button(h, "开始游戏").isDisabled(), "只有一个人时不能开局");
    assert.equal(await seats(h).count(), 1);
    assert.equal(childCode(h), originalChild, "释放座位没有切换主机所在子桌");
    await shot(h, label + "-同子桌空位与禁用原因");

    if (replacement === "真人") {
      // 仍然只用原来的两个真人；同昵称入座成功说明旧席位已被主动释放。
      await g.goto(partyUrl(originalParty));
      await g.getByTestId("pkm-waiting").waitFor();
      await skipBrief(g);
      assert.equal(childCode(g), originalChild);
      if (await button(g, "我准备好了").count()) await button(g, "我准备好了").click();
    } else {
      await button(h, "添加人机").click();
      await h.getByText("练习搭档 1", { exact: true }).waitFor();
    }
    if (await button(h, "我准备好了").count()) await button(h, "我准备好了").click();
    await h.getByLabel("先手玩家").selectOption({ label: names[0] });
    await button(h, "开始游戏").click();
    await h.getByTestId("pkm-table").waitFor();
    await h.getByText("第 1 轮", { exact: true }).waitFor();
    assert.equal(childCode(h), originalChild);
    assert.equal(await h.locator(".pkm-score-chip").count(), 2);
    assert.equal(await memberButton.isVisible(), false, "开局后不能继续沿候场入口退席");
    assert.equal(await h.locator(".party-people-toggle").isVisible(), false);
    await button(h, "更多").click();
    assert.equal(await button(h, "派对成员与退席").count(), 0);
    await button(h, "关闭更多").click();
    await shot(h, label + "-补" + replacement + "真的开局");
    await playFirstAction(h);
    if (replacement === "人机") {
      // 跨过人机自己的第一手，进入第二轮，不只看见一张空牌桌。
      await h.getByText("第 2 轮", { exact: true }).waitFor();
      await h.locator("[data-pkm-main=take]").waitFor();
    } else {
      await g.getByTestId("pkm-table").waitFor();
      await g.getByText("第 1 轮", { exact: true }).waitFor();
      await g.locator("[data-pkm-main=take]").waitFor();
      await playFirstAction(g);
      await h.getByText("第 2 轮", { exact: true }).waitFor();
      await shot(g, label + "-补真人双端第二轮");
    }
    const result = { viewport: label, replacement, roomStayed: childCode(h) === originalChild,
      waitingMember: memberBounds, waitingLeave: exitBounds, guestBackReason: cannotBack,
      bothFirstTurnsCompleted: true, afterStartWaitingExitHidden: true };
    evidence.push(result);
    console.log(JSON.stringify(result));
  } finally {
    await Promise.all([hc.close(), gc.close()]);
  }
}

try {
  for (const [width, height] of testSizes) {
    await runWaitingScenario(width, height, width === 360 ? "真人" : "人机");
  }
  assert.deepEqual(errors, []);
} finally {
  writeFileSync(join(out, "待开桌主动退席_浏览器验证.json"), JSON.stringify({ validations: evidence, errors }, null, 2) + "\n");
  await browser.close();
}
