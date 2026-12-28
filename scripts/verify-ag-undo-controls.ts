// npm run build 后，运行 PW_CHROME=/path/to/chromium node --import tsx scripts/verify-ag-undo-controls.ts
// 本地真实双人房间；鼠标/触控使用 Playwright 的真实坐标命中，不调用 DOM.click()。
import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Locator, type Page } from "playwright";

const data = mkdtempSync(join(tmpdir(), "ag-undo-ui-"));
const out = process.env.AG_UNDO_OUT ?? join(data, "shots");
mkdirSync(out, { recursive: true });
const port = Number(process.env.AG_UNDO_PORT ?? 4336), base = `http://127.0.0.1:${port}`;
const fd = openSync(join(data, "server.log"), "w");
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", ASSET_CDN_BASE: "off", AG_DATA_DIR: join(data, "ag"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") },
  stdio: ["ignore", fd, fd],
});
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] } : {});
const errors: string[] = [];
const sizes = [[360,640], [390,844], [844,390], [1366,768]] as const;
const press = async (b: Locator) => { await b.tap({ timeout: 15000 }); };
async function hit(b: Locator, enabled: boolean) {
  await b.waitFor({ state: "visible" });
  if (enabled) await b.page().waitForFunction(id => !document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.disabled, await b.getAttribute("data-testid"));
  const r = await b.evaluate(el => {
    const r = el.getBoundingClientRect(), h = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return { x:r.x,y:r.y,w:r.width,h:r.height,hit:el.contains(h),enabled:!(el as HTMLButtonElement).disabled,inside:r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1 };
  });
  assert(r.w >= 44 && r.h >= 44 && r.hit && r.inside, JSON.stringify(r)); assert.equal(r.enabled, enabled);
  return r;
}
async function check(p: Page, label: string) {
  for (const [width,height] of sizes) {
    await p.setViewportSize({width,height});
    await p.waitForTimeout(230);
    const step = await hit(p.getByTestId("ag-undo"), true);
    const all = await hit(p.getByTestId("ag-undo-all"), true);
    console.log("PASS",label,width,height,JSON.stringify({step,all}));
    await p.screenshot({path:join(out,`${label}-${width}x${height}.png`)});
  }
  await p.setViewportSize({width:390,height:844});
}
async function enter(p: Page, selector: string) {
  await press(p.locator(`.ag-space[data-space="${selector}"][data-open]`).first());
  await press(p.getByTestId("ag-send"));
  await p.getByTestId("ag-undo").waitFor();
}
async function idle(p: Page, space: string) {
  await p.locator(".ag-play[data-idle]").waitFor();
  assert.equal(await p.locator(`.ag-space[data-space="${space}"][data-taken]`).count(),0);
  assert.equal(await p.getByTestId("ag-undo").count(),0);
}
try {
  for (let i=0;i<150;i++) { try { if ((await fetch(base+"/api/health")).ok) break; } catch {} await new Promise(r=>setTimeout(r,200)); }
  assert((await fetch(base+"/api/health")).ok, "local server did not start");
  for (const mode of ["normal","party"] as const) {
    const contexts = await Promise.all([0,1].map(()=>browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:"reduce"})));
    const [a,b] = await Promise.all(contexts.map(c=>c.newPage()));
    for (const p of [a,b]) { p.setDefaultTimeout(15000); p.on("pageerror",e=>errors.push(e.message)); }
    if(mode==="normal"){
      await a.goto(base+"/?game=ag"); await a.locator("input[autocomplete=nickname]").fill("甲"); await press(a.getByText("开一桌",{exact:true}));
      await a.getByTestId("ag-code").waitFor(); const code=await a.getByTestId("ag-code").textContent();
      await b.goto(base+"/?game=ag"); await b.locator("input[autocomplete=nickname]").fill("乙"); await b.locator("input[placeholder=房号]").fill(code!); await press(b.getByText("进朋友的桌",{exact:true})); await b.getByText("等房主开始",{exact:true}).waitFor();
    } else {
      await a.addInitScript(()=>localStorage.setItem("party:name","甲")); await b.addInitScript(()=>localStorage.setItem("party:name","乙"));
      await a.goto(base+"/?party=new"); await a.locator(".party-lobby").waitFor();
      await b.goto(base+"/?party="+new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor();
      await press(a.locator('.party-games button[data-game="ag"]')); await press(a.locator(".party-detail .party-start-button")); await a.getByTestId("ag-start").waitFor(); await b.locator(".ag-app").waitFor();
    }
    await press(a.getByTestId("ag-full")); await a.locator(".ag-first-pick select").last().selectOption({label:"甲"});
    await press(a.getByTestId("ag-start")); await a.locator(".ag-play[data-idle]").waitFor(); await b.locator(".ag-play").waitFor();
    await enter(a,"lessons"); await check(a,mode+"-职业选牌");
    const card = a.locator(".ag-hand .ag-card:not([data-off])").first();
    await press(card); await press(a.getByTestId("ag-go")); await check(a,mode+"-职业出牌后");
    assert.equal(await b.getByTestId("ag-undo").count(),0,"非行动玩家没有撤回权限");
    await press(a.getByTestId("ag-undo"));
    await a.locator(".ag-hand").waitFor();
    assert.equal(await a.locator(".ag-hand .ag-card[data-picked]").count(),0,"归回选牌后不能残留之前选中的牌");
    await hit(a.getByTestId("ag-undo"),true); await press(a.getByTestId("ag-undo")); await idle(a,"lessons");
    await enter(a,"lessons"); await press(a.getByTestId("ag-undo-all")); await idle(a,"lessons");
    // 次要改良：先派人、再点可选动作，然后用整次撤回和连续单步撤回。
    await enter(a,"meeting-place");
    const optional=a.locator('.ag-ask button[data-value="action-improvement-1"]:enabled');
    if(await optional.count()){
      await press(optional); await a.locator(".ag-hand").waitFor(); await check(a,mode+"-次要改良选牌");
      await press(a.getByTestId("ag-undo")); await press(a.getByTestId("ag-undo")); await idle(a,"meeting-place");
    } else {
      await press(a.getByTestId("ag-undo-all")); await idle(a,"meeting-place");
      console.log("NOTE",mode,"随机发牌没有可打的小改良，真实整次撤回已验证；牌后撤回由确定性引擎测试覆盖");
    }
    console.log("PASS",mode,"真实点击连续撤回与整次撤回");
    await Promise.all(contexts.map(c=>c.close()));
  }
  assert.deepEqual(errors,[]);
  console.log("PASS browser undo controls; screenshots:",out);
} finally { await browser.close(); server.kill(); }
