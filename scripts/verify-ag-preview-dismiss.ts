// 针对玩家反馈：五人手机房「课堂」行动说明遮住牌桌，必须能主动收起，不触发游戏行动。
// 先构建网页；PW_CHROME 可指定系统 Chromium；不连接正式站。
import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { assertUiShot } from "./screenshot-check.js";

const data = mkdtempSync(join(tmpdir(), "ag-preview-"));
const port = Number(process.env.AG_PREVIEW_PORT ?? 4331), base = `http://127.0.0.1:${port}`;
const out = process.env.AG_PREVIEW_OUT ?? join(data, "shots");
mkdirSync(out, { recursive: true });
const fd = openSync(join(data, "server.log"), "w");
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", ASSET_CDN_BASE: "off", AG_DATA_DIR: join(data, "ag"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") },
  stdio: ["ignore", fd, fd],
});
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const pages: Page[] = [], errors: string[] = [];
const sizes = [[390,844],[390,844],[360,640],[844,390],[1366,768]] as const;
const preview = (p: Page) => p.locator('.ag-ask[data-kind="space"]');
const closed = async (p: Page) => {
  await preview(p).waitFor({ state: "hidden", timeout: 3000 });
  assert.equal(await p.locator(".ag-space[data-picked]").count(), 0, "高亮也应该取消");
};
const tap = async (p: Page, selector: string) => {
  const btn = p.locator(selector).first();
  if (p.viewportSize()!.width <= 844) await btn.tap(); else await btn.click();
};
async function openLesson(p: Page) {
  await tap(p, '.ag-space[data-space^="lessons"]');
  await preview(p).waitFor({ state: "visible" });
}
async function closeHit(p: Page) {
  const close = p.getByRole("button", { name: "关闭行动说明" });
  await close.waitFor({ state: "visible", timeout: 3000 });
  const info = await close.evaluate(el => {
    const r = el.getBoundingClientRect(), nav = document.querySelector(".ag-nav")!.getBoundingClientRect();
    return { w: r.width, h: r.height, top: r.top, bottom: r.bottom, nav: nav.top, hit: el.contains(document.elementFromPoint(r.left+r.width/2, r.top+r.height/2)) };
  });
  assert(info.w >= 43 && info.h >= 43 && info.top >= 0 && info.bottom <= p.viewportSize()!.height && info.bottom <= info.nav + 1 && info.hit, JSON.stringify(info));
  return info;
}

try {
  let healthy = false;
  for (let i=0;i<150;i++) { try { if ((await fetch(base+"/api/health")).ok) {healthy=true;break;} } catch {} await new Promise(r=>setTimeout(r,200)); }
  assert(healthy, "本地服务器没有启动");
  for (const [index,[width,height]] of sizes.entries()) {
    const context = await browser.newContext({viewport:{width,height},isMobile:width<760,hasTouch:width<=844,reducedMotion:"reduce"});
    const p = await context.newPage(); p.setDefaultTimeout(12000); pages.push(p);
    p.on("pageerror", e=>errors.push(e.message));
    await p.goto(base+"/?game=ag");
    await p.locator("input[autocomplete=nickname]").fill("验收"+(index+1));
    if (!index) {
      await p.getByText("开一桌",{exact:true}).click();
      await p.getByTestId("ag-code").waitFor();
    } else {
      const code = await pages[0].getByTestId("ag-code").textContent();
      await p.locator("input[placeholder=房号]").fill(code!);
      await p.getByText("进朋友的桌",{exact:true}).click();
      await p.getByText("等房主开始",{exact:true}).waitFor();
    }
  }
  const host=pages[0];
  await host.getByTestId("ag-full").click();
  await host.locator(".ag-first-pick select").last().selectOption({label:"验收1"});
  await host.getByTestId("ag-start").click();
  await Promise.all(pages.map(p=>p.locator(".ag-play").waitFor()));
  await host.locator(".ag-play[data-idle]").waitFor();
  assert.equal(await host.locator(".ag-seats button").count(),5);
  // 四个等待玩家视角：说明必须可点关闭、点外部关闭、Esc关闭，其他操作原样保留。
  for (const [index,p] of pages.entries()) {
    const size=sizes[index].join("x"), tag=`${index+1}-${size}`;
    await openLesson(p); await tap(p,".ag-status"); await closed(p);
    await openLesson(p);
    const bounds=await closeHit(p);
    await assertUiShot(p,join(out,tag+"-opened.png"),".ag-app");
    if(index>0) assert.equal(await p.getByTestId("ag-send").count(),0,"等待者不能派人");
    await tap(p,".ag-preview-close"); await closed(p);
    await openLesson(p); await p.keyboard.press("Escape"); await closed(p);
    await assertUiShot(p,join(out,tag+"-closed.png"),".ag-app");
    console.log("PASS",tag,JSON.stringify(bounds));
  }
  // 保留合法二次点格派人；等待者的说明不会阻止动作，也随新回合状态清理。
  await openLesson(pages[1]);
  const forest=host.locator('.ag-space[data-space="forest"][data-open]').first();
  await forest.tap(); await host.getByTestId("ag-send").waitFor();
  assert.equal(await host.getByTestId("ag-send").isEnabled(),true);
  await forest.tap();
  await host.locator('.ag-space[data-space="forest"][data-taken]').waitFor();
  await closed(host); await closed(pages[1]);
  assert.deepEqual(errors,[]);
  console.log("PASS 二次点击合法行动、同步状态清理、无页面JS报错；截图",out);
} finally { await browser.close(); server.kill(); }
