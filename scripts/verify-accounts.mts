// Real browser QA: direct room + text and voice party, no production requests.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { solve, type Obj } from "../packages/reflex-race/src/engine.ts";

const data=mkdtempSync(join(tmpdir(),"account-browser-")), port=Number(process.env.ACCOUNT_PORT ?? 3485), base="http://127.0.0.1:"+port;
const out=process.env.ACCOUNT_SHOTS ?? "output/accounts";
mkdirSync(out,{recursive:true});
const startServer=()=>spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{
  env:{...process.env,PORT:String(port),HOST:"127.0.0.1",DBD_DATA_DIR:join(data,"rooms"),STATUS_KEY:"test",ASSET_CDN_BASE:"off",FEEDBACK_GITHUB_TOKEN:"",FEEDBACK_GITHUB_REPO:""},
  stdio:["ignore","ignore","inherit"],
});
let server=startServer();
const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROME || undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
const errors:string[]=[];
async function newPage(name:string,width=390,height=844) {
  const ctx=await browser.newContext({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
  await ctx.addInitScript((n)=>{localStorage.setItem("zl:nickname",n);localStorage.setItem("party-name",n);},name);
  const p=await ctx.newPage(); p.on("pageerror",e=>errors.push(e.message)); p.setDefaultTimeout(20_000); return p;
}
type Packet={id:string;game:string;ms:number;status:string;startedAt:number;at:number;verified?:number};
const records=(p:Page)=>p.evaluate(async()=>{const profile=await(await fetch("/api/account/me")).json();const r=await fetch("/api/account/history",{headers:{"X-Account-Id":profile.account?.accountId??""}});if(r.ok)return(await r.json()).history;return Object.keys(localStorage).filter(k=>k.startsWith("hall:history:v1:")).map(k=>JSON.parse(localStorage.getItem(k)!));}) as Promise<Packet[]>;
const awaitRecord=async(p:Page,status:string)=>{for(let i=0;i<50;i++){if((await records(p)).some(x=>x.status===status))return;await wait(1000);}throw Error("Missing server record "+status);};
async function login(p:Page,name:string,register=true){await p.goto(base+"/?view=me");await p.getByTestId(register?"account-register":"account-login").click();await p.getByTestId("account-username").fill(name);await p.getByTestId("account-password").fill("synthetic-test-password");await p.getByRole("dialog").getByRole("button",{name:register?"创建并登录":"登录",exact:true}).click();if(register){await p.getByTestId("account-recovery").waitFor();await p.getByRole("button",{name:"已安全保存"}).click();}await p.getByText("已登录 · "+name,{exact:true}).waitFor();}
async function playThree(host:Page,guest:Page) {
  let last=0;
  for(let i=0;i<3;i++){
    await guest.waitForFunction(n=>{const g=document.querySelector('[data-testid="rr-game"]');return g&&Number(g.getAttribute("data-card"))>n&&!!document.querySelector('[data-testid="rr-items"]');},last);
    last=Number(await guest.getByTestId("rr-game").getAttribute("data-card"));
    const items=await guest.locator(".rr-item").evaluateAll(rows=>rows.map(n=>({obj:Number(n.getAttribute("data-obj")),color:Number(n.getAttribute("data-color"))})));
    const answer=solve(items as {obj:Obj;color:Obj}[]);assert.notEqual(answer,null);await guest.getByTestId("rr-btn-"+answer).click();
  }
  await Promise.all([host.getByTestId("rr-over").waitFor(),guest.getByTestId("rr-over").waitFor()]);
}
async function claim(p:Page) {
  const b=p.getByTestId("rr-claim");
  if(await b.isVisible()) await b.click();
}
async function run(mode:"ordinary"|"text"|"voice") {
  console.log("testing",mode);
  const host=await newPage("甲"),guest=await newPage("乙",360,640);
  await login(host,"host_"+mode);await login(guest,mode==="ordinary"?"host_"+mode:"guest_"+mode,mode!=="ordinary");
  const watch=await newPage("只逛大厅"); await watch.goto(base+"/?view=me"); await watch.getByTestId("personal-history").waitFor();await watch.getByTestId("account-continue-guest").click();await watch.getByTestId("cart-rr").first().waitFor();assert.equal(await watch.getByTestId("account-card").count(),0);
  if(mode==="ordinary"){
    await host.goto(base+"/?game=rr");await host.getByTestId("rr-create").click();
    await host.waitForURL(/room=/);await host.getByTestId("rr-claim").or(host.getByTestId("rr-start")).waitFor();await claim(host);
    await guest.goto(host.url());await guest.getByTestId("rr-claim").waitFor();await guest.getByTestId("rr-name").fill("乙");await claim(guest);
  }else{
    await host.goto(base+"/?party=new&choose=1");
    if(mode==="voice") {
      await host.locator(".entry-opt-voice input").check();
      await host.getByRole("button",{name:"闭麦加入（只听）",exact:true}).click();
    } else await host.getByRole("button",{name:"创建文字房",exact:true}).click();
    await host.locator(".party-lobby").waitFor();
    const code=new URL(host.url()).searchParams.get("party");
    await guest.goto(base+"/?party="+code+"&invite=1&mode="+mode);
    const join=guest.getByRole("button",{name:mode==="voice"?"闭麦加入（只听）":"加入文字房",exact:true});
    await join.or(guest.locator(".party-lobby")).waitFor();
    if(await join.isVisible()) await join.click();
    await guest.locator(".party-lobby").waitFor();
    if(mode==="voice") for(const p of [host,guest]){
      const listen=p.getByRole("button",{name:"闭麦加入（只听）",exact:true});if(await listen.isVisible()) await listen.click();
    }
    await host.locator(".party-games button").filter({hasText:"眼疾手快"}).click();
    await host.getByRole("button",{name:"带大家进入游戏"}).click();
    for(const p of [host,guest])await p.getByRole("button",{name:"我看懂了",exact:true}).click();
  }
  await host.getByTestId("rr-start").waitFor();assert.equal(await host.getByTestId("account-card").count(),0);assert.equal(await guest.getByTestId("account-card").count(),0);await wait(2500);
  assert.equal((await records(host)).length,0,"候场不可记");
  await host.locator(".rr-quick button",{hasText:/^3$/}).click();
  const started=Date.now();await host.getByTestId("rr-start").click();await guest.getByTestId("rr-game").waitFor();
  await awaitRecord(guest,"active"); await awaitRecord(host,"active");
  const id=(await records(guest))[0].id;
  // Reload the live game once, retaining the current round.
  await guest.reload();await guest.getByTestId("rr-game").waitFor();
  await playThree(host,guest);
  await awaitRecord(guest,"finished");await awaitRecord(host,"finished");
  const h=await records(host),g=await records(guest);
  assert.equal(new Set(h.map(p=>p.id)).size,1);
  assert.equal(new Set(g.map(p=>p.id)).size,1);assert.equal(g[0].id,id);
  assert.equal(g[0].game,"rr");assert.ok(g[0].ms>0);
  if(mode==="ordinary"){assert.equal(h[0].ms,g[0].ms,"同一账号双设备同桌应只有同一份时长");assert.ok(g[0].verified===1&&g[0].ms<=g[0].at-g[0].startedAt+1000&&g[0].ms<=Date.now()-started+1000,"累计时长不得按两个设备叠加");}
  assert.equal((await records(watch)).length,0,"其他浏览器不能收到记录");
  await guest.goto(base+"/?view=me");await guest.getByTestId("personal-history").waitFor();
  await guest.getByText("已完成",{exact:true}).waitFor();
  await guest.screenshot({path:join(out,mode+"-360x640.png"),fullPage:true});
  await host.goto(base+"/?view=me");await host.getByTestId("personal-history").waitFor();
  await host.screenshot({path:join(out,mode+"-390x844.png"),fullPage:true});
  assert.equal(await host.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await Promise.all([host.context().close(),guest.context().close(),watch.context().close()]);
  console.log("✓",mode,"real match, refresh, one record per device, duration and privacy",JSON.stringify(g));
}
try {
  for(let i=0;i<200;i++){if(await fetch(base+"/api/health?lite=1").then(r=>r.ok,()=>false))break;await wait(200);}
  const modes = (process.env.ACCOUNT_MODES === "none" ? [] : (process.env.HISTORY_MODES ?? "ordinary,text,voice").split(",")) as ("ordinary"|"text"|"voice")[];
  for(const mode of modes)await run(mode);

  const a=await newPage("同步测试",390,844),b=await newPage("另一设备",1366,768);
  await login(a,"sync_test");await login(b,"sync_test",false);
  // Explicit old-browser migration from a synthetic private history slice, not a live user record.
  await a.evaluate(()=>{const id=crypto.randomUUID(),epoch=crypto.randomUUID(),at=Date.now();localStorage.setItem("hall:history:v1:"+id+":"+epoch,JSON.stringify({id,epoch,game:"un",startedAt:at-60000,at,ms:40000,status:"finished"}));localStorage.setItem("ds-log-3",JSON.stringify({at:3,done:[1,2]}));localStorage.setItem("ca:official-scenarios:1",JSON.stringify({"base-1":{points:82,passed:true}}));});
  a.once("dialog",d=>void d.accept());await a.getByRole("button",{name:"合并本机旧档案",exact:true}).click();await a.getByRole("button",{name:"再次合并本机档案",exact:true}).waitFor();
  assert.ok((await records(b)).some(x=>x.game==="un"&&x.ms===40000));
  await a.getByTestId("me-name-edit").click();await a.getByTestId("me-name-input").fill("同步昵称");await a.getByTestId("me-name-save").click();await a.getByTestId("me-name").filter({hasText:/^同步昵称$/}).waitFor();
  await a.goto(base);await a.getByTestId("cart-rr").first().waitFor();assert.equal(await a.getByTestId("account-card").count(),0);await a.getByTestId("cart-rr").first().click();await a.getByTestId("fav-rr").click();await a.waitForFunction(()=>document.querySelector('[data-testid="fav-rr"]')?.getAttribute("aria-pressed")==="true");
  await a.evaluate(async()=>{const r=await fetch("/api/account/progress",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({expectedAccount:(await(await fetch("/api/account/me")).json()).account.accountId,book:{tried:{"1-1":2},done:{"1-1":{n:2,tokens:[]}}},deepSea:{n:3,mission:4,won:true},cascadia:{id:"base-1",points:90,passed:false}})});if(!r.ok)throw Error("progress update failed");});
  await b.reload();await b.getByText("已登录 · sync_test",{exact:true}).waitFor();await b.getByTestId("me-name").waitFor();assert.equal(await b.getByTestId("me-name").innerText(),"同步昵称");
  const profile=await b.evaluate(async()=>await(await fetch("/api/account/me")).json());assert.ok(profile.account.favorites.includes("rr"));assert.equal(profile.account.book.tried["1-1"],2);assert.deepEqual(profile.account.deepSea["3"],{at:5,done:[1,2,4]});assert.deepEqual(profile.account.caScenarios["base-1"],{points:90,passed:true});assert.equal(await a.evaluate(()=>JSON.parse(localStorage.getItem("ca:official-scenarios:1")!)["base-1"].points),82);
  for(const [w,h]of [[390,844],[360,640],[844,390],[1366,768]]){await b.setViewportSize({width:w,height:h});await b.screenshot({path:join(out,"account-page-"+w+"x"+h+".png"),fullPage:true});await b.getByRole("button",{name:"账号设置"}).click();assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await b.screenshot({path:join(out,"account-"+w+"x"+h+".png"),fullPage:true});await b.getByRole("button",{name:"关闭",exact:true}).click();}
  // Real independent Deep Sea launch: second browser must show imported and newly synced personal mission log.
  await b.goto(base+"/deep-sea.html",{waitUntil:"domcontentloaded"});await b.getByRole("button",{name:"3 人",exact:true}).click();await b.getByRole("button",{name:"继续第 5 关",exact:true}).waitFor();await b.getByRole("button",{name:"选关",exact:true}).click();await b.locator(".levels button.done").filter({hasText:/^4$/}).waitFor();assert.equal(await b.locator(".levels button.done").count(),3);await b.screenshot({path:join(out,"deep-sea-synced-log.png"),fullPage:true});console.log("✓ Deep Sea actual second-device mission menu: 1,2,4 completed; continue 5");
  // Real Cascadia room settings on second device show the account's max score and ever-passed status.
  await b.goto(base+"/?game=ca",{waitUntil:"domcontentloaded"});await b.locator(".ca-journey input").first().fill("同步昵称");await b.getByRole("button",{name:"创建房间",exact:true}).click();await b.locator("[data-ca-open-settings]").click();await b.locator(".ca-scenario-picker > summary").click();assert.match(await b.locator('select[data-ca-scenario] option[value="base-1"]').innerText(),/已通过/);await b.locator("select[data-ca-scenario]").selectOption("base-1");await b.getByText("云端最高 90 分 · 已通过",{exact:true}).waitFor();await b.screenshot({path:join(out,"cascadia-synced-scenario.png"),fullPage:true});console.log("✓ Cascadia second-device scenario UI shows best 90 and passed; original guest best 82 untouched");
  let ttSnapshot:unknown=null;b.on("websocket",ws=>{ws.on("framesent",f=>{const t=String(f.payload);if(t.includes('"type":"BOOK"'))console.log("TT BOOK action sent");});ws.on("framereceived",f=>{try{const t=String(f.payload),i=t.indexOf("[");if(!/^4[23]/.test(t)||i<0)return;const arr=JSON.parse(t.slice(i)),v=arr[0]==="tt:update"?arr[1]:arr[0]?.snapshot;if(v?.players&&v?.book)ttSnapshot={seated:!!v.mySeat,host:v.players.find((x:any)=>x.id===v.mySeat)?.host,clock:v.settings?.clock,book:v.book,match:v.match};}catch{}});});
  try{await b.goto(base+"/?game=tt",{waitUntil:"domcontentloaded"});await b.locator(".tt-entry").waitFor();await b.locator(".tt-form input").first().fill("同步昵称");await b.getByRole("button",{name:"开一桌"}).click();await b.waitForURL(/game=tt&room=/,{waitUntil:"domcontentloaded",timeout:45_000});await b.locator(".tt-people b").first().waitFor({timeout:45_000});const info=await b.evaluate(async()=>{const a=(await(await fetch("/api/account/me")).json()).account;return {logged:!!a,book:a?.book};});console.log("TT current account",JSON.stringify(info));assert.equal(info.book.tried["1-1"],2);await b.locator(".tt-now b").filter({hasText:/^1-2$/}).waitFor({timeout:30_000});}catch(e){console.error("TT account room diagnostic",JSON.stringify(ttSnapshot),"page errors",JSON.stringify(errors.slice(-8)),await b.evaluate(()=>document.body.innerText.slice(0,1000)).catch(()=>"navigation ongoing"));await b.screenshot({path:join(out,"tt-account-failure.png"),timeout:5000}).catch(()=>{});throw e;}
  await b.screenshot({path:join(out,"tt-synced-frontier.png"),fullPage:true});
  await b.getByTestId("tt-add-bot").click();await b.getByTestId("tt-start").click();for(let i=0;i<20;i++){if((await records(a)).some(x=>x.game==="tt"&&x.status==="active"))break;await wait(1000);}assert.ok((await records(a)).some(x=>x.game==="tt"&&x.status==="active"),"同账号另一设备看到时序迷局真实服务器记录");
  await b.goto(base+"/?view=me");await b.getByText("已登录 · sync_test",{exact:true}).waitFor();await b.getByText("含本机旧记录",{exact:false}).waitFor();

  server.kill("SIGTERM");await new Promise<void>(r=>{if(server.exitCode!==null)r();else server.once("exit",()=>r());});server=startServer();for(let i=0;i<100;i++){if(await fetch(base+"/api/health?lite=1").then(r=>r.ok,()=>false))break;await wait(200);}
  await b.reload();await b.getByText("已登录 · sync_test",{exact:true}).waitFor();const afterRestart=await b.evaluate(async()=>await(await fetch("/api/account/me")).json());assert.equal(afterRestart.account.book.tried["1-1"],2);assert.ok(afterRestart.account.favorites.includes("rr"));assert.deepEqual(afterRestart.account.deepSea["3"],{at:5,done:[1,2,4]});assert.deepEqual(afterRestart.account.caScenarios["base-1"],{points:90,passed:true});
  await b.getByRole("button",{name:"账号设置"}).click();await b.getByRole("button",{name:"退出此设备"}).click();await b.getByTestId("account-login").waitFor();await b.getByTestId("account-continue-guest").waitFor();assert.equal((await b.evaluate(async()=>await(await fetch("/api/account/me")).json())).account,null);await b.getByTestId("me-name").waitFor();assert.notEqual(await b.getByTestId("me-name").innerText(),"同步昵称");await b.goto(base+"/deep-sea.html");await b.getByRole("button",{name:"3 人",exact:true}).click();await b.getByRole("button",{name:"从第 1 关开始",exact:true}).waitFor();assert.equal(await b.evaluate(()=>localStorage.getItem("ds-log-3")),null);assert.equal(await b.evaluate(()=>localStorage.getItem("ca:official-scenarios:1")),null);
  assert.ok((await a.evaluate(async()=>await(await fetch("/api/account/me")).json())).account);
  assert.deepEqual(errors,[]);console.log("✓ two independent account browser contexts, favorite and progress sync, logout privacy, 4 layouts");
}catch(e){console.error(e);process.exitCode=1;}finally{await browser.close();server.kill("SIGTERM");await new Promise<void>(r=>{if(server.exitCode!==null)r();else server.once("exit",()=>r());});rmSync(data,{recursive:true,force:true});}
