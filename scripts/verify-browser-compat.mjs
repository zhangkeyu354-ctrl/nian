import { chromium, webkit } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
const base = process.env.COMPAT_URL || "http://127.0.0.1:3400";
const version = process.env.COMPAT_VARIANT || "candidate";
const out = process.env.COMPAT_OUT || "compat-proof";
mkdirSync(out,{recursive:true});
const results=[];
let failed=false;
async function test(name, fn) {
 const start=performance.now();
 try {let details=await fn(); results.push({name,passed:true,ms:Math.round(performance.now()-start),...details});}
 catch(e){failed=true;results.push({name,passed:false,error:String(e.stack||e)});}
 console.log(JSON.stringify(results.at(-1))); writeFileSync(out+"/"+version+".json",JSON.stringify(results,null,2));
}
const mobile={viewport:{width:390,height:844},isMobile:true,hasTouch:true};
const oldApis=()=>{for(const name of ["at","findLast","findLastIndex","toSorted","toSpliced"]) delete Array.prototype[name];delete String.prototype.at;delete String.prototype.replaceAll;delete Object.hasOwn;delete window.structuredClone;try{Object.defineProperty(window.crypto,"randomUUID",{value:undefined,configurable:true})}catch(e){}};
async function smoke(browser,engine,forced=false,viewport=mobile.viewport) {
 const options={...mobile,viewport};
 const c=await browser.newContext(options);
 if(forced)await c.addInitScript(oldApis);
 const p=await c.newPage();const errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 const label=engine+(forced?"-forced":"");
 try {
 await p.goto(base,{waitUntil:"domcontentloaded"});
 await p.getByTestId("hall2").waitFor({timeout:30000});
 await p.locator("#boot").waitFor({state:"detached",timeout:30000});
 await p.locator(".cart-art img.ready").first().waitFor({timeout:30000});
 await p.screenshot({path:out+"/"+version+"-"+label+"-hall.png"});
 await p.goto(base+"/?game=hg",{waitUntil:"domcontentloaded"});
 await p.locator(".hg-entry").waitFor({timeout:30000});
 await p.getByPlaceholder("你叫什么").fill("兼容主机");
 await p.getByRole("button",{name:"开一桌",exact:true}).click();
 await p.locator(".hg-lobby").waitFor({timeout:30000});
 const hgCode=(await p.getByTestId("hg-code").innerText()).trim();
 await p.waitForFunction(code=>!!localStorage.getItem("hg-seat-"+code),hgCode,{timeout:15000});
 const hgSeat=await p.evaluate(code=>localStorage.getItem("hg-seat-"+code),hgCode);
 await p.getByTestId("hg-try").click();
 await p.getByText("就是这个手感",{exact:true}).waitFor({timeout:10000});
 await p.reload({waitUntil:"domcontentloaded"});
 await p.locator(".hg-lobby").waitFor({timeout:30000});
 if((await p.getByTestId("hg-code").innerText()).trim()!==hgCode || await p.evaluate(code=>localStorage.getItem("hg-seat-"+code),hgCode)!==hgSeat)throw Error("direct room refresh lost seat");
 await p.screenshot({path:out+"/"+version+"-"+label+"-direct.png"});
 await p.goto(base+"/?party=new",{waitUntil:"domcontentloaded"});
 await p.locator(".party-lobby").waitFor({timeout:30000});
 await p.waitForURL(u=>/^[A-Z0-9]{4,8}$/.test(u.searchParams.get("party")||""),{timeout:30000});
 const code=new URL(p.url()).searchParams.get("party");if(!code||code==="new")throw Error("missing party room code");
 const guest=await browser.newContext(options);if(forced)await guest.addInitScript(oldApis);
 const gp=await guest.newPage();gp.on("pageerror",e=>errors.push(e.message));
 try {
   await gp.goto(base+"/?party="+code+"&invite=1",{waitUntil:"domcontentloaded"});
   const gate=gp.locator(".party-entry-gate>button");
   await gate.waitFor({timeout:30000});
   await gp.screenshot({path:out+"/"+version+"-"+label+"-invite-gate.png"});
   await gate.click();
   await gp.locator(".party-lobby").waitFor({timeout:30000});
   await gp.waitForFunction(code=>!!localStorage.getItem("party:"+code),code,{timeout:15000});
   const guestSeat=await gp.evaluate(code=>localStorage.getItem("party:"+code),code);
   await gp.reload({waitUntil:"domcontentloaded"});
   await gp.locator(".party-lobby, .party-entry-gate>button").first().waitFor({timeout:30000});
   if(await gp.locator(".party-entry-gate>button").isVisible())await gp.locator(".party-entry-gate>button").click();
   await gp.locator(".party-lobby").waitFor({timeout:30000});
   if(await gp.evaluate(code=>localStorage.getItem("party:"+code),code)!==guestSeat)throw Error("guest refresh lost seat");
   await gp.screenshot({path:out+"/"+version+"-"+label+"-invite.png"});
 } catch(e){
   await gp.screenshot({path:out+"/"+version+"-"+label+"-invite-failure.png"}).catch(()=>{});
   throw Error(String(e)+" guest screen: "+(await gp.locator("body").innerText().catch(()=>"")).slice(0,300));
 } finally{await guest.close()}
 if(version==="candidate"){
  await p.goto(base+"/connection-check.html",{waitUntil:"domcontentloaded"});
  await p.locator("#api").filter({hasText:/^成功 ·/}).waitFor({timeout:20000});
  await p.screenshot({path:out+"/"+version+"-"+label+"-diagnostic.png"});
 }
 if(errors.length)throw Error(errors.join(" | "));
 return {roomCodePresent:true,directRefreshSeatPreserved:true,guestRefreshSeatPreserved:true,bellControl:true,pageErrors:errors};
 }finally{await c.close();}
}
async function newGameSmoke(browser,engine,forced=false) {
 const c=await browser.newContext(mobile);
 if(forced)await c.addInitScript(oldApis);
 const p=await c.newPage(),errors=[],external=[];
 p.on("pageerror",e=>errors.push(e.message));p.on("request",r=>{const u=r.url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(base).origin&&/gcore\.jsdelivr\.net|github\.io|\/assets\/|\/fonts\//.test(u))external.push(u)});
 const label=engine+(forced?"-forced":"");
 try {
  await p.goto(base+"/camel.html",{waitUntil:"domcontentloaded"});
  await p.getByPlaceholder("你的名字").fill("兼容测试");
  await p.getByRole("button",{name:"开一桌",exact:true}).click();
  await p.locator("#gate.in").waitFor({timeout:30000});
  await p.waitForURL(u=>/^\d{6}$/.test(u.searchParams.get("room")||""),{timeout:30000});
  await p.screenshot({path:out+"/"+version+"-"+label+"-camel-room.png"});
  await p.goto(base+"/deep-sea.html",{waitUntil:"domcontentloaded"});
  await p.getByRole("button",{name:"3 人",exact:true}).click();
  await p.getByRole("button",{name:"从第 1 关开始",exact:true}).click();
  await p.getByRole("button",{name:"复制邀请链接",exact:true}).waitFor({timeout:30000});
  await p.waitForURL(u=>/^[a-f0-9]{24}$/.test(u.searchParams.get("room")||""),{timeout:30000});
  await p.screenshot({path:out+"/"+version+"-"+label+"-deep-sea-room.png"});
  if(errors.length||external.length)throw Error(errors.concat(external).join(" | "));
  return {camelRoom:true,deepSeaRoom:true,forcedOldApis:forced,pageErrors:errors,externalAssets:external};
 }catch(e){
  await p.screenshot({path:out+"/"+version+"-"+label+"-new-game-failure.png"}).catch(()=>{});
  throw Error(String(e)+" screen: "+(await p.locator("body").innerText().catch(()=>"")).slice(0,300));
 }finally{await c.close()}
}
async function voiceSmoke(browser,engine) {
 const c=await browser.newContext(mobile);
 try{
  await c.addInitScript(()=>{window.__compatMicCalls=0;if(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia){const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=(...args)=>{window.__compatMicCalls++;return original(...args)}}});
  const p=await c.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.goto(base+"/?party=new&choose=1",{waitUntil:"domcontentloaded"});
  await p.locator(".entry-opt-voice input").check();
  await p.getByRole("button",{name:"闭麦加入（只听）",exact:true}).click();
  await p.locator(".party-lobby").waitFor({timeout:30000});
  const micCalls=await p.evaluate(()=>window.__compatMicCalls);
  if(micCalls!==0||errors.length)throw Error("muted room mic calls="+micCalls+" / "+errors.join("|"));
  await p.screenshot({path:out+"/"+version+"-"+engine+"-voice-muted.png"});
  return {mutedVoiceLobby:true,micCalls,pageErrors:errors};
 }finally{await c.close()}
}
const ch=await chromium.launch();
try{
 const rates = process.env.COMPAT_RATES === undefined ? [0,64,16,8] : process.env.COMPAT_RATES.split(",").filter(Boolean).map(Number);
 for(const kb of rates){
  await test("chromium cold "+(kb||"full")+" KB/s",async()=>{
    const c=await ch.newContext(mobile),p=await c.newPage(),d=await c.newCDPSession(p),req=new Map(),errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await d.send("Network.enable");await d.send("Network.setCacheDisabled",{cacheDisabled:true});
    if(kb)await d.send("Network.emulateNetworkConditions",{offline:false,latency:200,downloadThroughput:kb*1024,uploadThroughput:kb*1024});
    d.on("Network.requestWillBeSent",e=>req.set(e.requestId,{url:e.request.url,type:e.type,start:performance.now(),bytes:null}));
    d.on("Network.loadingFinished",e=>{let r=req.get(e.requestId);if(r){r.bytes=e.encodedDataLength;r.end=performance.now()}});
    try{
      const t=performance.now();
      await p.goto(base,{waitUntil:"commit",timeout:240000});
      await p.getByTestId("hall2").waitFor({timeout:240000});
      await p.locator("#boot").waitFor({state:"detached",timeout:30000});
      const hallReady=performance.now(), atHall=[...req.values()];
      await p.locator(".cart-art img.ready").first().waitFor({timeout:180000});
      const coverReady=performance.now();
      // Preserve timing before lifting the throttle for evidence screenshot (fonts can still be downloading).
      const measured = [...req.values()].map(r=>({...r,start:Math.round(r.start-t),end:r.end?Math.round(r.end-t):null}));
      const finishedBytesBeforeHall=atHall.filter(x=>x.bytes!==null&&x.end<=hallReady).reduce((a,x)=>a+x.bytes,0);
      const externalAssets=measured.filter(r=>/^https?:/.test(r.url)&&new URL(r.url).origin!==new URL(base).origin&&/gcore\.jsdelivr\.net|github\.io|\/assets\/|\/fonts\//.test(r.url));
      if(version==="candidate"&&externalAssets.length)throw Error("external asset requests: "+externalAssets.map(r=>r.url).join(","));
      if(kb)await d.send("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
      let screenshotError=null;try{await p.screenshot({path:out+"/"+version+"-"+kb+"k.png",timeout:30000})}catch(e){screenshotError=String(e)};
      if(errors.length)throw Error(errors.join(" | "));
      return {hallReadyMs:Math.round(hallReady-t),firstCoverMs:Math.round(coverReady-t),requestsBeforeHall:atHall.length,finishedBytesBeforeHall,imagesStartedBeforeHall:atHall.filter(x=>x.type==="Image").length,waterfall:measured,screenshotError,externalAssets,pageErrors:errors};
    }finally{await c.close()}
  })
 }
 await test("chromium hall/direct/invite",()=>smoke(ch,"chromium"));
 if(version==="candidate"){await test("chromium muted voice lobby",()=>voiceSmoke(ch,"chromium"));await test("chromium new standalone rooms",()=>newGameSmoke(ch,"chromium"));await test("chromium forced old API new standalone rooms",()=>newGameSmoke(ch,"chromium",true));}
 if(version==="candidate"){await test("chromium forced old API hall/direct/invite",()=>smoke(ch,"chromium",true));await test("chromium 360 portrait hall/direct/invite",()=>smoke(ch,"chromium-360",false,{width:360,height:640}));await test("chromium landscape hall/direct/invite",()=>smoke(ch,"chromium-landscape",false,{width:844,height:390}));}
}finally{await ch.close()}
const wk=await webkit.launch();
try {await test("webkit hall/direct/invite",()=>smoke(wk,"webkit"));if(version==="candidate"){await test("webkit muted voice lobby",()=>voiceSmoke(wk,"webkit"));await test("webkit new standalone rooms",()=>newGameSmoke(wk,"webkit"));await test("webkit forced old API new standalone rooms",()=>newGameSmoke(wk,"webkit",true));} if(version==="candidate")await test("webkit forced old API hall/direct/invite",()=>smoke(wk,"webkit",true));}finally{await wk.close()}
if(failed)process.exitCode=1;
