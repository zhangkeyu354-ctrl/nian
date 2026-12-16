import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
import {chromium,type Page} from "playwright";
const base=process.env.ENTRY_TEST_URL??"http://127.0.0.1:3400";
assert(["localhost","127.0.0.1"].includes(new URL(base).hostname),"本测试必须隔离本机");
const out=process.env.LL_EVIDENCE??"/tmp/ll-evidence";mkdirSync(out,{recursive:true});
const mode=process.argv[2]??"ordinary",party=mode==="party",middle=mode==="preview",edition=process.env.LL_EDITION??"modern",count=Number(process.env.LL_PEOPLE??(party?3:2));
const browser=await chromium.launch({executablePath:process.env.PW_CHROME,args:["--no-sandbox","--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream"]});
const errors:string[]=[];
const action=(p:Page,name:string)=>p.getByRole("button",{name,exact:true});
const recorder=process.env.LL_RECORD;
async function make(i:number,small=true){
 const viewport=small?{width:390,height:844}:{width:1366,height:768};
 const c=await browser.newContext({viewport,isMobile:small,hasTouch:small,...(recorder?{recordVideo:{dir:out,size:viewport}}:{})});
 await c.grantPermissions(["microphone"]);await c.addInitScript(name=>{if(!localStorage.getItem("zl:nickname"))localStorage.setItem("zl:nickname",name);if(!localStorage.getItem("party-name"))localStorage.setItem("party-name",name);},["小满","阿贝","梅子","灯青","青荷","白芷","夜雪","知味","围观者"][i]);
 const p=await c.newPage();p.setDefaultTimeout(12_000);p.on("pageerror",e=>errors.push(e.message));return p;
}
const shot=(p:Page,n:string)=>p.screenshot({path:out+"/"+n+".png",animations:"disabled"});
const table=(p:Page)=>p.getByTestId("ll-table");
const lobby=(p:Page)=>p.getByTestId("ll-lobby");
const brief=async(p:Page)=>{await action(p,"我看懂了").click({timeout:2500}).catch(()=>{});};
const P=await Promise.all(Array.from({length:count},(_,i)=>make(i,i!==0)));
try{
 const h=P[0];let url:string;
 const select=async()=>{const btn=h.locator('[data-ll-edition="'+edition+'"]');if(await btn.getAttribute("aria-pressed")!=="true")await btn.click();await h.locator('.ll-lobby[data-edition="'+edition+'"]').waitFor();};
 if(party){
  await h.goto(base+"/?party=new");await h.locator(".party-lobby").waitFor();url=h.url();
  await Promise.all(P.slice(1).map(async p=>{await p.goto(url);await p.locator(".party-lobby").waitFor();}));
  await h.locator('.party-games button[data-game="ll"]').click();await h.locator(".party-detail .party-start-button").click();
  await Promise.all(P.map(brief));await Promise.all(P.map(p=>lobby(p).waitFor()));await select();
 }else{
  await h.goto(base);await h.getByTestId("cart-ll").click();await h.getByTestId("open-ll").click();
  await h.waitForURL(/room=/);url=h.url();await lobby(h).waitFor();await action(h,"入座").click();await select();
  for(const p of P.slice(1)){await p.goto(url);await lobby(p).waitFor();await action(p,"入座").click();await p.getByText("等待房主开启牌桌。").waitFor({timeout:p===h?1000:8000}).catch(async e=>{if(p!==h)throw e;});}
 }
 await shot(h,mode+"-lobby-desktop");await shot(P[1],mode+"-lobby-390");
 const begin=action(h,"开始送信");
 assert.equal(await h.locator('.ll-lobby').getAttribute("data-edition"),edition);await begin.click();await Promise.all(P.map(p=>table(p).waitFor()));
 if(party&&count>=8){
  const checkTop=async(p:Page)=>p.locator(".ll-top").evaluate(h=>{
   const shell=h.closest(".party-shell"),frame=h.closest(".party-game-frame"),bar=shell?.querySelector(".party-bar"),brief=shell?.querySelector(".party-brief-bar"),q=h.querySelector(".ll-room-tools button");
   if(!frame||!bar||!q)return false;
   const upper=Math.max(bar.getBoundingClientRect().bottom,brief?.getBoundingClientRect().bottom??0,frame.getBoundingClientRect().top);
   const r=q.getBoundingClientRect(),host=h.getBoundingClientRect();
   return frame.scrollTop===0&&host.top>=upper-1&&r.height>=44&&q.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  });
  for(const p of [h,P[1]])assert(await checkTop(p),"party header is fully reachable after start and sits below actual shell clipping bounds");
  await shot(h,mode+"-8席顶栏-1366");await shot(P[1],mode+"-8席顶栏-390");
 }
 await shot(h,mode+"-初回合-1366");await shot(P[1],mode+"-对家-390");
 const ghost=await make(8);
 await ghost.goto(url);if(party)await brief(ghost);
 if(!party){await table(ghost).waitFor();assert.equal(await ghost.locator(".ll-hand .ll-card").count(),0);assert.equal(await ghost.getByTestId("ll-confirm").count(),0);}
 else {assert(await ghost.locator(".party-lobby,.party-game,.party-wait").first().isVisible());assert.equal(await ghost.locator(".ll-hand .ll-card").count(),0);}
 await ghost.context().close();
 const ownIndex=await P[1].locator(".ll-seat[data-me=true]").getAttribute("data-seat-index");
 if(!party){
  const before=await P[1].evaluate(()=>({cookies:document.cookie.split(";").map(p=>p.split("=")[0].trim()),local:Object.keys(localStorage).filter(k=>k.startsWith("ll-seat-"))}));
  console.log("ordinary proof key availability",JSON.stringify(before));
  assert(before.cookies.some(k=>k.startsWith("zl_s_ll_seat_")),"cookie fallback wasn't written");
  // Intentional removeItem revokes both cookies and storage in the common shell.
  // clear() instead simulates a browser dropping local storage but retaining cookies.
  await P[1].evaluate(()=>localStorage.clear());
 }
 await P[1].reload();if(party)await brief(P[1]);await table(P[1]).waitFor();
 assert.equal(await P[1].locator(".ll-seat[data-me=true]").getAttribute("data-seat-index"),ownIndex);
 const actorIndex=new Map(await Promise.all(P.map(async p=>[Number(await p.locator(".ll-seat[data-me=true]").getAttribute("data-seat-index")),p] as const)));
 await P[1].setViewportSize({width:844,height:390});assert.equal(await P[1].evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);await shot(P[1],mode+"-横屏");await P[1].setViewportSize({width:390,height:844});
 let steps=0,actedPhone=false,scored=false;
 for(;steps<440;steps++){
  const phase=await table(h).getAttribute("data-phase"),v=Number(await table(h).getAttribute("data-version"));
  if(phase==="finished"){await shot(h,mode+"-整局结算-1366");await shot(P[1],mode+"-整局结算-390");break;}
  if(phase==="round-end"){
   if(!scored){await shot(h,mode+"-轮末-1366");await shot(P[1],mode+"-轮末-390");scored=true;if(middle)break;}
   const pick=h.locator(".ll-tiebreak select");
   if(await pick.count()){const items=await pick.locator("option").evaluateAll(es=>es.slice(1).map(e=>(e as HTMLOptionElement).value));await pick.selectOption(items[0]);}
   await h.getByRole("button",{name:/洗牌，开始下一轮|确认最终获胜者|开启决胜轮/}).click();
   await h.waitForFunction(n=>Number(document.querySelector(".ll-table")?.getAttribute("data-version"))>n,v);
   continue;
  }
  const turn=Number(await table(h).getAttribute("data-testid-turn")),p=actorIndex.get(turn)!;
  await p.waitForFunction(n=>Number(document.querySelector(".ll-table")?.getAttribute("data-version"))>=n,v);
  assert.equal(await table(p).getAttribute("data-phase"),phase);
  if(phase==="reply"){
   const buttons=p.getByTestId("ll-reply").getByRole("button");await buttons.first().click();
   await h.waitForFunction(n=>Number(document.querySelector(".ll-table")?.getAttribute("data-version"))>n,v);
   continue;
  }
  const choices=p.locator(".ll-hand button.ll-card:not(:disabled)"),ranks=await choices.evaluateAll(es=>es.map(e=>Number(e.getAttribute("data-ll-card"))));
  assert(ranks.length>=1);
  if(phase==="chancellor"){await choices.last().click();await action(p,"保留所选角色").click();}
  else{
   const index=ranks.findIndex(c=>c!==9);await choices.nth(Math.max(0,index)).click();
   const targets=p.locator("[data-ll-target]");
   if(await targets.count()){
    const minimum=Number(await p.locator("[data-ll-min]").getAttribute("data-ll-min"));
    for(let i=await p.locator("[data-ll-target][aria-pressed=true]").count();i<minimum;i++){
     const seat=p.locator("[data-ll-seat-action][aria-pressed=false]:not(:disabled)").first();
     if(await seat.count()){
      const picked=await seat.getAttribute("data-ll-seat-action");await seat.click();
      assert.equal(await p.locator(`[data-ll-target="${picked}"]`).getAttribute("aria-pressed"),"true","table seat selection updates the action summary");
     }else await p.locator("[data-ll-target][aria-pressed=false]").first().click();
    }
   }
   const guesses=p.locator("[data-ll-guess]");if(await guesses.count()){
    if(edition==="premium")await guesses.filter({hasText:/^8$/}).click();
    else await guesses.filter({hasText:"公主"}).click();
   }
   if(p===P[1]&&!actedPhone){
    actedPhone=true;const confirm=p.getByTestId("ll-confirm");
    await confirm.scrollIntoViewIfNeeded();
    assert(await confirm.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}));
    await shot(p,mode+"-手机选牌-390");
    const minTouch=()=>p.locator(".ll-controls button:visible, [data-ll-seat-action]:visible").evaluateAll(es=>es.map(e=>e.getBoundingClientRect().height));
    assert((await minTouch()).every(h=>h>=44));
    if(!recorder){
     await p.setViewportSize({width:360,height:640});
     await p.emulateMedia({reducedMotion:"reduce"});
     assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,"360-wide layout must not overflow");
     await confirm.scrollIntoViewIfNeeded();
     assert(await confirm.evaluate(e=>{const r=e.getBoundingClientRect();return r.height>=44&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),"360 confirm must be tappable under shell");
     assert((await minTouch()).every(h=>h>=44));
     const targetWidths=await p.locator("[data-ll-target]:visible, [data-ll-seat-action]:visible").evaluateAll(es=>es.map(e=>e.getBoundingClientRect().width));
     assert(targetWidths.every(w=>w>=44),"360-wide opponent controls must be 44 CSS px wide");
     const latest=p.locator(".ll-played-slip").first();
     if(await latest.count())assert.equal(await latest.evaluate(e=>getComputedStyle(e).animationName),"none");
     await shot(p,mode+"-短屏-360");
     await p.emulateMedia({reducedMotion:null});await p.setViewportSize({width:390,height:844});
    }
    if(recorder)await p.waitForTimeout(400);
   }
   await p.getByTestId("ll-confirm").click();
  }
  await Promise.all([p,h].map(pg=>pg.waitForFunction(n=>Number(document.querySelector(".ll-table")?.getAttribute("data-version"))>n,v)));
 }
 if(!middle){
  assert.equal(await table(h).getAttribute("data-phase"),"finished","must play the entire match");
  if(!party){await action(h,"再来一局").click();await Promise.all(P.map(p=>lobby(p).waitFor()));assert.equal(h.url(),url);}
  else{await h.locator(".party-result summary").click();await action(h,"同一批人再来").click();await Promise.all(P.map(brief));await Promise.all(P.map(p=>lobby(p).waitFor()));}
  assert.equal(await lobby(h).getAttribute("data-edition"),edition,"replay keeps the selected edition");
 }
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({mode,edition,count,steps,scored,actedPhone,errors,server:base}));
 }catch(e){for(const [i,p] of P.entries())await shot(p,mode+"-fail-"+i).catch(()=>{});throw e;}finally{
 for(const p of P)await p.context().close();
 if(recorder)console.log("record files",await Promise.all(P.map(p=>p.video()?.path())));
 await browser.close();
}
