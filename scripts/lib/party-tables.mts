// 在本机测试服务器上，用几部假手机在派对房里把任意一款游戏真正开起来。
// verify-play.mts（乱点、断线演练）和 verify-smooth-update.mts（换版本接回）共用；新游戏开局按钮特殊时只改这里。
import type { Browser, Page } from "playwright";

export const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
export const quiet = (p: Promise<unknown>) => p.then(() => true, () => false);
/** 第一部是常见手机，第二部是小屏；其余和第一部一样 */
export const SIZES = [{ width: 390, height: 844 }, { width: 360, height: 640 }];
export async function person(browser: Browser, name: string, viewport = { width: 390, height: 740 }) {
  const c = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
  await c.addInitScript(n => { try { if (!localStorage.getItem("zl:nickname")) { localStorage.setItem("zl:nickname", n); localStorage.setItem("party-name", n); } } catch { /* 忽略 */ } }, name);
  await c.addInitScript("window.__name = (f) => f"); // tsx 编译后的函数搬进网页里跑时要用
  const p = await c.newPage(); p.setDefaultTimeout(20_000); return p;
}
export async function listGames(browser: Browser, base: string): Promise<string[]> {
  const probe = await person(browser, "探"); await probe.goto(base + "/?party=new", { waitUntil: "domcontentloaded" });
  await quiet(probe.getByRole("button", { name: "创建文字房" }).click({ timeout: 3000 })); await probe.locator(".party-lobby").waitFor();
  const games = await probe.$$eval(".party-games button[data-game]", bs => bs.map(x => x.getAttribute("data-game")!));
  await probe.context().close(); return games;
}
export type Table = { game: string; host: Page; guests: Page[]; errors: string[]; started: boolean; before: string; at: string; /** 准备、开始再点一遍：机器慢时，客人还没连上，第一次点不算数 */ press?: () => Promise<boolean> };
/** bots=false：不用人机补位，人数不够就多开几部手机。sizes：各部手机的屏幕，默认都是 390×740 */
export async function openTable(browser: Browser, base: string, game: string, { bots: useBots = true, sizes = [] as { width: number; height: number }[] } = {}): Promise<Table> {
  let seat = 0; const person1 = (name: string) => person(browser, name, sizes.length ? sizes[seat++ % sizes.length] : undefined);
  const host = await person1("房主甲"), guest = await person1("客人乙"), guests = [guest], errors: string[] = [];
  const track = (p: Page) => p.on("pageerror", e => errors.push((e.stack || String(e)).replace(/\s+/g, " ").slice(0, 260)));
  track(host); track(guest);
  await host.goto(base + "/?party=new", { waitUntil: "domcontentloaded" });
  await host.locator(".party-lobby").waitFor();
  const partyCode = new URL(host.url()).searchParams.get("party")!;
  await guest.goto(base + "/?party=" + partyCode, { waitUntil: "domcontentloaded" }); await guest.locator(".party-lobby").waitFor();
  await host.locator(`.party-games button[data-game="${game}"]`).click();
  const bots = host.locator(".party-bots-option input[type=checkbox]"); if (useBots && await bots.count()) await quiet(bots.first().check({ timeout: 1500 }));
  // 不支持人机补位且人数不够时，自动补齐真人玩家进房间
  const shortNote = host.locator(".party-short-note");
  if (await shortNote.count()) {
    const m = /还差\s*(\d+)\s*人/.exec(await shortNote.first().innerText());
    const need = m ? Number(m[1]) : 0;
    const names = ["客人丙", "客人丁", "客人戊", "客人己"];
    for (let k = 0; k < need && k < names.length; k++) {
      const extra = await person1(names[k]); track(extra); guests.push(extra);
      await extra.goto(base + "/?party=" + partyCode, { waitUntil: "domcontentloaded" }); await extra.locator(".party-lobby").waitFor();
    }
    if (need > 0) await wait(400);
  }
  await host.locator(".party-detail .party-start-button").click();
  await Promise.all([host, ...guests].map(p => p.locator(".party-game").waitFor({ state: "attached" })));
  await Promise.all([host, ...guests].map(p => quiet(p.locator(".party-game").getByText("正在进入游戏").waitFor({ state: "detached", timeout: 10_000 }))));
  if (game === "rt") {
    // 大富翁手机竖屏进房后会要求横屏。像玩家一样旋转，再实际点准备/开始。
    for (const p of [host, ...guests]) {
      const size = p.viewportSize();
      if (size && size.height > size.width) await p.setViewportSize({width: size.height, height: size.width});
      await p.getByTestId("rt-lobby").waitFor();
    }
    await quiet(guests[0].getByTestId("rt-ready").click({ timeout: 10_000 }));
    await quiet(host.locator('[data-testid="rt-start"]:not([disabled])').click({ timeout: 10_000 }));
    const started = await quiet(guests[0].locator(".rt-app[data-playing]").waitFor({ timeout: 10_000 }));
    await wait(2500);
    return { game, host, guests, errors, started, before: "", at: "" };
  }
  if (game === "clever") { // 牌桌是内嵌网页
    const table = (p: Page) => p.frameLocator('[data-testid="clever-frame"]');
    await quiet(table(host).locator("#launch:not([disabled])").click({ timeout: 15_000 }));
    const started = await quiet(table(guests[0]).locator(".cell").first().waitFor({ timeout: 10_000 }));
    await wait(2500);
    return { game, host, guests, errors, started, before: "", at: "" };
  }
  if (game === "ds") { // 牌桌是内嵌网页，人齐自动发牌
    const started = await quiet(guests[0].frameLocator('iframe[title="深海任务"]').locator("button.card").first().waitFor({ timeout: 10_000 }));
    await wait(1500);
    return { game, host, guests, errors, started, before: "", at: "" };
  }
  if (game === "camel") { // 牌桌是内嵌网页
    const table = (p: Page) => p.frameLocator('iframe[title="骆驼大赛"]');
    const press = async () => {
      await quiet(table(host).getByRole("button", { name: "开赛" }).click({ timeout: 10_000 }));
      return quiet(table(guests[0]).locator("#py").waitFor({ timeout: 10_000 }));
    };
    const started = await press(); await wait(2500);
    return { game, host, guests, errors, started, before: "", at: "", press };
  }
  if (game === "mz") { // 牌桌是内嵌网页：房主发牌，每人看完点“记住了”
    const table = (p: Page) => p.frameLocator('iframe[title="似帽非帽"]');
    const press = async () => {
      for (const p of [...guests, host]) await quiet(p.getByRole("button", { name: "我看懂了" }).first().click({ timeout: 800 }));
      await quiet(table(host).locator('[data-action="START"]:not([disabled])').click({ timeout: 8000 }));
      const dealt = await quiet(table(guests[0]).locator('[data-action="READY"]').waitFor({ timeout: 10_000 }));
      for (const p of [host, ...guests]) await quiet(table(p).locator('[data-action="READY"]').click({ timeout: 3000 }));
      return dealt;
    };
    const started = await press(); await wait(2500);
    return { game, host, guests, errors, started, before: "", at: "", press };
  }
  if (game === "fc") { // 两个人就能开，第一步是飞船降临
    const press = async () => { await quiet(host.locator('[data-testid="fc-start"]:not([disabled])').click({ timeout: 8000 })); return await quiet(guests[0].locator(".fc-table").waitFor({ timeout: 10_000 })); };
    const started = await press(); await wait(3500);
    return { game, host, guests, errors, started, before: "", at: "", press };
  }
  if (game === "bw") { // 先放片头，再各自挑身份。两个人不够开局，房主先加一个电脑
    const press = async () => {
      for (const p of [...guests, host]) await quiet(p.getByRole("button", { name: "我看懂了" }).first().click({ timeout: 800 }));
      for (let n = guests.length + 1; n < 3; n++) await quiet(host.getByTestId("bw-add-bot").click({ timeout: 3000 }));
      await quiet(host.locator('[data-testid="bw-start"]:not([disabled])').click({ timeout: 8000 }));
      return await quiet(guests[0].getByTestId("bw-table").waitFor({ timeout: 10_000 }));
    };
    const started = await press(); await wait(3500);
    return { game, host, guests, errors, started, before: "", at: "", press };
  }
  if (game === "mq") { // 开始以后先亮面具，每人都点“我记住了”才轮到第一个人
    const press = async () => {
      for (const p of [...guests, host]) await quiet(p.getByRole("button", { name: "我看懂了" }).first().click({ timeout: 800 }));
      await quiet(host.locator('[data-testid="mq-start"]:not([disabled])').click({ timeout: 8000 }));
      const dealt = await quiet(guests[0].getByTestId("mq-ready").waitFor({ timeout: 10_000 }));
      for (const p of [host, ...guests]) await quiet(p.getByTestId("mq-ready").click({ timeout: 3000 }));
      return dealt;
    };
    const started = await press(); await wait(2500);
    return { game, host, guests, errors, started, before: "", at: "", press };
  }
  if (game === "cn") {
    for (const [idx, p] of [host, ...guests].entries()) await quiet(p.getByRole("button", { name: idx % 2 === 0 ? "加入红队" : "加入蓝队" }).click({ timeout: 3000 }));
    await wait(500);
    const started = await quiet(host.locator('[data-testid="cn-start"]:not([disabled])').click({ timeout: 5000 }));
    await wait(2500);
    return { game, host, guests, errors, started, before: "", at: "" };
  }
  if (game === "pkm") {
    await wait(2000);
    const sel = host.getByLabel("先手玩家");
    await sel.waitFor({ timeout: 8000 });
    const val = await sel.evaluate((el: HTMLSelectElement) => [...el.options].find(o => o.value)?.value ?? "");
    if (val) await sel.selectOption(val);
    await wait(500);
    const started = await quiet(host.getByRole("button", { name: "开始游戏" }).click({ timeout: 5000 }));
    await wait(2500);
    return { game, host, guests, errors, started, before: "", at: "" };
  }
  if (game === "bf") {
    await wait(2000);
    for (const [idx, p] of [host, ...guests].entries()) {
      await p.locator('[data-testid^="bf-race-"]').nth(idx).evaluate(el => (el as HTMLElement).click());
      await p.locator('[data-testid^="bf-race-"].on').waitFor({ timeout: 5000 });
      await p.locator('[data-testid^="bf-cls-"]').nth(idx).evaluate(el => (el as HTMLElement).click());
      await p.locator('[data-testid^="bf-cls-"].on').waitFor({ timeout: 5000 });
    }
    await wait(600);
    await host.locator('[data-testid="bf-start"]:not([disabled])').waitFor({ timeout: 5000 });
    await host.locator('[data-testid="bf-start"]').evaluate(el => (el as HTMLElement).click());
    await wait(2500);
    return { game, host, guests, errors, started: true, before: "", at: "" };
  }
  if (game === "xb") {
    await wait(2000);
    for (const p of [host, ...guests]) {
      for (let step = 0; step < 3; step++) {
        if (await quiet(p.getByRole("button", { name: /下一页|懂了，开播吧/ }).first().click({ timeout: 800 }))) await wait(200);
        else break;
      }
    }
    await wait(500);
    const started = await quiet(host.locator('[data-testid="xb-start"]:not([disabled])').click({ timeout: 5000 }));
    await wait(2500);
    return { game, host, guests, errors, started, before: "", at: "" };
  }
  if (game === "dbd") {
    await wait(1500);
    await quiet(host.getByTestId("side-killer").click({ timeout: 3000 }));
    for (const p of guests) await quiet(p.getByTestId("side-survivor").click({ timeout: 3000 }));
    await wait(500);
    const started = await quiet(host.locator('[data-testid="start-draft"]:not([disabled])').click({ timeout: 4000 }));
    await wait(1500);
    // 选角色：谁那里亮着就点谁的，直到全部选完、棋盘出来
    for (let round = 0, idle = 0; round < 40 && idle < 3; round++) {
      let any = false;
      for (const [k, p] of [host, ...guests].entries()) {
        const look = p.locator('[data-testid^="look-"]:not([disabled])'), n = await look.count(); if (!n) continue;
        await quiet(look.nth((round + k) % n).click({ timeout: 1000 }));
        if (await quiet(p.locator('[data-testid^="pick-"]:not([disabled])').first().click({ timeout: 1000 }))) any = true;
      }
      idle = any ? 0 : idle + 1; await wait(300);
    }
    await wait(1500);
    return { game, host, guests, errors, started, before: "", at: "" };
  }
  await wait(2500);
  const press = async () => {
    for (const p of [...guests, host]) {
      await quiet(p.getByRole("button", { name: /我看懂了|懂了，开播吧|跳过/ }).first().click({ timeout: 1200 }));
      await quiet(p.getByRole("button", { name: /准备好了|^准备/ }).first().click({ timeout: 2500 }));
    }
    await wait(1000);
    // “直接开打”是轮数选项，正则也会命中它；现代艺术的“从房主开始”“开局时抽”也一样。这几款只点开局按钮。
    const start = game === "sk" || game === "moa" || game === "wft" ? host.getByTestId(game + "-start") : host.locator(' [data-testid="lc-start"], [data-testid="uc-start"], [data-testid="xb-start"], [data-testid="fn-start"], [data-testid="sky-start"]').or(
      host.getByRole("button", { name: /^\W*(开始|开门营业|出发|发牌|起航|开局|发身份|进入游戏|开船|开吃|下地干活|上岛|发出密信|开打)/ })
    ).first();
    return await quiet(start.click({ timeout: 3500 }));
  };
  const started = await press();
  await wait(3000);
  return { game, host, guests, errors, started, before: "", at: "", press };
}
