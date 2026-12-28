// Cold voice invitation route test. Actual isolated Playwright browsers; no production requests.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
const base=process.env.COMPAT_URL||"http://127.0.0.1:3400",variant=process.env.COMPAT_VARIANT||"candidate",out="party-cold-proof";
mkdirSync(out,{recursive:true});
const b=await chromium.launch(),mobile={viewport:{width:390,height:844},isMobile:true,hasTouch:true};
const host=await b.newContext(mobile),h=await host.newPage(),results=[];
let failure=false;const delay=ms=>new Promise(r=>setTimeout(r,ms));
try {
 await h.goto(base+"/?party=new&choose=1");
 await h.locator(".entry-opt-voice input").check();
 await h.getByRole("button",{name:"闭麦加入（只听）",exact:true}).click();
 await h.locator(".party-lobby").waitFor({timeout:30000});
 await h.waitForURL(u=>/^[A-Z0-9]{4,8}$/.test(u.searchParams.get("party")||""),{timeout:30000});
 const code=new URL(h.url()).searchParams.get("party");
 for(const kb of [0,64,16,8]){
  const c=await b.newContext(mobile),p=await c.newPage(),d=await c.newCDPSession(p);
  const errors=[],external=[];let bytes=0;
  p.on("pageerror",e=>errors.push(e.message));
  p.on("request",r=>{const u=r.url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(base).origin&&/gcore\.jsdelivr\.net|github\.io|\/assets\/|\/fonts\//.test(u))external.push(u)});
  await c.addInitScript((name)=>{
   localStorage.setItem("zl:nickname",name);localStorage.setItem("party-name",name);
   window.__partyProbeMic=0;
   if(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia){const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=(...a)=>{window.__partyProbeMic++;return original(...a)}}
  },"弱网"+kb+"客");
  await d.send("Network.enable");await d.send("Network.setCacheDisabled",{cacheDisabled:true});d.on("Network.loadingFinished",e=>bytes+=e.encodedDataLength);
  if(kb)await d.send("Network.emulateNetworkConditions",{offline:false,latency:200,downloadThroughput:kb*1024,uploadThroughput:kb*1024});
  try{
   const t=performance.now();
   await p.goto(base+"/?party="+code+"&invite=1",{waitUntil:"commit",timeout:240000});
   let firstVisible=false,bootSeen=false,fallbackSeen=false,pendingSeen=false,blankAt=null,maxBlankMs=0;
   while(performance.now()-t<240000){
    const states=await p.evaluate(()=>{
     function visible(selector){const e=document.querySelector(selector);if(!e)return false;const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=="none"&&s.visibility!=="hidden"&&Number(s.opacity||1)>.02;}
     return {boot:visible("#boot"),fallback:visible('[data-testid="party-route-loading"]'),pending:visible(".party-loading"),gate:visible(".party-entry-gate"),lobby:visible(".party-lobby")};
    }).catch(()=>({}));
    bootSeen ||= !!states.boot;fallbackSeen ||= !!states.fallback;pendingSeen ||= !!states.pending;
    const shown=states.boot||states.fallback||states.pending||states.gate||states.lobby;
    if(shown){firstVisible=true;if(blankAt!==null){maxBlankMs=Math.max(maxBlankMs,performance.now()-blankAt);blankAt=null}}
    else if(firstVisible&&blankAt===null)blankAt=performance.now();
    if(states.gate||states.lobby)break;
    await delay(240);
   }
   await p.locator(".party-entry-gate, .party-lobby").first().waitFor({timeout:5000});
   const gateReadyMs=Math.round(performance.now()-t),bytesBeforeGate=bytes;
   if(await p.locator(".party-entry-gate").isVisible())await p.getByRole("button",{name:"闭麦加入（只听）",exact:true}).click({timeout:30000});
   await p.locator(".party-lobby").waitFor({timeout:120000});
   const roomReadyMs=Math.round(performance.now()-t),micCalls=await p.evaluate(()=>window.__partyProbeMic);
   if(maxBlankMs>1000)throw Error("blank gap exceeded 1s: "+maxBlankMs);
   if(errors.length||external.length||micCalls!==0)throw Error(errors.concat(external,["mic calls="+micCalls]).join(" | "));
   if(kb)await d.send("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
   let screenshotError=null;try{await p.screenshot({path:out+"/"+variant+"-voice-invite-"+kb+"k.png",timeout:30000})}catch(e){screenshotError=String(e)}
   results.push({variant,kb,passed:true,gateReadyMs,roomReadyMs,bytesBeforeGate,bootSeen,fallbackSeen,pendingSeen,maxBlankMs:Math.round(maxBlankMs),micCalls,external,pageErrors:errors,screenshotError});
  }catch(e){failure=true;results.push({variant,kb,passed:false,error:String(e.stack||e),external,pageErrors:errors});await p.screenshot({path:out+"/"+variant+"-failure-"+kb+"k.png",timeout:5000}).catch(()=>{})}
  finally{await c.close();writeFileSync(out+"/"+variant+".json",JSON.stringify(results,null,2));console.log(JSON.stringify(results.at(-1)))}
 }
}finally{await host.close();await b.close()}
if(failure)process.exitCode=1;
