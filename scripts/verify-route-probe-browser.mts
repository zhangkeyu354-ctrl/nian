/** Run via verify-backup-entry.mjs --route-check --route-browser --http-only.
 * Dedicated local ports, synthetic certs/test cookie, no live requests/rooms. */
import assert from "node:assert/strict";
import { readFileSync,mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium,webkit,type Browser,type BrowserContext,type Page } from "playwright";
const [pub,edge,app,out] = process.argv.slice(2);
for(const p of [pub,edge,app]) assert(/^\d+$/.test(p)&&Number(p)>1024);
const primary="https://43-132-188-224.sslip.io",backup1="https://152-175-245-117.sslip.io",backup2="https://152.175.245.117.nip.io",old="https://dbd-boardgame-8qky.onrender.com",evil="https://not-allowed.test";
const sites=[primary,backup1,backup2], origins=[...sites,old,evil];
const candidate=readFileSync("docs/backup-route/render-route-recommendation-candidate.html","utf8");
const dir=join(out,"route-probe-browser");mkdirSync(dir,{recursive:true});
const allowedCsp="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src "+sites.join(" ")+"; base-uri 'none'; form-action 'none'";
const mapping=origins.map((s,i)=>"MAP "+new URL(s).hostname+" 127.0.0.1:"+(i===1||i===2?edge:pub)).join(", ")+", MAP * ~NOTFOUND";
const mainBrowser=await chromium.launch({args:["--host-resolver-rules="+mapping,"--no-proxy-server","--disable-quic"]});
const wait=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
type Mode="real"|"faster"|"primary"|"near-tie"|"failed"|"timeout"|"batch-close"|"one-success"|"cors-failure";
type RequestEvidence={origin:string;requestOrigin:string|undefined;cookie:string|undefined;referrer:string|undefined;authorization:string|undefined;nonce:string;method:string};
async function make(browser:Browser,engine:string,mode:Mode,width=390,height=844,js=true,oldBrowser=false){
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<600,
    ignoreHTTPSErrors:true,serviceWorkers:"block",javaScriptEnabled:js,
    ...(oldBrowser?{userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 12_5 like Mac OS X) AppleWebKit/605.1.15 MicroMessenger/8.0.1"}:{})});
 const seen:RequestEvidence[]=[]; const counts=new Map<string,number>(); let closing=false;
 await context.routeWebSocket("**/*",ws=>ws.close());
 if(oldBrowser)await context.addInitScript(()=>{Object.defineProperty(window,"AbortController",{configurable:true,value:undefined});});
 for(const o of sites)await context.addCookies([{name:"isolated_probe_cookie",value:"synthetic",url:o+"/",secure:true,sameSite:"Lax"}]);
 if(engine==="chromium")await context.grantPermissions(["clipboard-read","clipboard-write"],{origin:primary});
 else await context.addInitScript({content:`Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:function(){return Promise.reject(Error("denied"));}}});document.execCommand=function(){return false;};`});
 await context.route("**/*",async route=>{
  const request=route.request(),u=new URL(request.url());
  if(!origins.includes(u.origin)){await route.abort();return;}
  try{
    if(u.origin===old) {
      if(engine==="chromium"){await route.continue();return;}
      await route.fulfill({status:200,contentType:"text/html; charset=utf-8",headers:{"content-security-policy":allowedCsp,"cache-control":"no-store"},body:candidate});return;
    }
    if(u.origin===evil){if(engine==="chromium"){await route.continue();return;}await route.fulfill({status:200,contentType:"text/html",body:"<html><body>controlled unauthorized caller</body></html>"});return;}
    if(u.pathname==="/route-probe/v1"){
      const h=await request.allHeaders(),n=u.searchParams.get("n")!;
      const c=(counts.get(u.origin)??0)+1;counts.set(u.origin,c);
      seen.push({origin:u.origin,requestOrigin:h.origin,cookie:h.cookie,referrer:h.referer,authorization:h.authorization,nonce:n,method:request.method()});
      if(mode==="real"){
        assert.equal(engine,"chromium");await route.continue();return;
      }
      let delay=mode==="primary"?(u.origin===primary?80:420):mode==="near-tie"?(u.origin===primary?150:145):u.origin===primary?430:u.origin===backup1?70:230;
      if(mode==="failed"&&u.origin!==primary){
        if(u.origin===backup1){await route.abort("failed");return;}
        await route.fulfill({status:200,contentType:"text/html",headers:{"access-control-allow-origin":h.origin||primary},body:"<html>captive portal</html>"});return;
      }
      if(mode==="one-success"&&!(u.origin===backup1&&c===1)){await route.abort("failed");return;}
      // Playwright fulfilled responses bypass Chromium's actual CORS filter.
      // The real TLS test below proves CORS refusal via an unlisted/credentialed
      // caller. Here model the resulting rejected fetch in the UI.
      if(mode==="cors-failure"&&u.origin!==primary){await route.abort("failed");return;}
      if(mode==="timeout"&&u.origin!==primary)delay=3000;
      if(mode==="batch-close")delay=900;
      await wait(delay);
      const headers:Record<string,string>={"content-type":"text/plain; charset=utf-8","cache-control":"no-store"};
      // Browser enforces actual CORS for these synthetic responses. No ACAC.
      if(h.origin && !(mode==="failed"&&u.origin===backup2))headers["access-control-allow-origin"]=h.origin;
      await route.fulfill({status:200,headers,body:"zl-route-v1:"+n}).catch(()=>{});
      return;
    }
    if(engine==="chromium"){await route.continue();return;}
    // WebKit has no Chromium resolver mapping; all its normal app HTML/assets
    // are fetched from the same local isolated built server. Cross-origin
    // probe responses are synthetic, not claimed to exercise actual relay.
    const response=await route.fetch({url:"http://127.0.0.1:"+app+u.pathname+u.search,maxRedirects:0});
    await route.fulfill({response});
  }catch(e){if(!closing)throw e;}
 });
 const page=await context.newPage();const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
 return {context,page,seen,errors,close:async()=>{closing=true;await context.close();}};
}
function privacy(seen:RequestEvidence[],expected:number){
 assert.equal(seen.length,expected,JSON.stringify(seen.map(x=>x.origin)));
 assert.equal(new Set(seen.map(r=>r.nonce)).size,expected);
 for(const x of seen){assert.equal(x.cookie,undefined);assert.equal(x.referrer,undefined);assert.equal(x.authorization,undefined);assert.equal(x.method,"GET");assert.match(x.nonce,/^[0-9a-f]{32}$/);}
}
async function hall(page:Page,origin=primary){
 await page.goto(origin+"/",{waitUntil:"domcontentloaded"});await page.getByTestId("hall2").waitFor();await page.locator("#boot").waitFor({state:"detached"});
}
async function open(page:Page){await page.getByTestId("hall-line").click();const dialog=page.getByTestId("hall-line-dialog");await dialog.waitFor({state:"visible"});return dialog;}
async function finish(page:Page){await page.waitForFunction(()=>{const s=document.querySelector("[data-testid=hall-line-probe-status]")?.textContent||"";return /本次建议|本次可尝试|暂未测出|当前线路未明显落后|速度接近|不支持|检测未完成/.test(s);});}
async function screenshot(page:Page,name:string){await page.screenshot({path:join(dir,name+".png"),animations:"disabled",caret:"hide"});}
async function layout(page:Page){
 const x=await page.locator("[data-testid=hall-line-dialog]").evaluate(el=>{
  const r=el.getBoundingClientRect(),body=el.querySelector(".hall-line-body")!,buttons=[...body.querySelectorAll("a.hall-line-open,button.hall-line-copy")].map(b=>{const q=b.getBoundingClientRect();return {width:q.width,height:q.height,left:q.left,right:q.right};});
  return {left:r.left,right:r.right,width:innerWidth,scroll:body.scrollWidth,client:body.clientWidth,buttons};
 });
 assert(x.left>=-1&&x.right<=x.width+1,JSON.stringify(x));assert(x.scroll<=x.client+1,JSON.stringify(x));
 assert(x.buttons.every(b=>b.height>=43&&b.left>=0&&b.right<=x.width+1),JSON.stringify(x));
}
try{
 // Genuine local HTTPS/dual Caddy: actual browser CORS, not a mocked success.
 for(const origin of [...sites,old]){
   const qa=await make(mainBrowser,"chromium","real");
   try{
    const response=await qa.page.goto(origin===old?origin+"/":origin+"/connection-check.html",{waitUntil:"domcontentloaded"});assert.equal(response?.status(),200);
    if(origin===old) {await wait(250);assert.equal(qa.seen.length,0,"old landing must not auto-probe");await qa.page.locator("[data-route-retry]").click();}
    try{await qa.page.waitForFunction(()=>[...document.querySelectorAll("[data-route-result]")].length===3&&[...document.querySelectorAll("[data-route-result]")].every(e=>e.textContent?.includes("3/3")));}catch(e){console.error("real probe details",origin,await qa.page.locator("body").innerText(),qa.seen,qa.errors);await screenshot(qa.page,"real-failure-"+new URL(origin).hostname);throw e;}
    privacy(qa.seen,9);assert.equal(qa.page.url(),origin+(origin===old?"/":"/connection-check.html"));
    if(origin===primary)await screenshot(qa.page,"real-connection-check");
        if(origin===old){
      await screenshot(qa.page,"real-render-candidate");
      await qa.context.grantPermissions(["clipboard-read","clipboard-write"],{origin:old});
      await qa.page.locator("[data-route-copy]").first().click();
      await qa.page.getByText("网址已复制",{exact:true}).waitFor();
      assert.equal(await qa.page.evaluate(()=>navigator.clipboard.readText()),primary+"/");
    }
    assert.deepEqual(qa.errors,[]);
    console.log("PASS actual Chromium HTTPS + real mTLS probe from "+new URL(origin).hostname+": 9/9, no cookies/referrer/authorization");
   }finally{await qa.close();}
 }
 // Browser must not be able to read credentialed or unknown-origin responses.
 const security=await make(mainBrowser,"chromium","real");
 try{
  await security.page.goto(evil+"/");
  const denied=await security.page.evaluate(async url=>{try{await(await fetch(url+"route-probe/v1?n="+"1".repeat(32),{credentials:"omit"})).text();return false;}catch{return true;}},primary+"/");
  assert.equal(denied,true);
  await security.page.goto(old+"/"); // candidate CSP allows exactly known target origins
  const rejected=await security.page.evaluate(async url=>{try{await(await fetch(url+"route-probe/v1?n="+"2".repeat(32),{credentials:"include"})).text();return false;}catch{return true;}},primary+"/");
  assert.equal(rejected,true);
  console.log("PASS real browser CORS denies unlisted caller and credentialed old-site fetch");
 }finally{await security.close();}
 // Actual hall layout and simulated network conditions (all network remains local).
 for(const [mode,w,h,origin] of [
  ["faster",390,844,primary],["primary",360,640,backup1],["near-tie",320,640,primary],
  ["failed",844,390,primary],["cors-failure",390,844,primary],["one-success",1366,768,primary],["timeout",390,844,primary],
 ] as const){
  const qa=await make(mainBrowser,"chromium",mode,w,h);
  try{
   await hall(qa.page,origin);assert.equal(qa.seen.length,0,"must not probe hall before user opens dialog");
   // A harmless query/fragment must not leak to probes or destination links.
   await qa.page.evaluate(()=>history.replaceState(history.state,"","/?demo=local#not-shared"));
   const dialog=await open(qa.page);await layout(qa.page);
   assert.equal(await dialog.getByTestId("hall-line-open-0").getAttribute("href"),(origin===primary?backup1:primary)+"/");
   assert.equal(await dialog.getByTestId("hall-line-open-1").getAttribute("href"),backup2+"/");
   await finish(qa.page);privacy(qa.seen,9);
   const text=await dialog.getByTestId("hall-line-probe-status").textContent();
   if(mode==="faster"||mode==="primary")assert(text?.includes("本次建议"));
   else if(mode==="one-success")assert(text?.includes("暂未测出稳定线路"));
   else assert(text?.includes("当前线路未明显落后"));
   assert(qa.page.url().includes("demo=local"));
   if(mode==="faster"){
    assert(await dialog.locator(".is-recommended").getByTestId("hall-line-open-0").isVisible());
    await dialog.getByTestId("hall-line-copy-0").click();await dialog.getByText("已复制",{exact:true}).waitFor();
    assert.equal(await qa.page.evaluate(()=>navigator.clipboard.readText()),backup1+"/");
   }
   if(mode==="failed"||mode==="timeout"||mode==="cors-failure")assert((await dialog.getByTestId("hall-line-result-0").textContent())?.includes("未测通"));
   await screenshot(qa.page,"hall-"+mode+"-"+w+"x"+h);
   if(mode==="faster"){
    await Promise.all([qa.page.waitForURL(backup1+"/"),dialog.getByTestId("hall-line-open-0").click()]);
    await qa.page.getByTestId("hall-line").waitFor();assert.equal(await qa.page.getByTestId("hall-line").textContent(),"返回主站");
   }
   assert.deepEqual(qa.errors,[]);console.log("PASS hall "+mode+" "+w+"x"+h+" "+text);
  }finally{await qa.close();}
 }
 // Close a still-pending sweep. Opening again/repeated click during cooldown
 // cannot queue 9 more probes or navigate; closing leaves fixed links intact.
 const cancel=await make(mainBrowser,"chromium","batch-close");
 try{
   await hall(cancel.page);let dialog=await open(cancel.page);
   await cancel.page.waitForFunction(()=>!!window.ZailaiRouteProbe);
   for(let i=0;i<30&&cancel.seen.length<3;i++)await wait(30);
   assert.equal(cancel.seen.length,3);
   await dialog.getByRole("button",{name:"关闭",exact:true}).click();
   await wait(1300);assert.equal(cancel.seen.length,3);
   dialog=await open(cancel.page);await wait(1200);assert.equal(cancel.seen.length,3);
   assert.equal(await dialog.getByTestId("hall-line-retry").isDisabled(),true);
   await dialog.getByRole("button",{name:"关闭",exact:true}).click();
   assert.equal(cancel.page.url(),primary+"/");
   assert.deepEqual(cancel.errors,[]);console.log("PASS abort on close; reopen during cooldown no extra requests, no redirect");
 }finally{await cancel.close();}
 // No JS old migration page genuinely retains all three normal clickable URLs.
 const nojs=await make(mainBrowser,"chromium","real",320,640,false);
 try{
  await nojs.page.goto(old+"/");assert.equal(nojs.seen.length,0);
  for(const origin of sites){assert.equal(await nojs.page.locator("a[href='"+origin+"/']").count(),1);assert.equal(await nojs.page.locator("input[value='"+origin+"/']").count(),1);}
  await screenshot(nojs.page,"render-nojs-320x640"); console.log("PASS no-JS old migration static links/long-press fields");
 }finally{await nojs.close();}
 const safari=await webkit.launch();
 try {
   for(const [mode,legacy] of [["faster",false],["faster",true]] as const){
    const qa=await make(safari,"webkit",mode,390,844,true,legacy);
    try{
     if(legacy){
       await qa.page.goto(primary+"/connection-check.html");await qa.page.waitForFunction(()=>document.querySelector("[data-route-status]")?.textContent?.includes("不支持"));
       assert.equal(qa.seen.length,0);assert.equal(await qa.page.locator("[data-route-url] a").count(),3);
       await screenshot(qa.page,"legacy-wechat-capability-fallback");
     }else{
       await hall(qa.page);const dialog=await open(qa.page);await finish(qa.page);privacy(qa.seen,9);
       assert((await dialog.getByTestId("hall-line-probe-status").textContent())?.includes("本次建议"));
              await qa.page.evaluate(`Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:function(){return Promise.reject(new Error("test denial"));}}});`);
       await dialog.getByTestId("hall-line-copy-0").click();
       try{await dialog.getByText("请长按上方网址复制",{exact:true}).waitFor({timeout:4000});}
       catch(e){console.error("WebKit clipboard fallback details",await dialog.textContent(),qa.errors);await screenshot(qa.page,"webkit-copy-failed");throw e;}
       assert.equal(await dialog.locator("input").first().evaluate(e=>e.selectionEnd),backup1.length+1);
       await screenshot(qa.page,"webkit-hall-fast");
     }
     assert.deepEqual(qa.errors,[]);
     console.log("PASS WebKit "+(legacy?"old WeChat capability simulation, manual fallback":"CORS/route UX with controlled response latency, copy denied fallback"));
    }finally{await qa.close();}
   }
 }finally{await safari.close();}
}finally{await mainBrowser.close();}