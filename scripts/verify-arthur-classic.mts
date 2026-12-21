/** Real Chromium E2E. Five independent browser storage partitions; every turn through rendered buttons. */
import { chromium } from "playwright";
import type { Page } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const target = process.env.ARTHUR_TEST_URL ?? "http://127.0.0.1:3439";
if (
  !["localhost", "127.0.0.1", "::1", "[::1]"].includes(new URL(target).hostname)
)
  throw Error("仅用于本机");
const output = process.env.ARTHUR_EVIDENCE ?? "test-results/arthur";
mkdirSync(output, { recursive: true });
console.log("启动本机浏览器");
const browser = await chromium.launch({
  headless: true,
  ...(process.env.ARTHUR_BROWSER_BIN
    ? { executablePath: process.env.ARTHUR_BROWSER_BIN }
    : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
});
const pages: Page[] = [],
  errors: string[] = [],
  events: string[] = [];
let code = "";
const click = (p: Page, act: string) =>
  p.locator('[data-act="' + act + '"]').click({ timeout: 6000 });
const valid = (x: unknown, msg: string) => {
  if (!x) throw Error(msg);
};
const cap = async (p: Page, key: string) =>
  await p.screenshot({
    path: join(output, key + ".png"),
    animations: "allow",
    timeout: 6000,
  });
const names = ["墨白", "小鹿", "青羽", "山雨", "雁声"];
const sizes = [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1366, height: 768 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
];
const who = async (selector: string) => {
  for (let t = 0; t < 32; t++) {
    for (const [i, p] of pages.entries()) {
      if (await p.locator(selector).count()) return i;
    }
    await new Promise((r) => setTimeout(r, 70));
  }
  throw Error("找不到可行动的玩家: " + selector);
};
try {
  for (const i of names.keys()) {
      const ctx = await browser.newContext({
        viewport: sizes[i],
        deviceScaleFactor: 1,
        locale: "zh-CN",
        ...(process.env.ARTHUR_RECORD && [0, 2].includes(i) ? { recordVideo: { dir: join(output, "video"), size: sizes[i] } } : {}),
      });
      pages[i] = await ctx.newPage();
      pages[i].setDefaultTimeout(8000);
      pages[i].setDefaultNavigationTimeout(12000);
      pages[i].on("pageerror", (e) => errors.push(e.message));
  }
  const first = pages[0];
  console.log("五端已打开");
  await first.goto(target + "/?game=avalon", { waitUntil: "domcontentloaded" });
  console.log(
    "首页",
    await first.title(),
    (await first.locator("body").innerText()).slice(0, 150),
  );
  await first.getByPlaceholder("其他人怎么称呼你？").fill(names[0]);
  await first.getByRole("button", { name: "创建房间" }).click();
  await first.getByRole("heading", { name: "圆桌名册" }).waitFor();
  code = new URL(first.url()).searchParams.get("room")!;
  valid(code, "没有邀请码");
  console.log("建房", code);
  for (let i = 1; i < 5; i++) {
    const p = pages[i];
    await p.goto(target + "/?game=avalon&room=" + code, {
      waitUntil: "domcontentloaded",
    });
    await p.getByRole("button", { name: "进入 " + code + " 号房" }).waitFor();
    await p.getByPlaceholder("其他人怎么称呼你？").fill(names[i]);
    await p.getByRole("button", { name: "进入 " + code + " 号房" }).click();
    await p.getByRole("heading", { name: "圆桌名册" }).waitFor();
  }
  console.log("五席入座");
  await cap(first, "01-五人候场-390x844");
  await Promise.all(
    pages.map((p) => p.getByRole("button", { name: "准备就绪" }).click()),
  );
  await first.getByRole("button", { name: "开始对局" }).click();
  await Promise.all(pages.map((p) => p.locator(".av5").waitFor()));
  await pages[2].reload();
  await pages[2].locator(".av5").waitFor();
  valid(
    await pages[2]
      .locator('[data-seat="2"]')
      .innerText()
      .then((x) => x.includes("我")),
    "刷新后的座位不一致",
  );
  events.push("五端加入、开局、第三席刷新回原座");
  const actcheck = async (p: Page, sel: string) => {
    const box = await p.locator(sel).boundingBox();
    valid(box, "无法定位 " + sel);
    return await p.locator(sel).evaluate((el) => {
      const r = el.getBoundingClientRect();
      const p = document.elementFromPoint(
        r.left + r.width / 2,
        r.top + r.height / 2,
      );
      return !!p && el.contains(p);
    });
  };
  for (let r = 0; r < 3; r++) {
    console.log("第", r + 1, "轮");
    const leader = await who("[data-act=review]");
    const p = pages[leader];
    const size = [2, 3, 2][r];
    for (let i = 0; i < size; i++)
      await p.locator('[data-act=seat][data-seat="' + i + '"]').click();
    if (process.env.ARTHUR_RECORD) await p.waitForTimeout(450);
    await cap(p, "0" + (r + 2) + "-第" + (r + 1) + "轮队长");
    await click(p, "review");
    if(!r){
      const sizes=[{width:360,height:640},{width:390,height:844},{width:844,height:390},{width:1366,height:768}];const saved=p.viewportSize()!;
      for(const v of sizes){await p.setViewportSize(v); const dims=await p.locator('dialog[open] footer button').evaluateAll(xs=>xs.map(x=>{const e=x as HTMLElement;return [e.offsetHeight,getComputedStyle(e).whiteSpace,e.scrollWidth-e.clientWidth]})); valid(dims.length===2 && dims.every(([h,w,d])=>Number(h)>=44&&w==='nowrap'&&Number(d)<=1),'弹窗操作按钮断行/太矮 '+JSON.stringify([v,dims])); await cap(p,'确认提案-'+v.width+'x'+v.height);events.push('确认窗 '+v.width+'x'+v.height+' 双按钮44px且无断行');}
      await p.setViewportSize(saved);
    }
    await click(p, "submitTeam");
    await Promise.all(
      pages.map((g) => g.locator("[data-act=chooseYes]").waitFor()),
    );
    if (r === 0) {
      await cap(pages[1], "05-表决-844x390");
      await cap(pages[2], "06-表决-1366x768");await cap(pages[3], "06-表决-360x640");
      valid(await actcheck(pages[1], "[data-act=chooseYes]"), "横屏中心被覆盖");
    }
    await Promise.all(
      pages.map(async (g) => {
        await click(g, "chooseYes");
        await click(g, "sendBallot");
      }),
    );
    await Promise.all(pages.map((g) => g.locator(".voteitem .littlecoin:not(.against)").first().waitFor()));
    valid(
      (await first.locator(".actionbody p").innerText())
        .replace(/\s/g, "")
        .includes("5票赞成"),
      "投票汇总不正确",
    );
    if (!r) { if (process.env.ARTHUR_RECORD) await first.waitForTimeout(500); await cap(pages[0], "11-蜡票揭晓-390x844"); await cap(pages[2], "12-蜡票揭晓-1366x768"); }
    await Promise.all(pages.map((g) => click(g, "next")));
    await Promise.all(
      pages.slice(0, size).map(async (g) => {
        await click(g, "missionGood");
        await click(g, "sendBallot");
      }),
    );
    await Promise.all(pages.map((g) => g.locator(".anon-face").first().waitFor()));
    valid(
      (await first.locator(".phaseobj.revealquest .anon-face").count()) === size,
      "任务牌数不符",
    );
    if (!r && process.env.ARTHUR_RECORD) await first.waitForTimeout(600);
    if (!r) await cap(first, "07-第一轮任务结果-390x844");
    await Promise.all(pages.map((g) => click(g, "next")));
    events.push(
      "第" + (r + 1) + "轮：全员赞成；" + size + "张匿名成功；全桌确认",
    );
  }
  const ass = await who("[data-act=targetReview]");
  const p = pages[ass];
  const buttons = p.locator("[data-act=seat]:not([aria-disabled=true])");
  let found = false;
  for (const el of await buttons.all()) {
    await el.click();
    if (await p.locator("[data-act=targetReview]").isEnabled()) {
      found = true;
      break;
    }
  }
  valid(found, "刺客无法选定目标");
  await click(p, "targetReview");
  await click(p, "sendTarget");
  await Promise.all(
    pages.map((g) => g.locator(".endseats>span").first().waitFor()),
  );
  const result = await Promise.all(
    pages.map((g) => g.locator(".av5 .actionbody h2").innerText()),
  );
  valid(new Set(result).size === 1, "结算不一致");
  valid((await first.locator(".endseats>span").count()) === 5, "身份不足五席");
  await cap(first, "08-结算-390x844");
  await cap(pages[1], "09-结算-844x390");
  await cap(pages[2], "10-结算-1366x768");
  await click(first, "rematch");
  await Promise.all(
    pages.map((g) => g.getByRole("heading", { name: "圆桌名册" }).waitFor()),
  );
  events.push("结算一致：" + result[0] + "；原班五人回候场");
  valid(!errors.length, "pageerror: " + errors.join(";"));
  console.log(
    JSON.stringify(
      { result: "通过", room: code, events, pageErrors: errors },
      null,
      2,
    ),
  );
} catch (e) {
  console.error("失败现场", e);
  for (const pp of pages)
    if (pp)
      console.log(
        pp.url(),
        (
          await pp
            .locator("body")
            .innerText()
            .catch(() => "")
        ).slice(0, 350),
      );
  for (let i = 0; i < pages.length; i++)
    try {
      await cap(pages[i], "排查-席" + i);
    } catch {}
  throw e;
} finally {
  writeFileSync(
    join(output, "浏览器记录.json"),
    JSON.stringify({ room: code, events, errors }, null, 2),
  );
  for (const context of browser.contexts()) await context.close();
  await browser.close();
}
