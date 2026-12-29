// 6个独立浏览器，文字派对房；固定小屏和长答案，复现/验证选择题目和软键盘遮挡。
import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";
const URL = process.env.JX_URL ?? "http://127.0.0.1:3000";
const OUT = process.env.SHOTS ?? "/tmp/jx-small";
const BASELINE = process.env.JX_BASELINE === "1";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const pages: Page[] = [];
const errors: string[] = [];
const main = ".jx-main > .jx-dock .jx-main-btn:not([disabled])";
const open = async (i: number) => {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true })).newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript((n) => localStorage.setItem("zl:nickname", n), ["起名字好难啊啊", "小红", "大黄先生", "Christopher", "米粒", "阿豆"][i]);
  pages.push(page); return page;
};
async function enter(page: Page, url: string) {
  await page.goto(url);
  await page.waitForSelector(".party-lobby, [role=radio], input[type=radio]");
  if (!(await page.locator(".party-lobby").count())) {
    await page.getByRole("radio", { name: /文字房/ }).check();
    await page.getByRole("button", { name: /文字房/ }).last().click();
    await page.waitForSelector(".party-lobby");
  }
}
const inspect = async (page: Page) => page.evaluate(() => {
  const stage = document.querySelector(".jx-stage")?.getBoundingClientRect();
  const pick = document.querySelector(".jx-pick")?.getBoundingClientRect();
  const board = document.querySelector(".jx-boardbox")?.getBoundingClientRect();
  const clipped = Array.from(document.querySelectorAll<HTMLElement>(".jx-word")).filter(el=>el.textContent?.trim() && el.scrollHeight > el.parentElement!.clientHeight + 2).map(el=> ({ text: el.textContent, height: el.scrollHeight, cell: el.parentElement!.clientHeight }));
  return {
    top: stage && pick ? Math.max(0, Math.round(stage.top-pick.top)) : 0,
    bottom: stage && pick ? Math.max(0, Math.round(pick.bottom-stage.bottom)) : 0,
    boardOverlap: board && pick ? Math.max(0, Math.round(pick.bottom-board.top)) : 0,
    clipped,
  };
});
try {
  const host = await open(0);
  await enter(host, URL + "/?party=new&choose=1");
  const party = new globalThis.URL(host.url()).searchParams.get("party")!;
  for(let i=1;i<6;i++){const p=await open(i);await enter(p, URL + "/?party=" + party);}
  await host.click('.party-games button[data-game="jx"]'); await host.click(".party-detail .party-start-button");
  for (const p of pages) await p.waitForSelector(".jx-lobby, .jx-game");
  for (const p of pages) if(await p.locator("text=我准备好了").count()) await p.click("text=我准备好了");
  await host.click(".jx-dock >> text=开始");
  for(const p of pages) await p.waitForSelector(".phase-choose");
  await host.waitForTimeout(2000);
  const chooseIndex=(await Promise.all(pages.map(p=>p.locator(".phase-choose .jx-options button:not([disabled])").count()))).findIndex(n=>n>0);
  assert(chooseIndex>=0, "选择题目玩家可识别");
  const chooser=pages[chooseIndex], watcher=pages[(chooseIndex+1)%6];
  const choose=await inspect(chooser), wait=await inspect(watcher);
  await chooser.screenshot({path:OUT+"/01选题-360x640.png"});
  await watcher.screenshot({path:OUT+"/02等待选题-360x640.png"});
  await chooser.locator(".phase-choose .jx-options button:not([disabled])").first().click();
  await watcher.waitForSelector(".phase-write .jx-field input");
  await watcher.locator("button.jx-cell.empty").first().click();
  await watcher.fill(".jx-field input","半夜饿了泡的那碗面");
  await watcher.setViewportSize({width:360,height:340});
  await watcher.waitForTimeout(500);
  const keyboard=await inspect(watcher);
  await watcher.screenshot({path:OUT+"/03键盘长答案-360x340.png"});
  const got={ baseline:BASELINE,choose,wait,keyboard,errors };
  console.log(JSON.stringify(got,null,2));
  if(!BASELINE){
    for(const [name, value] of [["选题",choose],["等待",wait]] as const) assert(value.top<=2 && value.bottom<=2 && value.boardOverlap<=2, name + "仍溢出 " + JSON.stringify(value));
    assert.equal(keyboard.clipped.length,0,"键盘长答案仍被裁切");
    assert.deepEqual(errors,[]);
  }
  console.log(BASELINE ? "BASELINE_MEASURED" : "PASS 小屏选题/键盘");
} finally { await browser.close(); }
