import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdirSync, readFileSync} from "node:fs";
import {openTable} from "./lib/party-tables.mts";
const base=process.env.DS_HOME??"http://127.0.0.1:3311", out="test-results/deep-polish";
const before=process.env.DS_BEFORE?readFileSync(process.env.DS_BEFORE,"utf8"):null;
mkdirSync(out,{recursive:true});
const b=await chromium.launch(),sizes=[{width:360,height:640},{width:390,height:844},{width:844,height:390},{width:1366,height:768}];
const errors:string[]=[];
try{
 for(const [i,viewport] of sizes.entries()){
   const p=await b.newPage({viewport,hasTouch:i<3});
   p.on("pageerror",e=>errors.push(String(e)));
   await p.goto(base+"/");
   const ds=p.getByTestId("cart-ds").first(),camel=p.getByTestId("cart-camel").first();
   await ds.waitFor();await camel.waitFor();
   const top=await p.locator('.hall2-grid [data-testid^="cart-"]').evaluateAll(els=>els.slice(0,2).map(el=>el.getAttribute("data-testid")));
   assert.deepEqual(top,["cart-camel","cart-ds"]);
   await p.screenshot({path:out+"/hall-"+i+".png"});
   await p.getByTestId("cart-mq").first().click();await p.getByTestId("open-mq").waitFor();
   assert.equal(await p.getByTestId("open-mq").innerText(),"开房间");await p.screenshot({path:out+"/ordinary-detail-"+i+".png"});
   await p.goBack();await p.getByTestId("hall-detail").waitFor({state:"detached"});
   if(i===0){await p.getByTestId("hall-players-2").click();await ds.waitFor();assert((await ds.innerText()).includes("2–5"));await p.screenshot({path:out+"/filter-duo.png"});}
   await ds.click();await p.getByTestId("open-ds").waitFor();
   assert.equal(await p.getByTestId("open-ds").innerText(),"开房间");
   const alt=p.getByTestId("open-ds-standalone");
   await p.waitForFunction(()=>{const e=document.querySelector("[data-testid=open-ds-standalone]");return e&&e.getBoundingClientRect().height>=43.9},{},{timeout:5000});assert(await alt.evaluate(e=>(e as HTMLElement).offsetHeight>=44));assert.equal(await alt.getAttribute("href"),"/deep-sea.html");
   await p.screenshot({path:out+"/ds-detail-"+i+".png"});
   if(i===0){await alt.click();await p.getByRole("button",{name:"2 人",exact:true}).click();await p.getByRole("button",{name:"练习",exact:true}).waitFor();}
   else {await p.getByTestId("open-ds").click();await p.waitForURL(/party=/);}
   await p.close();
 }
 for(const [i,viewport] of sizes.entries()){
 const results=[];
 for(const mode of before?["before","after"]:["after"]){
  const p=[];for(let k=0;k<3;k++){
   const ctx=await b.newContext({viewport,hasTouch:i<3});
   if(mode==="before")await ctx.route(/\/deep-sea\.html(?:\?|$)/,r=>r.fulfill({contentType:"text/html",body:before!}));
   await ctx.addInitScript("window.__name = (f) => f");const page=await ctx.newPage();page.on("pageerror",e=>errors.push(String(e)));p.push(page);
  }
  try{
   const h=p[0];await h.goto(base+"/deep-sea.html");const btn=(page:any,name:any)=>page.getByRole("button",{name,exact:typeof name==="string"});
   await btn(h,"3 人").click();await btn(h,"练习").click();await btn(h,"一项任务").click();await h.waitForURL(/room=/);
   for(const guest of p.slice(1)){await guest.goto(h.url());await btn(guest,"入座").click();}
   await Promise.all(p.map(page=>page.locator("#bar").waitFor()));
   for(let tries=0;tries<3;tries++){const step=await h.evaluate(()=>({phase:g.phase,turn:(g.turn+g.seat)%g.n,v:version}));if(step.phase==="play")break;const actor=p[step.turn];const accept=btn(actor,"接任务");if(await accept.count())await accept.click();else if(await btn(actor,"跳过").count())await btn(actor,"跳过").click();else{await actor.locator("#strip [data-objective]").first().click();await accept.click();}await Promise.all(p.map(page=>page.waitForFunction(v=>version>v,step.v)));}
   await Promise.all(p.map(page=>page.waitForFunction(()=>g.phase==="play")));
   const turn=await h.evaluate(()=> (g.turn+g.seat)%g.n), who=p[turn];
   await who.locator("button.card:enabled:not(.off)").first().waitFor();
   await who.waitForTimeout(450);
   const v=await who.evaluate(()=>version);
   await who.evaluate(()=>{const oldBar=document.querySelector("#bar"),oldSeats=[...document.querySelectorAll(".seat")];let removed=0,added=0;const frames:number[]=[];let last=performance.now();let alive=true;
     const ob=new MutationObserver(entries=>{for(const e of entries){removed+=e.removedNodes.length;added+=e.addedNodes.length}});ob.observe(document.querySelector("#ui")!,{subtree:true,childList:true});
     function frame(t:number){frames.push(t-last);last=t;if(alive)requestAnimationFrame(frame)}requestAnimationFrame(frame);
     (window as any).finishProbe=()=>{alive=false;ob.disconnect();return {removed,added,barStable:oldBar===document.querySelector("#bar"),seatsStable:oldSeats.every((s,i)=>s===document.querySelectorAll(".seat")[i]),frameMax:Math.max(...frames.slice(1)),frames:frames.length}}
   });
   await who.locator("button.card:enabled:not(.off)").first().click({position:{x:9,y:18}});
   await btn(who,/^打出/).waitFor();await who.waitForTimeout(350);
   const perf=await who.evaluate(()=> (window as any).finishProbe());
   assert.equal(await who.locator("button.card.sel").count(),1);assert.equal(await who.evaluate(()=>version),v);
   if(mode==="after"){assert(perf.barStable);assert(perf.seatsStable);}
   await who.screenshot({path:out+"/selection-"+i+"-"+mode+".png"});
   await btn(who,/^打出/).click();await Promise.all(p.map(page=>page.waitForFunction(v=>version>v,v)));
   results.push({mode,...perf});
  }finally{await Promise.all(p.map(page=>page.context().close()));}
 }
 if(before)assert(results[1].removed<results[0].removed,"selection should remove fewer nodes");
 console.log("DS_SELECTION_PERF",JSON.stringify({viewport,results}));
 }
 const t=await openTable(b,base,"ds",{bots:false,sizes});
 assert(t.started,"party game did not start");assert.equal(t.guests.length,2);assert.deepEqual(t.errors,[]);
 await Promise.all([t.host,...t.guests].map((p,i)=>p.screenshot({path:out+"/party-"+i+".png"})));
 assert.deepEqual(errors,[]);console.log("DS_HALL_PARTY_POLISH_PASS");
}finally{await b.close()}
