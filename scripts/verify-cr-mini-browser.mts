import {chromium,type Page} from "playwright";
import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--no-sandbox"]});
const base=process.env.CR_TEST_URL??"http://127.0.0.1:3493";
const out=process.env.CR_TEST_OUT??"../micro-evidence";
const errors:string[]=[];mkdirSync(out,{recursive:true});
const mk=async(mobile:boolean,storageState?:any)=>{
 const size=mobile?{width:390,height:844}:{width:1366,height:768};
 const ctx=await b.newContext({viewport:size,isMobile:mobile,hasTouch:mobile,reducedMotion:process.env.CR_REDUCED?"reduce":"no-preference",storageState,...(process.env.CR_RECORD?{recordVideo:{dir:out,size}}:{})});
 const p=await ctx.newPage();p.setDefaultTimeout(20000);p.on("pageerror",e=>errors.push(e.message));return p;
};
const tap=(p:Page,t:string)=>p.getByRole("button",{name:t,exact:true}).click();
const cell=(p:Page,c:number)=>p.locator(".cr-cell").nth(c).click();
const phase=(p:Page,t:string)=>p.locator("[data-cr-stage='"+t+"']").waitFor();
const snap=async(p:Page,file:string)=>{
 const dims=await p.evaluate(()=>({width:innerWidth,height:innerHeight,content:document.documentElement.scrollWidth}));
 assert.equal(dims.width,dims.content);
 await p.screenshot({path:out+"/"+file+".png",animations:"disabled"});
 console.log(file,JSON.stringify(dims));
};
const owner=await mk(false);
const [g1,g2,g3]=await Promise.all([mk(true),mk(true),mk(true)]);
try{
 await owner.goto(base+"/?game=cr",{waitUntil:"domcontentloaded"});await tap(owner,"创建普通房");await owner.waitForURL(/room=/);
 const url=owner.url();
 for(const [p,name] of [[owner,"林晓"],[g1,"小桥"],[g2,"阿慕"],[g3,"嘉年"]] as const){
   if(p!==owner)await p.goto(url,{waitUntil:"domcontentloaded"});
   await p.getByLabel("昵称",{exact:true}).fill(name);
   await tap(p,"加入房间");await p.getByText("门铃响了。").waitFor();
 }
 await owner.getByRole("checkbox").click();
 await owner.waitForFunction(()=>!!document.querySelector<HTMLFormElement>(".cr-lobby input[type=checkbox]")?.checked);
 const mobile=await mk(true,await owner.context().storageState());await mobile.goto(url,{waitUntil:"domcontentloaded"});await mobile.getByText("门铃响了。").waitFor();
 await tap(owner,"开门营业");
 for(const [p,v] of [[g3,0],[g2,13],[g1,12],[owner,4]] as const){await phase(p,"place");await cell(p,v);}
 await phase(owner,"route");
 for(const v of [5,6,7])await cell(owner,v);
 assert.equal(await owner.locator(".mc-apron").count(),4);
 await snap(owner,"01_1366_四人取料");

 await phase(mobile,"route");
 for(const v of [5,6,7])await cell(mobile,v);
 assert.match(await mobile.locator("#cr-pickup-detail").innerText(),/取 牛奶、冰块、水/);
 await snap(mobile,"00_390_取料和预计托盘");
 if(process.env.CR_RECORD)await mobile.waitForTimeout(900);
 await tap(mobile,"走这条路");await phase(mobile,"pour");
 const mobileArrival=mobile.locator(".mc-mobile-arrival");
 await mobileArrival.waitFor();
 assert.match(await mobileArrival.innerText(),/路线已确认.*托盘收到 3 份/s);
 assert.deepEqual(await mobileArrival.locator(".mc-arrival-steps i").allTextContents(),["1","2","3"]);
 if(process.env.CR_RECORD)await mobile.waitForTimeout(800);
 const short=await mobile.locator(".cr-ticket").filter({hasText:"吧台短萃"}).count();
 if(short)await tap(mobile,"加一份水");
 await mobile.getByRole("button",{name:/^杯 2/}).click();
 await tap(mobile,"加一份牛奶");await tap(mobile,"加一份冰块");
 if(!short){await mobile.getByRole("button",{name:/^杯 3/}).click();await tap(mobile,"加一份水");}
 await snap(mobile,"02_390_分杯预览");
 await tap(mobile,"完成分杯");await phase(mobile,"order");
 const serve=mobile.getByRole("button",{name:/^送出 杯\d · /});
 assert.equal(await serve.evaluate(e=>e.classList.contains("primary")),true);
 assert.equal(await mobile.getByRole("button",{name:"不出单并结束回合",exact:true}).evaluate(e=>e.classList.contains("mc-secondary")),true);
 const box=await serve.boundingBox();assert.ok(box&&box.height>=44&&box.y+box.height<=844);
 await snap(mobile,"03_390_核单可出餐");
 const wrong=mobile.getByRole("button",{name:/^杯 2/});
 await wrong.click();
 const ready=mobile.locator('.cr-ticket[data-match-available="true"]').first();
 const readyText=await ready.innerText();
 assert.match(readyText,/杯 [13] 已配好/);
 await ready.click();
 assert.equal(await ready.getAttribute("aria-pressed"),"true");
 assert.match(await mobile.locator(".cr-cup[data-ticket-bound=true]").getAttribute("aria-label")??"",/^杯 [13]/);
 assert.match(await ready.innerText(),/已选出餐/);
 assert.equal(await mobile.getByTestId("cr-room").getAttribute("data-cr-stage"),"order","clicking ready ticket cannot submit turn");
 await snap(mobile,"05_390_小票关联正确杯");
 const noMatch=mobile.locator('.cr-ticket[data-match-available="false"]').first();
 await noMatch.click();
 assert.match(await noMatch.getByRole("status").innerText(),/杯 [13]：.*(缺|多)/);
 assert.equal(await ready.getAttribute("aria-pressed"),"true","mistouch cannot drop the selected ticket");
 if(process.env.CR_RECORD)await mobile.waitForTimeout(900);
 for(const size of [{width:360,height:640},{width:844,height:390}]){
   await mobile.setViewportSize(size);await serve.scrollIntoViewIfNeeded();
   const hit=await serve.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});
   assert.ok(hit,`mobile serve covered at ${size.width}×${size.height}`);
   await snap(mobile,`03_${size.width}x${size.height}_点击区域`);
 }
 await mobile.setViewportSize({width:390,height:844});
 await serve.focus();await mobile.keyboard.press("Enter");
 const expected='.cr-service-note[data-source="0"][data-served="1"][data-dispatch="2"][data-refill="0"]';
 for(const p of [g1,g2,g3])await p.locator(expected).waitFor();
 assert.equal(await g1.locator(".mc-delivery-slip").count(),2);
 for(const p of [g1,g2,g3]){
  const delivered=await p.locator('.mc-service-slot[data-delivered]').evaluateAll(nodes=>nodes.map(e=>e.getAttribute('data-service-seat')));
  assert.deepEqual(delivered,["1","2"]);
  const animated=await p.locator('.mc-service-slot[data-live-slip="true"]').evaluateAll(nodes=>nodes.map(e=>e.getAttribute('data-service-seat')));
  assert.deepEqual(animated,["1","2"],"only actual adjacent recipients animate at the live turn boundary");
  assert.equal(await p.locator('.mc-delivery-slip[data-live]').count(),2,"live slips land on the two real recipients' name cards");
  const moving=await p.locator('.mc-delivery-slip[data-live]').first().evaluate(e=>getComputedStyle(e).animationName);
  assert.equal(moving==="none",!!process.env.CR_REDUCED,"reduced motion keeps the receipt but removes the flying slip");
 }
 await snap(g1,"04_390_对家实际收到");
 if(process.env.CR_RECORD)await g1.waitForTimeout(900);
 await g2.reload();
 await g2.locator(expected).waitFor();
 assert.equal(await g2.locator('.mc-service-slot[data-delivered]').count(),2);
 assert.equal(await g2.locator('.mc-service-slot[data-live-slip="true"]').count(),0,"reload shows the receipt without replaying its animation");
 assert.equal(await g2.locator('.mc-delivery-slip[data-live]').count(),0,"reload does not replay the slip");
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({players:4,legalServePrimary:true,keyboardEnter:true,clockwiseRecipients:2,noReplayAfterReload:true,reducedMotion:!!process.env.CR_REDUCED,serverAcknowledged:true,mobileArrivalTray:true,ticketClickLinksMatchingCup:true,ticketClickDoesNotSubmit:true,mismatchReasonOnTicket:true,errors}));
}finally{for(const ctx of b.contexts())await ctx.close();await b.close();}
