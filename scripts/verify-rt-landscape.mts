// 大富翁自动旋转及备用提示回归：真实浏览器、真实本地房间，仅对 localhost 运行。
// 先 npm run build 并启动服务器，再 PW_CHROME=... npx tsx scripts/verify-rt-landscape.mts
import { chromium, type Page } from "playwright";
import { strict as assert } from "node:assert";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
const base = process.env.ENTRY_TEST_URL ?? "http://127.0.0.1:3400";
if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(base).hostname)) throw Error("只对本地测试服务器运行");
const out = process.env.RT_ROTATE_OUT ?? "/tmp/rt-rotate-shots";
mkdirSync(out, { recursive: true });
const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const errors: string[] = [];
const portrait = [{width:390,height:844}, {width:360,height:640}];
async function page(name: string, viewport = portrait[0]!, touch = true, fallback = false) {
  const c = await b.newContext({viewport, isMobile:touch, hasTouch:touch, ...(touch?{userAgent:"Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36"}:{})});
  await c.addInitScript(n=>{localStorage.setItem("zl:nickname",n);localStorage.setItem("party-name",n)}, name);
  if(fallback)await c.addInitScript(()=>{const old=CSS.supports.bind(CSS);CSS.supports=((a:string,b?:string)=>a==="transform"&&b==="rotate(90deg)"?false:b===undefined?old(a):old(a,b)) as typeof CSS.supports});
  const p = await c.newPage(); p.setDefaultTimeout(15000);p.on("pageerror",e=>errors.push(e.message));return p;
}
const prompt = (p: Page) => p.getByTestId("rt-landscape-prompt");
const lobby = (p: Page) => p.getByTestId("rt-lobby");
const shot = (p: Page, n: string) => p.screenshot({path:join(out,n+".png")});
async function checkPortrait(p: Page, n: string, playing = false) {
  await p.locator(".rt-viewport[data-rt-turned]").waitFor();
  assert.equal(await prompt(p).isVisible(),false,n+" 支持自动横屏时不弹提示");
  const q=await p.locator(".rt-board").evaluate(el=>({width:el.clientWidth,height:el.clientHeight}));
  assert(q.width>q.height,n+" iframe 实际横屏宽高");
  assert.equal(await p.locator(".rt-board").isVisible(),true);
  if (!playing) await lobby(p).waitFor({state:"visible"});
  else {
    const f=p.frameLocator(".rt-board");await f.locator("body:not(.turn)").waitFor();
    await f.getByRole("button",{name:"更多",exact:true}).click();
    await f.locator("#dlg.on").waitFor();
    await f.getByRole("button",{name:"关闭",exact:true}).click();
  }
  await shot(p,n);console.log("PASS",n);
}
async function rotate(p: Page, n: string, playing = false) {
  const size=p.viewportSize()!;await p.setViewportSize({width:size.height,height:size.width});
  await prompt(p).waitFor({state:"hidden"});
  await p.locator(".rt-viewport:not([data-rt-turned])").waitFor();
  if (!playing) await lobby(p).waitFor({state:"visible"});
  else await p.locator(".rt-board").waitFor({state:"visible"});
  await shot(p,n);console.log("PASS",n);
}
async function start(h: Page,g: Page) {
  await g.getByTestId("rt-ready").click();
  await h.locator('[data-testid="rt-start"]:enabled').click();
  await Promise.all([h,g].map(p=>p.locator(".rt-app[data-playing]").waitFor()));
}
try {
  const h=await page("普通房主"),g=await page("普通客人",portrait[1]!);
  await h.goto(base+"/?game=rt");await h.getByLabel("昵称").fill("普通房主");assert.equal(await prompt(h).count(),0);
  await h.getByRole("button",{name:"开一桌"}).click();
  await checkPortrait(h,"01-normal-host-lobby-390");
  await h.getByRole("button",{name:"房间",exact:true}).click();await h.getByRole("dialog",{name:"房间"}).waitFor();await h.getByRole("button",{name:"关闭",exact:true}).click();
  const code=new URL(h.url()).searchParams.get("room");assert(code);
  await g.goto(base+"/?game=rt&room="+code);
  await checkPortrait(g,"02-normal-guest-lobby-360");
  const d=await page("桌面查看",{width:390,height:844},false);
  await d.goto(base+"/?game=rt&room="+code);await lobby(d).waitFor();assert.equal(await prompt(d).isVisible(),false);
  await d.setViewportSize({width:1366,height:768});await shot(d,"03-desktop");await d.context().close();console.log("PASS desktop");
  const f=await page("不支持旋转",portrait[0],true,true);await f.goto(base+"/?game=rt&room="+code);await prompt(f).waitFor({state:"visible"});assert.equal(await lobby(f).isVisible(),false);await shot(f,"fallback");await rotate(f,"fallback-physical-landscape");await f.context().close();
  await h.getByRole("button",{name:"抢先达标",exact:true}).click();await h.getByRole("button",{name:"自定义",exact:true}).click();await h.getByRole("dialog",{name:"个人达标金额"}).waitFor();await shot(h,"goal-dialog");await h.getByRole("button",{name:"关闭",exact:true}).click();
  await g.getByLabel("昵称").fill("普通客人");await g.getByRole("button",{name:"坐下"}).click();
  await start(h,g);
  await Promise.all([h,g].map((p,i)=>checkPortrait(p,"automatic-start-"+i,true)));
  await rotate(h,"04-normal-host-landscape",true);await rotate(g,"05-normal-guest-landscape",true);
  for(const [i,p] of [h,g].entries()){await p.setViewportSize(portrait[i]!);await checkPortrait(p,"06-normal-playing-"+i,true);await rotate(p,"07-normal-playing-landscape-"+i,true);}
  await g.setViewportSize(portrait[1]!);await g.reload();await checkPortrait(g,"08-normal-refresh",true);await rotate(g,"09-normal-refresh-landscape",true);
  await Promise.all([h,g].map(p=>p.context().close()));
  for (const mode of ["text","voice"] as const) {
    const h=await page(mode+"房主"),g=await page(mode+"客人",portrait[1]!);
    await h.goto(base);await h.getByRole("link",{name:"开房间"}).click();
    const gate=h.locator(".party-entry-gate");await gate.waitFor();
    if(mode==="voice"){await gate.getByRole("radio",{name:/语音房/}).check();await gate.getByRole("button",{name:"闭麦加入（只听）"}).click();}
    else await gate.getByRole("button",{name:"创建文字房"}).click();
    await h.locator(".party-lobby").waitFor();
    const code=new URL(h.url()).searchParams.get("party");assert(code);
    await g.goto(base+"/?party="+code);
    if(mode==="voice")await g.getByRole("button",{name:"闭麦加入（只听）"}).click();
    await g.locator(".party-lobby").waitFor();
    await h.locator('.party-games button[data-game="rt"]').click();
    await h.locator(".party-detail .party-start-button").click();
    await Promise.all([h,g].map((p,i)=>checkPortrait(p,mode+"-lobby-"+i)));
    await start(h,g);
    await Promise.all([h,g].map((p,i)=>checkPortrait(p,mode+"-automatic-start-"+i,true)));
    await Promise.all([h,g].map((p,i)=>rotate(p,mode+"-landscape-"+i,true)));
    await Promise.all([h,g].map(async(p,i)=>{await p.setViewportSize(portrait[i]!);await checkPortrait(p,mode+"-playing-"+i,true);await rotate(p,mode+"-playing-landscape-"+i,true)}));
    await Promise.all([h,g].map(p=>p.context().close()));
  }
  assert.deepEqual(errors,[]);console.log("PASS 大富翁普通房、文字房、语音房：房主客人、手机竖横屏、电脑、对局及刷新回归。");
} finally {await b.close();}
