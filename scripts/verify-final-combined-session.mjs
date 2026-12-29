// Combined-only proof: known signed-in device stays usable on weak networks.
// Synthetic account and isolated test server only; never writes to production.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
const base=process.env.COMPAT_URL||"http://127.0.0.1:3400",out="combined-session-proof";
mkdirSync(out,{recursive:true});
const browser=await chromium.launch(),mobile={viewport:{width:390,height:844},isMobile:true,hasTouch:true};
const results=[];let failed=false;
async function test(name,fn){
 const t=performance.now();
 try{results.push({name,passed:true,ms:Math.round(performance.now()-t),...(await fn())})}
 catch(e){failed=true;results.push({name,passed:false,error:String(e.stack||e)})}
 console.log(JSON.stringify(results.at(-1)));writeFileSync(out+"/results.json",JSON.stringify(results,null,2));
}
const username="network_combined_qa";
const home=await browser.newContext(mobile);let authState,roomState,roomURL,roomCode,seat;
try{
 await test("register on My page and create known-session room",async()=>{
  const p=await home.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.goto(base+"/?view=me");
  await p.getByTestId("account-register").click();
  await p.getByTestId("account-username").fill(username);
  await p.getByTestId("account-password").fill("synthetic-network-proof-password");
  await p.getByRole("dialog").getByRole("button",{name:"创建并登录",exact:true}).click();
  await p.getByTestId("account-recovery").waitFor();
  await p.getByRole("button",{name:"已安全保存"}).click();
  await p.getByText("已登录 · "+username,{exact:true}).waitFor({timeout:30000});
  authState=await home.storageState();
  await p.goto(base+"/?game=hg",{waitUntil:"domcontentloaded"});
  await p.locator(".hg-entry").waitFor({timeout:30000});
  if(await p.getByTestId("account-card").count())throw Error("login UI leaked outside My page");
  await p.getByPlaceholder("你叫什么").fill("联合测试");
  await p.getByRole("button",{name:"开一桌",exact:true}).click();
  await p.locator(".hg-lobby").waitFor({timeout:30000});
  roomCode=(await p.getByTestId("hg-code").innerText()).trim();
  await p.waitForFunction(code=>!!localStorage.getItem("hg-seat-"+code),roomCode,{timeout:15000});
  seat=await p.evaluate(code=>localStorage.getItem("hg-seat-"+code),roomCode);
  roomURL=p.url();roomState=await home.storageState();
  if(errors.length)throw Error(errors.join(" | "));
  return {accountCreated:true,roomCreated:true,noLoginOutsideMy:true,pageErrors:errors};
 });
}finally{await home.close()}
if(!authState||!roomState){await browser.close();process.exit(1)}
function monitor(p){let errors=[],external=[];p.on("pageerror",e=>errors.push(e.message));p.on("request",r=>{const u=r.url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(base).origin&&/gcore\.jsdelivr\.net|github\.io|\/assets\/|\/fonts\//.test(u))external.push(u)});return {errors,external}}
async function throttled(context,p,kb){
 const d=await context.newCDPSession(p);
 await d.send("Network.enable");await d.send("Network.setCacheDisabled",{cacheDisabled:true});
 await d.send("Network.emulateNetworkConditions",{offline:false,latency:200,downloadThroughput:kb*1024,uploadThroughput:kb*1024});
 let finishedBytes=0,requests=0;d.on("Network.loadingFinished",e=>{finishedBytes+=e.encodedDataLength;requests++});
 return {d,snapshot:()=>({finishedBytes,requests}),lift:()=>d.send("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1})};
}
try{
 for(const kb of [16])await test("known account cold hall "+kb+" KB/s",async()=>{
  const c=await browser.newContext({...mobile,storageState:authState}),p=await c.newPage(),m=monitor(p);
  try{
   const q=await throttled(c,p,kb),t=performance.now();
   await p.goto(base,{waitUntil:"commit",timeout:240000});
   await p.getByTestId("hall2").waitFor({timeout:240000});
   await p.locator("#boot").waitFor({state:"detached",timeout:30000});
   const hallReadyMs=Math.round(performance.now()-t),transferBeforeHall=q.snapshot();
   if(await p.getByTestId("account-card").count())throw Error("account UI leaked outside My");
   await p.locator(".cart-art img.ready").first().waitFor({timeout:180000});
   const firstCoverMs=Math.round(performance.now()-t);
   await q.lift();
   await p.getByTestId("hall-notices").click();
   await p.getByText("弱网加载与旧版浏览器兼容优化",{exact:true}).waitFor({timeout:30000});
   await p.getByText("可选账号：手机和电脑共用游玩档案",{exact:true}).waitFor({timeout:30000});
   await p.getByText("骆驼大赛：新纸牌版黑骆驼终点规则修正",{exact:true}).waitFor({timeout:30000});
   await p.getByText("深海任务：任务组合与船长分配规则修正",{exact:true}).waitFor({timeout:30000});
   await p.screenshot({path:out+"/"+kb+"k-notices.png"});
   await p.goto(base+"/?view=me",{waitUntil:"domcontentloaded"});
   await p.getByText("已登录 · "+username,{exact:true}).waitFor({timeout:30000});
   if(m.errors.length||m.external.length)throw Error(m.errors.concat(m.external).join(" | "));
   return {hallReadyMs,firstCoverMs,...transferBeforeHall,signedInPreserved:true,allFourNotices:true,noLoginOutsideMy:true,external:m.external,pageErrors:m.errors};
  }finally{await c.close()}
 });
 await test("known account direct room reconnect 8 KB/s",async()=>{
  const c=await browser.newContext({...mobile,storageState:roomState}),p=await c.newPage(),m=monitor(p);
  try{
   const q=await throttled(c,p,8),t=performance.now();
   await p.goto(roomURL,{waitUntil:"commit",timeout:240000});
   await p.locator(".hg-lobby").waitFor({timeout:240000});
   const ready=Math.round(performance.now()-t);
   if((await p.getByTestId("hg-code").innerText()).trim()!==roomCode || await p.evaluate(code=>localStorage.getItem("hg-seat-"+code),roomCode)!==seat)throw Error("slow known session lost room/seat");
   if(await p.getByTestId("account-card").count())throw Error("login UI leaked into game");
   await q.lift();
   await p.screenshot({path:out+"/known-room-refresh.png"});
   await p.goto(base+"/?view=me",{waitUntil:"domcontentloaded"});
   await p.getByText("已登录 · "+username,{exact:true}).waitFor({timeout:30000});
   if(m.errors.length||m.external.length)throw Error(m.errors.concat(m.external).join(" | "));
   return {readyMs:ready,roomAndSeatPreserved:true,signedInPreserved:true,noLoginOutsideMy:true,external:m.external,pageErrors:m.errors};
  }finally{await c.close()}
 });
}finally{await browser.close()}
if(failed)process.exitCode=1;
