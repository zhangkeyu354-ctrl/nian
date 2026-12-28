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
 await p.screenshot({path:out+"/"+version+"-"+label+"-direct.png"});
 await p.goto(base+"/?party=new",{waitUntil:"domcontentloaded"});
 await p.locator(".party-lobby").waitFor({timeout:30000});
 await p.waitForURL(u=>/^[A-Z0-9]{4,8}$/.test(u.searchParams.get("party")||""),{timeout:30000});
 const code=new URL(p.url()).searchParams.get("party");if(!code||code==="new")throw Error("missing party room code");
 const guest=await browser.newContext(options);if(forced)await guest.addInitScript(oldApis);
 const gp=await guest.newPage();gp.on("pageerror",e=>errors.push(e.message));
 try {await gp.goto(base+"/?party="+code+"&invite=1",{waitUntil:"domcontentloaded"});await gp.locator(".party-lobby").waitFor({timeout:30000});await gp.screenshot({path:out+"/"+version+"-"+label+"-invite.png"});}finally{await guest.close()}
 if(version==="candidate"){
  await p.goto(base+"/connection-check.html",{waitUntil:"domcontentloaded"});
  await p.locator("#api").filter({hasText:/^成功 ·/}).waitFor({timeout:20000});
  await p.screenshot({path:out+"/"+version+"-"+label+"-diagnostic.png"});
 }
 if(errors.length)throw Error(errors.join(" | "));
 return {roomCodePresent:true,pageErrors:errors};
 }finally{await c.close();}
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
 if(version==="candidate"){await test("chromium forced old API hall/direct/invite",()=>smoke(ch,"chromium",true));await test("chromium 360 portrait hall/direct/invite",()=>smoke(ch,"chromium-360",false,{width:360,height:640}));await test("chromium landscape hall/direct/invite",()=>smoke(ch,"chromium-landscape",false,{width:844,height:390}));}
}finally{await ch.close()}
const wk=await webkit.launch();
try {await test("webkit hall/direct/invite",()=>smoke(wk,"webkit")); if(version==="candidate")await test("webkit forced old API hall/direct/invite",()=>smoke(wk,"webkit",true));}finally{await wk.close()}
if(failed)process.exitCode=1;
